import net from "node:net";
import tls from "node:tls";
import type { TestCert } from "./certs.js";

export type PgProxy = { port: number; close: () => Promise<void> };

/**
 * A listener on 127.0.0.1 in front of the real test database, in the way of a server that serves TLS (with `cert`) or not (without).
 * With a certificate it answers the SSL request with `S`, upgrades the client's socket and passes the decrypted bytes to the database over
 * plain TCP; a client that asks for no TLS is passed through as it is (the server allows both, like `host` in pg_hba.conf). Without a
 * certificate every byte is passed through, so the database itself answers `N` to an SSL request. No Docker is needed (the CI job has none).
 */
export async function startPgProxy(target: { host: string; port: number }, cert?: TestCert): Promise<PgProxy> {
  const sockets = new Set<net.Socket>();
  const track = (s: net.Socket) => {
    sockets.add(s);
    s.on("close", () => sockets.delete(s));
    s.on("error", () => undefined);
  };
  const server = net.createServer((client) => {
    track(client);
    const upstream = (first?: Buffer, from: net.Socket = client) => {
      const up = net.connect(target.port, target.host);
      track(up);
      if (first) up.write(first);
      from.pipe(up);
      up.pipe(from);
      up.on("close", () => from.destroy());
      from.on("close", () => up.destroy());
    };
    if (!cert) return upstream();
    client.once("data", (head: Buffer) => {
      if (head.length === 8 && head.readInt32BE(4) === 80877103) {
        client.write("S");
        const secure = new tls.TLSSocket(client, { isServer: true, key: cert.key, cert: cert.cert });
        track(secure);
        upstream(undefined, secure);
      } else upstream(head);
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    port: (server.address() as net.AddressInfo).port,
    close: () => {
      for (const s of sockets) s.destroy();
      return new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}
