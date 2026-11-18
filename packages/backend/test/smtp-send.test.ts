import { afterEach, describe, expect, it } from "vitest";
import type { Notice } from "../src/notify/notice.js";
import { renderText } from "../src/notify/render-text.js";
import { sendEmail, type SmtpConfig } from "../src/notify/smtp.js";
import { makeCert } from "./certs.js";
import { fakeSmtp, type FakeSmtp, type FakeSmtpOptions } from "./smtp-server.js";

const cert = makeCert("localhost", "DNS:localhost,IP:127.0.0.1");
const other = makeCert("localhost", "DNS:localhost,IP:127.0.0.1");
// built at run time so no secret-like literal is in the source
const PASS = `CANARY-SMTP-${Math.random().toString(36).slice(2)}`;
const SUBJECT = "[Paneloom] Alert triggered: CPU";
const BODY = "Dashboard: Ops\r\nOpen the dashboard: https://paneloom.example.test/#/dashboards/d1\r\n";

const servers: FakeSmtp[] = [];
afterEach(() => servers.splice(0).forEach((s) => s.close()));
const start = async (o: FakeSmtpOptions): Promise<FakeSmtp> => {
  const s = await fakeSmtp(o);
  servers.push(s);
  return s;
};
// 127.0.0.1, not localhost: no resolver and no ::1-first attempt; the generous deadline is for loaded machines, only the timeout test uses a short one.
const cfg = (s: FakeSmtp, tls: SmtpConfig["tls"], extra: Partial<SmtpConfig> = {}): SmtpConfig => ({
  host: "127.0.0.1", port: s.port, tls, from: "alerts@example.test", allowedDomains: [], timeoutMs: 15_000, ...extra,
});
const mail = (to = "bob@example.test", extra: { subject?: string; text?: string } = {}) => ({ to, subject: SUBJECT, text: BODY, deliveryId: "del-1", ca: cert.cert, ...extra });
const auth = { methods: ["PLAIN" as const], user: "mailer", pass: PASS };

describe("transport and TLS", () => {
  it("STARTTLS: upgrades before anything else and delivers one plain-text message", async () => {
    const s = await start({ mode: "starttls", cert });
    expect(await sendEmail(cfg(s, "starttls"), mail())).toEqual({ status: "sent", class: "sent", final: false });
    const verbs = s.commands.map((c) => c.line.split(" ")[0]);
    expect(verbs.indexOf("STARTTLS")).toBeGreaterThan(-1);
    expect(s.commands.filter((c) => /^(MAIL|RCPT|DATA)/.test(c.line)).every((c) => c.secure)).toBe(true);
    expect(s.messages).toHaveLength(1);
  });

  it("implicit TLS delivers", async () => {
    const s = await start({ mode: "tls", cert });
    expect(await sendEmail(cfg(s, "tls"), mail())).toMatchObject({ status: "sent" });
    expect(s.messages).toHaveLength(1);
  });

  it("none: delivers in clear", async () => {
    const s = await start({ mode: "none" });
    expect(await sendEmail(cfg(s, "none"), mail())).toMatchObject({ status: "sent" });
  });

  it("starttls with a server that offers none: class tls, final, no AUTH and no mail in clear", async () => {
    const s = await start({ mode: "none", auth });
    const r = await sendEmail(cfg(s, "starttls", { user: "mailer", password: PASS }), mail());
    expect(r).toEqual({ status: "failed", class: "tls", final: true });
    expect(s.commands.some((c) => /^(AUTH|MAIL|RCPT|DATA)/.test(c.line))).toBe(false);
    expect(JSON.stringify(s.commands)).not.toContain(PASS);
  });

  it.each(["starttls", "tls"] as const)("%s: an untrusted certificate is a tls failure, final, and nothing is sent", async (mode) => {
    const s = await start({ mode, cert: other });
    const r = await sendEmail(cfg(s, mode), mail());
    expect(r).toEqual({ status: "failed", class: "tls", final: true });
    expect(s.messages).toHaveLength(0);
    expect(s.commands.some((c) => /^(MAIL|RCPT|DATA)/.test(c.line))).toBe(false);
  });

  it("a certificate for another name is a tls failure", async () => {
    const wrong = makeCert("elsewhere.test", "DNS:elsewhere.test");
    const s = await start({ mode: "tls", cert: wrong });
    expect(await sendEmail(cfg(s, "tls"), { ...mail(), ca: wrong.cert })).toMatchObject({ class: "tls", final: true });
  });
});

describe("AUTH", () => {
  it.each([["PLAIN"], ["LOGIN"]] as const)("%s succeeds over STARTTLS and the password never travels in clear", async (method) => {
    const s = await start({ mode: "starttls", cert, auth: { ...auth, methods: [method] } });
    expect(await sendEmail(cfg(s, "starttls", { user: "mailer", password: PASS }), mail())).toMatchObject({ status: "sent" });
    expect(s.commands.filter((c) => c.line === "AUTH").every((c) => c.secure)).toBe(true);
    expect(s.commands.some((c) => c.line === "AUTH")).toBe(true);
  });

  it("bad credentials are permanent (class auth) and the result holds no server text or credential", async () => {
    const s = await start({ mode: "tls", cert, auth });
    const r = await sendEmail(cfg(s, "tls", { user: "mailer", password: "wrong" }), mail());
    expect(r).toEqual({ status: "failed", class: "auth", final: true });
    expect(s.messages).toHaveLength(0);
  });
});

