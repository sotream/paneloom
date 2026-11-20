// A server that completes the handshake and the session setup and then answers a statement with a request for a local file
// (`LOAD DATA LOCAL INFILE`). The client must neither read the file nor send a byte of it. In-process, no MySQL server needed.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import net from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DataError } from "../src/index.js";
import { MysqlConnection, openPool, poolOptions } from "../src/mysql/connection.js";
import { unsafeExecuteForTests } from "../src/testing/index.js";

const CANARY = "file-canary-7d2c1e";
let dir: string;
let file: string;
let server: net.Server;
let port = 0;
const received: Buffer[] = []; // every byte the client sent after the file request
let requested = 0;

const packet = (seq: number, payload: Buffer) => Buffer.concat([Buffer.from([payload.length & 0xff, (payload.length >> 8) & 0xff, (payload.length >> 16) & 0xff, seq]), payload]);
const OK = Buffer.from([0x00, 0x00, 0x00, 0x02, 0x00, 0x00, 0x00]);
const err = (msg: string) => Buffer.concat([Buffer.from([0xff, 0x28, 0x04, 0x23]), Buffer.from("42000"), Buffer.from(msg)]);

function handshake(): Buffer {
  const salt = Buffer.from("abcdefgh12345678901\0", "latin1"); // 8 + 12 + NUL
  return packet(0, Buffer.concat([
    Buffer.from([0x0a]), Buffer.from("8.4.0-hostile\0"), Buffer.from([1, 0, 0, 0]), salt.subarray(0, 8), Buffer.from([0]),
    Buffer.from([0x8d, 0xa2]), Buffer.from([45]), Buffer.from([2, 0]), Buffer.from([0x0a, 0x00]), Buffer.from([21]), Buffer.alloc(10),
    salt.subarray(8), Buffer.from("mysql_native_password\0"),
  ]));
}

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), "paneloom-hostile-"));
  file = join(dir, "secret.txt");
  writeFileSync(file, CANARY);
  server = net.createServer((sock) => {
    sock.on("error", () => undefined);
    let buf = Buffer.alloc(0);
    let stage: "hello" | "commands" | "afterRequest" = "hello";
    sock.write(handshake());
    sock.on("data", (d) => {
      buf = Buffer.concat([buf, Buffer.from(d)]);
      for (;;) {
        if (buf.length < 4) return;
        const len = buf[0]! | (buf[1]! << 8) | (buf[2]! << 16);
        if (buf.length < 4 + len) return;
        const seq = buf[3]!;
        const body = buf.subarray(4, 4 + len);
        buf = buf.subarray(4 + len);
        if (stage === "hello") {
          sock.write(packet(seq + 1, OK)); // any account is accepted
          stage = "commands";
        } else if (stage === "afterRequest") {
          received.push(Buffer.from(d));
          sock.write(packet(seq + 1, err("done")));
        } else if (body[0] === 0x03) {
          const text = body.subarray(1).toString();
          if (/^(SET|START|ROLLBACK|COMMIT)/i.test(text)) sock.write(packet(1, OK));
          else {
            requested++;
            stage = "afterRequest";
            sock.write(packet(1, Buffer.concat([Buffer.from([0xfb]), Buffer.from(file)])));
          }
        } else sock.write(packet(1, OK));
      }
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  port = (server.address() as net.AddressInfo).port;
});
afterAll(async () => {
  await new Promise<void>((r) => server.close(() => r()));
  rmSync(dir, { recursive: true, force: true });
});

describe("a hostile server that asks for a local file", () => {
  it("fails with a DataError, and nothing of the file is read or sent", async () => {
    const opts = poolOptions(`mysql://u:p@127.0.0.1:${port}/db`, undefined, 1);
    const { pool, sessions } = openPool(opts);
    const conn = new MysqlConnection(pool, opts, "db", "mysql", "8.4.0", sessions);
    try {
      await expect(unsafeExecuteForTests(conn, "SELECT 1")).rejects.toBeInstanceOf(DataError);
      expect(requested).toBe(1);
      // what the client sent in answer: first an empty packet (no file content); anything after is its own ROLLBACK
      const sent = Buffer.concat(received);
      expect(sent.toString("latin1")).not.toContain(CANARY);
      expect(sent[0]! | (sent[1]! << 8) | (sent[2]! << 16)).toBe(0);
    } finally {
      await conn.close();
    }
  });
  it("the client flag is off and no stream factory is set", () => {
    const o = poolOptions("mysql://u:p@h/db", undefined, 1) as Record<string, unknown>;
    expect(o["flags"]).toContain("-LOCAL_FILES");
    expect(o["infileStreamFactory"]).toBeUndefined();
  });
});
