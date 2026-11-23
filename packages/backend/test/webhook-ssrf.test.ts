import { describe, expect, it } from "vitest";
import { addressAllowed, classify, parseCidr, parseNetworks } from "../src/notify/address.js";
import { checkWebhookUrl, parseAllowedHosts } from "../src/notify/url.js";

const allowed = (raw: string) => {
  const r = parseAllowedHosts(raw);
  if (!r.ok) throw new Error(r.message);
  return r.hosts;
};
const net10 = (() => {
  const r = parseNetworks("10.20.0.0/16");
  if (!r.ok) throw new Error(r.message);
  return r.networks;
})();
const HOSTS = allowed("hooks.example.test,alerts.example.test:8443");

describe("the deny list", () => {
  it.each([
    "10.1.2.3", "10.0.0.0", "10.255.255.255", "172.16.0.1", "172.31.255.255", "192.168.0.9", "127.0.0.1", "127.255.255.255",
    "169.254.0.1", "169.254.169.254", "100.100.100.200", "100.64.0.1", "100.127.255.255", "0.0.0.0", "0.1.2.3", "255.255.255.255",
    "224.0.0.1", "240.0.0.1", "192.0.2.1", "198.51.100.7", "203.0.113.7", "198.18.0.1", "198.19.255.255", "192.0.0.8", "192.88.99.1",
    "::", "::1", "::7f00:1", "fd00:ec2::254", "fe80::1", "febf::1", "fc00::1", "fdff::1", "ff02::1", "fec0::1",
    "::ffff:127.0.0.1", "::ffff:7f00:1", "::ffff:10.0.0.1", "::ffff:a00:1", "::ffff:a9fe:a9fe", "::ffff:169.254.169.254", "0:0:0:0:0:ffff:7f00:1",
    "64:ff9b::7f00:1", "64:ff9b::10.0.0.1", "64:ff9b:1::1", "2002:7f00:1::", "2002:a00:1::1", "2001:0:4136:e378:8000:63bf:3fff:fdd2", "2001:db8::1", "100::1",
  ])("%s is refused", (a) => {
    expect(addressAllowed(a)).toBe(false);
    expect(addressAllowed(a, net10)).toBe(false);
  });

  it.each(["93.184.216.34", "1.1.1.1", "172.15.255.255", "172.32.0.0", "100.63.255.255", "100.128.0.0", "169.253.1.1", "11.0.0.1", "2606:2800:220:1:248:1893:25c8:1946", "2001:4860:4860::8888", "::ffff:93.184.216.34"])(
    "%s is public",
    (a) => {
      expect(classify(a)).toBe("public");
      expect(addressAllowed(a)).toBe(true);
    },
  );

  it("refuses text that is not an address", () => {
    for (const bad of ["", "example.test", "1.2.3", "::1::2", "0x7f.1"]) expect(classify(bad)).toBe("blocked");
  });
});

describe("WEBHOOK_ALLOWED_NETWORKS", () => {
  it("opens only the listed private range", () => {
    const r = parseNetworks("10.20.0.0/16");
    if (!r.ok) throw new Error(r.message);
    expect(addressAllowed("10.20.1.5", r.networks)).toBe(true);
    expect(addressAllowed("::ffff:10.20.1.5", r.networks)).toBe(true);
    expect(addressAllowed("10.30.1.5", r.networks)).toBe(false);
    expect(addressAllowed("169.254.169.254", r.networks)).toBe(false);
  });

  it("accepts a loopback and a unique-local entry", () => {
    for (const ok of ["127.0.0.1", "127.0.0.0/8", "::1", "fd12:3456::/32", "192.168.1.0/24", "172.16.0.0/12", "10.0.0.0/8"]) expect(parseNetworks(ok).ok, ok).toBe(true);
  });

  it.each(["169.254.0.0/16", "0.0.0.0/0", "::/0", "100.64.0.0/10", "169.254.169.254", "224.0.0.0/4", "0.0.0.0", "fe80::/10", "fd00:ec2::254", "fc00::/6", "10.0.0.0/7", "2002::/16", "64:ff9b::/96", "nope", "10.0.0.0/33"])(
    "%s is a configuration error",
    (e) => {
      expect(parseNetworks(e).ok).toBe(false);
    },
  );

  // a range that holds a metadata address is refused even inside fc00::/7; a mapped or 0.0.0.0/8 entry is never inside an allowed range
  it.each(["fc00::/7", "fd00::/8", "fd00:ec2::/32", "fd00:ec2::254/128", "169.254.169.254/32", "::ffff:127.0.0.1", "::ffff:10.0.0.0/104", "::ffff:a00:1", "0.0.0.0/8", "0.0.0.1", "10.0.0.0/8,fd00:ec2::/64"])(
    "%s is a configuration error (metadata, mapped, 0.0.0.0/8)",
    (e) => {
      expect(parseNetworks(e).ok).toBe(false);
    },
  );

  it("an opened range never opens a metadata or mapped-loopback address", () => {
    const r = parseNetworks("fd12:3456::/32,127.0.0.0/8");
    if (!r.ok) throw new Error(r.message);
    for (const a of ["169.254.169.254", "fd00:ec2::254", "::ffff:169.254.169.254", "0.0.0.0", "0.1.2.3"]) expect(addressAllowed(a, r.networks), a).toBe(false);
    for (const a of ["fd12:3456::9", "127.0.0.1", "::ffff:127.0.0.1"]) expect(addressAllowed(a, r.networks), a).toBe(true);
  });
});

