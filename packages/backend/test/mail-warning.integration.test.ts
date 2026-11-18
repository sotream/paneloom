import { afterEach, describe, expect, it } from "vitest";
import { DATABASE_URL, freePort, get, lines, resetDatabase, spawnCli, waitFor, type Proc } from "./helpers.js";

const running: Proc[] = [];
afterEach(async () => {
  for (const p of running.splice(0)) {
    p.child.kill("SIGKILL");
    await p.exit;
  }
});

const serve = async (env: Record<string, string>) => {
  await resetDatabase();
  const port = await freePort();
  const p = spawnCli(["serve"], { DATABASE_URL, PORT: String(port), AUTO_MIGRATE: "true", ...env });
  running.push(p);
  await waitFor(async () => (await get(port, "/readyz")).status === 200);
  await waitFor(async () => lines(p).some((l) => l.msg === "scheduler started"));
  return p;
};
const warns = (p: Proc) => lines(p).filter((l) => l.level === "warn").map((l) => String(l.msg));

describe("the service at start", () => {
  it("SMTP_TLS=none logs one warning, with the allowlist warning only when no domain is listed", async () => {
    const p = await serve({ SMTP_HOST: "smtp.example.test", SMTP_FROM: "a@example.test", SMTP_TLS: "none", SMTP_ALLOWED_DOMAINS: "example.test" });
    const w = warns(p).filter((m) => m.startsWith("SMTP"));
    expect(w).toHaveLength(1);
    expect(w[0]).toContain("SMTP_TLS=none");
    expect(p.stdout()).not.toContain("a@example.test");
  });

  it("starttls with a domain list logs no mail warning; the alert and report handlers are registered", async () => {
    const p = await serve({ SMTP_HOST: "smtp.example.test", SMTP_FROM: "a@example.test", SMTP_ALLOWED_DOMAINS: "example.test" });
    expect(warns(p).filter((m) => m.startsWith("SMTP"))).toEqual([]);
    expect(lines(p).find((l) => l.msg === "scheduler started")).toMatchObject({ kinds: ["alert", "report"] });
  });
});
