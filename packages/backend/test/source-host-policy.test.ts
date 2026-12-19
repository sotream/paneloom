import { describe, expect, it } from "vitest";
import { ApiError } from "../src/api/util.js";
import { assertSourceHost, hostOfUrl } from "../src/api/connection.js";
import { parseSourceNetworks, sourceHostNarrowed, sourceHostRefused } from "../src/notify/address.js";
import { ConfigError, loadConfig } from "../src/config.js";

describe("sourceHostRefused", () => {
  it.each([
    "169.254.169.254", "169.254.1.1", "100.100.100.200", "fd00:ec2::254", "fe80::1", "0.0.0.0", "0.1.2.3", "::", "224.0.0.1", "239.1.1.1", "ff02::1", "240.0.0.1", "255.255.255.255",
    "::ffff:169.254.169.254", "::ffff:a9fe:a9fe", "not an address",
  ])("refuses %s", (a) => expect(sourceHostRefused(a)).toBe(true));

  it.each(["127.0.0.1", "::1", "10.0.0.5", "172.18.0.2", "192.168.1.1", "100.64.0.1", "fd12::1", "8.8.8.8", "2606:4700::1", "::ffff:10.0.0.5"])("allows %s", (a) =>
    expect(sourceHostRefused(a)).toBe(false));
});

describe("SOURCE_ALLOWED_NETWORKS", () => {
  const nets = (raw: string) => {
    const r = parseSourceNetworks(raw);
    if (!r.ok) throw new Error("bad");
    return r.networks;
  };
  it("narrows to the list", () => {
    const n = nets("10.1.0.0/16");
    expect(sourceHostNarrowed("10.1.2.3", n)).toBe(true);
    expect(sourceHostNarrowed("10.2.0.1", n)).toBe(false);
    expect(sourceHostNarrowed("203.0.113.5", n)).toBe(false);
    expect(sourceHostNarrowed("203.0.113.5", undefined)).toBe(true);
  });
  it.each(["169.254.0.0/16", "ten", "fd00::/8", "0.0.0.0/0", "10.0.0.0/33"])("rejects %s", (raw) => expect(parseSourceNetworks(raw).ok).toBe(false));
  it("config stops the start naming the variable", () => {
    const env = { DATABASE_URL: "postgres://u:p@db.example/paneloom", AUTH_TOKEN: "test-token-Zk3qR9vLm2XwP7aB", SECRET_KEY: "9f2c41e7a6b05d38c1e4f7a29b60d3857ce1a4f0b92d6783e5c0a1d4f8b3726e" };
    for (const v of ["169.254.0.0/16", "ten"]) {
      try {
        loadConfig({ ...env, SOURCE_ALLOWED_NETWORKS: v }, "serve");
        throw new Error("expected ConfigError");
      } catch (e) {
        expect(e).toBeInstanceOf(ConfigError);
        expect((e as ConfigError).format()).toContain("SOURCE_ALLOWED_NETWORKS");
      }
    }
    expect(loadConfig({ ...env, SOURCE_ALLOWED_NETWORKS: "10.0.0.0/8, 192.168.0.1" }, "serve").sourceAllowedNetworks).toHaveLength(2);
  });
});

describe("assertSourceHost", () => {
  const refused = async (h: string, n?: Parameters<typeof assertSourceHost>[1]) =>
    assertSourceHost(h, n).then(() => undefined, (e: unknown) => e);
  it.each(["169.254.169.254", "[fd00:ec2::254]", "169.254.1.1"])("refuses %s with one fixed body", async (h) => {
    const e = await refused(h);
    expect(e).toBeInstanceOf(ApiError);
    expect(e).toMatchObject({ status: 422, code: "source_host_blocked", message: "This host cannot be used as a source." });
  });
  it("allows loopback and private literals, and a name that does not resolve", async () => {
    for (const h of ["127.0.0.1", "10.0.0.5", "localhost", "no-such-host.invalid"]) expect(await refused(h)).toBeUndefined();
  });
  it("applies the narrowing", async () => {
    const r = parseSourceNetworks("10.1.0.0/16");
    if (!r.ok) throw new Error("bad");
    expect(await refused("10.1.2.3", r.networks)).toBeUndefined();
    expect(await refused("10.2.0.1", r.networks)).toBeInstanceOf(ApiError);
  });
  it("reads the host of a stored url", () => {
    expect(hostOfUrl("postgres", "postgresql://u:p@[::1]:5432/d?sslmode=disable")).toBe("::1");
    expect(hostOfUrl("mysql", "mysql://u:p@db.example:3306/d?sslmode=disable")).toBe("db.example");
  });
  const nets10 = (() => {
    const r = parseSourceNetworks("10.0.0.0/8");
    if (!r.ok) throw new Error("bad");
    return r.networks;
  })();
  it("with SOURCE_ALLOWED_NETWORKS a failed or empty lookup is refused; without it, it passes", async () => {
    const fail = async () => { throw new Error("ENOTFOUND"); };
    const none = async () => [] as string[];
    expect(await refused("gone.example", nets10)).toBeInstanceOf(ApiError);
    expect(await assertSourceHost("gone.example", nets10, fail).then(() => "ok", (e: unknown) => e)).toMatchObject({ code: "source_host_blocked" });
    expect(await assertSourceHost("gone.example", nets10, none).then(() => "ok", (e: unknown) => e)).toMatchObject({ code: "source_host_blocked" });
    expect(await assertSourceHost("gone.example", undefined, fail)).toBeUndefined();
    expect(await assertSourceHost("gone.example", undefined, none)).toBeUndefined();
  });
  it("a lookup that takes too long counts as no answer", async () => {
    const slow = () => new Promise<string[]>(() => undefined);
    expect(await assertSourceHost("slow.example", undefined, slow, 20)).toBeUndefined();
    expect(await assertSourceHost("slow.example", nets10, slow, 20).then(() => "ok", (e: unknown) => e)).toMatchObject({ code: "source_host_blocked" });
  });
});
