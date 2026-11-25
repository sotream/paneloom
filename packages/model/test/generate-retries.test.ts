import { describe, expect, it } from "vitest";
import { ModelError, createScriptedProvider, generateDashboard, loadModelConfig, type ChatResponse, type GenerationEvent, type GenerationResult } from "../src/index.js";
import { BAD_COLUMN, EXAMPLE_DASHBOARD, REQUEST, SCHEMA, SOURCE, clone, json } from "./helpers.js";

const D = EXAMPLE_DASHBOARD;
const scripted = (...responses: (string | ChatResponse | ModelError)[]) => createScriptedProvider({ responses: responses as never });
const run = (provider: ReturnType<typeof scripted>, attempts: number | undefined, extra: Record<string, unknown> = {}) =>
  generateDashboard({ request: REQUEST, schema: SCHEMA, source: SOURCE, provider, options: { ...(attempts === undefined ? {} : { attempts }), ...extra } } as never);
const validCount = (r: GenerationResult) => ("widgets" in r ? r.widgets.filter((w) => w.status === "ok").length : 0);
/** One bad widget (index 1): the repair is given the same answer, so the attempt ends as partial with three valid widgets of four. */
const oneBad = json(BAD_COLUMN(D));
/** Two bad widgets (1 and 2): two valid widgets of four. */
const twoBad = (() => {
  const d = BAD_COLUMN(D);
  const c = clone(d);
  c.widgets[2]!.query.dimensions[0]!.field = "nope";
  return json(c);
})();

describe("generation retries", () => {
  it("a second attempt that is fully valid is returned, with the entries of both attempts in the trace", async () => {
    const p = scripted(oneBad, oneBad, json(D));
    const r = await run(p, 2);
    expect(r.status).toBe("ok");
    expect(p.calls).toHaveLength(3);
    expect(r.trace.attempts.map((a) => a.n)).toEqual([1, 2, 3]);
    expect(r.trace.promptIds).toEqual(["generate@119", "repair@119"]);
  });

  it("returns the attempt with the most valid widgets, the earlier one on a tie", async () => {
    const better = await run(scripted(oneBad, oneBad, twoBad, twoBad), 2);
    expect(validCount(better)).toBe(3);
    const later = await run(scripted(twoBad, twoBad, oneBad, oneBad), 2);
    expect(validCount(later)).toBe(3);
    const tie = await run(scripted(oneBad, oneBad, oneBad, oneBad), 2);
    expect(tie.status).toBe("partial");
    expect(validCount(tie)).toBe(3);
  });

  it("stops at the first fully valid attempt and does not use the rest of the limit", async () => {
    const p = scripted(json(D), json(D), json(D));
    const r = await run(p, 5);
    expect(r.status).toBe("ok");
    expect(p.calls).toHaveLength(1);
  });

  it("does not retry after a provider error on the first attempt", async () => {
    const p = scripted(new ModelError("provider_timeout", "slow"), json(D));
    const r = await run(p, 3);
    expect(r.status === "failed" && r.error.code).toBe("provider_timeout");
    expect(p.calls).toHaveLength(1);
  });

  it("a provider error after a usable attempt keeps the usable attempt", async () => {
    const r = await run(scripted(oneBad, oneBad, new ModelError("provider_timeout", "slow")), 2);
    expect(r.status).toBe("partial");
    expect(validCount(r)).toBe(3);
    expect(r.trace.attempts.length).toBe(3);
  });

  it("does not retry a clarification", async () => {
    const p = scripted(json({ clarification: { question: "Which period?", options: ["Month", "Year"] } }), json(D));
    const r = await run(p, 3);
    expect(r.status).toBe("clarification");
    expect(p.calls).toHaveLength(1);
  });

  it("an answer with no valid widget is retried", async () => {
    const allBad = clone(D);
    for (const w of allBad.widgets) w.query.table = "nope";
    const bad = json(allBad);
    const r = await run(scripted(bad, bad, json(D)), 2);
    expect(r.status).toBe("ok");
  });

  it("one attempt behaves as before", async () => {
    const p = scripted(oneBad, oneBad, json(D));
    const r = await run(p, 1);
    expect(r.status).toBe("partial");
    expect(p.calls).toHaveLength(2);
    const q = scripted(oneBad, oneBad, json(D));
    expect((await run(q, undefined)).status).toBe("partial");
  });

  it("reports the events once: attempts numbered through, one set of widget events and one done", async () => {
    const events: GenerationEvent[] = [];
    await run(scripted(oneBad, oneBad, json(D)), 2, { onEvent: (e: GenerationEvent) => events.push(e) });
    expect(events.filter((e) => e.type === "done")).toHaveLength(1);
    expect(events.filter((e) => e.type === "attempt_started").map((e) => (e as { n: number }).n)).toEqual([1, 2, 3]);
    expect(events.filter((e) => e.type === "widget")).toHaveLength(4);
    expect(events[events.length - 1]?.type).toBe("done");
  });

  it("rejects a bad attempts value", async () => {
    for (const bad of [0, 6, 1.5, "2"]) {
      await expect(run(scripted(json(D)), bad as never)).rejects.toMatchObject({ code: "invalid_input" });
    }
  });
});

describe("GENERATE_ATTEMPTS", () => {
  const attempts = (env: Record<string, string>) => {
    const r = loadModelConfig(env);
    return r.ok ? r.config.generateAttempts : r.errors.map((e) => e.variable);
  };
  it("defaults to 2 and accepts 1 to 5", () => {
    expect(attempts({})).toBe(2);
    expect(attempts({ GENERATE_ATTEMPTS: "1" })).toBe(1);
    expect(attempts({ GENERATE_ATTEMPTS: "5" })).toBe(5);
  });
  it("rejects 0, 6 and text, naming the variable", () => {
    for (const v of ["0", "6", "x", "1.5"]) expect(attempts({ GENERATE_ATTEMPTS: v })).toEqual(["GENERATE_ATTEMPTS"]);
  });
});

describe("a low-confidence widget carries a reason", () => {
  const noReason = () => {
    const d = clone(D);
    d.widgets[1] = { ...d.widgets[1]!, confidence: 0.3 } as never;
    delete (d.widgets[1] as { assumptions?: unknown }).assumptions;
    return d;
  };
  it("a widget at 0.3 without assumptions goes through repair with missing_assumptions, and the reason fixes it", async () => {
    const fixed = clone(noReason());
    (fixed.widgets[1] as { assumptions?: string[] }).assumptions = ["The period is unclear."];
    const p = scripted(json(noReason()), json(fixed));
    const r = await run(p, undefined);
    expect(p.calls).toHaveLength(2);
    expect(p.calls[1]!.messages.map((m) => m.content).join("\n")).toContain("missing_assumptions");
    expect(r.status).toBe("ok");
  });
  it("if repair does not fix it that widget is dropped and the rest is kept", async () => {
    const r = await run(scripted(json(noReason()), json(noReason())), undefined);
    expect(r.status).toBe("partial");
    expect(validCount(r)).toBe(3);
  });
});
