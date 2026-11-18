import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sendEmail } from "../src/notify/smtp.js";
import { makeCert, type TestCert } from "./certs.js";
import { fakeSmtp, type FakeSmtp } from "./smtp-server.js";

/*
 * Black-box tests of the SMTP host name after #364 (the host is resolved by the system resolver, the name stays the TLS
 * name), written by the tester from email-channel ("With starttls and tls the certificate SHALL be verified against the
 * system roots and the host name") and notification-delivery (a certificate or TLS failure is final), with the
 * interface note of src/notify/*. The host is `localhost`, which the system resolver answers from /etc/hosts and no DNS
 * server knows: before #364 the library's own DNS query was used. The fake SMTP listens on 127.0.0.1 only.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const cfg = (port: number, o: Any = {}) => ({ host: "localhost", port, tls: "starttls", from: "alerts@example.test", allowedDomains: [], timeoutMs: 5000, ...o });
const msg = (ca: string, o: Any = {}) => ({ to: "a@example.test", subject: "[Paneloom] Report: Weekly", text: "Hello", deliveryId: "0f8e2a5c-1111-4222-8333-444455556666", ca, ...o });

describe("sendEmail to SMTP_HOST=localhost through the system resolver", () => {
  let byName: TestCert;
  let byIp: TestCert;
  let other: TestCert;
  beforeAll(() => {
    byName = makeCert("localhost", "DNS:localhost");
    byIp = makeCert("127.0.0.1", "IP:127.0.0.1");
    other = makeCert("other.example.test", "DNS:other.example.test");
  });
  const servers: FakeSmtp[] = [];
  afterAll(() => {
    for (const s of servers) s.close();
  });
  const smtp = async (o: Any) => {
    const s = await fakeSmtp(o);
    servers.push(s);
    return s;
  };

  it("SMTP_TLS=none: the name from /etc/hosts reaches the server on 127.0.0.1 and one message is sent", async () => {
    const srv = await smtp({ mode: "none" });
    expect(await sendEmail(cfg(srv.port, { tls: "none" }) as Any, msg(byName.cert) as Any)).toMatchObject({ status: "sent", class: "sent" });
    expect(srv.messages).toHaveLength(1);
  });

  for (const mode of ["starttls", "tls"] as const) {
    it(`${mode}: a certificate for the name localhost verifies and the message is sent`, async () => {
      const srv = await smtp({ mode, cert: byName });
      expect(await sendEmail(cfg(srv.port, { tls: mode }) as Any, msg(byName.cert) as Any)).toMatchObject({ status: "sent", class: "sent" });
      expect(srv.messages).toHaveLength(1);
    });

    it(`${mode}: a certificate for 127.0.0.1 only (the resolved address, not the name) is refused, class tls, final, nothing sent`, async () => {
      const srv = await smtp({ mode, cert: byIp });
      expect(await sendEmail(cfg(srv.port, { tls: mode }) as Any, msg(byIp.cert) as Any)).toMatchObject({ status: "failed", class: "tls", final: true });
      expect(srv.messages).toEqual([]);
      expect(srv.commands.filter((c) => /^(MAIL|RCPT|DATA|AUTH)/i.test(c.line))).toEqual([]);
    });

    it(`${mode}: a certificate for another name is refused, class tls, final, nothing sent`, async () => {
      const srv = await smtp({ mode, cert: other });
      expect(await sendEmail(cfg(srv.port, { tls: mode }) as Any, msg(other.cert) as Any)).toMatchObject({ status: "failed", class: "tls", final: true });
      expect(srv.messages).toEqual([]);
    });
  }

  it("a port on localhost where nothing listens is a connection error: failed, retried (not final), not tls", async () => {
    const srv = await smtp({ mode: "none" });
    const port = srv.port;
    srv.close();
    await new Promise((r) => setTimeout(r, 100));
    const r: Any = await sendEmail(cfg(port, { tls: "none", timeoutMs: 3000 }) as Any, msg(byName.cert) as Any);
    expect(r).toMatchObject({ status: "failed", final: false });
    expect(r.class).not.toBe("tls");
  });
});
