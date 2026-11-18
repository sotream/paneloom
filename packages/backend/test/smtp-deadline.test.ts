import { afterEach, describe, expect, it, vi } from "vitest";
import { fakeSmtp, type FakeSmtp } from "./smtp-server.js";

const dns = vi.hoisted(() => ({ impl: (() => Promise.reject(new Error("unset"))) as () => Promise<unknown> }));
vi.mock("node:dns/promises", () => {
  const lookup = () => dns.impl();
  return { lookup, default: { lookup } };
});
const { sendEmail } = await import("../src/notify/smtp.js");

let server: FakeSmtp | undefined;
afterEach(() => {
  server?.close();
  server = undefined;
});
const cfg = (port: number, timeoutMs: number) => ({ host: "mail.example.test", port, tls: "none" as const, from: "alerts@example.test", allowedDomains: [], timeoutMs });
const msg = { to: "bob@example.test", subject: "[Paneloom] Report: Weekly", text: "Hello", deliveryId: "del-1" };

describe("SMTP_TIMEOUT is one deadline for the whole attempt", () => {
  it("a 600 ms lookup and a silent server end as timeout within the one timeoutMs", async () => {
    server = await fakeSmtp({ mode: "none", silent: true });
    dns.impl = () => new Promise((ok) => setTimeout(() => ok([{ address: "127.0.0.1", family: 4 }]), 600));
    const t0 = Date.now();
    const r = await sendEmail(cfg(server.port, 1000), msg);
    expect(r).toEqual({ status: "failed", class: "timeout", final: false });
    expect(Date.now() - t0).toBeLessThan(1100);
  });

  for (const code of ["ENOTFOUND", "EAI_AGAIN"]) {
    it(`${code} is class network, not final`, async () => {
      dns.impl = () => Promise.reject(Object.assign(new Error("lookup"), { code }));
      expect(await sendEmail(cfg(1, 1000), msg)).toEqual({ status: "failed", class: "network", final: false });
    });
  }
});
