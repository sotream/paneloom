import { describe, expect, it } from "vitest";
import { DATABASE_URL, freePort, get, spawnCli, waitFor, type Proc } from "./helpers.js";

/*
 * Black-box tests of the configuration of the alert channels, written by the tester from the email-channel and
 * webhook-channel deltas of openspec/changes/alerts-and-reports and docs/configuration.md only. `serve` is started
 * as a process; nothing is sent anywhere. The routes that use the channels (jobs and webhooks) are not on main yet.
 */

const level = (l: Record<string, unknown>) => (typeof l.level === "number" ? l.level : { warn: 40, error: 50, fatal: 60 }[String(l.level)] ?? 30);
const logLines = (p: Proc) =>
  p
    .stdout()
    .split("\n")
    .filter(Boolean)
    .flatMap((l) => {
      try {
        return [JSON.parse(l) as Record<string, unknown>];
      } catch {
        return [];
      }
    });

/** Exits 1 with "paneloom: invalid configuration" and a line naming `name`. */
async function refused(env: Record<string, string>, name: string) {
  const p = spawnCli(["serve"], { DATABASE_URL, PORT: String(await freePort()), ...env });
  const timer = setTimeout(() => p.child.kill(), 20_000);
  const code = await p.exit;
  clearTimeout(timer);
  const err = p.stderr();
  expect(code, `${JSON.stringify(env)} should exit 1; stderr: ${err.slice(0, 300)}`).toBe(1);
  expect(err).toContain("paneloom: invalid configuration");
  expect(err.split("\n").some((l) => l.includes(name)), `${JSON.stringify(env)}: no line names ${name}: ${err.slice(0, 400)}`).toBe(true);
}

/** Starts, answers /livez, and returns the warnings it logged. */
async function starts(env: Record<string, string>) {
  const port = await freePort();
  const p = spawnCli(["serve"], { DATABASE_URL, PORT: String(port), AUTO_MIGRATE: "true", ...env });
  let exited = false;
  void p.exit.then(() => (exited = true));
  try {
    await waitFor(async () => exited || (await get(port, "/livez")).status === 200, 30_000).catch(() => {
      throw new Error(`${JSON.stringify(env)} did not start; stderr: ${p.stderr().slice(0, 400)}`);
    });
    if (exited) throw new Error(`${JSON.stringify(env)} exited; stderr: ${p.stderr().slice(0, 400)}`);
    await new Promise((r) => setTimeout(r, 300));
    return logLines(p)
      .filter((l) => level(l) === 40)
      .map((l) => JSON.stringify(l));
  } finally {
    if (!exited && p.child.pid) process.kill(p.child.pid, "SIGTERM");
    await p.exit;
  }
}

const SMTP = { SMTP_HOST: "smtp.example.test", SMTP_FROM: "alerts@example.test" };

