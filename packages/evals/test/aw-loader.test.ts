import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { crc32, deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";

// scripts/adventureworks.mjs without a download or a container: small files made here, and a stub `docker` on PATH.
type Pin = { file: string; url: string; bytes: number; sha256: string };
type Loader = {
  PINS: Pin[];
  pinnedFile: (pin: Pin, dir: string, fetchImpl?: typeof fetch) => Promise<Buffer>;
  readZip: (buf: Buffer) => { name: string; data: Buffer }[];
};
const loaderPath = fileURLToPath(new URL("../scripts/adventureworks.mjs", import.meta.url));
const loader = (await import(loaderPath)) as Loader;
const sha = (b: Buffer | string) => createHash("sha256").update(b).digest("hex");
const tmp = () => mkdtempSync(join(tmpdir(), "pa-evals-aw-test-"));
const noFetch = (() => {
  throw new Error("no download in a unit test");
}) as unknown as typeof fetch;

/** A zip of the given entries (stored or deflate), with optional flags and a method to break it. */
function zip(entries: { name: string; data: Buffer; method?: number; flags?: number }[]): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const e of entries) {
    const method = e.method ?? 8;
    const packed = method === 8 ? deflateRawSync(e.data) : e.data;
    const name = Buffer.from(e.name);
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0);
    head.writeUInt16LE(20, 4);
    head.writeUInt16LE(e.flags ?? 0, 6);
    head.writeUInt16LE(method, 8);
    head.writeUInt32LE(crc32(e.data), 14);
    head.writeUInt32LE(packed.length, 18);
    head.writeUInt32LE(e.data.length, 22);
    head.writeUInt16LE(name.length, 26);
    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(20, 4);
    cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(e.flags ?? 0, 8);
    cd.writeUInt16LE(method, 10);
    cd.writeUInt32LE(crc32(e.data), 16);
    cd.writeUInt32LE(packed.length, 20);
    cd.writeUInt32LE(e.data.length, 24);
    cd.writeUInt16LE(name.length, 28);
    cd.writeUInt32LE(offset, 42);
    locals.push(head, name, packed);
    centrals.push(cd, name);
    offset += 30 + name.length + packed.length;
  }
  const dir = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(dir.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, dir, end]);
}

