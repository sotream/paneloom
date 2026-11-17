// A MySQL-protocol server that completes the handshake and asks the client to switch to an authentication plugin it does not implement (what MariaDB's
// `ed25519` looks like to the driver). The routes answer 422 `auth_unsupported` with the plugin name, store nothing, and hold nothing else of the connection.
import net from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startService, type Service } from "./api-harness.js";
import { withClient } from "./helpers.js";

const packet = (seq: number, payload: Buffer) => Buffer.concat([Buffer.from([payload.length & 0xff, (payload.length >> 8) & 0xff, (payload.length >> 16) & 0xff, seq]), payload]);
const handshake = () => {
  const salt = Buffer.from("abcdefgh12345678901\0", "latin1");
  return packet(0, Buffer.concat([
    Buffer.from([0x0a]), Buffer.from("11.8.0-MariaDB\0"), Buffer.from([1, 0, 0, 0]), salt.subarray(0, 8), Buffer.from([0]),
    Buffer.from([0x8d, 0xa2]), Buffer.from([45]), Buffer.from([2, 0]), Buffer.from([0x0a, 0x00]), Buffer.from([21]), Buffer.alloc(10),
    salt.subarray(8), Buffer.from("mysql_native_password\0"),
  ]));
};
const PLUGIN = "x_plugin";

let server: net.Server;
let port = 0;
let svc: Service;
const sockets = new Set<net.Socket>();

beforeAll(async () => {
  server = net.createServer((sock) => {
    sockets.add(sock);
    sock.on("close", () => sockets.delete(sock));
    sock.on("error", () => undefined);
    let answered = false;
    sock.write(handshake());
    sock.on("data", () => {
      if (answered) return;
      answered = true;
      sock.write(packet(2, Buffer.concat([Buffer.from([0xfe]), Buffer.from(`${PLUGIN}\0`), Buffer.from("abcdefghijklmnopqrst\0")])));
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  port = (server.address() as net.AddressInfo).port;
  svc = await startService();
});
afterAll(async () => {
  await svc?.stop();
  for (const s of sockets) s.destroy();
  await new Promise<void>((r) => server.close(() => r()));
});

describe("an authentication plugin the client does not implement", () => {
  const body = () => ({ type: "mysql", host: "127.0.0.1", port, database: "db-canary", user: "user-canary", password: "pw-canary", sslmode: "disable" });
  it("the test route and the registration say auth_unsupported with the plugin, store nothing, and leak nothing", async () => {
    const test = await svc.api("POST", "/api/v1/sources/test", body());
    expect(test.status, JSON.stringify(test.body)).toBe(422);
    expect(test.body).toEqual({ error: "source_unreachable", message: "The data source could not be reached.", reason: "auth_unsupported", plugin: PLUGIN });
    const reg = await svc.api("POST", "/api/v1/sources", { ...body(), name: "Odd" });
    expect(reg.status).toBe(422);
    expect(reg.body).toEqual({ error: "source_unreachable", message: "The data source could not be reached.", reason: "auth_unsupported", plugin: PLUGIN });
    for (const r of [test, reg]) for (const canary of ["db-canary", "user-canary", "pw-canary", "127.0.0.1", "mysql://", "unknown plugin"]) expect(JSON.stringify(r.body)).not.toContain(canary);
    expect(await withClient(async (c) => (await c.query("SELECT count(*)::int AS n FROM sources")).rows[0].n)).toBe(0);
  });
});