describe.skipIf(!DATABASE_URL)("alert channel configuration at start", () => {
  describe("SMTP", () => {
    it("SMTP_HOST with SMTP_FROM starts, with one warning that any address may receive mail; SMTP_ALLOWED_DOMAINS takes it away", async () => {
      const open = (await starts(SMTP)).filter((w) => /SMTP_ALLOWED_DOMAINS|any address|recipient/i.test(w));
      expect(open, "the allowlist warning").toHaveLength(1);
      const listed = (await starts({ ...SMTP, SMTP_ALLOWED_DOMAINS: "example.test" })).filter((w) => /SMTP_ALLOWED_DOMAINS|any address|recipient/i.test(w));
      expect(listed).toEqual([]);
    }, 90_000);

    it("SMTP_TLS=none starts with one warning about it; starttls and tls start", async () => {
      const none = await starts({ ...SMTP, SMTP_ALLOWED_DOMAINS: "example.test", SMTP_TLS: "none" });
      expect(none.filter((w) => /SMTP_TLS|clear|TLS/i.test(w)), JSON.stringify(none)).toHaveLength(1);
      for (const v of ["starttls", "tls"]) {
        const w = await starts({ ...SMTP, SMTP_ALLOWED_DOMAINS: "example.test", SMTP_TLS: v, SMTP_PORT: v === "tls" ? "465" : "587" });
        expect(w.filter((x) => /SMTP_TLS/.test(x)), v).toEqual([]);
      }
    }, 120_000);

    it("a user with a password, and a password file, start", async () => {
      const { mkdtempSync, writeFileSync } = await import("node:fs");
      const { join } = await import("node:path");
      const { tmpdir } = await import("node:os");
      const f = join(mkdtempSync(join(tmpdir(), "pt-smtp-")), "pw");
      writeFileSync(f, "pw\n");
      await starts({ ...SMTP, SMTP_ALLOWED_DOMAINS: "example.test", SMTP_USER: "u", SMTP_PASSWORD: "pw" });
      await starts({ ...SMTP, SMTP_ALLOWED_DOMAINS: "example.test", SMTP_USER: "u", SMTP_PASSWORD_FILE: f });
    }, 90_000);

    it("each invalid setting exits 1 naming its variable", async () => {
      await refused({ ...SMTP, SMTP_FROM: "Paneloom <a@x.test>" }, "SMTP_FROM");
      await refused({ SMTP_HOST: "smtp.example.test" }, "SMTP_FROM");
      await refused({ ...SMTP, SMTP_USER: "u" }, "SMTP_PASSWORD");
      await refused({ ...SMTP, SMTP_PASSWORD: "pw" }, "SMTP_USER");
      await refused({ ...SMTP, SMTP_USER: "u", SMTP_PASSWORD: "pw", SMTP_PASSWORD_FILE: "/nonexistent/pt" }, "SMTP_PASSWORD");
      for (const v of ["0", "65536", "x", "58.7"]) await refused({ ...SMTP, SMTP_PORT: v }, "SMTP_PORT");
      for (const v of ["0", "121", "x"]) await refused({ ...SMTP, SMTP_TIMEOUT: v }, "SMTP_TIMEOUT");
      for (const v of ["ssl", "STARTTLS ", "yes"]) await refused({ ...SMTP, SMTP_TLS: v }, "SMTP_TLS");
      for (const v of ["@example.test", "*.example.test", "a b.test"]) await refused({ ...SMTP, SMTP_ALLOWED_DOMAINS: v }, "SMTP_ALLOWED_DOMAINS");
    }, 240_000);

    it("any SMTP_* without SMTP_HOST exits 1 naming that variable", async () => {
      for (const [k, v] of [["SMTP_PORT", "587"], ["SMTP_FROM", "a@example.test"], ["SMTP_TLS", "none"], ["SMTP_USER", "u"], ["SMTP_ALLOWED_DOMAINS", "example.test"], ["SMTP_TIMEOUT", "20"]] as const)
        await refused({ [k]: v }, k);
    }, 240_000);
  });

  describe("webhooks", () => {
    it("a list of names and name:port entries starts; so does an opt-in network inside the private or loopback ranges", async () => {
      await starts({ WEBHOOK_ALLOWED_HOSTS: "hooks.example.test,alerts.example.test:8443,Upper.Example.Test" });
      for (const v of ["10.20.0.0/16", "192.168.1.5", "172.16.0.0/12", "127.0.0.1", "::1", "fd00:1::/32,10.0.0.0/8"]) await starts({ WEBHOOK_ALLOWED_HOSTS: "hooks.example.test", WEBHOOK_ALLOWED_NETWORKS: v });
      for (const v of ["1", "60"]) await starts({ WEBHOOK_ALLOWED_HOSTS: "hooks.example.test", WEBHOOK_TIMEOUT: v });
    }, 300_000);

    it.fails("BUG: an entry with one trailing dot (upper.example.test.) is refused, though one trailing dot is removed", async () => {
      await starts({ WEBHOOK_ALLOWED_HOSTS: "hooks.example.test,Upper.Example.Test." });
    }, 60_000);

    it("an entry that is an IP literal, a wildcard, a path or a scheme exits 1 naming WEBHOOK_ALLOWED_HOSTS", async () => {
      for (const v of ["127.0.0.1", "[::1]", "::1", "*.example.test", "hooks.example.test/in", "https://hooks.example.test", "hooks.example.test,10.0.0.1:443"])
        await refused({ WEBHOOK_ALLOWED_HOSTS: v }, "WEBHOOK_ALLOWED_HOSTS");
    }, 240_000);

    it("a network outside the private and loopback ranges exits 1 naming WEBHOOK_ALLOWED_NETWORKS", async () => {
      for (const v of ["169.254.0.0/16", "0.0.0.0/0", "169.254.169.254", "100.64.0.0/10", "8.8.8.8", "10.0.0.0/7", "fe80::/10", "::/0"])
        await refused({ WEBHOOK_ALLOWED_HOSTS: "hooks.example.test", WEBHOOK_ALLOWED_NETWORKS: v }, "WEBHOOK_ALLOWED_NETWORKS");
    }, 240_000);

    it("WEBHOOK_TIMEOUT out of 1 to 60 exits 1 naming it", async () => {
      for (const v of ["0", "61", "x"]) await refused({ WEBHOOK_ALLOWED_HOSTS: "hooks.example.test", WEBHOOK_TIMEOUT: v }, "WEBHOOK_TIMEOUT");
    }, 120_000);
  });
});
