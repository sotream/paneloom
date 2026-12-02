import { describe, expect, it } from "vitest";
import { insertAudit, type AuditEntry } from "../src/api/access.js";

// audit-log "A rejected entry names its reason": the class is written with a rejected entry and with no other.
const base: AuditEntry = { kind: "run", status: "rejected", durationMs: 0, sourceId: null, dashboardId: null };
async function written(e: AuditEntry): Promise<unknown> {
  let args: unknown[] = [];
  await insertAudit({ query: async (_t, v) => void (args = v) }, e);
  return args[args.length - 1];
}

describe("insertAudit reason", () => {
  it("writes the class of a rejected entry", async () => {
    expect(await written({ ...base, reason: "budget_exceeded" })).toBe("budget_exceeded");
    expect(await written({ ...base, reason: "query_rejected" })).toBe("query_rejected");
  });
  it("writes none for a rejected entry without one, and none for another status", async () => {
    expect(await written(base)).toBeNull();
    expect(await written({ ...base, status: "ok", reason: "query_rejected" })).toBeNull();
    expect(await written({ ...base, status: "refused" })).toBeNull();
  });
});
