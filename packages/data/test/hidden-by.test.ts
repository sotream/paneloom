import { describe, expect, it } from "vitest";
import { markHidden, resolveOptions } from "../src/introspect-shared.js";
import type { SchemaColumn } from "../src/types.js";

const col = (name: string): SchemaColumn => ({ name, type: "text", nativeType: "text", nullable: true });

describe("markHidden", () => {
  it("says pattern for the built-in pattern (even when listed too) and setting for the list", () => {
    const opts = resolveOptions({ redactColumns: ["leads.name", "card_type"] });
    const [a, b, c] = [col("name"), col("card_type"), col("token")];
    markHidden(opts, "leads", a);
    markHidden(opts, "leads", b);
    markHidden(opts, "leads", c);
    expect([a, b, c].map((x) => [x.redacted, x.hiddenBy])).toEqual([[true, "setting"], [true, "pattern"], [true, "pattern"]]);
  });
});
