import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { freePort } from "./helpers.js";

/*
 * Black-box tests of the release-images docs (group 5.4), written by the tester from openspec/changes/release-images:
 * release-pipeline "Keyless signature and attestations" (the issuer and the anchored identity regexp, "Another workflow
 * or repository"), deploy-guide "Verification instructions", and release-readiness "Steps after the first release"
 * ("Rows", "Placeholders stay", "The signed-image row is not claimed early"). The docs are read as text; nothing is run.
 */

const root = resolve(import.meta.dirname, "../../..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
const guide = read("docs/deploy-guide.md");
const checklist = read("docs/release-checklist.md");
const ISSUER = "https://token.actions.githubusercontent.com";
const WF = "https://github.com/sotream/paneloom/.github/workflows/release.yaml@refs/";
const DEPLOY = ["deploy/k8s/deployment.yaml", "deploy/k8s/migrate-job.yaml", "deploy/ecs/task-definition.json", "deploy/ecs/migrate-task-definition.json"];
const STATES = new Set(["done", "open: owner", "open: later"]);

/** Every `cosign ...` command of the guide, with its backslash continuations joined. */
const cosignCommands = (): string[] =>
  guide
    .replace(/\\\n\s*/g, " ")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => /^cosign\s+verify(-attestation)?\b/.test(l));
const regexpsOf = (cmds: string[]) => cmds.map((c) => /--certificate-identity-regexp\s+'([^']+)'/.exec(c)?.[1]);

/** The rows of the first Markdown table after `## <heading>`, until the next `## `, as trimmed cells (header and rule dropped). */
function tableUnder(md: string, heading: string): string[][] {
  const start = md.indexOf(`\n## ${heading}\n`);
  expect(start, `the section "${heading}"`).toBeGreaterThanOrEqual(0);
  const body = md.slice(start + heading.length + 5);
  const end = body.search(/\n## /);
  const rows = (end < 0 ? body : body.slice(0, end))
    .split("\n")
    .filter((l) => l.trim().startsWith("|"))
    .map((l) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim()));
  return rows.slice(2);
}

describe("release-pipeline: the certificate identity regexp of the guide", () => {
  const cmds = cosignCommands();
  const res = regexpsOf(cmds);

  it("every cosign verify and verify-attestation command carries the same regexp and pins the issuer", () => {
    expect(cmds.length, "a verify and a verify-attestation").toBeGreaterThanOrEqual(2);
    expect(cmds.some((c) => /^cosign verify\s/.test(c))).toBe(true);
    expect(cmds.some((c) => /^cosign verify-attestation\s/.test(c))).toBe(true);
    for (const c of cmds) expect(c, c).toContain(`--certificate-oidc-issuer ${ISSUER}`);
    for (const r of res) expect(r, "a regexp on each command").toBeDefined();
    expect(new Set(res).size, "one regexp everywhere").toBe(1);
  });

  it("it is anchored at both ends, with the dots of the fixed part escaped", () => {
    const r = res[0]!;
    expect(r.startsWith("^")).toBe(true);
    expect(r.endsWith("$")).toBe(true);
    expect(r.startsWith("^https://github\\.com/sotream/paneloom/\\.github/workflows/release\\.yaml@refs/")).toBe(true);
  });

  const ACCEPT = [`${WF}tags/v1.2.3`, `${WF}tags/v0.1.0`, `${WF}tags/v10.20.30`, `${WF}tags/v1.2.3-rc.1`, `${WF}tags/v1.0.0-alpha-2.x`, `${WF}heads/main`];
  const REFUSE = [
    // the scenario's two
    "https://github.com/someone/paneloom/.github/workflows/release.yaml@refs/tags/v1.2.3",
    "https://github.com/sotream/paneloom/.github/workflows/ci.yaml@refs/heads/main",
    // other refs
    `${WF}heads/feature`, `${WF}heads/main-x`, `${WF}heads/mainx`, `${WF}tags/1.2.3`, `${WF}tags/v1.2`, `${WF}tags/v1`, `${WF}tags/v1.2.3.4`, `${WF}tags/vX.Y.Z`, `${WF}pull/1/merge`,
    // not anchored, or a lookalike
    `${WF}tags/v1.2.3 `, `${WF}heads/main\n`, `x${WF}heads/main`, `${WF}heads/main/evil`,
    "https://github.com/sotream/paneloom-fork/.github/workflows/release.yaml@refs/heads/main",
    "https://github.com/sotream/paneloom/.github/workflows/release.yaml.evil@refs/heads/main",
    "https://githubXcom/sotream/paneloom/.github/workflows/release.yaml@refs/heads/main",
    "https://github.com/sotream/paneloom/.github/workflows/releaseXyaml@refs/heads/main",
    "http://github.com/sotream/paneloom/.github/workflows/release.yaml@refs/heads/main",
    "https://github.com/sotream/paneloom/.github/workflows/sub/release.yaml@refs/heads/main",
    "",
  ];

  it("accepts the release workflow on a v SemVer tag (with a pre-release) and on main", () => {
    const re = new RegExp(res[0]!);
    for (const id of ACCEPT) expect(re.test(id), id).toBe(true);
  });

  it("refuses another repository, another workflow, other refs, lookalikes and unanchored text", () => {
    const re = new RegExp(res[0]!);
    for (const id of REFUSE) expect(re.test(id), JSON.stringify(id)).toBe(false);
  });
});

