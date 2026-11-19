import { execFileSync } from "node:child_process";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, startService, type Service } from "./api-harness.js";

// Security audit M1 against the real service process: hostile and large files neither balloon its memory nor stop it answering.
// The files are generated here. RSS is read from the host (`ps`), where freed pages are returned late and earlier requests count,
// so the ceiling is deliberately loose: before the fix these requests took 1 to 2 GB. That a 50 MiB file fits a 256Mi pod was
// measured in a container with `--memory=256m` (cgroup `memory.peak` 150 to 200 MiB; see the change `csv-upload-bounds`, design).
const MiB = 1024 * 1024;
let svc: Service;

beforeAll(async () => {
  await createFixtures();
  svc = await startService();
});
afterAll(async () => {
  await svc?.stop();
});

const rssMiB = (): number => Number(execFileSync("ps", ["-o", "rss=", "-p", String(svc.proc.child.pid)]).toString().trim()) / 1024;
// one connection per upload: a body this size must not share a socket with the answer of the one before it
const upload = (key: string, body: Uint8Array | string) =>
  fetch(`http://127.0.0.1:${svc.port}/api/v1/sources/csv?key=${key}&name=${key}`, {
    method: "POST",
    headers: { authorization: "Bearer integration-token-0123456789abcdef", "content-type": "text/csv", connection: "close" },
    body: body as BodyInit,
  });

/** Runs `work` while the service's RSS is sampled and /livez is polled: the peak growth and the slowest answer. */
async function watched(work: () => Promise<Response>): Promise<{ status: number; body: { error?: string; reason?: string }; growthMiB: number; slowestMs: number }> {
  const base = rssMiB();
  let peak = base;
  let slowest = 0;
  let stop = false;
  const poll = (async () => {
    while (!stop) {
      peak = Math.max(peak, rssMiB());
      const t = performance.now();
      await fetch(`http://127.0.0.1:${svc.port}/livez`).catch(() => undefined);
      slowest = Math.max(slowest, performance.now() - t);
      await new Promise((r) => setTimeout(r, 25));
    }
  })();
  const res = await work();
  const body = (await res.json().catch(() => ({}))) as { error?: string; reason?: string };
  stop = true;
  await poll;
  return { status: res.status, body, growthMiB: peak - base, slowestMs: slowest };
}

describe("CSV upload bounds in the service (audit M1)", () => {
  it("refuses a 2 MB padded file, a 5 MiB cell and a 50 MiB unterminated quote, and keeps answering", async () => {
    const header = Array.from({ length: 200 }, (_, i) => `c${i}`).join(",");
    const cases: [string, Uint8Array | string, string][] = [
      ["padded", `${header}\n${"a\n".repeat(1_000_000)}`, "csv_too_many_cells"],
      ["cell", Buffer.concat([Buffer.from('h\n"'), Buffer.alloc(5 * MiB, 0x61), Buffer.from('"\n')]), "csv_cell_too_large"],
      ["quote", Buffer.concat([Buffer.from('h\n"'), Buffer.alloc(50 * MiB - 16, 0x61)]), "csv_malformed"],
    ];
    for (const [key, body, reason] of cases) {
      const w = await watched(() => upload(key, body));
      // the whole body is compared, so a failure names the error the service answered with, not just `undefined`
      expect([w.status, w.body], key).toEqual([422, expect.objectContaining({ error: "csv_invalid", reason })]);
      expect(w.growthMiB, key).toBeLessThan(300);
      expect(w.slowestMs, key).toBeLessThan(1000);
    }
  });

  it("loads an ordinary 50 MiB file with /livez answering", async () => {
    const row = "12345,Some product name,19.99,2026-01-05,true,Warehouse 7,note\n";
    const head = "id,name,price,day,ok,place,note\n";
    const body = head + row.repeat(Math.floor((50 * MiB - head.length) / row.length));
    const w = await watched(() => upload("fifty", body));
    expect(w.status).toBe(201);
    expect(w.slowestMs).toBeLessThan(1000);
    expect(w.growthMiB).toBeLessThan(300);
  }, 300_000);
});
