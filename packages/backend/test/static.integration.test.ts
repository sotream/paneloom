import net from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startService, type Service } from "./api-harness.js";
import { get } from "./helpers.js";
import { CSP, makeStaticDir, OUTSIDE } from "./static-fixture.js";

let svc: Service;
let noDir: Service;
beforeAll(async () => {
  const env = { SANDBOX_WRITER_URL: undefined, SANDBOX_READER_URL: undefined };
  svc = await startService({ ...env, STATIC_DIR: makeStaticDir() });
  noDir = await startService({ ...env }, { reset: false });
});
afterAll(async () => {
  await svc?.stop();
  await noDir?.stop();
});

/** Sends the request line as written, so the client does not normalise the path. */
function raw(port: number, method: string, path: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const s = net.connect(port, "127.0.0.1", () => s.write(`${method} ${path} HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n`));
    let out = "";
    s.on("data", (d) => (out += d));
    s.on("end", () => resolve(out));
    s.on("error", reject);
  });
}

describe("static serving", () => {
  it("serves the page and assets with no credential", async () => {
    const url = (p: string) => `http://127.0.0.1:${svc.port}${p}`;
    const page = await fetch(url("/"));
    expect(page.status).toBe(200);
    expect(await page.text()).toContain('id="root"');
    expect(page.headers.get("content-security-policy")).toBe(CSP);
    const js = await fetch(url("/assets/app-abc.js"));
    expect(js.status).toBe(200);
    expect(await js.text()).toBe("console.log(1)");
    expect(js.headers.get("x-content-type-options")).toBe("nosniff");
    expect((await fetch(url("/favicon.svg"))).status).toBe(200);
    expect((await fetch(url("/"), { method: "HEAD" })).status).toBe(200);
    expect((await fetch(url("/"), { method: "POST" })).headers.get("allow")).toBe("GET, HEAD");
    expect((await fetch(url("/settings"))).status).toBe(404);
  });

  it("answers 404 to traversal on a raw socket and never leaks the file", async () => {
    for (const p of ["/assets/../OUTSIDE.txt", "/assets/%2e%2e/OUTSIDE.txt", "/assets/..%2fOUTSIDE.txt", "/assets/%2e%2e%5cOUTSIDE.txt", "/assets/a%00.js", "/assets/link.txt"]) {
      const res = await raw(svc.port, "GET", p);
      expect(res.split("\r\n")[0], p).toMatch(/ 404 /);
      expect(res).not.toContain(OUTSIDE);
    }
  });

  it("leaves the API and probes alone", async () => {
    expect((await svc.api("GET", "/api/v1/nope")).status).toBe(404);
    expect((await svc.api("GET", "/api/v1/session")).status).toBe(200);
    expect((await get(svc.port, "/livez")).status).toBe(200);
    expect((await get(svc.port, "/readyz")).status).toBe(200);
  });

  it("without a directory, / is 404 and the API works", async () => {
    expect((await get(noDir.port, "/")).status).toBe(404);
    expect((await noDir.api("GET", "/api/v1/session")).status).toBe(200);
  });
});
