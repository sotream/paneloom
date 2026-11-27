import { createServer as createTcp, type Server as TcpServer } from "node:net";
import type { IncomingMessage, ServerResponse } from "node:http";
import { createServer, type Server } from "node:https";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { parseNetworks } from "../src/notify/address.js";
import { parseAllowedHosts } from "../src/notify/url.js";
import { sendWebhook, type Resolver, type WebhookResult } from "../src/notify/webhook.js";
import { makeCert } from "./certs.js";

const NAME = "hooks.example.test";
const cert = makeCert(NAME, `DNS:${NAME}`);
const loopback = (() => {
  const r = parseNetworks("127.0.0.0/8,::1");
  if (!r.ok) throw new Error(r.message);
  return r.networks;
})();

const servers: (Server | TcpServer)[] = [];
afterEach(() => {
  for (const s of servers.splice(0)) {
    s.close();
    (s as Server).closeAllConnections?.();
  }
});

type Handler = (req: IncomingMessage, res: ServerResponse) => void;
async function listen(handler: Handler, c = cert): Promise<number> {
  const s = createServer({ cert: c.cert, key: c.key }, handler);
  servers.push(s);
  await new Promise<void>((r) => s.listen(0, "127.0.0.1", r));
  return (s.address() as AddressInfo).port;
}

const send = (port: number, resolve: Resolver, extra: Partial<Parameters<typeof sendWebhook>[0]> = {}, host = NAME): Promise<WebhookResult> => {
  const hosts = parseAllowedHosts(`${host}:${port}`);
  if (!hosts.ok) throw new Error(hosts.message);
  return sendWebhook({
    url: `https://${host}:${port}/in/CANARY-PATH`, allowedHosts: hosts.hosts, networks: loopback, headers: { "X-Test": "1" }, body: '{"a":1}',
    resolve, ca: cert.cert, timeoutMs: 3000, ...extra,
  });
};
const at = (...a: string[]): Resolver => async () => a.map((address) => ({ address }));

