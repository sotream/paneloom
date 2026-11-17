import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export type TestCert = { cert: string; key: string };

/** A self-signed certificate made by `openssl` for the test run, never committed. `san` is the subjectAltName value, e.g. `DNS:a,IP:127.0.0.1`. */
export function makeCert(cn: string, san: string): TestCert {
  const dir = mkdtempSync(join(tmpdir(), "paneloom-cert-"));
  try {
    execFileSync(
      "openssl",
      ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", join(dir, "k.pem"), "-out", join(dir, "c.pem"), "-days", "2", "-subj", `/CN=${cn}`, "-addext", `subjectAltName=${san}`],
      { stdio: "ignore" },
    );
    return { cert: readFileSync(join(dir, "c.pem"), "utf8"), key: readFileSync(join(dir, "k.pem"), "utf8") };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
