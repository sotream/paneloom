// Loads AdventureWorks for PostgreSQL into a throwaway container and runs a command against it:
//
//   node scripts/adventureworks.mjs -- <command> [args...]
//
// The command gets PANELOOM_EVAL_DATABASE_URL, the URL of a read-only role on the schema eval_adventureworks. The data is not in the
// repository: the port's install.sql and Microsoft's CSV zip are downloaded once, pinned by sha256, into a cache outside the repository
// (PANELOOM_AW_CACHE, by default ${XDG_CACHE_HOME:-~/.cache}/paneloom/adventureworks). Downloaded files are data: install.sql runs only
// inside the container, through psql. The container is removed on every exit path (scripts/pg-container.mjs). No URL or password is printed.
import { Buffer } from "node:buffer";
import { createHash, randomBytes } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { clearTimeout, setTimeout } from "node:timers";
import { pathToFileURL, URL } from "node:url";
import { TextDecoder } from "node:util";
import { crc32, inflateRawSync } from "node:zlib";
import pg from "pg";
import { convertCsv } from "./aw-csv.mjs";
import { docker, installExitHandlers, removeContainer, runChild, startPostgres } from "./pg-container.mjs";

/** The two downloads. A new pin is the owner's decision; then `gen:adventureworks` writes the static schema again. */
export const PINS = [
  {
    file: "install.sql",
    url: "https://raw.githubusercontent.com/lorint/AdventureWorks-for-Postgres/b474991f0df1c4bf55ca4735eb0254ca0709eed2/install.sql",
    bytes: 194955,
    sha256: "27f71c99365aa5f44dba5d3b7ca092a654fcf50e6931c4dbe96ba2a13f8b7e0e",
  },
  {
    file: "AdventureWorks-oltp-install-script.zip",
    url: "https://github.com/microsoft/sql-server-samples/releases/download/adventureworks/AdventureWorks-oltp-install-script.zip",
    bytes: 17486641,
    sha256: "58962e94ea386ef7cd3d8a08211bfd42a79d9b81bdd68fd4b6b0051de6c5bd42",
  },
];

const MAX_DOWNLOAD = 32 * 1024 * 1024;
const LIMIT_MS = 5 * 60_000;
export const SCHEMA = "eval_adventureworks";
const SOURCE_SCHEMAS = ["person", "humanresources", "production", "purchasing", "sales"];
const SHORTHAND_SCHEMAS = ["pe", "hr", "pr", "pu", "sa"];
export const SHAPE = { tables: 68, views: 19, materializedViews: 2, foreignKeys: 90 };

export class LoaderError extends Error {
  constructor(code, message) {
    super(`${code}: ${message}`);
    this.code = code;
  }
}

export const cacheDir = (env = process.env) => env.PANELOOM_AW_CACHE || join(env.XDG_CACHE_HOME || join(homedir(), ".cache"), "paneloom", "adventureworks");
const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");

/**
 * The cached file of a pin, downloaded first when missing. The file is used only when its sha256 matches, checked on every run; a file that does not
 * match is removed and the loader stops with download_changed. A download is capped at 32 MB and renamed to its pinned name only after the check.
 */
export async function pinnedFile(pin, dir, fetchImpl = globalThis.fetch) {
  mkdirSync(dir, { recursive: true });
  const path = join(dir, `${pin.sha256}-${pin.file}`);
  if (existsSync(path)) {
    const buf = readFileSync(path);
    const got = sha256(buf);
    if (got === pin.sha256 && buf.length === pin.bytes) return buf;
    rmSync(path, { force: true });
    throw new LoaderError("download_changed", `the cached ${pin.file} does not match its pin (expected sha256 ${pin.sha256} and ${pin.bytes} bytes, received ${got} and ${buf.length} bytes); it was removed`);
  }
  const res = await fetchImpl(pin.url, { redirect: "follow" });
  if (!res.ok || !res.body) throw new LoaderError("download_failed", `${pin.file}: HTTP ${res.status}`);
  const chunks = [];
  let size = 0;
  for await (const chunk of res.body) {
    size += chunk.length;
    if (size > MAX_DOWNLOAD) throw new LoaderError("download_too_large", `${pin.file} is larger than 32 MB`);
    chunks.push(chunk);
  }
  const buf = Buffer.concat(chunks);
  const tmp = `${path}.part-${randomBytes(4).toString("hex")}`;
  writeFileSync(tmp, buf);
  const got = sha256(buf);
  if (got !== pin.sha256 || buf.length !== pin.bytes) {
    rmSync(tmp, { force: true });
    throw new LoaderError("download_changed", `${pin.file} does not match its pin (expected sha256 ${pin.sha256} and ${pin.bytes} bytes, received ${got} and ${buf.length} bytes)`);
  }
  renameSync(tmp, path);
  return buf;
}

