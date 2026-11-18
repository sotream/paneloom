import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { makeCert, type TestCert } from "./certs.js";
import { fakeSmtp, type FakeSmtp } from "./smtp-server.js";

/*
 * Black-box tests of the SMTP host lookup after #364, written by the tester. The OS boundary is stubbed: this file
 * mocks `node:dns/promises` (the seam named in the interface note: "lookup(smtp.host, { all: true }) raced against
 * smtp.timeoutMs"), so no name ever goes to a real resolver. Kept apart from tester-smtp-resolve.test.ts so the mock does
 * not leak there.
 * Spec: notification-delivery "Other failures (timeout, connection error, …) SHALL be retried"; email-channel
 * "SMTP_TIMEOUT … one deadline for the whole attempt, … covering the lookup, connect, greeting and send together"; the host name is the TLS name.
 */

const dns = vi.hoisted(() => ({ impl: ((): Promise<unknown> => Promise.reject(new Error("unset"))) as (host: string, o?: unknown) => Promise<unknown>, calls: [] as string[] }));
vi.mock("node:dns/promises", async (orig) => {
  const real = (await orig()) as Record<string, unknown>;
  const lookup = (host: string, o?: unknown) => {
    dns.calls.push(host);
    return dns.impl(host, o);
  };
  return { ...real, lookup, default: { ...(real.default as object), lookup } };
});
const { sendEmail } = await import("../src/notify/smtp.js");

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const NAME = "mail.pt-tester.example";
const cfg = (port: number, o: Any = {}) => ({ host: NAME, port, tls: "starttls", from: "alerts@example.test", allowedDomains: [], timeoutMs: 5000, ...o });
const msg = (ca: string) => ({ to: "a@example.test", subject: "[Paneloom] Report: Weekly", text: "Hello", deliveryId: "0f8e2a5c-1111-4222-8333-444455556666", ca });
const answer = (all: { address: string; family: number }[]) => (_h: string, o?: Any) => Promise.resolve(o?.all ? all : all[0]);

describe("the SMTP host lookup (node:dns/promises stubbed)", () => {
  let cert: TestCert;
  const servers: FakeSmtp[] = [];
  beforeAll(() => {
    cert = makeCert(NAME, `DNS:${NAME}`);
  });
  beforeEach(() => {
    dns.calls.length = 0;
  });
  afterAll(() => {
    for (const s of servers) s.close();
  });

  for (const mode of ["starttls", "tls"] as const) {
    it(`${mode}: the name is looked up, the connection goes to the answer, and the certificate is checked against the name`, async () => {
      const srv = await fakeSmtp({ mode, cert });
      servers.push(srv);
      dns.impl = answer([{ address: "127.0.0.1", family: 4 }]);
      expect(await sendEmail(cfg(srv.port, { tls: mode }) as Any, msg(cert.cert) as Any)).toMatchObject({ status: "sent", class: "sent" });
      expect(dns.calls).toContain(NAME);
      expect(srv.messages).toHaveLength(1);
    });
  }

  it("an unresolvable host (ENOTFOUND) fails as a connection error: retried, not final, and nothing is sent", async () => {
    const srv = await fakeSmtp({ mode: "none" });
    servers.push(srv);
    dns.impl = () => Promise.reject(Object.assign(new Error("getaddrinfo ENOTFOUND"), { code: "ENOTFOUND" }));
    const r: Any = await sendEmail(cfg(srv.port, { tls: "none" }) as Any, msg(cert.cert) as Any);
    expect(dns.calls).toContain(NAME);
    expect(r).toMatchObject({ status: "failed", final: false });
    // the email spec names no class for it; webhook-channel's list has `network` for a connection error
    expect(r.class).toBe("network");
    expect(srv.commands).toEqual([]);
  });

  it("a lookup that never answers is cut off by timeoutMs: class timeout, retried", async () => {
    const srv = await fakeSmtp({ mode: "none" });
    servers.push(srv);
    dns.impl = () => new Promise(() => undefined);
    const t0 = Date.now();
    const r: Any = await sendEmail(cfg(srv.port, { tls: "none", timeoutMs: 300 }) as Any, msg(cert.cert) as Any);
    expect(Date.now() - t0).toBeLessThan(2000);
    expect(r).toMatchObject({ status: "failed", class: "timeout", final: false });
    expect(srv.commands).toEqual([]);
  });

  it("One deadline: a 600 ms lookup and a silent server end as timeout after about timeoutMs (1 s), not 1.6 s", async () => {
    const srv = await fakeSmtp({ mode: "none", silent: true });
    servers.push(srv);
    dns.impl = (_h, o: Any) => new Promise((r) => setTimeout(() => r(o?.all ? [{ address: "127.0.0.1", family: 4 }] : { address: "127.0.0.1", family: 4 }), 600));
    const t0 = Date.now();
    const r: Any = await sendEmail(cfg(srv.port, { tls: "none", timeoutMs: 1000 }) as Any, msg(cert.cert) as Any);
    const took = Date.now() - t0;
    expect(r).toMatchObject({ status: "failed", class: "timeout", final: false });
    // email-channel (alerts-and-reports-corrections-4): "one deadline for the whole attempt, started before the host name
    // is looked up"; "after about 1 second, not 1.6". 400 ms of slack, which still tells 1.0 s from 1.6 s.
    expect(took).toBeGreaterThanOrEqual(950);
    expect(took).toBeLessThan(1000 + 400);
  });
});
