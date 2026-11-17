import net from "node:net";
import tls from "node:tls";
import type { TestCert } from "./certs.js";

export type Seen = {
  /** The client asked for TLS before the startup message. */
  sslRequest: boolean;
  /** The startup parameters (`user`, `database`, ...) of each connection that got that far. */
  startup: Record<string, string>[];
  /** The passwords the client sent, when the server asked (`askPassword`). */
  passwords: string[];
};
export type FakePg = { port: number; seen: Seen; close: () => Promise<void> };

const cstr = (s: string) => Buffer.concat([Buffer.from(s, "utf8"), Buffer.from([0])]);
const message = (type: string, body: Buffer) => {
  const head = Buffer.alloc(5);
  head.write(type, 0, "latin1");
  head.writeInt32BE(body.length + 4, 1);
  return Buffer.concat([head, body]);
};
const authError = () => message("E", Buffer.concat([cstr("SFATAL"), cstr("C28P01"), cstr("Mpassword authentication failed"), Buffer.from([0])]));

/**
 * A listener that speaks just enough of the PostgreSQL startup to see what a client sends: it answers the SSL request with `S` (and
 * upgrades with `cert`) or with `N`, reads the startup message, optionally asks for a clear-text password, and then answers with an
 * authentication error. Nothing is ever authenticated, so a client that reaches `startup` got past the TLS handshake.
 */
export async function startFakePg(opts: { cert?: TestCert; askPassword?: boolean; host?: string } = {}): Promise<FakePg> {
  const seen: Seen = { sslRequest: false, startup: [], passwords: [] };
  const sockets = new Set<net.Socket>();
  const server = net.createServer((raw) => {
    sockets.add(raw);
    raw.on("close", () => sockets.delete(raw));
    raw.on("error", () => undefined);
    let sock: net.Socket = raw;
    let buf = Buffer.alloc(0);
    let stage: "first" | "startup" | "password" = "first";
    const step = (): void => {
      if (stage === "password") {
        if (buf.length < 5) return;
        const len = buf.readInt32BE(1);
        if (buf.length < 1 + len) return;
        seen.passwords.push(buf.subarray(5, 1 + len - 1).toString("utf8"));
        sock.write(authError());
        return;
      }
      if (buf.length < 8) return;
      const len = buf.readInt32BE(0);
      const code = buf.readInt32BE(4);
      if (buf.length < len) return;
      if (stage === "first" && code === 80877103) {
        seen.sslRequest = true;
        buf = Buffer.alloc(0);
        if (!opts.cert) {
          sock.write("N");
          stage = "startup";
          return;
        }
        sock.write("S");
        raw.removeListener("data", onData);
        const t = new tls.TLSSocket(raw, { isServer: true, key: opts.cert.key, cert: opts.cert.cert });
        t.on("error", () => undefined);
        t.on("data", onData);
        sock = t;
        stage = "startup";
        return;
      }
      const parts = buf.subarray(8, len).toString("utf8").split("\0");
      const params: Record<string, string> = {};
      for (let i = 0; i + 1 < parts.length; i += 2) if (parts[i]) params[parts[i]!] = parts[i + 1]!;
      seen.startup.push(params);
      buf = Buffer.alloc(0);
      if (opts.askPassword) {
        stage = "password";
        sock.write(message("R", Buffer.from([0, 0, 0, 3])));
      } else sock.write(authError());
    };
    const onData = (d: Buffer): void => {
      buf = Buffer.concat([buf, d]);
      step();
    };
    raw.on("data", onData);
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, opts.host ?? "127.0.0.1", resolve);
  });
  const port = (server.address() as net.AddressInfo).port;
  return {
    port,
    seen,
    close: () => {
      for (const s of sockets) s.destroy();
      return new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}
