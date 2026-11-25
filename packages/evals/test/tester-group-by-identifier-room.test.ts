// Black-box test of prompt-builder "Size bounds after the identifier rule", scenario "Room for the schema": the first prompts the runner sends, offline.
import { describe, expect, it } from "vitest";
import { promptLimits, type ChatRequest } from "@paneloom/model";
import { evalCases, runEvals, scriptedProviderForCase, tierOf } from "../src/index.js";

describe("room for the schema", () => {
  it("the shop join chat cases are at most 20 500 characters and every simple-tier case has at least 4 000 to spare", async () => {
    const first = new Map<string, ChatRequest>();
    const cases = evalCases.filter((c) => tierOf(c.dataset) === "simple");
    await runEvals({ cases, provider: (c) => { const p = scriptedProviderForCase(c); const chat = p.chat.bind(p); return { ...p, chat: (q, o) => { if (!first.has(c.id)) first.set(c.id, q); return chat(q, o); } }; } });
    const size = (id: string) => first.get(id)!.messages.reduce((a, m) => a + m.content.length, 0);
    for (const id of ["chat-join-replace-selected", "chat-join-add-widget", "chat-join-add-by-market"]) expect(size(id), id).toBeLessThanOrEqual(20500);
    const spare = cases.map((c) => (c.chat ? promptLimits.chatBudgetChars : promptLimits.budgetChars) - size(c.id));
    expect(Math.min(...spare)).toBeGreaterThanOrEqual(4000);
    // filter-line-build-first: the sizes after its phrases, and the least room (20 381 / 20 251 / 20 251, least spare 4 119)
    expect(["chat-join-replace-selected", "chat-join-add-widget", "chat-join-add-by-market"].map(size)).toEqual([20381, 20251, 20251]);
    expect(Math.min(...spare)).toBe(4119);
    expect(spare[cases.findIndex((c) => c.id === "chat-join-replace-selected")]).toBe(4119);
  });
});