describe("parseCidr, the one parser of every network list", () => {
  it("reads an address as a full-length range and a CIDR with its prefix", () => {
    expect(parseCidr("10.1.2.3")).toEqual({ bytes: [10, 1, 2, 3], bits: 32 });
    expect(parseCidr(" 0.0.0.0/8 ")).toEqual({ bytes: [0, 0, 0, 0], bits: 8 });
    expect(parseCidr("fd00:ec2::254")?.bits).toBe(128);
    expect(parseCidr("::ffff:127.0.0.1")?.bytes).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 255, 255, 127, 0, 0, 1]);
  });

  it.each(["", "nope", "10.0.0.0/33", "::1/129", "10.0.0.0/8/1", "10.0.0.0/x", "10.0.0.0/", "010.0.0.1", "1.2.3", "::1::2"])("refuses %j", (e) => {
    expect(parseCidr(e)).toBeUndefined();
  });
});

describe("the URL rules", () => {
  
  it.each([
    ["https://hooks.example.test/in/1", true],
    ["https://HOOKS.example.test./in/1", true],
    ["https://hooks.example.test:443/in/1", true],
    ["https://alerts.example.test:8443/x", true],
    ["http://hooks.example.test/", "scheme"],
    ["https://hooks.example.test:8443/", "port_not_allowed"],
    ["https://alerts.example.test/", "port_not_allowed"],
    ["https://hooks.example.test@evil.test/", "userinfo"],
    ["https://evil.test@hooks.example.test/", "userinfo"],
    ["https://user:pw@hooks.example.test/", "userinfo"],
    ["https://hooks.example.test/?token=1", "query"],
    ["https://hooks.example.test/?", "query"],
    ["https://hooks.example.test/#x", "query"],
    ["https://x.hooks.example.test/", "host_not_allowed"],
    ["https://hooks.example.test.evil.test/", "host_not_allowed"],
    ["https://hooks.example.test../", "host_not_allowed"],
    ["https://evil.test/hooks.example.test", "host_not_allowed"],
    ["https://2130706433/", "host_is_ip"],
    ["https://0177.0.0.1/", "host_is_ip"],
    ["https://017700000001/", "host_is_ip"],
    ["https://0x7f.1/", "host_is_ip"],
    ["https://0x7f000001/", "host_is_ip"],
    ["https://127.1/", "host_is_ip"],
    ["https://127.0.0.1./", "host_is_ip"],
    ["https://[::1]/", "host_is_ip"],
    ["https://[::ffff:7f00:1]/", "host_is_ip"],
    ["https://[::ffff:127.0.0.1]/", "host_is_ip"],
    ["https://[2002:7f00:1::]/", "host_is_ip"],
    ["https://[64:ff9b::7f00:1]/", "host_is_ip"],
    ["https://[2001:0:4136:e378:8000:63bf:3fff:fdd2]/", "host_is_ip"],
    ["ftp://hooks.example.test/", "scheme"],
    ["not a url", "invalid"],
    [`https://hooks.example.test/${"a".repeat(2030)}`, "too_long"],
  ] as const)("%s", (url, want) => {
    const r = checkWebhookUrl(url, HOSTS);
    if (want === true) expect(r.ok).toBe(true);
    else expect(r).toEqual({ ok: false, reason: want });
  });

  it("an escaped host name is the same name, and a 2048-character URL is the longest", () => {
    expect(checkWebhookUrl("https://exa%6dple.test/", allowed("example.test")).ok).toBe(true);
    // an entry with a trailing dot is the same name as the URL's host with or without one, in any case
    for (const url of ["https://upper.example.test/", "https://UPPER.Example.test./", "https://upper.example.test./x"]) expect(checkWebhookUrl(url, allowed("Upper.Example.Test.")).ok, url).toBe(true);
    expect(checkWebhookUrl("https://upper.example.test../", allowed("upper.example.test")).ok).toBe(false);
    const url = `https://hooks.example.test/${"a".repeat(2048 - 27)}`;
    expect(url.length).toBe(2048);
    expect(checkWebhookUrl(url, HOSTS).ok).toBe(true);
  });

  it("parses the host list and refuses what the spec forbids", () => {
    expect(allowed("Hooks.Example.test., a.test:444")).toEqual([{ host: "hooks.example.test", port: 443 }, { host: "a.test", port: 444 }]);
    // one trailing dot is removed and the entry is lower-cased; two dots, or a dot alone, are not a host
    expect(parseAllowedHosts("Upper.Example.Test.,hooks.example.test.:8443")).toEqual({ ok: true, hosts: [{ host: "upper.example.test", port: 443 }, { host: "hooks.example.test", port: 8443 }] });
    for (const bad of ["a.test..", ".", "a.test..:443", "..", "a..test"]) expect(parseAllowedHosts(bad).ok, bad).toBe(false);
    for (const bad of ["127.0.0.1", "[::1]", "2130706433", "*.example.test", "https://a.test", "a.test/x", "a.test:0", "a.test:99999", "a.test:x"]) expect(parseAllowedHosts(bad).ok, bad).toBe(false);
  });
});
