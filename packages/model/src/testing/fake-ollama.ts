import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { Socket } from "node:net";

export type RecordedRequest = { method: string; path: string; headers: Record<string, string>; body: unknown };
export type FakeReply =
  | { content: string; model?: string; doneReason?: string; promptEvalCount?: number; evalCount?: number; delayMs?: number }
  | { status: number; body?: unknown; headers?: Record<string, string> }
  | { raw: string; status?: number }
  | { chunks: string[]; delayMs?: number }
  | { bytes: number }
  | { hang: true };
export type FakeOllamaOptions = {
  model?: string;
  tags?: string[];
  reply?: FakeReply | FakeReply[] | ((request: RecordedRequest, index: number) => FakeReply | Promise<FakeReply>);
};
export type FakeOllama = { url: string; requests: RecordedRequest[]; readonly connections: number; close(): Promise<void> };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** A local HTTP server that speaks the part of the Ollama API the client uses. For tests only. */
export async function startFakeOllama(options: FakeOllamaOptions = {}): Promise<FakeOllama> {
  const model = options.model ?? "m";
  const requests: RecordedRequest[] = [];
  const sockets = new Set<Socket>();
  let connections = 0;
  let chats = 0;

  const readBody = (req: IncomingMessage): Promise<string> =>
    new Promise((resolve) => {
      const parts: Buffer[] = [];
      req.on("data", (c: Buffer) => parts.push(c));
      req.on("end", () => resolve(Buffer.concat(parts).toString("utf8")));
      req.on("error", () => resolve(""));
    });

  const replyFor = async (rec: RecordedRequest, index: number): Promise<FakeReply> => {
    const r = options.reply;
    if (r === undefined) return { content: "{}" };
    if (typeof r === "function") return r(rec, index);
    if (Array.isArray(r)) return r[Math.min(index, r.length - 1)] ?? { content: "{}" };
    return r;
  };

  const send = (res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}) => {
    res.writeHead(status, { "content-type": "application/json", ...headers });
    res.end(typeof body === "string" ? body : JSON.stringify(body));
  };

  const server = createServer(async (req, res) => {
    const text = await readBody(req);
    const headers: Record<string, string> = {};
    for (const [k, v] of Object.entries(req.headers)) if (typeof v === "string") headers[k] = v;
    let body: unknown = text;
    if ((headers["content-type"] ?? "").includes("json")) {
      try {
        body = JSON.parse(text);
      } catch {
        body = text;
      }
    }
    const rec: RecordedRequest = { method: req.method ?? "", path: (req.url ?? "").split("?")[0] ?? "", headers, body };
    requests.push(rec);

    if (rec.method === "GET" && rec.path.endsWith("/api/tags")) {
      return send(res, 200, { models: (options.tags ?? [model]).map((name) => ({ name })) });
    }
    if (!(rec.method === "POST" && rec.path.endsWith("/api/chat"))) return send(res, 404, { error: "not found" });

    const reply = await replyFor(rec, chats++);
    if ("hang" in reply) return;
    if ("raw" in reply) return send(res, reply.status ?? 200, reply.raw);
    if ("status" in reply) return send(res, reply.status, reply.body ?? {}, reply.headers);
    if ("chunks" in reply) {
      res.writeHead(200, { "content-type": "application/json" });
      for (const c of reply.chunks) {
        res.write(c);
        if (reply.delayMs) await sleep(reply.delayMs);
      }
      return void res.end();
    }
    if ("bytes" in reply) {
      res.writeHead(200, { "content-type": "application/json" });
      let left = reply.bytes;
      let closed = false;
      res.on("close", () => (closed = true));
      while (left > 0 && !closed) {
        const n = Math.min(left, 64 * 1024);
        left -= n;
        if (!res.write("x".repeat(n))) await new Promise((r) => res.once("drain", r).once("close", r));
      }
      return void res.end();
    }
    if (reply.delayMs) await sleep(reply.delayMs);
    const m = reply.model ?? model;
    const tail: Record<string, unknown> = { model: m, done: true, done_reason: reply.doneReason ?? "stop" };
    if (reply.promptEvalCount !== undefined) tail["prompt_eval_count"] = reply.promptEvalCount;
    if (reply.evalCount !== undefined) tail["eval_count"] = reply.evalCount;
    if (typeof rec.body === "object" && rec.body !== null && (rec.body as { stream?: unknown }).stream === true) {
      res.writeHead(200, { "content-type": "application/x-ndjson" });
      for (let i = 0; i < reply.content.length; i += 8)
        res.write(JSON.stringify({ model: m, message: { role: "assistant", content: reply.content.slice(i, i + 8) }, done: false }) + "\n");
      return void res.end(JSON.stringify(tail) + "\n");
    }
    send(res, 200, { ...tail, message: { role: "assistant", content: reply.content } });
  });

  server.on("connection", (s) => {
    connections++;
    sockets.add(s);
    s.on("close", () => sockets.delete(s));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;

  return {
    url: `http://127.0.0.1:${port}`,
    requests,
    get connections() {
      return connections;
    },
    close: () =>
      new Promise<void>((resolve) => {
        for (const s of sockets) s.destroy();
        server.close(() => resolve());
      }),
  };
}
