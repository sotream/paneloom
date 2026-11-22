import { describe, expect, it, vi } from "vitest";
import type { Trace } from "@paneloom/model";
import { settleTokens, type Reservation } from "../src/api/budgets.js";
import type { ApiDeps } from "../src/api/context.js";

const attempt = { n: 1, promptId: "generate@1", durationMs: 1, promptChars: 1, outcome: "valid", usage: { inputTokens: 100, outputTokens: 50 } };
const selection = { promptId: "select@2", via: "model", outcome: "tables", durationMs: 7, promptChars: 9, catalogTables: 120, catalogOmitted: 0, chosen: 2, sent: 2, total: 120, usage: { inputTokens: 1000, outputTokens: 20 } };
const trace = (over: Partial<Trace> = {}) => ({ flow: "generate", provider: "p", model: "m", promptIds: ["select@2", "generate@1"], attempts: [attempt], totalMs: 1, promptTruncated: false, selection, ...over }) as unknown as Trace;

function setup() {
  const record = vi.fn(async () => undefined);
  const modelTokens = vi.fn();
  const info = vi.fn();
  const deps = { log: { info }, metrics: { modelTokens }, limits: { budgets: { record } } } as unknown as ApiDeps;
  return { deps, record, modelTokens, info };
}
const reservation: Reservation = { actorId: "a", amount: 8000 };

describe("settleTokens with a selection call", () => {
  it("counts the usage of the selection call and of the attempts", async () => {
    const s = setup();
    await settleTokens(s.deps, reservation, trace());
    expect(s.modelTokens).toHaveBeenCalledWith(1100, 70);
    expect(s.record).toHaveBeenCalledWith("model_tokens", "a", 1170 - 8000);
  });

  it("counts the attempts alone without a selection, and logs no selection line", async () => {
    const s = setup();
    await settleTokens(s.deps, reservation, trace({ selection: undefined }));
    expect(s.modelTokens).toHaveBeenCalledWith(100, 50);
    expect(s.info).not.toHaveBeenCalled();
  });

  it("logs counts only: via, sent, total and the duration", async () => {
    const s = setup();
    await settleTokens(s.deps, reservation, trace());
    expect(s.info).toHaveBeenCalledWith({ selection: { via: "model", sent: 2, total: 120, durationMs: 7 } }, "table selection");
  });
});
