import net from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { createPostgresAdapter, defaultLimits, type PostgresConnection } from "../src/index.js";
import { READER_URL } from "./env.js";
import { Q_COUNT } from "./fixtures.js";

/** A TCP forwarder that goes silent for good (keeps every socket open) when the client sends `freezeOn`: a server that stopped answering. */
async function freezeProxy(freezeOn: string) {
  const target = new URL(READER_URL());
  const sockets = new Set<net.Socket>();
  let frozen = false;
  const server = net.createServer((client) => {
    const upstream = net.connect(Number(target.port), target.hostname);
    for (const s of [client, upstream]) {
      sockets.add(s);
      s.on("close", () => sockets.delete(s));
      s.on("error", () => s.destroy());
    }
    client.on("data", (d) => {
      if (!frozen && d.includes(freezeOn)) frozen = true;
      if (!frozen) upstream.write(d);
    });
    upstream.on("data", (d) => {
      if (!frozen) client.write(d);
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const u = new URL(READER_URL());
  u.port = String((server.address() as net.AddressInfo).port);
  return {
    url: u.toString(),
    close: () => {
      sockets.forEach((s) => s.destroy());
      server.close();
    },
  };
}

/** Fails fast with a readable message instead of waiting for the test timeout when the call never settles (audit L5). */
const settled = async <T>(p: Promise<T>, ms: number): Promise<{ at: number; value?: T; error?: unknown }> => {
  const start = Date.now();
  const never = Symbol("never");
  const r = await Promise.race([p.then((value) => ({ value }), (error: unknown) => ({ error })), new Promise<typeof never>((res) => setTimeout(() => res(never), ms))]);
  if (r === never) throw new Error(`still pending after ${ms} ms`);
  return { at: Date.now() - start, ...r };
};

const adapter = createPostgresAdapter();
let proxy: Awaited<ReturnType<typeof freezeProxy>> | undefined;
let conn: PostgresConnection | undefined;
afterEach(async () => {
  proxy?.close();
  proxy = undefined;
  await conn?.close();
  conn = undefined;
});

describe("a source server that stops answering (audit L5)", () => {
  it("a query that is never answered ends as a timeout after the statement timeout and a short grace", async () => {
    const schema = await adapter.introspect((conn = (await adapter.connect({ url: READER_URL(), schema: "fx" })) as PostgresConnection));
    await conn.close();
    proxy = await freezeProxy("paneloom_cursor");
    conn = (await adapter.connect({ url: proxy.url, schema: "fx" })) as PostgresConnection;
    const r = await settled(adapter.execute(conn, adapter.compile(Q_COUNT, schema), { ...defaultLimits, timeoutMs: 1000 }), 15_000);
    expect(r.error).toMatchObject({ code: "timeout" });
    expect(r.at).toBeGreaterThan(1000);
    expect(r.at).toBeLessThan(8000);
  }, 30_000);

  it("an aborted query that is never answered ends as cancelled within a short grace", async () => {
    const schema = await adapter.introspect((conn = (await adapter.connect({ url: READER_URL(), schema: "fx" })) as PostgresConnection));
    await conn.close();
    proxy = await freezeProxy("paneloom_cursor");
    conn = (await adapter.connect({ url: proxy.url, schema: "fx" })) as PostgresConnection;
    const ac = new AbortController();
    setTimeout(() => ac.abort(), 300);
    const r = await settled(adapter.execute(conn, adapter.compile(Q_COUNT, schema), { ...defaultLimits, timeoutMs: 60_000, signal: ac.signal }), 15_000);
    expect(r.error).toMatchObject({ code: "cancelled" });
    expect(r.at).toBeLessThan(5000);
  }, 30_000);

  it("a server that goes silent while connecting is a connection failure", async () => {
    proxy = await freezeProxy("pg_namespace");
    const r = await settled(adapter.connect({ url: proxy.url, schema: "fx" }), 25_000);
    expect(r.error).toMatchObject({ code: "connection_failed" });
    expect(r.at).toBeLessThan(15_000);
  }, 40_000);
});
