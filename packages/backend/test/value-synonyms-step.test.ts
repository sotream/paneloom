import { afterEach, describe, expect, it, vi } from "vitest";
import { createScriptedProvider, ModelError } from "@paneloom/model";

const read = vi.hoisted(() => ({ rows: [{ value: "Kyiv", rows: 3 }, { value: "Kiev", rows: 2 }] as { value: string; rows: number }[] }));
vi.mock("../src/api/access.js", async (orig) => ({ ...(await orig<typeof import("../src/api/access.js")>()), withSource: async (_d: unknown, _s: unknown, fn: (c: unknown) => unknown) => fn({}) }));
vi.mock("../src/api/context.js", async (orig) => ({
  ...(await orig<typeof import("../src/api/context.js")>()),
  adapterFor: () => ({ uniqueColumns: async () => [], readValues: async () => read.rows }),
}));
const reserve = vi.hoisted(() => vi.fn());
vi.mock("../src/api/budgets.js", () => ({ reserveModelTokens: reserve }));
const { synonymFinding, synonymCache, SynonymCache } = await import("../src/api/synonyms.js");

const schema = { namespace: "n", truncated: false, tables: [{ name: "t", kind: "table", columns: [{ name: "city", type: "text" }] }] };
const wanted = [{ table: "t", column: "city" }];
const settings = { categoryValues: true, redactColumns: [] };
const mk = (provider: unknown, allowRemote = false) => ({
  provider, config: { model: { allowRemote } }, metrics: { modelTokens: () => undefined }, log: { warn: () => undefined },
  limits: { budgets: { record: async () => undefined } },
});
const run = (deps: unknown, ctx = {}) => synonymFinding(deps as never, { id: "s1" } as never, schema as never, wanted, settings as never, [], ctx);
const key = () => SynonymCache.key("s1", "t", "city", ["Kiev", "Kyiv"]);

afterEach(() => {
  synonymCache.clear();
  reserve.mockReset();
  vi.useRealTimers();
});

describe("the whole AI step has one total deadline", () => {
  it("past 8 seconds: no finding, nothing cached, the call is cut off", async () => {
    vi.useFakeTimers();
    reserve.mockResolvedValue({ actorId: "a", amount: 0 });
    let aborted = false;
    const provider = createScriptedProvider({ responses: [(_r, call) => new Promise((_res, rej) => call.signal?.addEventListener("abort", () => { aborted = true; rej(new Error("x")); }))] });
    const p = run(mk(provider));
    let done = false;
    void p.then(() => (done = true));
    await vi.advanceTimersByTimeAsync(7999);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(2);
    expect(await p).toBeUndefined();
    expect(aborted).toBe(true);
    expect(synonymCache.get(key())).toBeUndefined();
  });

  it("a slow read counts against the same deadline", async () => {
    vi.useFakeTimers();
    const p = run(mk(createScriptedProvider({ responses: [] })), { deadlineMs: 100, skip: () => new Promise(() => undefined) });
    await vi.advanceTimersByTimeAsync(101);
    expect(await p).toBeUndefined();
  });
});

describe("what is cached as failed", () => {
  it("a provider failure is cached as failed", async () => {
    reserve.mockResolvedValue({ actorId: "a", amount: 0 });
    const provider = createScriptedProvider({ responses: [new ModelError("provider_http_error", "x")] });
    expect(await run(mk(provider))).toBeUndefined();
    expect(synonymCache.get(key())).toBe("failed");
  });
  it("a budget refusal (429 or 503) is not cached", async () => {
    reserve.mockRejectedValue(Object.assign(new Error("budget"), { status: 429 }));
    const provider = createScriptedProvider({ responses: ['{"groups":[]}'] });
    expect(await run(mk(provider))).toBeUndefined();
    expect(provider.calls).toHaveLength(0);
    expect(synonymCache.get(key())).toBeUndefined();
  });
  it("a remote provider that is not allowed is not cached", async () => {
    reserve.mockResolvedValue({ actorId: "a", amount: 0 });
    const provider = createScriptedProvider({ responses: ['{"groups":[]}'] });
    (provider as { egress: unknown }).egress = { location: "remote", target: "x" };
    expect(await run(mk(provider, false))).toBeUndefined();
    expect(provider.calls).toHaveLength(0);
    expect(synonymCache.get(key())).toBeUndefined();
  });
  it("an answer, even with no group, is cached", async () => {
    reserve.mockResolvedValue({ actorId: "a", amount: 0 });
    expect(await run(mk(createScriptedProvider({ responses: ['{"groups":[]}'] })))).toBeUndefined();
    expect(synonymCache.get(key())).toEqual([]);
  });
});
