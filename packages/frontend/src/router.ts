export type Route =
  | { name: "root" }
  | { name: "sources" }
  | { name: "source"; id: string }
  | { name: "build"; id?: string }
  | { name: "dashboards" }
  | { name: "settings" }
  | { name: "access" }
  | { name: "notfound" };

export function parseHash(hash: string): Route {
  const parts = hash.replace(/^#\/?/, "").split("/").filter(Boolean).map(decodeURIComponent);
  const [a, b, ...more] = parts;
  if (a === undefined) return { name: "root" };
  if (more.length) return { name: "notfound" };
  if (a === "sources") return b === undefined ? { name: "sources" } : { name: "source", id: b };
  if (a === "build") return b === undefined ? { name: "build" } : { name: "build", id: b };
  if (b === undefined && (a === "dashboards" || a === "settings" || a === "access")) return { name: a };
  return { name: "notfound" };
}
