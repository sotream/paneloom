import { createHmac, randomBytes } from "node:crypto";
import { createServer, type Server } from "node:https";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addressAllowed, classify, parseNetworks } from "../src/notify/address.js";
import { checkAddress, checkRecipients, mailFields, parseAllowedDomains } from "../src/notify/email.js";
import { renderJson } from "../src/notify/render-json.js";
import { renderText } from "../src/notify/render-text.js";
import { generateSecret, liveSecrets, signature, verifySignature, webhookHeaders } from "../src/notify/sign.js";
import { sendEmail } from "../src/notify/smtp.js";
import { checkWebhookUrl, parseAllowedHosts } from "../src/notify/url.js";
import { sendWebhook } from "../src/notify/webhook.js";
import { makeCert, type TestCert } from "./certs.js";
import { fakeSmtp } from "./smtp-server.js";

/*
 * Black-box tests of the alert channels, written by the tester from the webhook-channel, email-channel and
 * notification-delivery deltas of openspec/changes/alerts-and-reports and an interface note of the module signatures
 * (no implementation read). Every server is local on 127.0.0.1; names never go to DNS (a stub resolver is passed).
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const ok = <T,>(r: Any): T => {
  expect(r.ok, JSON.stringify(r)).toBe(true);
  return r as T;
};

describe("address classification", () => {
  const DENIED = ["10.1.2.3", "127.0.0.1", "169.254.169.254", "100.100.100.200", "100.64.0.1", "192.168.0.9", "0.0.0.0", "::1", "::ffff:127.0.0.1", "::ffff:a9fe:a9fe", "fd00:ec2::254", "fe80::1", "fc00::1", "64:ff9b::7f00:1", "2002:7f00:1::"];

  it("the deny list scenario: the first fifteen are not allowed, 93.184.216.34 is", () => {
    for (const a of DENIED) expect(addressAllowed(a), a).toBe(false);
    expect(addressAllowed("93.184.216.34")).toBe(true);
  });

  it("each range of the list is not allowed, at its edges", () => {
    for (const a of ["0.1.2.3", "10.255.255.255", "100.127.255.255", "127.255.255.254", "169.254.0.1", "172.31.255.255", "192.0.0.8", "192.0.2.1", "192.88.99.1", "192.168.255.255", "198.19.255.255", "198.51.100.7", "203.0.113.9", "224.0.0.1", "239.255.255.255", "240.0.0.1", "255.255.255.255", "::", "::1.2.3.4", "64:ff9b:1::1", "100::1", "2001::1", "2001:0:ffff::1", "2001:db8::1", "2002::1", "fdff::1", "febf::1", "fec0::1", "ff02::1"])
      expect(addressAllowed(a), a).toBe(false);
    for (const a of ["100.63.255.255", "100.128.0.0", "172.15.255.255", "172.32.0.0", "11.0.0.1", "198.17.255.255", "198.20.0.0", "223.255.255.255", "2001:4860:4860::8888", "2a00:1450::1"]) expect(addressAllowed(a), a).toBe(true);
  });

  it("classify: public, private, loopback, blocked; an IPv4-mapped address is judged as its IPv4; an unparseable value is blocked", () => {
    expect(classify("93.184.216.34")).toBe("public");
    for (const a of ["10.0.0.5", "172.16.0.1", "192.168.1.1", "fc00::1", "fd12::3"]) expect(classify(a), a).toBe("private");
    for (const a of ["127.0.0.1", "127.9.9.9", "::1", "::ffff:127.0.0.1"]) expect(classify(a), a).toBe("loopback");
    expect(classify("::ffff:10.0.0.5")).toBe("private");
    expect(classify("::ffff:93.184.216.34")).toBe("public");
    for (const a of ["169.254.169.254", "fd00:ec2::254", "100.100.100.200", "::ffff:a9fe:a9fe", "fe80::1", "", "nope", "1.2.3", "999.1.1.1", "10.0.0.1/8"]) expect(classify(a), a).toBe("blocked");
  });

  it("an opt-in network allows its private addresses only; the metadata address stays refused under fc00::/7", () => {
    const n = ok<Any>(parseNetworks("10.20.0.0/16")).networks;
    expect(addressAllowed("10.20.1.5", n)).toBe(true);
    expect(addressAllowed("10.30.1.5", n)).toBe(false);
    expect(addressAllowed("169.254.169.254", n)).toBe(false);
    const ula = ok<Any>(parseNetworks("fd12::/16")).networks;
    expect(addressAllowed("fd12::3", ula)).toBe(true);
    // metadata wins over any opt-in: a predicate that allows everything still cannot open it
    expect(addressAllowed("fd00:ec2::254", () => true)).toBe(false);
    expect(addressAllowed("169.254.169.254", () => true)).toBe(false);
    expect(addressAllowed("100.100.100.200", () => true)).toBe(false);
    const lo = ok<Any>(parseNetworks("127.0.0.0/8,::1")).networks;
    expect(addressAllowed("127.0.0.1", lo)).toBe(true);
    expect(addressAllowed("::ffff:127.0.0.1", lo)).toBe(true);
    expect(addressAllowed("::1", lo)).toBe(true);
    expect(addressAllowed("10.0.0.1", lo)).toBe(false);
  });

  it("parseNetworks refuses an entry that holds a metadata address, even inside a private range (fc00::/7, fd00::/8); a narrower range is accepted", () => {
    for (const v of ["fc00::/7", "fd00::/8", "fd00:ec2::/32", "fd00:ec2::254"]) expect(parseNetworks(v).ok, v).toBe(false);
    const ula = ok<Any>(parseNetworks("fd12:3456::/32")).networks;
    expect(addressAllowed("fd12:3456::3", ula)).toBe(true);
    expect(addressAllowed("fd00:ec2::254", ula)).toBe(false);
  });

  it("parseNetworks refuses anything not wholly inside the private or loopback ranges", () => {
    for (const v of ["169.254.0.0/16", "0.0.0.0/0", "169.254.169.254", "100.64.0.0/10", "8.8.8.8", "10.0.0.0/7", "fe80::/10", "::/0", "fc00::/6", "garbage", "10.0.0.0/33"]) expect(parseNetworks(v).ok, v).toBe(false);
    for (const v of ["10.20.0.0/16", "192.168.1.5", "172.16.0.0/12", "127.0.0.1", "::1", "fd00:1::/32,10.0.0.0/8"]) expect(parseNetworks(v).ok, v).toBe(true);
  });
});

describe("webhook URL rules", () => {
  const allowed = ok<Any>(parseAllowedHosts("hooks.example.test,alerts.example.test:8443")).hosts;

  it("parseAllowedHosts: lower-cased, one trailing dot removed, 443 by default; IP literals, wildcards, paths and schemes refused", () => {
    expect(allowed).toEqual([{ host: "hooks.example.test", port: 443 }, { host: "alerts.example.test", port: 8443 }]);
    for (const v of ["127.0.0.1", "[::1]", "*.example.test", "hooks.example.test/in", "https://hooks.example.test"]) expect(parseAllowedHosts(v).ok, v).toBe(false);
  });

  it("the scenario's accepted and refused URLs, each refusal with the reason of its rule", () => {
    for (const u of ["https://hooks.example.test/in/1", "https://HOOKS.example.test./in/1", "https://alerts.example.test:8443/x"]) {
      const r = checkWebhookUrl(u, allowed) as Any;
      expect(r.ok, u).toBe(true);
    }
    expect((checkWebhookUrl("https://HOOKS.example.test./in/1", allowed) as Any).host).toBe("hooks.example.test");
    const refused: [string, string][] = [
      ["http://hooks.example.test/", "scheme"],
      ["https://hooks.example.test:8443/", "port_not_allowed"],
      ["https://alerts.example.test/", "port_not_allowed"],
      ["https://hooks.example.test@evil.test/", "userinfo"],
      ["https://evil.test@hooks.example.test/", "userinfo"],
      ["https://hooks.example.test/?token=1", "query"],
      ["https://hooks.example.test/#x", "query"],
      ["https://x.hooks.example.test/", "host_not_allowed"],
      ["https://hooks.example.test.evil.test/", "host_not_allowed"],
      ["https://evil.test/hooks.example.test", "host_not_allowed"],
      ["https://2130706433/", "host_is_ip"],
      ["https://0177.0.0.1/", "host_is_ip"],
      ["https://[::1]/", "host_is_ip"],
      ["https://[::ffff:7f00:1]/", "host_is_ip"],
      ["https://0x7f.1/", "host_is_ip"],
      ["https://127.1/", "host_is_ip"],
      ["https://[::ffff:127.0.0.1]/", "host_is_ip"],
      ["https://hooks.example.test/" + "a".repeat(2049), "too_long"],
      ["not a url", "invalid"],
    ];
    for (const [u, reason] of refused) expect(checkWebhookUrl(u, allowed), u.slice(0, 60)).toMatchObject({ ok: false, reason });
  });

  it("a URL of exactly 2048 characters passes", () => {
    const base = "https://hooks.example.test/";
    expect((checkWebhookUrl(base + "a".repeat(2048 - base.length), allowed) as Any).ok).toBe(true);
  });
});

describe("signing", () => {
  const hmac = (secret: string, ts: string, id: string, body: string | Buffer) => createHmac("sha256", Buffer.from(secret)).update(`${ts}.${id}.`).update(body).digest("hex");

  it("a secret is whsec_ and 43 base64url characters, each one new", () => {
    const a = generateSecret();
    expect(a).toMatch(/^whsec_[A-Za-z0-9_-]{43}$/);
    expect(generateSecret()).not.toBe(a);
  });

  it("signature is the HMAC-SHA256 of <timestamp>.<delivery id>.<raw body> keyed with the secret text", () => {
    const s = generateSecret();
    const body = '{"a":"é"}';
    expect(signature(s, "1700000000", "d-1", body)).toBe(hmac(s, "1700000000", "d-1", body));
  });

  it("webhookHeaders: the five headers, a v1 signature a receiver can verify, and two signatures newest first", () => {
    const s1 = generateSecret();
    const s2 = generateSecret();
    const body = JSON.stringify({ id: "d-1", items: [] });
    const now = new Date();
    const h = webhookHeaders({ deliveryId: "d-1", secrets: [s1], body, version: "9.9.9", now } as Any) as Record<string, string>;
    const get = (k: string) => Object.entries(h).find(([x]) => x.toLowerCase() === k.toLowerCase())?.[1];
    expect(get("content-type")).toMatch(/^application\/json/);
    expect(get("user-agent")).toBe("Paneloom/9.9.9");
    expect(get("x-paneloom-delivery")).toBe("d-1");
    const ts = get("x-paneloom-timestamp")!;
    expect(ts).toMatch(/^\d+$/);
    expect(Math.abs(Number(ts) - Math.floor(now.getTime() / 1000))).toBeLessThanOrEqual(1);
    expect(get("x-paneloom-signature")).toBe(`v1=${hmac(s1, ts, "d-1", body)}`);
    const two = webhookHeaders({ deliveryId: "d-1", secrets: [s2, s1], body, version: "9.9.9", now } as Any) as Record<string, string>;
    const sig2 = Object.entries(two).find(([x]) => x.toLowerCase() === "x-paneloom-signature")![1];
    const ts2 = Object.entries(two).find(([x]) => x.toLowerCase() === "x-paneloom-timestamp")![1];
    expect(sig2).toBe(`v1=${hmac(s2, ts2, "d-1", body)} v1=${hmac(s1, ts2, "d-1", body)}`);
  });

  it("verifySignature: true for the right body, timestamp and id; false when any changes", () => {
    const s = generateSecret();
    const now = new Date();
    const ts = String(Math.floor(now.getTime() / 1000));
    const body = '{"x":1}';
    const header = `v1=${hmac(s, ts, "d-2", body)}`;
    expect(verifySignature({ secrets: [s], header, timestamp: ts, deliveryId: "d-2", body, now } as Any)).toBe(true);
    expect(verifySignature({ secrets: [s], header, timestamp: ts, deliveryId: "d-2", body: '{"x":2}', now } as Any)).toBe(false);
    expect(verifySignature({ secrets: [s], header, timestamp: String(Number(ts) + 1), deliveryId: "d-2", body, now } as Any)).toBe(false);
    expect(verifySignature({ secrets: [s], header, timestamp: ts, deliveryId: "d-3", body, now } as Any)).toBe(false);
    expect(verifySignature({ secrets: [generateSecret()], header, timestamp: ts, deliveryId: "d-2", body, now } as Any)).toBe(false);
  });

  it("liveSecrets: the previous secret is live for 24 hours after a rotation, then gone", () => {
    const cur = generateSecret();
    const prev = generateSecret();
    const rotated = new Date("2026-11-18T10:00:00Z");
    const until = new Date(rotated.getTime() + 24 * 3600_000);
    expect(liveSecrets(cur, prev, until, new Date(rotated.getTime() + 3600_000))).toEqual([cur, prev]);
    expect(liveSecrets(cur, prev, until, new Date(rotated.getTime() + 25 * 3600_000))).toEqual([cur]);
    expect(liveSecrets(cur, undefined, undefined, rotated)).toEqual([cur]);
  });
});

describe("email checks", () => {
  it("checkAddress: the scenario's two valid addresses, the invalid ones refused", () => {
    expect(checkAddress("a@example.test")).toBe("a@example.test");
    expect(checkAddress("a@xn--e1afmkfd.test")).toBe("a@xn--e1afmkfd.test");
    for (const a of ['"a b"@x.test', "a@x.test\r\nBcc: v@x.test", "Name <a@x.test>", "a@localhost", "a@x.test,b@x.test", "a@x.test;b@x.test", "a b@x.test", "a@пример.test", "(c)a@x.test", "", "@x.test", "a@", "a@-x.test", "a@x_y.test", `${"a".repeat(65)}@x.test`, `a@${"b".repeat(250)}.test`, "a\u0000@x.test"])
      expect(checkAddress(a), JSON.stringify(a)).toBeUndefined();
    expect(checkAddress(`${"a".repeat(64)}@x.test`)).toBeDefined();
  });

  it("checkRecipients: a duplicate in another case at its second occurrence, 11 addresses too many, an invalid one at its index", () => {
    expect(checkRecipients(["A@Example.Test", "a@example.test"])).toMatchObject({ ok: false, problem: { reason: "duplicate" } });
    expect(String((checkRecipients(["A@Example.Test", "a@example.test"]) as Any).problem.path)).toMatch(/1$/);
    expect(checkRecipients(Array.from({ length: 11 }, (_, i) => `u${i}@example.test`))).toMatchObject({ ok: false, problem: { reason: "too_many" } });
    expect(checkRecipients(Array.from({ length: 10 }, (_, i) => `u${i}@example.test`)).ok).toBe(true);
    const bad = checkRecipients(["a@example.test", "Name <b@x.test>"]) as Any;
    expect(bad).toMatchObject({ ok: false, problem: { reason: "invalid" } });
    expect(String(bad.problem.path)).toMatch(/1$/);
  });

  it("the domain allowlist is exact: a sub-domain must be listed", () => {
    const allowed = parseAllowedDomains("example.test") as Any;
    const list = allowed.ok === undefined ? allowed : allowed.domains ?? allowed;
    expect(checkRecipients(["a@example.test"], list).ok).toBe(true);
    expect(checkRecipients(["a@EXAMPLE.test"], list).ok).toBe(true);
    for (const a of ["a@sub.example.test", "a@other.test"]) expect(checkRecipients([a], list), a).toMatchObject({ ok: false, problem: { reason: "recipient_not_allowed" } });
  });

  it("mailFields: one recipient, the Message-ID at the domain of the sender, Auto-Submitted; a control character is unsafe_text", () => {
    const f = mailFields({ from: "alerts@example.test", to: "a@example.test", subject: "[Paneloom] Report: Weekly", text: "Hello", deliveryId: "0f8e2a5c-1111-4222-8333-444455556666" }) as Any;
    expect(f.class).toBeUndefined();
    expect(f.from).toBe("alerts@example.test");
    expect(f.to).toBe("a@example.test");
    expect(f.messageId).toBe("<0f8e2a5c-1111-4222-8333-444455556666@example.test>");
    expect(f.headers["Auto-Submitted"]).toBe("auto-generated");
    expect(JSON.stringify(f.envelope)).toContain("a@example.test");
    expect(JSON.stringify(f.envelope)).toContain("alerts@example.test");
    expect(f.cc ?? f.bcc).toBeUndefined();
    for (const bad of ["x\r\nBcc: victim@x.test", "x\nBcc: v@x.test", "x\u0000", "x\u007f", "x ", "x ", "x‮", "x\u0007"])
      expect(mailFields({ from: "alerts@example.test", to: "a@example.test", subject: bad, text: "t", deliveryId: "d" }), JSON.stringify(bad)).toMatchObject({ class: "unsafe_text" });
  });
});

const notice = (o: Any = {}): Any => ({
  event: "alert.triggered",
  job: { id: "11111111-1111-4111-8111-111111111111", kind: "alert", name: "Revenue drop" },
  dashboard: { id: "22222222-2222-4222-8222-222222222222", title: "Sales" },
  items: [{ title: "Revenue", status: "ok", value: 184260, formatted: "$184,260", bucket: "2026-10-01" }],
  alert: { operator: "lt", threshold: 200000, state: "triggered", previousState: "ok" },
  test: false,
  ...o,
});
const AT = new Date("2026-11-18T09:30:00Z");

describe("rendering", () => {
  it("renderText: the subjects of each event, [Test] for a test send", () => {
    const subject = (o: Any) => (renderText(notice(o), { at: AT }) as Any).subject;
    expect(subject({})).toBe("[Paneloom] Alert triggered: Revenue drop");
    expect(subject({ event: "alert.recovered", alert: { ...notice().alert, state: "ok", previousState: "triggered" } })).toBe("[Paneloom] Alert recovered: Revenue drop");
    expect(subject({ event: "alert.still_triggered" })).toBe("[Paneloom] Alert still triggered: Revenue drop");
    expect(subject({ event: "alert.error" })).toBe("[Paneloom] Alert could not be checked: Revenue drop");
    expect(subject({ event: "report", job: { ...notice().job, kind: "report", name: "Weekly" }, alert: undefined })).toBe("[Paneloom] Report: Weekly");
    expect(subject({ test: true })).toBe("[Test] [Paneloom] Alert triggered: Revenue drop");
  });

  it("renderText body: the title, the item with its value and bucket, no data, unavailable (class), the time in UTC, no filters, the link with PUBLIC_URL", () => {
    const r = renderText(
      notice({ items: [notice().items[0], { title: "Orders", status: "no_data", value: null, formatted: "" }, { title: "Leads", status: "unavailable", value: null, formatted: "", class: "timeout" }] }),
      { at: AT, publicUrl: "https://paneloom.example.test" },
    ) as Any;
    expect(r.ok).toBe(true);
    const t: string = r.text;
    expect(t).toContain("Sales");
    expect(t).toMatch(/Revenue.*\$184,260/);
    expect(t).toContain("(1 Oct 2026)");
    expect(t).not.toContain("2026-10-01");
    expect(t).toMatch(/Orders.*no data/);
    expect(t).toMatch(/Leads.*unavailable \(timeout\)/);
    expect(t).toContain("Time: 18 Nov 2026, 09:30 UTC");
    expect(t).toContain("No dashboard filters applied.");
    expect(t).toContain("https://paneloom.example.test/#/dashboards/22222222-2222-4222-8222-222222222222");
    expect(t).not.toMatch(/<html|src=/i);
  });

  it("renderText with no PUBLIC_URL has no link and still names the dashboard", () => {
    const r = renderText(notice({ event: "report", alert: undefined }), { at: AT }) as Any;
    expect(r.text).toContain("Sales");
    expect(r.text).not.toMatch(/https?:\/\//);
    expect(r.text).not.toContain("#/dashboards/");
  });

  it("renderText refuses a job name or title holding a control character as unsafe_text", () => {
    for (const bad of ["x\r\nBcc: victim@x.test", "x\u0000", "x\u007f", "x ", "x‮", "x\u001b"]) {
      expect(renderText(notice({ job: { ...notice().job, name: bad } }), { at: AT }), JSON.stringify(bad)).toMatchObject({ ok: false, class: "unsafe_text" });
      expect(renderText(notice({ dashboard: { ...notice().dashboard, title: bad } }), { at: AT }), JSON.stringify(bad)).toMatchObject({ ok: false, class: "unsafe_text" });
      expect(renderText(notice({ items: [{ ...notice().items[0], title: bad }] }), { at: AT }), JSON.stringify(bad)).toMatchObject({ ok: false, class: "unsafe_text" });
    }
  });

  it("renderJson: only the listed fields, type from the event, dashboard url with PUBLIC_URL", () => {
    const body = JSON.parse(renderJson(notice(), { id: "d-9", createdAt: AT, publicUrl: "https://paneloom.example.test" }));
    expect(Object.keys(body).sort()).toEqual(["alert", "createdAt", "dashboard", "id", "items", "job", "test", "type"]);
    expect(body).toMatchObject({ id: "d-9", type: "alert.triggered", createdAt: AT.toISOString(), test: false, job: { id: notice().job.id, kind: "alert", name: "Revenue drop" }, dashboard: { id: notice().dashboard.id, title: "Sales", url: "https://paneloom.example.test/#/dashboards/22222222-2222-4222-8222-222222222222" } });
    expect(Object.keys(body.items[0]).sort()).toEqual(expect.arrayContaining(["formatted", "status", "title", "value"]));
    for (const k of Object.keys(body.items[0])) expect(["title", "status", "value", "formatted", "bucket"], k).toContain(k);
    const report = JSON.parse(renderJson(notice({ event: "report", alert: undefined }), { id: "d-10", createdAt: AT }));
    expect(report.type).toBe("report");
    expect("alert" in report).toBe(false);
    expect(report.dashboard.url).toBeUndefined();
  });

  it("the renderers read named fields only: an extra rows field reaches neither output", () => {
    const n = { ...notice(), rows: [{ secret: "CANARY-ROW" }], sql: "select CANARY-SQL" };
    expect(JSON.stringify(renderText(n, { at: AT }))).not.toMatch(/CANARY/);
    expect(renderJson(n, { id: "d", createdAt: AT })).not.toMatch(/CANARY|rows|sql/);
    const item = { ...notice().items[0], column: "CANARY-COL" };
    expect(renderJson(notice({ items: [item] }), { id: "d", createdAt: AT })).not.toContain("CANARY");
  });
});

describe("sendWebhook against a local HTTPS receiver", () => {
  const HOST = "hooks.example.test";
  let cert: TestCert;
  let other: TestCert;
  let server: Server;
  let port = 0;
  let reply: (req: Any, res: Any) => void = (_q, s) => s.writeHead(204).end();
  const seen: { method: string; host: string; url: string; body: string; headers: Any }[] = [];
  let connections = 0;
  beforeAll(async () => {
    cert = makeCert(HOST, `DNS:${HOST}`);
    other = makeCert("other.example.test", "DNS:other.example.test");
    server = createServer({ key: cert.key, cert: cert.cert }, (req, res) => {
      let b = "";
      req.on("data", (d) => (b += d));
      req.on("end", () => {
        seen.push({ method: req.method!, host: String(req.headers.host), url: req.url!, body: b, headers: req.headers });
        reply(req, res);
      });
    });
    server.on("secureConnection", () => connections++);
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    port = (server.address() as AddressInfo).port;
  });
  afterAll(() => server?.close());

  const lo = () => (parseNetworks("127.0.0.0/8") as Any).networks;
  const base = (o: Any = {}) => {
    let calls = 0;
    const answers: string[] = o.answers ?? ["127.0.0.1"];
    const opts = {
      url: `https://${HOST}:${port}/in/1`,
      allowedHosts: [{ host: HOST, port }],
      networks: lo(),
      headers: { "content-type": "application/json", "x-paneloom-delivery": "d-1" },
      body: '{"id":"d-1"}',
      timeoutMs: 3000,
      ca: cert.cert,
      resolve: async () => {
        calls++;
        return answers.map((address) => ({ address }));
      },
      ...o.opts,
    };
    return { opts, calls: () => calls };
  };
  const fresh = () => {
    seen.length = 0;
    connections = 0;
  };

  it("a 204 is sent, class 2xx; one POST with the body, the Host of the allowlisted name, resolved once", async () => {
    fresh();
    reply = (_q, s) => s.writeHead(204).end();
    const b = base();
    const r = await sendWebhook(b.opts as Any);
    expect(r).toMatchObject({ status: "sent", class: "2xx" });
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({ method: "POST", host: `${HOST}:${port}`, url: "/in/1", body: '{"id":"d-1"}' });
    expect(seen[0]!.headers["x-paneloom-delivery"]).toBe("d-1");
    expect(b.calls()).toBe(1);
  });

  it("every denied answer is blocked with address_blocked and no connection; so is an empty answer and one bad address among good ones", async () => {
    for (const a of ["10.1.2.3", "169.254.169.254", "100.100.100.200", "100.64.0.1", "192.168.0.9", "0.0.0.0", "::1", "::ffff:a9fe:a9fe", "fd00:ec2::254", "fe80::1", "fc00::1", "64:ff9b::7f00:1", "2002:7f00:1::"]) {
      fresh();
      const r = await sendWebhook(base({ answers: [a], opts: { networks: undefined } }).opts as Any);
      expect(r, a).toMatchObject({ status: "blocked", class: "blocked", reason: "address_blocked", final: true });
      expect(connections, a).toBe(0);
    }
    fresh();
    expect(await sendWebhook(base({ answers: [], opts: { networks: undefined } }).opts as Any)).toMatchObject({ status: "blocked", reason: "address_blocked" });
    fresh();
    expect(await sendWebhook(base({ answers: ["127.0.0.1", "10.0.0.5"] }).opts as Any)).toMatchObject({ status: "blocked", reason: "address_blocked" });
    expect(connections).toBe(0);
  });

  it("loopback without the opt-in is blocked; the metadata address is blocked whatever the opt-in allows", async () => {
    fresh();
    expect(await sendWebhook(base({ opts: { networks: undefined } }).opts as Any)).toMatchObject({ status: "blocked", reason: "address_blocked" });
    fresh();
    // an opt-in that allows every address still cannot open the metadata address
    expect(await sendWebhook(base({ answers: ["fd00:ec2::254"], opts: { networks: () => true } }).opts as Any)).toMatchObject({ status: "blocked", reason: "address_blocked" });
    expect(connections).toBe(0);
  });

  it("a host no longer in the list is blocked with host_not_allowed and final, before any resolution", async () => {
    fresh();
    const b = base({ opts: { allowedHosts: [{ host: "alerts.example.test", port }] } });
    expect(await sendWebhook(b.opts as Any)).toMatchObject({ status: "blocked", reason: "host_not_allowed", final: true });
    expect(b.calls()).toBe(0);
    expect(connections).toBe(0);
  });

  it("a 302 to the metadata address ends failed with class redirect after one request and one connection", async () => {
    fresh();
    reply = (_q, s) => s.writeHead(302, { location: "http://169.254.169.254/latest/meta-data/" }).end();
    expect(await sendWebhook(base().opts as Any)).toMatchObject({ status: "failed", class: "redirect", final: true });
    expect(seen).toHaveLength(1);
    expect(connections).toBe(1);
  });

  it("410 is a final 4xx; 408, 429 and 503 are retried; the body and headers of the answer are not in the result", async () => {
    for (const [code, cls, final] of [[410, "4xx", true], [400, "4xx", true], [408, "4xx", false], [429, "4xx", false], [503, "5xx", false], [500, "5xx", false]] as const) {
      fresh();
      reply = (_q, s) => s.writeHead(code, { "x-canary": "CANARY-HEADER" }).end("CANARY-RESPONSE");
      const r = await sendWebhook(base().opts as Any);
      expect(r, String(code)).toMatchObject({ status: "failed", class: cls, final });
      expect(JSON.stringify(r)).not.toMatch(/CANARY/);
    }
  });

  it("a slow receiver times out at about timeoutMs; a 10 MiB 200 is sent", async () => {
    fresh();
    reply = (_q, s) => {
      s.writeHead(200);
      const t = setInterval(() => s.write("x"), 1000);
      s.on("close", () => clearInterval(t));
    };
    const t0 = Date.now();
    expect(await sendWebhook(base({ opts: { timeoutMs: 2000 } }).opts as Any)).toMatchObject({ class: "timeout", final: false });
    expect(Date.now() - t0).toBeGreaterThanOrEqual(1800);
    expect(Date.now() - t0).toBeLessThan(4500);
    fresh();
    reply = (_q, s) => {
      s.writeHead(200);
      const chunk = Buffer.alloc(64 * 1024, 120);
      let n = 0;
      const pump = () => {
        while (n < 160) {
          n++;
          if (!s.write(chunk)) return s.once("drain", pump);
        }
        s.end();
      };
      s.on("error", () => {});
      pump();
    };
    expect(await sendWebhook(base().opts as Any)).toMatchObject({ status: "sent", class: "2xx" });
  });

  it("a certificate for another name is a final tls failure, and so is an untrusted one", async () => {
    fresh();
    reply = (_q, s) => s.writeHead(204).end();
    const wrong = createServer({ key: other.key, cert: other.cert }, (_q, s) => s.writeHead(204).end());
    await new Promise<void>((r) => wrong.listen(0, "127.0.0.1", r));
    const p2 = (wrong.address() as AddressInfo).port;
    try {
      expect(await sendWebhook(base({ opts: { url: `https://${HOST}:${p2}/in`, allowedHosts: [{ host: HOST, port: p2 }], ca: other.cert } }).opts as Any)).toMatchObject({ status: "failed", class: "tls", final: true });
    } finally {
      wrong.close();
    }
    expect(await sendWebhook(base({ opts: { ca: undefined } }).opts as Any)).toMatchObject({ status: "failed", class: "tls", final: true });
  });

  it("DNS rebinding: resolved once per attempt and the connection goes to that answer", async () => {
    fresh();
    reply = (_q, s) => s.writeHead(204).end();
    let calls = 0;
    const b = base({ opts: { resolve: async () => (calls++ === 0 ? [{ address: "10.0.0.5" }] : [{ address: "127.0.0.1" }]) } });
    expect(await sendWebhook(b.opts as Any)).toMatchObject({ status: "blocked", reason: "address_blocked" });
    expect(calls).toBe(1);
    expect(seen).toHaveLength(0);
  });

  it("a receiver that holds the secret verifies the signed request end to end", async () => {
    fresh();
    reply = (_q, s) => s.writeHead(200).end();
    const secret = generateSecret();
    const body = renderJson(notice(), { id: "d-77", createdAt: AT });
    const headers = webhookHeaders({ deliveryId: "d-77", secrets: [secret], body, version: "1.0.0", now: new Date() } as Any);
    expect(await sendWebhook(base({ opts: { headers, body } }).opts as Any)).toMatchObject({ status: "sent" });
    const got = seen[0]!;
    const ts = got.headers["x-paneloom-timestamp"];
    expect(got.body).toBe(body);
    expect(got.headers["x-paneloom-signature"]).toBe(`v1=${createHmac("sha256", Buffer.from(secret)).update(`${ts}.d-77.${body}`).digest("hex")}`);
  });
});

describe("sendEmail against a local SMTP responder", () => {
  let cert: TestCert;
  const password = randomBytes(9).toString("base64url");
  beforeAll(() => {
    cert = makeCert("127.0.0.1", "IP:127.0.0.1");
  });
  const cfg = (port: number, o: Any = {}) => ({ host: "127.0.0.1", port, tls: "starttls", from: "alerts@example.test", allowedDomains: [], timeoutMs: 5000, ...o });
  const msg = (o: Any = {}) => ({ to: "a@example.test", subject: "[Paneloom] Report: Weekly", text: "Hello", deliveryId: "0f8e2a5c-1111-4222-8333-444455556666", ca: cert.cert, ...o });

  it("starttls: upgraded before AUTH and MAIL, one plain-text message to one recipient with the Message-ID and Auto-Submitted", async () => {
    const srv = await fakeSmtp({ mode: "starttls", cert, auth: { methods: ["PLAIN"], user: "u", pass: password } });
    try {
      expect(await sendEmail(cfg(srv.port, { user: "u", password }) as Any, msg() as Any)).toMatchObject({ status: "sent", class: "sent" });
      const firstSecure = srv.commands.findIndex((c) => c.secure);
      expect(srv.commands.slice(0, firstSecure).map((c) => c.line.split(" ")[0]!.toUpperCase())).not.toContain("AUTH");
      for (const c of srv.commands) if (/^(AUTH|MAIL|RCPT|DATA)/i.test(c.line)) expect(c.secure, c.line).toBe(true);
      expect(srv.commands.filter((c) => /^RCPT/i.test(c.line)).map((c) => c.line)).toEqual(["RCPT TO:<a@example.test>"]);
      expect(srv.messages).toHaveLength(1);
      const m = srv.messages[0]!;
      expect(m).toMatch(/^Content-Type: text\/plain; charset=utf-8/im);
      expect(m).toMatch(/^Message-ID: <0f8e2a5c-1111-4222-8333-444455556666@example\.test>/im);
      expect(m).toMatch(/^Auto-Submitted: auto-generated/im);
      expect(m).toMatch(/^To: a@example\.test/im);
      expect(m).not.toMatch(/^(Cc|Bcc):/im);
      expect(m).not.toMatch(/<html|src=|multipart/i);
    } finally {
      srv.close();
    }
  });

  it("starttls with a server that offers none: final tls, nothing and no credential sent", async () => {
    const srv = await fakeSmtp({ mode: "none", auth: { methods: ["PLAIN"], user: "u", pass: password } });
    try {
      expect(await sendEmail(cfg(srv.port, { user: "u", password }) as Any, msg() as Any)).toMatchObject({ status: "failed", class: "tls", final: true });
      expect(srv.commands.map((c) => c.line.toUpperCase()).filter((l) => /^(AUTH|MAIL|RCPT|DATA)/.test(l))).toEqual([]);
      expect(srv.messages).toEqual([]);
    } finally {
      srv.close();
    }
  });

  it("an untrusted certificate is a final tls failure", async () => {
    const srv = await fakeSmtp({ mode: "tls", cert });
    try {
      expect(await sendEmail(cfg(srv.port, { tls: "tls" }) as Any, msg({ ca: undefined }) as Any)).toMatchObject({ status: "failed", class: "tls", final: true });
      expect(srv.messages).toEqual([]);
    } finally {
      srv.close();
    }
  });

  it("a refused recipient (550) is a final 5xx; a 450 is a 4xx that is retried", async () => {
    for (const [code, cls, final] of [[550, "5xx", true], [450, "4xx", false]] as const) {
      const srv = await fakeSmtp({ mode: "tls", cert, rcpt: () => code });
      try {
        expect(await sendEmail(cfg(srv.port, { tls: "tls" }) as Any, msg() as Any), String(code)).toMatchObject({ status: "failed", class: cls, final });
      } finally {
        srv.close();
      }
    }
  });

  it("a recipient outside the domain allowlist is a final blocked delivery with no connection", async () => {
    const srv = await fakeSmtp({ mode: "tls", cert });
    try {
      expect(await sendEmail(cfg(srv.port, { tls: "tls", allowedDomains: ["example.test"] }) as Any, msg({ to: "a@other.test" }) as Any)).toMatchObject({ class: "blocked", final: true });
      expect(srv.commands).toEqual([]);
    } finally {
      srv.close();
    }
  });

  it("a subject with CR LF is unsafe_text: nothing sent and no Bcc anywhere", async () => {
    const srv = await fakeSmtp({ mode: "tls", cert });
    try {
      expect(await sendEmail(cfg(srv.port, { tls: "tls" }) as Any, msg({ subject: "x\r\nBcc: victim@x.test" }) as Any)).toMatchObject({ class: "unsafe_text", final: true });
      expect(srv.messages).toEqual([]);
      expect(srv.commands.filter((c) => /victim/i.test(c.line))).toEqual([]);
    } finally {
      srv.close();
    }
  });

  it("a server that never greets times out within the limit", async () => {
    const srv = await fakeSmtp({ mode: "none", silent: true });
    try {
      const t0 = Date.now();
      expect(await sendEmail(cfg(srv.port, { tls: "none", timeoutMs: 1500 }) as Any, msg() as Any)).toMatchObject({ class: "timeout", final: false });
      expect(Date.now() - t0).toBeLessThan(4000);
    } finally {
      srv.close();
    }
  });
});
