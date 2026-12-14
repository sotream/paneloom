import net from "node:net";

/**
 * A PostgreSQL wire fake for black-box tests of how a failed read of a source is answered. It listens on 127.0.0.1 and has a mode
 * that can be changed while it runs: `forward` pipes every connection to the real test database; `fail` speaks just enough of the protocol
 * (trust login, the session statements SET/BEGIN/COMMIT/ROLLBACK/RESET/SHOW/DISCARD answered, anything else refused with the given
 * SQLSTATE and a message that carries a canary) so that a source can be registered in `forward` and then fail like a source whose
 * catalog read is refused; `drop` closes every connection at once (a source that went away).
 */
export const DRIVER_CANARY = "CANARY-DRIVER-TEXT-relation-pg_class-denied";
export type FailingFake = { port: number; mode: (m: "forward" | "fail" | "drop", sqlstate?: string) => void; queries: string[]; close: () => Promise<void> };

const msg = (type: string, body: Buffer = Buffer.alloc(0)): Buffer => {
  const head = Buffer.alloc(5);
  head.write(type, 0);
  head.writeInt32BE(body.length + 4, 1);
  return Buffer.concat([head, body]);
};
const cstr = (s: string) => Buffer.concat([Buffer.from(s, "utf8"), Buffer.from([0])]);
const errorMsg = (code: string, text: string) => msg("E", Buffer.concat([Buffer.from("S"), cstr("ERROR"), Buffer.from("V"), cstr("ERROR"), Buffer.from("C"), cstr(code), Buffer.from("M"), cstr(text), Buffer.from([0])]));
const ready = msg("Z", Buffer.from("I"));
const SESSION = /^\s*(set|begin|commit|rollback|reset|show|discard|start|end)\b/i;

export async function startFailingFake(target: { host: string; port: number }): Promise<FailingFake> {
  let mode: "forward" | "fail" | "drop" = "forward";
  let sqlstate = "XX000";
  const sockets = new Set<net.Socket>();
  const queries: string[] = [];
  const server = net.createServer((client) => {
    sockets.add(client);
    client.on("close", () => sockets.delete(client));
    client.on("error", () => undefined);
    if (mode === "drop") return void client.destroy();
    if (mode === "forward") {
      const up = net.connect(target.port, target.host);
      sockets.add(up);
      up.on("error", () => client.destroy());
      client.on("error", () => up.destroy());
      client.pipe(up);
      up.pipe(client);
      up.on("close", () => client.destroy());
      client.on("close", () => up.destroy());
      return;
    }
    let buf = Buffer.alloc(0);
    let started = false;
    let skipping = false;
    const fail = () => errorMsg(sqlstate, DRIVER_CANARY);
    client.on("data", (d: Buffer) => {
      buf = Buffer.concat([buf, d]);
      for (;;) {
        if (!started) {
          if (buf.length < 8) return;
          const len = buf.readInt32BE(0);
          if (buf.length < len) return;
          const code = buf.readInt32BE(4);
          buf = buf.subarray(len);
          if (code === 80877103) {
            client.write(Buffer.from("N"));
            continue;
          }
          started = true;
          client.write(Buffer.concat([msg("R", Buffer.from([0, 0, 0, 0])), msg("S", Buffer.concat([cstr("server_version"), cstr("16.0")])), msg("K", Buffer.alloc(8)), ready]));
          continue;
        }
        if (buf.length < 5) return;
        const len = buf.readInt32BE(1);
        if (buf.length < len + 1) return;
        const type = String.fromCharCode(buf[0]!);
        const body = buf.subarray(5, len + 1);
        buf = buf.subarray(len + 1);
        if (type === "X") return void client.end();
        if (type === "Q") {
          const text = body.toString("utf8", 0, body.indexOf(0));
          queries.push(text);
          client.write(SESSION.test(text) ? Buffer.concat([msg("C", cstr("SET")), ready]) : Buffer.concat([fail(), ready]));
        } else if (type === "P") {
          const afterName = body.indexOf(0) + 1;
          const text = body.toString("utf8", afterName, body.indexOf(0, afterName));
          queries.push(text);
          if (SESSION.test(text)) client.write(msg("1"));
          else {
            skipping = true;
            client.write(fail());
          }
        } else if (type === "B") {
          if (!skipping) client.write(msg("2"));
        } else if (type === "D") {
          if (!skipping) client.write(body[0] === 0x53 ? Buffer.concat([msg("t", Buffer.from([0, 0])), msg("n")]) : msg("n"));
        } else if (type === "E") {
          if (!skipping) client.write(msg("C", cstr("SET")));
        } else if (type === "S") {
          skipping = false;
          client.write(ready);
        }
      }
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const port = (server.address() as net.AddressInfo).port;
  return {
    port,
    queries,
    mode: (m, code) => {
      mode = m;
      if (code) sqlstate = code;
      // the connections of the earlier mode are dropped, so a pooled one cannot answer in the old way
      for (const s of sockets) s.destroy();
    },
    close: async () => {
      for (const s of sockets) s.destroy();
      await new Promise<void>((r) => server.close(() => r()));
    },
  };
}
