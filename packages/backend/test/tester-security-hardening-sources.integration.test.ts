import { lookup } from "node:dns/promises";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, startService, type Service } from "./api-harness.js";
import { DATABASE_URL, freePort, spawnCli } from "./helpers.js";

/*
 * Black-box tests of the change security-hardening, delta spec sources-api ("The host of a source is vetted",
 * "SOURCE_ALLOWED_NETWORKS narrows the hosts of sources") and runtime-configuration (SOURCE_ALLOWED_NETWORKS), written from
 *
 * Not covered: "a name that resolves to 169.254.169.254" (no DNS fixture in this suite; literals and `localhost` only) and "no
 * connection was made" (not observable from outside; the tests check the answer).
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const DB = new URL(DATABASE_URL);
const READER = { database: "pa_src", user: "pa_reader", password: "reader-test-only", schema: "crm", sslmode: "disable" };
const fields = (host: string, port = Number(DB.port || 5432)) => ({ host, port, ...READER });
const reg = (host: string) => ({ name: "Hardening", type: "postgres", ...fields(host) });
const isBlocked = (r: { status: number; body: Any }) => r.status === 422 && r.body?.error === "source_host_blocked";
const BLOCKED = ["169.254.169.254", "[fd00:ec2::254]", "169.254.1.1", "100.100.100.200", "0.0.0.0", "224.0.0.1", "240.0.0.1"];

let s: Service;
let n: Service;
/** The database's own address: 127.0.0.1 locally, the service container's address in CI. */
let dbAddress: string;
beforeAll(async () => {
  await createFixtures();
  s = await startService();
  dbAddress = (await lookup(DB.hostname, 4)).address;
  n = await startService({ SOURCE_ALLOWED_NETWORKS: `10.1.0.0/16, ${dbAddress}` }, { reset: false });
}, 180_000);
afterAll(async () => {
  await n?.stop();
  await s?.stop();
});

describe("the host of a source is vetted", () => {
  it("POST /sources/test refuses metadata, link-local, unspecified, multicast and reserved hosts with one body and no reason", async () => {
    const bodies: Any[] = [];
    for (const h of BLOCKED) {
      const r = await s.api("POST", "/api/v1/sources/test", fields(h));
      expect(isBlocked(r), `${h}: ${r.status} ${JSON.stringify(r.body)}`).toBe(true);
      expect(r.body).not.toHaveProperty("reason");
      expect(JSON.stringify(r.body)).not.toContain(h.replace(/[[\]]/g, ""));
      bodies.push(r.body);
    }
    for (const b of bodies) expect(b).toEqual(bodies[0]);
  });

  it("POST /sources refuses the same hosts, with the same body as the test route, and stores nothing", async () => {
    const t = await s.api("POST", "/api/v1/sources/test", fields("169.254.169.254"));
    for (const h of ["169.254.169.254", "[fd00:ec2::254]", "169.254.1.1"]) {
      const r = await s.api("POST", "/api/v1/sources", reg(h));
      expect(isBlocked(r), `${h}: ${r.status} ${JSON.stringify(r.body)}`).toBe(true);
      expect(r.body).toEqual(t.body);
    }
    const list = (await s.api("GET", "/api/v1/sources")).body as Any;
    expect(list.sources ?? list).toHaveLength(0);
  });

  it("loopback stays allowed and connects", async () => {
    const r = await s.api("POST", "/api/v1/sources/test", fields(DB.hostname));
    expect(isBlocked(r), JSON.stringify(r.body)).toBe(false);
    expect(r.status).toBe(200);
  });

  it("a private literal (10.0.0.5) is not source_host_blocked", async () => {
    const r = await s.api("POST", "/api/v1/sources/test", fields("10.0.0.5"));
    expect(isBlocked(r), JSON.stringify(r.body)).toBe(false);
  }, 90_000);
});

describe("SOURCE_ALLOWED_NETWORKS narrows the hosts", () => {
  it("with 10.1.0.0/16 and the database address: 10.2.0.1 and 203.0.113.5 are refused", async () => {
    for (const h of ["10.2.0.1", "203.0.113.5"]) {
      const r = await n.api("POST", "/api/v1/sources/test", fields(h));
      expect(isBlocked(r), `${h}: ${r.status} ${JSON.stringify(r.body)}`).toBe(true);
    }
  });

  it("an address inside the list (10.1.2.3) is not source_host_blocked", async () => {
    const r = await n.api("POST", "/api/v1/sources/test", fields("10.1.2.3"));
    expect(isBlocked(r), JSON.stringify(r.body)).toBe(false);
  }, 90_000);

  it("an address listed by itself still connects", async () => {
    const r = await n.api("POST", "/api/v1/sources/test", fields(dbAddress));
    expect(r.status, JSON.stringify(r.body)).toBe(200);
  });

  it("the refusal under narrowing has the same body as the metadata refusal", async () => {
    const a = await n.api("POST", "/api/v1/sources/test", fields("203.0.113.5"));
    const b = await n.api("POST", "/api/v1/sources/test", fields("169.254.169.254"));
    expect(isBlocked(a)).toBe(true);
    expect(a.body).toEqual(b.body);
  });
});

describe("a bad SOURCE_ALLOWED_NETWORKS stops the start", () => {
  const run = async (value: string) => {
    const p = spawnCli(["serve"], { DATABASE_URL, OLLAMA_HOST: "http://127.0.0.1:1", OLLAMA_MODEL: "m", PORT: String(await freePort()), SOURCE_ALLOWED_NETWORKS: value });
    const code = await Promise.race([p.exit, new Promise<"running">((r) => setTimeout(() => r("running"), 8000))]);
    if (code === "running") {
      p.child.kill("SIGKILL");
      await p.exit;
    }
    return { code, err: p.stderr() };
  };

  for (const v of ["169.254.0.0/16", "ten", "10.0.0.0/8,169.254.169.254"])
    it(`${v} exits 1 naming the variable`, async () => {
      const r = await run(v);
      expect(r.code).toBe(1);
      expect(r.err).toContain("SOURCE_ALLOWED_NETWORKS");
    }, 30_000);
});
