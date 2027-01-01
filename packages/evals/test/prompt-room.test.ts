import { describe, expect, it } from "vitest";
import { chatRoom, promptLimits, type ChatRequest } from "@paneloom/model";
import { evalCases, runEvals, scriptedProviderForCase, tierOf } from "../src/index.js";

/** prompt-builder, "Room for the schema after widget-rows": the three shop chat cases are at most 20 900 characters (were 20 500), and every simple-tier case fits its budget with at least 3 700 characters to spare (was 4 000): the catalog description grew by 330. Measured: chat-join-add-widget 20 581, chat-join-replace-selected 20 711, chat-join-add-by-market 20 581 (RECORD=1 prints every case). */
describe("room for the schema (prompt-builder, Size bounds after value-rules-in-prompt: the room bounds moved by the 1 021 characters of its two lines, 20 998 to 22 019 and 3 602 to 2 581; after snapshot-measures by the 1 033 characters (922, 844 and 1 025 in the earlier wordings) of its line, 22 019 to 23 052 and 2 581 to 1 548; after keep-money-and-mixed-bases to 23 840 and 384)", () => {
  it("the shop chat cases and the simple tier keep their room", async () => {
    const first = new Map<string, ChatRequest>();
    await runEvals({
      cases: evalCases,
      provider: (c) => {
        const p = scriptedProviderForCase(c);
        const chat = p.chat.bind(p);
        return { ...p, chat: (q, o) => { if (!first.has(c.id)) first.set(c.id, q); return chat(q, o); } };
      },
    });
    const chars = (id: string) => first.get(id)!.messages.reduce((a, m) => a + m.content.length, 0);
    if (process.env["RECORD"]) console.log("ROOM", JSON.stringify(Object.fromEntries([...first.keys()].map((id) => [id, chars(id)]))));
    for (const id of ["chat-join-replace-selected", "chat-join-add-widget", "chat-join-add-by-market"]) {
      expect(chars(id), id).toBeLessThanOrEqual(24116 + chatRoom.rowsLineChars); // answer-coverage: the line, and the same room more
    }
    for (const c of evalCases.filter((x) => tierOf(x.dataset) === "simple")) {
      const budget = c.chat ? promptLimits.chatBudgetChars + chatRoom.rowsLineChars : promptLimits.budgetChars;
      expect(budget - chars(c.id), c.id).toBeGreaterThanOrEqual(384);
    }
  });
});