/**
 * The entries of a zip read in memory: stored and deflate entries only, each checked against its size and CRC-32. Encryption, zip64 and any other
 * method are errors, and so is a name with a path in it (the pinned zip is flat).
 * ponytail: no zip64; the pinned zip is 17 MB, add zip64 if a pin ever needs it.
 */
export function readZip(buf) {
  const bad = (why) => new LoaderError("bad_zip", why);
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 0xffff); i--)
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  if (eocd < 0) throw bad("no end of central directory");
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  if (count === 0xffff || p === 0xffffffff) throw bad("zip64 is not supported");
  const entries = [];
  for (let i = 0; i < count; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw bad("broken central directory");
    const flags = buf.readUInt16LE(p + 8);
    const method = buf.readUInt16LE(p + 10);
    const crc = buf.readUInt32LE(p + 16);
    const packed = buf.readUInt32LE(p + 20);
    const size = buf.readUInt32LE(p + 24);
    const nameLen = buf.readUInt16LE(p + 28);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString("utf8", p + 46, p + 46 + nameLen);
    p += 46 + nameLen + buf.readUInt16LE(p + 30) + buf.readUInt16LE(p + 32);
    if (flags & 1) throw bad(`${name} is encrypted`);
    if (packed === 0xffffffff || size === 0xffffffff || local === 0xffffffff) throw bad("zip64 is not supported");
    if (method !== 0 && method !== 8) throw bad(`${name} uses compression method ${method}`);
    if (name.endsWith("/")) continue;
    if (/[\\/]|^\.\.?$/.test(name)) throw bad(`${name} has a path`);
    if (buf.readUInt32LE(local) !== 0x04034b50) throw bad(`${name} has no local header`);
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const raw = buf.subarray(start, start + packed);
    const data = method === 0 ? Buffer.from(raw) : inflateRawSync(raw, { maxOutputLength: MAX_DOWNLOAD * 8 });
    if (data.length !== size || crc32(data) !== crc) throw bad(`${name} does not match its size or CRC-32`);
    entries.push({ name, data });
  }
  return entries;
}

/** Writes the CSV files of the zip to `dir`, converted as update_csvs.rb converts them; a file that is not UTF-8 is left as it is, as the Ruby script does. */
export function writeCsvs(entries, dir) {
  const strict = new TextDecoder("utf-8", { fatal: true });
  let converted = 0;
  for (const { name, data } of entries) {
    if (!name.endsWith(".csv")) continue;
    let out = data;
    try {
      const text = convertCsv(strict.decode(data));
      if (text !== null) {
        out = Buffer.from(text, "utf8");
        converted++;
      }
    } catch (err) {
      if (!(err instanceof TypeError)) throw err;
    }
    writeFileSync(join(dir, name), out);
  }
  return converted;
}

const quote = (name) => `"${name.replace(/"/g, '""')}"`;

/** Moves the five schemas into eval_adventureworks in one transaction and checks the shape; then ANALYZE and the read-only role. */
async function flatten(admin, readerPassword) {
  await admin.query("BEGIN");
  try {
    await admin.query(`DROP SCHEMA ${SHORTHAND_SCHEMAS.map(quote).join(", ")} CASCADE`);
    await admin.query(`CREATE SCHEMA ${quote(SCHEMA)}`);
    await admin.query(`COMMENT ON SCHEMA ${quote(SCHEMA)} IS 'paneloom:eval-seed'`);
    const { rows } = await admin.query(
      `SELECT n.nspname, c.relname, c.relkind::text AS relkind FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = ANY($1) AND c.relkind IN ('r', 'v', 'm') ORDER BY n.nspname, c.relname`,
      [SOURCE_SCHEMAS],
    );
    const kind = { r: "TABLE", v: "VIEW", m: "MATERIALIZED VIEW" };
    for (const r of rows) await admin.query(`ALTER ${kind[r.relkind]} ${quote(r.nspname)}.${quote(r.relname)} SET SCHEMA ${quote(SCHEMA)}`);
    const shape = (
      await admin.query(
        `SELECT count(*) FILTER (WHERE c.relkind = 'r')::int AS tables, count(*) FILTER (WHERE c.relkind = 'v')::int AS views,
                count(*) FILTER (WHERE c.relkind = 'm')::int AS "materializedViews",
                (SELECT count(*)::int FROM pg_constraint f JOIN pg_class t ON t.oid = f.conrelid WHERE f.contype = 'f' AND t.relnamespace = $1::regnamespace) AS "foreignKeys"
         FROM pg_class c WHERE c.relnamespace = $1::regnamespace AND c.relkind IN ('r', 'v', 'm')`,
        [SCHEMA],
      )
    ).rows[0];
    if (Object.entries(SHAPE).some(([k, v]) => shape[k] !== v)) throw new LoaderError("unexpected_shape", `${SCHEMA} holds ${JSON.stringify(shape)}, expected ${JSON.stringify(SHAPE)}`);
    await admin.query("COMMIT");
  } catch (err) {
    await admin.query("ROLLBACK").catch(() => undefined);
    throw err;
  }
  // The distinct counts of introspection come from pg_stats, which ANALYZE estimates from a sample of 300 x the statistics target rows
  // (30 000 by default): salesorderheader, salesorderdetail and transactionhistory are larger, so two loads gave different counts.
  // The highest target samples every row of every table here, which makes the estimates exact and the same on every load.
  await admin.query("SET default_statistics_target = 10000");
  await admin.query("ANALYZE");
  // the views run with their owner's rights, so the reader needs nothing outside the schema
  await admin.query(`CREATE ROLE aw_reader LOGIN PASSWORD '${readerPassword}'`);
  await admin.query("REVOKE TEMP ON DATABASE paneloom_aw FROM PUBLIC");
  await admin.query(`GRANT CONNECT ON DATABASE paneloom_aw TO aw_reader`);
  await admin.query(`GRANT USAGE ON SCHEMA ${quote(SCHEMA)} TO aw_reader`);
  await admin.query(`GRANT SELECT ON ALL TABLES IN SCHEMA ${quote(SCHEMA)} TO aw_reader`);
}

