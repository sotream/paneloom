import { readFile, realpath } from "node:fs/promises";
import { join, sep } from "node:path";
import type { FastifyInstance, FastifyReply } from "fastify";

const TYPES: Record<string, string> = {
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json",
  ".map": "application/json",
  ".woff2": "font/woff2",
  ".png": "image/png",
  ".ico": "image/x-icon",
};

const CSP =
  "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";

const typeOf = (name: string): string => TYPES[name.slice(name.lastIndexOf(".")).toLowerCase()] ?? "application/octet-stream";

/** Serves the built app: `/`, `/index.html`, `/favicon.svg` and `/assets/*`, nothing else, no credential. */
export function registerStatic(app: FastifyInstance, dir: string): void {
  const rootReal = realpath(dir);

  /** Reads `rel` below `dir`, or undefined for anything that is missing, a directory, or leaves `dir` (links included). */
  async function read(rel: string): Promise<Buffer | undefined> {
    if (rel === "" || /[\0\\]/.test(rel) || rel.split("/").some((s) => s === "" || s === "." || s === "..")) return undefined;
    try {
      const root = await rootReal;
      const real = await realpath(join(root, rel));
      if (!real.startsWith(root + sep)) return undefined;
      return await readFile(real);
    } catch {
      return undefined; // missing, or a directory (EISDIR)
    }
  }

  const send = async (reply: FastifyReply, rel: string, headers: Record<string, string>) => {
    const body = await read(rel);
    if (!body) return reply.code(404).send({ error: "not_found" });
    return reply.headers({ "content-type": typeOf(rel), ...headers }).send(body);
  };

  const page = (_req: unknown, reply: FastifyReply) =>
    send(reply, "index.html", {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-cache",
      "content-security-policy": CSP,
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer",
      "x-frame-options": "DENY",
    });
  const file = (rel: string, cache: string) => (_req: unknown, reply: FastifyReply) =>
    send(reply, rel, { "cache-control": cache, "x-content-type-options": "nosniff" });
  const notAllowed = async (_req: unknown, reply: FastifyReply) =>
    reply.code(405).header("allow", "GET, HEAD").send({ error: "method_not_allowed" });
  const other = ["DELETE", "OPTIONS", "PATCH", "POST", "PUT"] as const;

  for (const url of ["/", "/index.html"]) {
    app.get(url, page);
    app.route({ method: [...other], url, handler: notAllowed });
  }
  const immutable = "public, max-age=31536000, immutable"; // hashed files only
  app.get("/favicon.svg", file("favicon.svg", "public, max-age=86400")); // unhashed: a changed file must show within a day
  app.get("/assets/*", (req, reply) => file(`assets/${(req.params as { "*": string })["*"]}`, immutable)(req, reply));
  for (const url of ["/favicon.svg", "/assets/*"]) app.route({ method: [...other], url, handler: notAllowed });
}