describe("the pins", () => {
  it("name the commit of the port and the release asset, with sha256 and size", () => {
    expect(loader.PINS.map((p) => p.file)).toEqual(["install.sql", "AdventureWorks-oltp-install-script.zip"]);
    expect(loader.PINS[0]!.url).toContain("/b474991f0df1c4bf55ca4735eb0254ca0709eed2/install.sql");
    expect(loader.PINS[1]).toMatchObject({ bytes: 17486641, sha256: "58962e94ea386ef7cd3d8a08211bfd42a79d9b81bdd68fd4b6b0051de6c5bd42" });
    for (const p of loader.PINS) expect(p.sha256).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe("the hash check", () => {
  const data = Buffer.from("SELECT 1;\n");
  const pin: Pin = { file: "x.sql", url: "https://example.invalid/x.sql", bytes: data.length, sha256: sha(data) };
  it("a cached file that matches is used without a download", async () => {
    const dir = tmp();
    writeFileSync(join(dir, `${pin.sha256}-${pin.file}`), data);
    expect((await loader.pinnedFile(pin, dir, noFetch)).equals(data)).toBe(true);
  });
  it("a cached file with one changed byte is refused and removed", async () => {
    const dir = tmp();
    const file = join(dir, `${pin.sha256}-${pin.file}`);
    const changed = Buffer.from(data);
    changed[changed.length - 1] = 0x21;
    writeFileSync(file, changed);
    await expect(loader.pinnedFile(pin, dir, noFetch)).rejects.toMatchObject({ code: "download_changed", message: expect.stringContaining(sha(changed)) });
    await expect(loader.pinnedFile(pin, dir, noFetch)).rejects.toThrow("no download"); // gone, so the next run downloads again
    expect(existsSync(file)).toBe(false);
  });
  it("a download that does not match is refused and leaves no file", async () => {
    const dir = tmp();
    const fetchImpl = (async () => new Response("SELECT 2;\n")) as typeof fetch;
    const err = await loader.pinnedFile(pin, dir, fetchImpl).catch((e: Error) => e);
    expect(err).toMatchObject({ code: "download_changed" });
    expect((err as Error).message).toContain(pin.sha256);
    expect(readdirSync(dir)).toEqual([]);
  });
  it("a download that matches is kept under its pinned name", async () => {
    const dir = tmp();
    const fetchImpl = (async () => new Response(data)) as typeof fetch;
    await loader.pinnedFile(pin, dir, fetchImpl);
    expect(readdirSync(dir)).toEqual([`${pin.sha256}-${pin.file}`]);
  });
});

describe("the zip reader", () => {
  it("reads stored and deflate entries", () => {
    const entries = loader.readZip(zip([{ name: "A.csv", data: Buffer.from("a\tb\n"), method: 0 }, { name: "B.csv", data: Buffer.from("x".repeat(1000)) }]));
    expect(entries.map((e) => [e.name, e.data.toString()])).toEqual([["A.csv", "a\tb\n"], ["B.csv", "x".repeat(1000)]]);
  });
  it("refuses another method, encryption, a path and a broken CRC", () => {
    const one = (e: Partial<Parameters<typeof zip>[0][number]>) => () => loader.readZip(zip([{ name: "A.csv", data: Buffer.from("abc"), ...e }]));
    expect(one({ method: 12 })).toThrow("compression method 12");
    expect(one({ flags: 1 })).toThrow("encrypted");
    expect(one({ name: "../A.csv" })).toThrow("has a path");
    const broken = zip([{ name: "A.csv", data: Buffer.from("abc"), method: 0 }]);
    broken[30 + 5] = 0x7a; // the stored data
    expect(() => loader.readZip(broken)).toThrow("CRC-32");
  });
});

describe("the loader prints no password or URL", () => {
  it("on a failing load with a stub docker", () => {
    const dir = tmp();
    const log = join(dir, "calls.log");
    // the stub keeps the password of `docker run` and prints it back when psql runs, as a careless error message would
    writeFileSync(join(dir, "docker"), `#!/bin/sh
echo "docker $@" >> "$STUB_LOG"
case "$1" in
  version) echo 29.0.0 ;;
  run) for a in "$@"; do case "$a" in POSTGRES_PASSWORD=*) echo "\${a#POSTGRES_PASSWORD=}" > "$STUB_LOG.pw" ;; esac; done; echo abc ;;
  port) echo 127.0.0.1:1 ;;
  exec) case "$*" in *psql*) echo "psql: error, password=$(cat "$STUB_LOG.pw")"; exit 3 ;; esac ;;
esac
exit 0
`);
    chmodSync(join(dir, "docker"), 0o755);
    const sql = Buffer.from("SELECT 1;\n");
    const z = zip([{ name: "A.csv", data: Buffer.from("a\tb\n") }]);
    const pins = [
      { file: "install.sql", url: "https://example.invalid/i", bytes: sql.length, sha256: sha(sql) },
      { file: "data.zip", url: "https://example.invalid/z", bytes: z.length, sha256: sha(z) },
    ];
    writeFileSync(join(dir, `${pins[0]!.sha256}-install.sql`), sql);
    writeFileSync(join(dir, `${pins[1]!.sha256}-data.zip`), z);
    const script = `import { main } from ${JSON.stringify(loaderPath)};
main({ command: ["true"], pins: ${JSON.stringify(pins)}, cache: ${JSON.stringify(dir)} }).then((s) => process.exit(s), (e) => { console.error(e.message); process.exit(1); });`;
    const r = spawnSync(process.execPath, ["--input-type=module", "-e", script], { encoding: "utf8", env: { ...process.env, PATH: `${dir}:${process.env["PATH"]}`, STUB_LOG: log }, timeout: 60_000 });
    const password = readFileSync(`${log}.pw`, "utf8").trim();
    expect(password).toMatch(/^[0-9a-f]{32}$/);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("load_failed: install.sql");
    expect(`${r.stdout}${r.stderr}`).not.toContain(password);
    expect(readFileSync(log, "utf8")).toMatch(/docker rm -f -v pa-evals-aw-[0-9a-f]{8}\n/); // and the container was removed
  });
  it("stops with download_changed before it starts a container", () => {
    const dir = tmp();
    const log = join(dir, "calls.log");
    writeFileSync(join(dir, "docker"), `#!/bin/sh\necho "docker $@" >> "$STUB_LOG"\nexit 0\n`);
    chmodSync(join(dir, "docker"), 0o755);
    const sql = Buffer.from("SELECT 1;\n");
    const pins = [{ file: "install.sql", url: "https://example.invalid/i", bytes: sql.length, sha256: sha(sql) }, { file: "data.zip", url: "https://example.invalid/z", bytes: 1, sha256: "0".repeat(64) }];
    writeFileSync(join(dir, `${pins[0]!.sha256}-install.sql`), sql);
    writeFileSync(join(dir, `${"0".repeat(64)}-data.zip`), "changed");
    const script = `import { main } from ${JSON.stringify(loaderPath)};
main({ command: ["true"], pins: ${JSON.stringify(pins)}, cache: ${JSON.stringify(dir)}, fetchImpl: () => { throw new Error("no download"); } }).then((s) => process.exit(s), (e) => { console.error(e.message); process.exit(1); });`;
    const r = spawnSync(process.execPath, ["--input-type=module", "-e", script], { encoding: "utf8", env: { ...process.env, PATH: `${dir}:${process.env["PATH"]}`, STUB_LOG: log }, timeout: 60_000 });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("download_changed");
    expect(r.stderr).toContain("data.zip");
    expect(r.stderr).toContain(sha("changed"));
    expect(existsSync(log)).toBe(false); // docker was never called
    expect(existsSync(join(dir, `${"0".repeat(64)}-data.zip`))).toBe(false);
  });
});