/** Loads the database and runs `command`; resolves with its exit code. The container is removed before it resolves. */
export async function main({ command, pins = PINS, cache = cacheDir(), fetchImpl = globalThis.fetch, env = process.env }) {
  if (!command || command.length === 0) throw new LoaderError("usage", "node scripts/adventureworks.mjs -- <command> [args...]");
  installExitHandlers(); // before the download, so a signal at any point removes the container and the work directory
  const work = mkdtempSync(join(tmpdir(), "pa-evals-aw-"));
  process.on("exit", () => rmSync(work, { recursive: true, force: true }));
  const deadline = Date.now() + LIMIT_MS;
  const remaining = () => Math.max(1000, deadline - Date.now());
  const limit = setTimeout(() => {
    console.error("adventureworks: loading took longer than 5 minutes");
    rmSync(work, { recursive: true, force: true });
    removeContainer();
    process.exit(1);
  }, LIMIT_MS);
  try {
    const [sql, zip] = [await pinnedFile(pins[0], cache, fetchImpl), await pinnedFile(pins[1], cache, fetchImpl)];
    writeFileSync(join(work, "install.sql"), sql);
    const converted = writeCsvs(readZip(zip), work);

    const { name, port, password } = await startPostgres("pa-evals-aw");
    const step = (what, list, options) => {
      const r = docker(list, options);
      if (!r.ok) throw new LoaderError("load_failed", `${what}: ${r.out.replaceAll(password, "***").slice(-2000)}`);
    };
    step("createdb", ["exec", name, "createdb", "-U", "postgres", "paneloom_aw"], { timeout: remaining() });
    step("docker cp", ["cp", `${work}/.`, `${name}:/aw`], { timeout: remaining() });
    step("install.sql", ["exec", "-w", "/aw", name, "psql", "-U", "postgres", "-d", "paneloom_aw", "-v", "ON_ERROR_STOP=1", "-q", "-f", "install.sql"], { timeout: remaining() });
    rmSync(work, { recursive: true, force: true });

    const readerPassword = randomBytes(16).toString("hex");
    const admin = new pg.Client({ host: "127.0.0.1", port: Number(port), user: "postgres", password, database: "paneloom_aw" });
    admin.on("error", () => undefined);
    await admin.connect();
    try {
      await flatten(admin, readerPassword);
    } finally {
      await admin.end().catch(() => undefined);
    }
    clearTimeout(limit);
    console.error(`adventureworks: loaded into ${SCHEMA} (${converted} CSV files converted); running ${command[0]}`);

    const url = new URL("postgres://127.0.0.1");
    url.port = port;
    url.username = "aw_reader";
    url.password = readerPassword;
    url.pathname = "/paneloom_aw";
    const status = await runChild(command[0], command.slice(1), { cwd: process.cwd(), env: { ...env, PANELOOM_EVAL_DATABASE_URL: url.toString() } });
    removeContainer();
    return status;
  } finally {
    clearTimeout(limit);
    rmSync(work, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const command = args[0] === "--" ? args.slice(1) : args;
  main({ command })
    .then((status) => process.exit(status))
    .catch((err) => {
      console.error(`adventureworks: ${err.message}`);
      removeContainer();
      process.exit(1);
    });
}
