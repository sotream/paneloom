// Black-box test of prompt-builder "Size bounds after the identifier rule", scenario "Room for the schema": the first prompts the runner sends, offline.
import { describe, expect, it } from "vitest";
import { promptLimits, type ChatRequest } from "@paneloom/model";
// answer-coverage: a chat prompt with a question allowed holds one more line, and its room is larger by exactly that line
import { ROWS_ADDS, ROWS_LINE } from "../../model/test/tester-answer-coverage-lines.js";
import { evalCases, runEvals, scriptedProviderForCase, tierOf } from "../src/index.js";

describe("room for the schema", () => {
  it("the shop join chat cases are at most 23 840 characters and every simple-tier case has at least 384 to spare (keep-money-and-mixed-bases)", async () => {
    const first = new Map<string, ChatRequest>();
    const cases = evalCases.filter((c) => tierOf(c.dataset) === "simple");
    await runEvals({
      cases,
      provider: (c) => {
        const p = scriptedProviderForCase(c);
        const chat = p.chat.bind(p);
        return {
          ...p,
          chat: (q, o) => {
            if (!first.has(c.id)) first.set(c.id, q);
            return chat(q, o);
          },
        };
      },
    });
    const size = (id: string) => first.get(id)!.messages.reduce((a, m) => a + m.content.length, 0);
    for (const id of [
      "chat-join-replace-selected",
      "chat-join-add-widget",
      "chat-join-add-by-market",
    ])
      expect(size(id), id).toBeLessThanOrEqual(24116 + ROWS_ADDS);
    const spare = cases.map(
      (c) =>
        (c.chat ? promptLimits.chatBudgetChars : promptLimits.budgetChars) +
        (first.get(c.id)!.messages.some((m) => m.content.includes(ROWS_LINE)) ? ROWS_ADDS : 0) -
        size(c.id),
    );
    expect(Math.min(...spare)).toBeGreaterThanOrEqual(384);
    // value-rules-in-prompt: +1 010 in every prompt, the sizes and the least room; snapshot-measures and keep-money-and-mixed-bases moved them (23 840 / 23 808 / 23 808, least spare 384)
    expect(
      ["chat-join-replace-selected", "chat-join-add-widget", "chat-join-add-by-market"].map(size),
    ).toEqual([24116, 24084, 24084].map((n) => n + ROWS_ADDS));
    expect(Math.min(...spare)).toBe(384);
    expect(spare[cases.findIndex((c) => c.id === "chat-join-replace-selected")]).toBe(384);
  });
});