describe("deploy-guide: verification instructions", () => {
  it("each verify command names the image by digest, never by tag", () => {
    for (const c of cosignCommands()) {
      const image = c.split(/\s+/).at(-1)!;
      expect(image, c).toMatch(/^ghcr\.io\/sotream\/paneloom@sha256:\S+$/);
      expect(image, c).not.toMatch(/:(latest|v\d)/);
    }
  });

  it("says what a pass and a failure mean", () => {
    expect(guide).toMatch(/A pass means/);
    expect(guide).toMatch(/A failure means[^.]*(do not run it|not from this pipeline)/s);
  });
});

describe("release-readiness: After the first release", () => {
  const rows = tableUnder(checklist, "After the first release");
  const placeholders = DEPLOY.map((p) => [...read(p).matchAll(/ghcr\.io\/sotream\/paneloom@sha256:([0-9a-f]+)/g)].map((m) => m[1]!));
  const released = !placeholders.flat().every((d) => /^0{64}$/.test(d));

  it("the five rows, each with a state of the set and a reason", () => {
    expect(rows.map((r) => r.length)).toEqual(Array(rows.length).fill(3));
    expect(rows).toHaveLength(5);
    for (const [item, state, reason] of rows) {
      expect(STATES.has(state!), `${item}: ${state}`).toBe(true);
      expect(reason!.length, `${item} has a reason`).toBeGreaterThan(0);
    }
    const items = rows.map((r) => r[0]!.toLowerCase());
    for (const [label, re] of [["the digest", /digest/], ["the published sentences", /nothing is published/], ["the visibility", /visibility/], ["the verification", /verify/], ["the signed-image flip", /signed container images/]] as const)
      expect(items.filter((i) => re.test(i)), label).toHaveLength(1);
  });

  it("the digest row names the four deploy files", () => {
    const digest = rows.find((r) => /digest/i.test(r[0]!))!;
    for (const p of DEPLOY) expect(digest[2], p).toContain(p);
  });

  it("a done row names a path that exists", () => {
    for (const [item, , reason] of rows.filter((r) => r[1] === "done")) {
      const paths = [...reason!.matchAll(/`([^`\s]+\/[^`\s]+)`/g)].map((m) => m[1]!);
      expect(paths.some((p) => existsSync(join(root, p))), `${item}: an existing path`).toBe(true);
    }
  });

  it("Placeholders stay: before the first release each image reference of the four deploy files ends with 64 zeros, and no row is done", () => {
    for (const [i, p] of DEPLOY.entries()) expect(placeholders[i]!.length, `${p} has an image by digest`).toBeGreaterThan(0);
    if (!released) {
      for (const d of placeholders.flat()) expect(d).toMatch(/^0{64}$/);
      expect(rows.filter((r) => r[1] === "done").map((r) => r[0])).toEqual([]);
    }
  });

  it("the row Signed container images, SBOM published with them is not done while the verification row is open", () => {
    const signed = checklist.split("\n").filter((l) => /^\|\s*Signed container images, SBOM published with them\s*\|/.test(l));
    expect(signed, "the row in the readiness table").toHaveLength(1);
    const state = signed[0]!.split("|")[2]!.trim();
    const verification = rows.find((r) => /verify/i.test(r[0]!))!;
    if (verification[1] !== "done") expect(state).not.toBe("done");
  });
});

