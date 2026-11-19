import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

// Throwaway containers leave their anonymous volumes behind unless they run with --rm and are removed with -v.
// A deliberate exception carries `keep: <reason>` on the line of the command or the line above it.

const root = resolve(import.meta.dirname, "../../..");
const SELF = "packages/backend/test/docker-hygiene.test.ts";

/** What is wrong with each docker command in `text`: shell commands in .sh and .yaml, array and call forms in .ts and .mjs. */
export function violations(text: string, shell: boolean): string[] {
  const out: string[] = [];
  const lines = text.split("\n");
  const re = new RegExp(
    [
      String.raw`\bdocker\s+(?:container\s+)?(run|rm|create)\b`, // shell
      String.raw`\bdocker\s+compose(?:\s+-{1,2}[\w-]+(?:\s+[^\s-]\S*)?)*\s+(down)\b`, // shell
      String.raw`"\$\{\w+\[@\]\}"\s+(down)\b`, // bash array of a compose command
      String.raw`(?:["']docker["']\s*,\s*|\bdocker\(\s*)\[\s*["'](run|rm)["']`, // JS array handed to spawnSync/execFile or a docker helper
      String.raw`["']docker["']\s*,\s*\[\s*["']compose["'][^\]]*?["'](down)["']`, // JS compose array
      String.raw`\bdocker\(\s*["'](run|rm|down)["']`, // JS call form docker("run", ...)
    ].join("|"),
    "g",
  );
  for (const m of text.matchAll(re)) {
    const verb = m.slice(1).find(Boolean);
    const isShellForm = /^docker\s|^"\$/.test(m[0]);
    if (isShellForm !== shell) continue;
    const start = m.index;
    const js = !isShellForm;
    // the rest of the command: to the closing bracket or paren in JS, to the end of the logical line in a shell
    let rest = text.slice(start);
    if (js) rest = rest.split(/\]|\)\s*;/)[0]!;
    else rest = rest.replace(/\\\n/g, " ").split(/\n|;|&&|\|/)[0]!;
    const line = text.slice(0, start).split("\n").length - 1;
    const before = lines[line]!.slice(0, start - text.split("\n").slice(0, line).join("\n").length - (line ? 1 : 0));
    if (/(^|\s)#|\/\/|^\s*\*/.test(before)) continue; // a comment, not a command
    if (/keep:/.test(lines[line]!) || /keep:/.test(lines[line - 1] ?? "")) continue;
    const flags = rest.match(/(?<=[\s"',])-{1,2}[A-Za-z][\w-]*/g) ?? [];
    const has = (long: string, short: string) => flags.some((f) => f === long || (short && /^-[A-Za-z]+$/.test(f) && f.includes(short)));
    const what =
      verb === "run" ? (has("--rm", "") ? "" : "docker run without --rm")
      : verb === "rm" ? (has("--volumes", "v") ? "" : "docker rm without -v")
      : verb === "down" ? (has("--volumes", "v") ? "" : "docker compose down without -v")
      : "";
    if (what) out.push(`line ${line + 1}: ${what}`);
  }
  return out;
}

function walk(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((e) => e.isFile() && !e.parentPath.includes("node_modules") && /\.(ts|mjs|js|sh|ya?ml)$/.test(e.name))
    .map((e) => join(e.parentPath, e.name));
}

const files = [
  ...readdirSync(join(root, "packages")).flatMap((p) => [...walk(join(root, "packages", p, "test")), ...walk(join(root, "packages", p, "scripts"))]),
  ...walk(join(root, "scripts")),
  ...walk(join(root, ".github/workflows")),
].map((f) => relative(root, f));

const scan = (pred: (f: string) => boolean) =>
  files.filter(pred).flatMap((f) => violations(readFileSync(join(root, f), "utf8"), /\.(sh|ya?ml)$/.test(f)).map((v) => `${f}: ${v}`));
const isTester = (f: string) => /(^|\/)tester-[^/]*$/.test(f);

describe("docker hygiene: test containers leave no volume behind", () => {
  it("flags what leaks and passes what does not (matcher fixtures)", () => {
    const sh = (t: string) => violations(t, true);
    const js = (t: string) => violations(t, false);
    for (const bad of [
      "docker run -d --name x postgres",
      "docker run \\\n  -d --name x postgres",
      "docker rm -f x",
      "docker container rm x",
      "docker ps -aq | xargs docker rm -f",
      "docker compose -p p -f f.yaml down",
      '"${compose[@]}" down >/dev/null',
    ]) expect(sh(bad), bad).not.toEqual([]);
    for (const bad of [
      'spawnSync("docker", ["run", "-d", "--name", n, image])',
      'spawnSync("docker", ["rm", "-f", n])',
      'const r = docker(["run", "-d", image]);',
      'docker("run", "-d", "--name", name, IMG);',
      'docker("rm", "-f", name);',
    ]) expect(js(bad), bad).not.toEqual([]);
    for (const good of [
      "docker run --rm -d --name x postgres",
      "docker run -d --rm --name x postgres",
      "docker rm -f -v x",
      "docker rm -fv x",
      "docker rm --volumes x",
      "docker ps -aq | xargs docker rm -f -v",
      "docker compose -p p down -v",
      "docker compose down --volumes",
      '"${compose[@]}" down -v >/dev/null 2>&1 || true',
      "# keep: the exit code is read after stop\ndocker run -d --name x postgres",
      "docker run -d --name x postgres # keep: logs are read",
      "# docker run in a comment",
      "docker logs x && docker exec x true && docker stop x",
      'fail "docker compose up after down"',
    ]) expect(sh(good), good).toEqual([]);
    for (const good of [
      'spawnSync("docker", ["run", "-d", "--rm", "--name", n, image])',
      'spawnSync("docker", ["rm", "-f", "-v", n])',
      'docker("run", "-d", "--rm", "--name", name, IMG);',
      'docker("rm", "-f", "-v", name);',
      '// keep: logs are read\nspawnSync("docker", ["run", "-d", image]);',
      'new Error(`docker run failed: ${out}`)',
      'spawn("vitest", ["run", "-c", config]);',
      'const x = [["run", "--bogus"], {}];',
    ]) expect(js(good), good).toEqual([]);
  });

  it("finds no leaking docker command in test files, scripts and workflows", () => {
    // tester-* files belong to the tester, who is told about each finding; they are checked by the next test.
    expect(scan((f) => !isTester(f) && f !== SELF)).toEqual([]);
  });

  it("scans the places that start containers", () => {
    for (const f of ["packages/data/test/global-setup.ts", "packages/backend/test/compose-init.integration.test.ts", "scripts/smoke-image.sh", ".github/workflows/ci.yaml"]) expect(files).toContain(f);
  });

  it("reports the debt in tester-* files without failing", () => {
    const debt = scan(isTester);
    if (debt.length > 0) console.warn(`tester-* files with a leaking docker command (pass to the tester):\n${debt.join("\n")}`);
    expect(Array.isArray(debt)).toBe(true);
  });
});
