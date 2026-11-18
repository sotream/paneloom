import dns from "node:dns";
import { afterEach, describe, expect, it, vi } from "vitest";
import { sendEmail } from "../src/notify/smtp.js";
import { fakeSmtp, type FakeSmtp } from "./smtp-server.js";

let server: FakeSmtp | undefined;
afterEach(() => {
  vi.restoreAllMocks();
  server?.close();
  server = undefined;
});

describe("SMTP host resolution", () => {
  it("a name is resolved by the system resolver: a DNS server answering `localhost` with another address does not reroute the mail", async () => {
    server = await fakeSmtp({ mode: "none" });
    // what a router's resolver does on some networks: the library's DNS query for `localhost` gets a non-loopback address (TEST-NET-1, never routed)
    vi.spyOn(dns.Resolver.prototype, "resolve4").mockImplementation(((_h: string, cb: (e: null, a: string[]) => void) => cb(null, ["192.0.2.1"])) as never);
    const r = await sendEmail(
      { host: "localhost", port: server.port, tls: "none", from: "alerts@example.test", allowedDomains: [], timeoutMs: 15_000 },
      { to: "bob@example.test", subject: "[Paneloom] Alert triggered: CPU", text: "Dashboard: Ops\r\n", deliveryId: "del-1" },
    );
    expect(r).toEqual({ status: "sent", class: "sent", final: false });
    expect(server.messages).toHaveLength(1);
  });
});