describe("deploy-guide: references resolve (the variables)", () => {
  const configuration = read("docs/configuration.md");
  const named = [...new Set([...guide.matchAll(/\b([A-Z][A-Z0-9]*_[A-Z0-9_]+)\b/g)].map((m) => m[1]!))];
  // shell variables the reader sets for one command (`$GHCR_TOKEN | docker login`, `${DB_PASSWORD}` in a URL); not read by the service
  const SHELL = ["GHCR_TOKEN", "DB_PASSWORD"];

  it("every variable the guide names (the service's and the Compose file's) is documented in docs/configuration.md", () => {
    const vars = named.filter((v) => !SHELL.includes(v));
    expect(vars.length).toBeGreaterThan(5);
    expect(vars, "the Compose variables are among them").toEqual(expect.arrayContaining(["PANELOOM_AUTH_TOKEN", "PANELOOM_SECRET_KEY", "PANELOOM_PUBLIC_URL"]));
    for (const v of vars) expect(configuration, v).toContain(`\`${v}\``);
  });
});

describe("release-pipeline: one identity regexp everywhere", () => {
  it("the guide's regexp is the IDENTITY_RE of release.yaml, and it is the spec's anchor followed by tags/v and a SemVer, or heads/main", () => {
    const wf = read(".github/workflows/release.yaml");
    const m = /^\s*IDENTITY_RE:\s*'([^']+)'\s*$/m.exec(wf);
    expect(m, "IDENTITY_RE in release.yaml").not.toBeNull();
    const guideRe = /--certificate-identity-regexp\s+'([^']+)'/.exec(guide.replace(/\\\n\s*/g, " "))![1]!;
    expect(guideRe).toBe(m![1]);
    // the spec's text: anchored to https://github.com/sotream/paneloom/.github/workflows/release.yaml@refs/ followed by
    // tags/v and a SemVer, or heads/main
    const prefix = "https://github.com/sotream/paneloom/.github/workflows/release.yaml@refs/".replace(/[.]/g, "\\.");
    expect(guideRe.startsWith(`^${prefix}(`)).toBe(true);
    expect(guideRe.endsWith("|heads/main)$")).toBe(true);
    expect(guideRe).toContain("tags/v[0-9]+\\.[0-9]+\\.[0-9]+");
  });
});

