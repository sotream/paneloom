import { expect, it } from "vitest";

// Fails on purpose: this branch checks that a red run blocks the merge. It is never merged.
it("fails on purpose", () => {
  expect(1).toBe(2);
});
