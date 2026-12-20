import { createDecipheriv } from "node:crypto";
import net from "node:net";
import tls from "node:tls";
import type { TestCert } from "./certs.js";

/**
 * Small PostgreSQL wire fakes for black-box tests of the connection reasons. Each listens on 127.0.0.1 and records what it sees.
 * They speak only the first message of the protocol: the SSL request (8 bytes, code 80877103) and the startup message.
 */
export type Fake = { port: number; connections: number; closed: number; sslRequests: number; close: () => Promise<void> };

const SSL_REQUEST = 80877103;

/** An ErrorResponse message as a server sends it before authentication. */
export function errorResponse(code: string, message: string): Buffer {
  const field = (t: string, v: string) => Buffer.concat([Buffer.from(t), Buffer.from(v, "utf8"), Buffer.from([0])]);
  const body = Buffer.concat([field("S", "FATAL"), field("V", "FATAL"), field("C", code), field("M", message), Buffer.from([0])]);
  const head = Buffer.alloc(5);
  head.write("E", 0);
  head.writeInt32BE(body.length + 4, 1);
  return Buffer.concat([head, body]);
}

type Mode =
  /** Answers `N` to an SSL request (no TLS), then refuses the startup with this error. */
  | { kind: "error"; code: string; message: string }
  /** Accepts the TCP connection and never sends a byte. */
  | { kind: "silent" }
  /** Answers `S` to an SSL request and then sends bytes that are not TLS. */
  | { kind: "bad-tls" }
  /** Requires TLS: an SSL request is upgraded with `cert` and forwarded to `target`; a plain startup gets the hostssl-only refusal. */
  | { kind: "tls-only"; cert: TestCert; target: Target }
  /** Allows both: an SSL request is upgraded with `cert`, a plain startup is forwarded as it is. */
  | { kind: "tls-optional"; cert: TestCert; target: Target }
  /** Forwards every byte: the target itself answers (the test database has no TLS, so it answers `N`). */
  | { kind: "forward"; target: Target };
type Target = { host: string; port: number };

export async function startFake(mode: Mode): Promise<Fake> {
  const sockets = new Set<net.Socket>();
  const self: Fake = { port: 0, connections: 0, closed: 0, sslRequests: 0, close: async () => undefined };
  const server = net.createServer((client) => {
    self.connections++;
    sockets.add(client);
    client.on("close", () => {
      self.closed++;
      sockets.delete(client);
    });
    client.on("error", () => undefined);
    if (mode.kind === "silent") return;
    const pipeTo = (from: net.Socket, first?: Buffer) => {
      const t = (mode as { target: Target }).target;
      const up = net.connect(t.port, t.host);
      sockets.add(up);
      up.on("error", () => undefined);
      if (first && first.length) up.write(first);
      from.pipe(up);
      up.pipe(from);
      up.on("close", () => from.destroy());
      from.on("close", () => up.destroy());
    };
    if (mode.kind === "forward") return pipeTo(client);
    let buf = Buffer.alloc(0);
    const onData = (d: Buffer) => {
      buf = Buffer.concat([buf, d]);
      if (buf.length < 8) return;
      const len = buf.readInt32BE(0);
      if (buf.length < len) return;
      const first = buf.subarray(0, len);
      buf = buf.subarray(len);
      const isSsl = len === 8 && first.readInt32BE(4) === SSL_REQUEST;
      if (isSsl) self.sslRequests++;
      if (mode.kind === "error") {
        if (isSsl) return void client.write("N");
        return void client.end(errorResponse(mode.code, mode.message));
      }
      if (mode.kind === "bad-tls") {
        if (isSsl) {
          client.removeListener("data", onData);
          client.write("S");
          // later, so the client has started its handshake: the bytes then fail the handshake itself
          client.once("data", () => client.write("HTTP/1.1 400 Bad Request\r\nContent-Length: 0\r\n\r\n".repeat(4)));
          return;
        }
        return void client.end(errorResponse("08P01", "expected SSL request"));
      }
      // tls-only, tls-optional
      if (!isSsl) {
        if (mode.kind === "tls-optional") {
          client.removeListener("data", onData);
          return pipeTo(client, Buffer.concat([first, buf]));
        }
        return void client.end(errorResponse("28000", 'no pg_hba.conf entry for host "127.0.0.1", user "someone", database "somedb", no encryption'));
      }
      client.removeListener("data", onData);
      client.write("S");
      const secure = new tls.TLSSocket(client, { isServer: true, key: mode.cert.key, cert: mode.cert.cert });
      secure.on("error", () => undefined);
      pipeTo(secure);
    };
    client.on("data", onData);
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  self.port = (server.address() as net.AddressInfo).port;
  // the same port on ::1 too, so `localhost` and `[::1]` reach it whichever address the name resolves to first
  const server6 = net.createServer((c) => server.emit("connection", c));
  const has6 = await new Promise<boolean>((r) => {
    server6.once("error", () => r(false));
    server6.listen(self.port, "::1", () => r(true));
  });
  self.close = async () => {
    for (const s of sockets) s.destroy();
    await new Promise<void>((r) => server.close(() => r()));
    if (has6) await new Promise<void>((r) => server6.close(() => r()));
  };
  return self;
}

/** Opens a value sealed as `secrets` says: `v1.<iv>.<data+tag>`, base64url, AES-256-GCM, the key the 64 hex characters of SECRET_KEY. */
export function openSealed(sealed: string, keyHex: string, aad: string): string {
  // v2.<kid>.<iv>.<data> is the format of a new value (secret-key-rotation); v1.<iv>.<data> is read as the spec says an old value still opens.
  const parts = sealed.split(".");
  const [v, iv, data] = parts[0] === "v2" ? [parts[0], parts[2], parts[3]] : parts;
  if ((v !== "v1" && v !== "v2") || (v === "v1" && parts.length !== 3) || (v === "v2" && parts.length !== 4) || !iv || !data) throw new Error("not a sealed value");
  const raw = Buffer.from(data, "base64url");
  const d = createDecipheriv("aes-256-gcm", Buffer.from(keyHex, "hex"), Buffer.from(iv, "base64url"));
  d.setAAD(Buffer.from(aad, "utf8"));
  d.setAuthTag(raw.subarray(raw.length - 16));
  return Buffer.concat([d.update(raw.subarray(0, raw.length - 16)), d.final()]).toString("utf8");
}