describe("deploy-guide: no secret value, and a placeholder the service refuses at start", () => {
  const cli = resolve(import.meta.dirname, "../dist/cli.js");
  const secretLines = guide.split("\n").filter((l) => /(AUTH_TOKEN|SECRET_KEY|auth-token|secret-key|DATABASE_URL|database-url)\s*[=:]/.test(l));

  it("every secret value in the guide is generated (openssl rand) or a placeholder: no literal token, key or password", () => {
    expect(secretLines.length).toBeGreaterThan(0);
    for (const l of secretLines) {
      expect(l, l).not.toMatch(/[0-9a-f]{32,}/);
      expect(l, l).not.toMatch(/postgres:\/\/[^:]+:(?!\$\{)[^@\s]+@/);
    }
  });

  it.skipIf(!existsSync(cli))("the guide's DATABASE_URL placeholder, used as it is written, is refused at start (15 s kill guard, 127.0.0.1)", async () => {
    const urls = [...new Set([...guide.matchAll(/(postgres:\/\/paneloom:\$\{DB_PASSWORD\}@<host>:5432\/paneloom)/g)].map((m) => m[1]!))];
    expect(urls.length, "the placeholder URL of the guide").toBe(1);
    for (const value of urls) {
      // a valid port, token and key, so the placeholder URL is the only value refused
      const env = { PATH: process.env.PATH ?? "", HOST: "127.0.0.1", PORT: String(await freePort()), DATABASE_URL: value, AUTH_TOKEN: randomBytes(32).toString("hex"), SECRET_KEY: randomBytes(32).toString("hex") };
      const child = spawn(process.execPath, [cli, "serve"], { env, stdio: ["ignore", "pipe", "pipe"] });
      let out = "";
      child.stdout.on("data", (d) => (out += d));
      child.stderr.on("data", (d) => (out += d));
      const guard = setTimeout(() => child.kill("SIGKILL"), 15_000);
      const code = await new Promise<number | null>((r) => child.on("exit", (c) => r(c)));
      clearTimeout(guard);
      expect(code, `${value}: ${out.slice(0, 300)}`).not.toBe(0);
      expect(code, "it exits by itself, not by the guard").not.toBeNull();
      expect(out).toMatch(/^\s*DATABASE_URL: /m);
      expect(out, "nothing else is refused").not.toMatch(/^\s*(PORT|AUTH_TOKEN|SECRET_KEY): /m);
    }
  }, 30_000);
});

/*
 * 5.4 additions, from deploy-guide "The deploy guide" ("Every file path ... SHALL exist", "no secret value: placeholders
 * only, and the secret placeholders SHALL be ones the service refuses at start") and release-readiness "Rows". The
 * scan-secrets shapes and the table rule are the ones of scripts/scan-secrets.sh and docs.test.ts, restated here.
 */
describe("deploy-guide: references resolve (the files and the links)", () => {
  // generated by the reader on the host (the Compose step writes it, git ignores it): named, never committed
  const GENERATED = ["deploy/.env"];
  const repoPaths = [...new Set([...guide.matchAll(/`((?:\.github|deploy|docs|packages|scripts)\/[^`\s]*)`/g)].map((m) => m[1]!))];

  it("every repository path the guide names exists", () => {
    expect(repoPaths.length, "the guide names deploy/ and scripts/ files").toBeGreaterThan(8);
    expect(repoPaths).toEqual(expect.arrayContaining(["deploy/k8s/secret.example.yaml", "deploy/compose.yaml", "scripts/check-ecs.sh"]));
    for (const p of repoPaths.filter((x) => !GENERATED.includes(x))) expect(existsSync(join(root, p)), p).toBe(true);
  });

  it("the path left out, deploy/.env, is named by the guide and ignored by git", () => {
    expect(repoPaths).toEqual(expect.arrayContaining(GENERATED));
    expect(read(".gitignore")).toMatch(/^\.env$/m);
  });

  it("every relative link resolves", () => {
    const links = [...guide.matchAll(/\]\((?!https?:|mailto:|#)([^)#\s]+)(?:#[^)]*)?\)/g)].map((m) => m[1]!);
    expect(links.length).toBeGreaterThan(3);
    for (const l of links) expect(existsSync(resolve(root, "docs", l)), l).toBe(true);
  });

  it("the store URL parameters (sslrootcert, uselibpqcompat, sslmode) are not counted as variables", () => {
    const named = [...guide.matchAll(/\b([A-Z][A-Z0-9]*_[A-Z0-9_]+)\b/g)].map((m) => m[1]!.toLowerCase());
    for (const p of ["sslrootcert", "uselibpqcompat", "sslmode"]) expect(named, p).not.toContain(p);
  });
});

describe("deploy-guide: the scan-secrets shapes", () => {
  const allowed = read("scripts/scan-secrets.allow").split("\n").filter((l) => l.trim() && !l.trim().startsWith("#")).map((l) => l.trim().split(/\s+/)[0]!);

  it("no private key header, cloud key or token prefix", () => {
    expect(guide).not.toMatch(/-----BEGIN [A-Z ]*PRIVATE KEY-----/);
    expect(guide).not.toMatch(/(AKIA|ASIA)[0-9A-Z]{16}/);
    expect(guide).not.toMatch(/ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}/);
    expect(guide).not.toMatch(/xox[abprs]-[A-Za-z0-9-]{10,}/);
  });

  it("every URL that carries a password carries a variable reference or an allowed test value", () => {
    const pws = [...guide.matchAll(/[A-Za-z][A-Za-z0-9+.-]*:\/\/[^/\s:@]+:([^/\s@]+)@/g)].map((m) => m[1]!);
    expect(pws.length, "the guide's DATABASE_URL").toBeGreaterThan(0);
    for (const pw of pws) expect(/^\$\{?[A-Za-z_][A-Za-z0-9_]*\}?$/.test(pw) || allowed.includes(pw), pw).toBe(true);
  });
});

describe("deploy-guide: the Secret placeholders it points to are refused at start", () => {
  const cli = resolve(import.meta.dirname, "../dist/cli.js");
  const example = read("deploy/k8s/secret.example.yaml");
  const value = (k: string) => new RegExp(`^\\s*${k}:\\s*(\\S+)\\s*$`, "m").exec(example)?.[1];

  it("the guide sends the reader to deploy/k8s/secret.example.yaml for the shape, and says its placeholders are refused", () => {
    expect(guide).toMatch(/`deploy\/k8s\/secret\.example\.yaml`[^.]*placeholders the service refuses/);
    expect(value("auth-token")).toBeDefined();
    expect(value("secret-key")).toBeDefined();
  });

  it.skipIf(!existsSync(cli))("serve with the example's auth-token and secret-key exits by itself, naming AUTH_TOKEN and SECRET_KEY (15 s kill guard, 127.0.0.1)", async () => {
    // the store is never reached: a refused value is a start-up refusal (a closed local port stands for the store)
    const child = spawn(process.execPath, [cli, "serve"], { env: { PATH: process.env.PATH ?? "", HOST: "127.0.0.1", PORT: String(await freePort()), DATABASE_URL: "postgres://u:p@127.0.0.1:1/paneloom", AUTH_TOKEN: value("auth-token")!, SECRET_KEY: value("secret-key")! }, stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (out += d));
    const guard = setTimeout(() => child.kill("SIGKILL"), 15_000);
    const code = await new Promise<number | null>((r) => child.on("exit", (c) => r(c)));
    clearTimeout(guard);
    expect(code, out.slice(0, 300)).not.toBe(0);
    expect(code, "it exits by itself, not by the guard").not.toBeNull();
    expect(out).toMatch(/^\s*AUTH_TOKEN: refused/m);
    expect(out).toMatch(/^\s*SECRET_KEY: /m);
    expect(out, "only the two placeholders are refused").not.toMatch(/^\s*(PORT|DATABASE_URL): /m);
    expect(out, "the values are not echoed").not.toContain(value("auth-token")!);
  }, 30_000);
});

describe("release-readiness: After the first release parses with the checklist table rules", () => {
  // docs.test.ts's rule: lines that start with "|", the header and rule dropped, cells between the outer pipes
  const start = checklist.indexOf("## After the first release");
  const rest = checklist.slice(start + "## After the first release".length);
  const end = rest.search(/\n## /);
  const strict = (end < 0 ? rest : rest.slice(0, end)).split("\n").filter((l) => l.startsWith("|")).slice(2).map((l) => l.split("|").slice(1, -1).map((c) => c.trim()));

  it("gives the same rows as the trimmed parse, each with a state of the set and a reason of more than 5 characters", () => {
    expect(start).toBeGreaterThanOrEqual(0);
    expect(strict).toEqual(tableUnder(checklist, "After the first release"));
    for (const r of strict) {
      expect(r[1], r[0]).toMatch(/^(done|open: owner|open: later)$/);
      expect((r[2] ?? "").length, r[0]).toBeGreaterThan(5);
    }
  });

  it("every path a done row cites exists", () => {
    for (const r of strict.filter((x) => x[1] === "done")) {
      for (const m of (r[2] ?? "").matchAll(/`([^`\s]+\/[^`\s]+|[A-Za-z0-9_.-]+\.(?:md|ya?ml|sh|ts|json))`/g)) expect(existsSync(join(root, m[1]!)), `${r[0]}: ${m[1]}`).toBe(true);
    }
  });
});