describe("replies and time", () => {
  it("a refused recipient: 550 is permanent, 450 is transient, server text is not echoed", async () => {
    const s = await start({ mode: "tls", cert, rcpt: (a) => (a.startsWith("gone") ? 550 : a.startsWith("later") ? 450 : 250) });
    const perm = await sendEmail(cfg(s, "tls"), mail("gone@example.test"));
    const temp = await sendEmail(cfg(s, "tls"), mail("later@example.test"));
    expect(perm).toEqual({ status: "failed", class: "5xx", final: true });
    expect(temp).toEqual({ status: "failed", class: "4xx", final: false });
    expect(JSON.stringify([perm, temp])).not.toContain("CANARY");
  });

  it("a server that never answers is a transient timeout", async () => {
    const s = await start({ mode: "none", silent: true });
    const t0 = Date.now();
    const r = await sendEmail(cfg(s, "none", { timeoutMs: 400 }), mail());
    expect(r).toEqual({ status: "failed", class: "timeout", final: false });
    expect(Date.now() - t0).toBeLessThan(2500);
  });

  it("a closed port is a transient network failure", async () => {
    const s = await start({ mode: "none" });
    const c = cfg(s, "none");
    s.close();
    expect(await sendEmail(c, mail())).toEqual({ status: "failed", class: "network", final: false });
  });
});

describe("the message", () => {
  it("is one plain-text message: headers present, no HTML, no http://, nothing else addressed", async () => {
    const s = await start({ mode: "tls", cert });
    await sendEmail(cfg(s, "tls"), mail("Bob@Example.Test", { text: "Dashboard: Ops\r\nOpen the dashboard: https://paneloom.example.test/#/dashboards/d1\r\n" }));
    const raw = s.messages[0]!;
    const head = raw.slice(0, raw.indexOf("\r\n\r\n"));
    expect(head).toMatch(/^From: alerts@example\.test$/m);
    expect(head).toMatch(/^To: bob@example\.test$/m);
    expect(head).toMatch(/^Auto-Submitted: auto-generated$/m);
    expect(head).toMatch(/^Message-ID: <del-1@example\.test>$/m);
    expect(head).toMatch(/^Content-Type: text\/plain; charset=utf-8$/m);
    expect(head).not.toMatch(/^(Cc|Bcc):/im);
    expect(raw.match(/Content-Type:/gi)).toHaveLength(1);
    expect(raw).not.toMatch(/<html|src=|http:\/\//i);
    const rcpts = s.commands.filter((c) => c.line.startsWith("RCPT"));
    expect(rcpts).toHaveLength(1);
    expect(rcpts[0]!.line).toBe("RCPT TO:<bob@example.test>");
    expect(s.commands.find((c) => c.line.startsWith("MAIL"))!.line).toMatch(/^MAIL FROM:<alerts@example\.test>/);
  });

  it("header injection through the subject or the recipient sends nothing", async () => {
    const s = await start({ mode: "tls", cert });
    const c = cfg(s, "tls");
    expect(await sendEmail(c, mail("bob@example.test", { subject: "[Paneloom] Alert triggered: x\r\nBcc: victim@x.test" }))).toEqual({ status: "failed", class: "unsafe_text", final: true });
    expect(await sendEmail(c, mail("bob@example.test\r\nBcc: victim@x.test"))).toMatchObject({ class: "unsafe_text" });
    expect(await sendEmail(cfg(s, "tls", { from: "a@x.test\r\nBcc: v@x.test" }), mail())).toMatchObject({ class: "unsafe_text" });
    expect(s.commands.some((c) => c.line.startsWith("MAIL"))).toBe(false);
    expect(s.messages).toHaveLength(0);
  });

  it("a recipient outside the domain list is blocked, final, and not sent", async () => {
    const s = await start({ mode: "tls", cert });
    const c = cfg(s, "tls", { allowedDomains: ["example.test"] });
    expect(await sendEmail(c, mail("a@sub.example.test"))).toEqual({ status: "blocked", class: "blocked", final: true });
    expect(await sendEmail(c, mail("a@example.test"))).toMatchObject({ status: "sent" });
  });

  it("the password never appears in a result or in the message", async () => {
    const s = await start({ mode: "tls", cert, auth });
    const r = await sendEmail(cfg(s, "tls", { user: "mailer", password: PASS }), mail());
    expect(JSON.stringify(r)).not.toContain(PASS);
    expect(s.messages.join("")).not.toContain(PASS);
  });

  it("a rendered notice goes out whole: the link is there, a canary field of the notice is not", async () => {
    const s = await start({ mode: "tls", cert });
    const n = {
      event: "alert.triggered", job: { id: "j1", kind: "alert", name: "Drop" }, dashboard: { id: "d1", title: "Sales" },
      items: [{ title: "Revenue", status: "ok", value: 1, formatted: "1", row: "CANARY-ROW", column: "CANARY-HIDDEN" }], test: false, rows: ["CANARY-ROW"],
    } as unknown as Notice;
    const r = renderText(n, { at: new Date("2026-11-17T10:00:00Z"), publicUrl: "https://p.example.test" });
    if (!r.ok) throw new Error("unsafe");
    await sendEmail(cfg(s, "tls"), { ...mail(), subject: r.subject, text: r.text });
    const raw = s.messages[0]!;
    expect(raw).not.toContain("CANARY");
    expect(raw).toContain("#/dashboards/d1");
    expect(raw).toMatch(/^Subject: \[Paneloom\] Alert triggered: Drop$/m);
  });
});
