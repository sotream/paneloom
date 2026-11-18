import { describe, expect, it } from "vitest";
import { warnMail } from "../src/lifecycle.js";

const smtp = (over: object) => ({ smtp: { host: "smtp.example.test", port: 587, tls: "starttls" as const, from: "a@example.test", allowedDomains: ["example.test"], timeoutMs: 20_000, ...over } });
const warnings = (jobs: Parameters<typeof warnMail>[0]): string[] => {
  const out: string[] = [];
  warnMail(jobs, { warn: (m: string) => void out.push(m) } as never);
  return out;
};

describe("startup warnings for mail", () => {
  it("SMTP_TLS=none warns once, names the variable and the clear text, and never the password", () => {
    const w = warnings(smtp({ tls: "none", user: "u", password: "CANARY-SMTP" }));
    expect(w).toHaveLength(1);
    expect(w[0]).toMatch(/SMTP_TLS=none.*clear text/);
    expect(w[0]).not.toContain("CANARY-SMTP");
  });

  it("an empty SMTP_ALLOWED_DOMAINS warns that any address may receive mail", () => {
    const w = warnings(smtp({ allowedDomains: [] }));
    expect(w).toHaveLength(1);
    expect(w[0]).toMatch(/SMTP_ALLOWED_DOMAINS is empty/);
  });

  it("starttls or tls with a domain list, and no SMTP at all, are quiet; both weaknesses are two lines", () => {
    expect(warnings(smtp({}))).toEqual([]);
    expect(warnings(smtp({ tls: "tls" }))).toEqual([]);
    expect(warnings({})).toEqual([]);
    expect(warnings(smtp({ tls: "none", allowedDomains: [] }))).toHaveLength(2);
  });
});
