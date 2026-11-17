import { describe, expect, it } from "vitest";
import { checkAddress, checkRecipients, hasControlChars, mailFields, parseAllowedDomains } from "../src/notify/email.js";

describe("recipient addresses", () => {
  it.each(["a@example.test", "a@xn--e1afmkfd.test", "first.last+tag@sub.example.test", "o'brien@example.test", "A@Example.Test"])("%s is valid", (a) => {
    expect(checkAddress(a)).toBe(a.toLowerCase());
  });

  it.each([
    '"a b"@x.test', "a@x.test\r\nBcc: v@x.test", "a@x.test\n", "Name <a@x.test>", "a@localhost", "a@x.test,b@x.test", "a@x.test;b@x.test", "a b@x.test", "a@x.te st",
    ".a@x.test", "a.@x.test", "a..b@x.test", "@x.test", "a@", "a@@x.test", "(c)a@x.test", "a@x.test (c)", "a@[127.0.0.1]", "a@1.2.3.4", "a@-x.test", "a@x-.test",
    "a@пример.test", "é@x.test", "a\u0000@x.test", `${"a".repeat(65)}@x.test`, `a@${"b".repeat(64)}.test`, `a@${"b".repeat(60)}.${"c".repeat(60)}.${"d".repeat(60)}.${"e".repeat(60)}.${"f".repeat(60)}.test`, "a@x.test>", "<a@x.test>",
  ])("%j is refused", (a) => {
    expect(checkAddress(a)).toBeUndefined();
  });

  it("the longest address is 254 characters", () => {
    const dom = [`${"b".repeat(63)}`, `${"c".repeat(63)}`, `${"d".repeat(56)}`, "test"].join(".");
    const a = `${"a".repeat(64)}@${dom}`;
    expect(a.length).toBe(254);
    expect(checkAddress(a)).toBe(a);
    expect(checkAddress(a + "x")).toBeUndefined();
  });

  it("a list: duplicates in lower case, at most 10, the first problem at its pointer", () => {
    expect(checkRecipients(["a@example.test", "b@example.test"])).toEqual({ ok: true, addresses: ["a@example.test", "b@example.test"] });
    expect(checkRecipients(["A@Example.Test", "a@example.test"])).toEqual({ ok: false, problem: { path: "/recipients/1", reason: "duplicate" } });
    expect(checkRecipients(["a@example.test", "Name <a@x.test>"])).toEqual({ ok: false, problem: { path: "/recipients/1", reason: "invalid" } });
    const eleven = Array.from({ length: 11 }, (_, i) => `u${i}@example.test`);
    expect(checkRecipients(eleven)).toEqual({ ok: false, problem: { path: "/recipients", reason: "too_many" } });
    expect(checkRecipients(eleven.slice(0, 10)).ok).toBe(true);
    expect(checkRecipients([42 as never])).toMatchObject({ ok: false });
  });

  it("SMTP_ALLOWED_DOMAINS matches the exact domain only", () => {
    const d = parseAllowedDomains("Example.Test, other.test");
    expect(d).toEqual({ ok: true, domains: ["example.test", "other.test"] });
    if (!d.ok) return;
    expect(checkRecipients(["a@example.test"], d.domains).ok).toBe(true);
    expect(checkRecipients(["a@sub.example.test"], d.domains)).toEqual({ ok: false, problem: { path: "/recipients/0", reason: "recipient_not_allowed" } });
    expect(checkRecipients(["a@example.test.evil.test"], d.domains).ok).toBe(false);
    expect(parseAllowedDomains("localhost").ok).toBe(false);
    expect(parseAllowedDomains("*.example.test").ok).toBe(false);
    expect(parseAllowedDomains("").ok && checkRecipients(["a@any.test"], []).ok).toBe(true);
  });
});

describe("the message fields", () => {
  const ok = { from: "alerts@example.test", to: "A@Example.Test", subject: "[Paneloom] Report: x", text: "hi\r\n", deliveryId: "11111111-1111-4111-8111-111111111111" };

  it("one recipient, Auto-Submitted, a Message-ID of the delivery id at the From domain, no Cc or Bcc", () => {
    const m = mailFields(ok);
    expect(m).toEqual({
      from: "alerts@example.test", to: "a@example.test", subject: ok.subject, text: ok.text,
      messageId: "<11111111-1111-4111-8111-111111111111@example.test>",
      headers: { "Auto-Submitted": "auto-generated" }, envelope: { from: "alerts@example.test", to: ["a@example.test"] },
    });
    expect(JSON.stringify(m)).not.toMatch(/bcc|"cc"/i);
  });

  it("header injection through a subject, a recipient or an id is refused", () => {
    for (const bad of [{ subject: "x\r\nBcc: victim@x.test" }, { to: "a@x.test\r\nBcc: v@x.test" }, { deliveryId: "id\r\nBcc: v@x.test" }, { from: "Paneloom <a@x.test>" }]) {
      expect(mailFields({ ...ok, ...bad })).toEqual({ class: "unsafe_text" });
    }
  });

  it("detects the control characters of the spec", () => {
    for (const c of ["\r", "\n", "\u0000", "\u0007", "\u007f", " ", " ", "‎", "‪", "⁩"]) expect(hasControlChars(`a${c}b`)).toBe(true);
    expect(hasControlChars("Revenue (EUR) - total")).toBe(false);
  });
});