describe("the webhook sender", () => {
  it("posts to a vetted address with the allowlisted name as Host and TLS name", async () => {
    const seen: { host?: string; body: string; method?: string; path?: string; test?: string }[] = [];
    const port = await listen((req, res) => {
      let body = "";
      req.on("data", (c: Buffer) => (body += c)).on("end", () => {
        seen.push({ host: req.headers.host, body, method: req.method, path: req.url, test: req.headers["x-test"] as string });
        res.writeHead(204).end();
      });
    });
    const r = await send(port, at("127.0.0.1"));
    expect(r).toEqual({ status: "sent", class: "2xx", final: false, httpStatus: 204 });
    expect(seen).toEqual([{ host: `${NAME}:${port}`, body: '{"a":1}', method: "POST", path: "/in/CANARY-PATH", test: "1" }]);
  });

  it("a certificate for another name fails with tls, final", async () => {
    const port = await listen((_q, res) => res.end(), makeCert("other.test", "DNS:other.test"));
    expect(await send(port, at("127.0.0.1"))).toEqual({ status: "failed", class: "tls", final: true });
  });

  it("an untrusted certificate fails with tls", async () => {
    const port = await listen((_q, res) => res.end());
    const r = await send(port, at("127.0.0.1"), { ca: undefined });
    expect(r.class).toBe("tls");
  });

  it("a redirect is not followed and its Location is not used", async () => {
    let hits = 0;
    const port = await listen((_q, res) => {
      hits++;
      res.writeHead(302, { Location: "http://169.254.169.254/latest/meta-data/" }).end();
    });
    expect(await send(port, at("127.0.0.1"))).toEqual({ status: "failed", class: "redirect", final: true });
    expect(hits).toBe(1);
  });

  it("an address among the answers that is not allowed blocks the delivery, with no connection", async () => {
    let conns = 0;
    const tcp = createTcp(() => conns++);
    servers.push(tcp);
    await new Promise<void>((r) => tcp.listen(0, "127.0.0.1", r));
    const port = (tcp.address() as AddressInfo).port;
    for (const answer of [["127.0.0.1", "10.0.0.5"], ["127.0.0.1", "169.254.169.254"], ["127.0.0.1", "::ffff:a9fe:a9fe"], []]) {
      expect(await send(port, at(...answer))).toMatchObject({ status: "blocked", class: "blocked", reason: "address_blocked", final: true });
    }
    // no opt-in: loopback itself, also in mapped form
    for (const a of ["127.0.0.1", "::ffff:127.0.0.1", "::1"]) {
      expect(await send(port, at(a), { networks: [] })).toMatchObject({ status: "blocked", reason: "address_blocked" });
    }
    expect(conns).toBe(0);
  });

  it("the opt-in networks open only what they list", async () => {
    const port = await listen((_q, res) => res.end());
    const ten = parseNetworks("10.20.0.0/16");
    if (!ten.ok) throw new Error(ten.message);
    for (const a of ["10.30.1.5", "169.254.169.254"]) {
      expect(await send(port, at(a), { networks: ten.networks })).toMatchObject({ status: "blocked", reason: "address_blocked" });
    }
  });

  it("rebinding: one resolution per attempt, the connection goes to the first answer", async () => {
    let hits = 0;
    const port = await listen((_q, res) => {
      hits++;
      res.writeHead(200).end();
    });
    let calls = 0;
    const answers = [["127.0.0.1"], ["10.0.0.5"], ["169.254.169.254"]];
    const r = await send(port, async () => (answers[Math.min(calls++, 2)] ?? []).map((address) => ({ address })));
    expect(r.status).toBe("sent");
    expect(calls).toBe(1);
    expect(hits).toBe(1);
    // the next attempt resolves again and is judged on its own answer
    expect(await send(port, async () => (calls++, [{ address: "10.0.0.5" }]), { networks: [] })).toMatchObject({ status: "blocked", reason: "address_blocked" });
    expect(hits).toBe(1);
  });

  it("the Host name is never resolved by the socket: a resolver that is only asked once for the allowlisted name", async () => {
    const port = await listen((_q, res) => res.end());
    const asked: string[] = [];
    await send(port, async (h) => (asked.push(h), [{ address: "127.0.0.1" }]));
    expect(asked).toEqual([NAME]);
  });

  it("a slow response hits the total limit", async () => {
    const port = await listen((_q, res) => {
      res.writeHead(200);
      const t = setInterval(() => res.write("x"), 50);
      res.on("close", () => clearInterval(t));
    });
    const t0 = Date.now();
    const r = await send(port, at("127.0.0.1"), { timeoutMs: 400 });
    expect(r).toEqual({ status: "failed", class: "timeout", final: false });
    expect(Date.now() - t0).toBeLessThan(1500);
  });

  it("a resolver that never answers hits the limit and opens no connection afterwards", async () => {
    let conns = 0;
    const port = await listen((_q, res) => (conns++, res.end()));
    const r = await send(port, () => new Promise((res) => setTimeout(() => res([{ address: "127.0.0.1" }]), 300)), { timeoutMs: 100 });
    expect(r.class).toBe("timeout");
    await new Promise((r2) => setTimeout(r2, 400));
    expect(conns).toBe(0);
  });

  it("an endless response is cut at 16 KiB and the status decides", async () => {
    let written = 0;
    const port = await listen((_q, res) => {
      res.writeHead(200);
      const chunk = Buffer.alloc(8192, 0x61);
      const pump = (): void => {
        while (written < 10 * 1024 * 1024) {
          written += chunk.length;
          if (!res.write(chunk)) return void res.once("drain", pump);
        }
        res.end();
      };
      pump();
    });
    const t0 = Date.now();
    expect(await send(port, at("127.0.0.1"))).toEqual({ status: "sent", class: "2xx", final: false, httpStatus: 200 });
    expect(Date.now() - t0).toBeLessThan(2000);
    expect(written).toBeLessThan(10 * 1024 * 1024);
  });

  it("a failed answer shows the class only", async () => {
    const port = await listen((_q, res) => res.writeHead(500, { "X-Canary": "CANARY-HEADER" }).end("CANARY-RESPONSE"));
    const r = await send(port, at("127.0.0.1"));
    expect(r).toEqual({ status: "failed", class: "5xx", final: false, httpStatus: 500 });
    expect(JSON.stringify(r)).not.toMatch(/CANARY/);
  });

  it.each([[404, "4xx", true], [410, "4xx", true], [408, "4xx", false], [429, "4xx", false], [503, "5xx", false]] as const)("%d is %s, final %s", async (code, cls, final) => {
    const port = await listen((_q, res) => res.writeHead(code).end());
    expect(await send(port, at("127.0.0.1"))).toEqual({ status: "failed", class: cls, final, httpStatus: code });
  });

  it.each([[600, "5xx"], [999, "5xx"]] as const)("a status of %d is not stored: the class decides and httpStatus is absent (the store checks 100..599)", async (code, cls) => {
    const port = await listen((_q, res) => res.writeHead(code).end());
    expect(await send(port, at("127.0.0.1"))).toEqual({ status: "failed", class: cls, final: false });
  });

  it("refuses http, another port, userinfo, a query, an unlisted host and an oversize body before any connection", async () => {
    let conns = 0;
    const port = await listen((_q, res) => (conns++, res.end()));
    const hosts = parseAllowedHosts(`${NAME}:${port}`);
    if (!hosts.ok) throw new Error(hosts.message);
    const base = { allowedHosts: hosts.hosts, networks: loopback, headers: {}, body: "{}", resolve: at("127.0.0.1"), ca: cert.cert };
    const cases: [string, string][] = [
      [`http://${NAME}:${port}/`, "scheme"],
      [`https://${NAME}:${port + 1}/`, "port_not_allowed"],
      [`https://good@evil.test:${port}/`, "userinfo"],
      [`https://${NAME}:${port}/?t=1`, "query"],
      [`https://evil.test:${port}/`, "host_not_allowed"],
      [`https://127.0.0.1:${port}/`, "host_is_ip"],
    ];
    for (const [url, reason] of cases) expect(await sendWebhook({ ...base, url }), url).toMatchObject({ status: "blocked", reason, final: true });
    expect(await sendWebhook({ ...base, url: `https://${NAME}:${port}/`, body: "x".repeat(16 * 1024 + 1) })).toMatchObject({ status: "blocked", reason: "body_too_large" });
    expect(conns).toBe(0);
  });

  it("falls back to the next vetted address when the connection is refused", async () => {
    const port = await listen((_q, res) => res.writeHead(200).end());
    // ::1 is vetted but nothing listens there: refused or unreachable, so the next address is used
    expect((await send(port, at("::1", "127.0.0.1"))).status).toBe("sent");
  });
});
