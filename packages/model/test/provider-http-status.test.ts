import { describe, expect, it } from "vitest";
import { ModelError, chatTurn, createScriptedProvider, generateDashboard, type SchemaInput } from "../src/index.js";
import { EXAMPLE_DASHBOARD as D, REQUEST, SCHEMA, SOURCE } from "./helpers.js";

const failing = (...errors: ModelError[]) => createScriptedProvider({ responses: errors as never });
const fail = (provider: ReturnType<typeof failing>) => generateDashboard({ request: REQUEST, schema: SCHEMA, source: SOURCE, provider } as never);

describe("provider_http_error carries its HTTP status into the failed result", () => {
  it("a 429 gives error.status 429 and no other keys", async () => {
    const r = await fail(failing(new ModelError("provider_http_error", "The model server answered with an error status.", { status: 429 })));
    expect(r.status).toBe("failed");
    if (r.status !== "failed") return;
    expect(r.error).toEqual({ code: "provider_http_error", message: "The model server answered with an error status.", status: 429 });
    expect(Object.keys(r.error).sort()).toEqual(["code", "message", "status"]);
  });

  it("any other code has no status key", async () => {
    const r = await fail(failing(new ModelError("provider_unreachable", "Could not reach the model server.")));
    expect(r.status).toBe("failed");
    if (r.status !== "failed") return;
    expect("status" in r.error).toBe(false);
  });

  it("a provider_http_error without a usable status has no status key", async () => {
    const r = await fail(failing(new ModelError("provider_http_error", "x")));
    if (r.status !== "failed") throw new Error("expected failed");
    expect("status" in r.error).toBe(false);
  });
});

/** Enough tables that the schema does not fit, so the call runs table selection first. */
const BIG: SchemaInput = {
  tables: [
    ...Array.from({ length: 120 }, (_, i) => ({ name: `t_${String(i).padStart(3, "0")}`, kind: "table", columns: Array.from({ length: 15 }, (_, c) => ({ name: `col_${c}`, type: "text" as const })) })),
    ...SCHEMA.tables,
  ],
};

describe("a selection call that fails keeps the HTTP status", () => {
  it("generate: error.status from the selection call", async () => {
    const r = await generateDashboard({ request: REQUEST, schema: BIG, source: SOURCE, provider: failing(new ModelError("provider_http_error", "The model server refused the key.", { status: 401 })) } as never);
    expect(r.status).toBe("failed");
    if (r.status !== "failed") return;
    expect(r.error).toEqual({ code: "provider_http_error", message: "The model server refused the key.", status: 401 });
  });

  it("chat: error.status from the selection call", async () => {
    const r = await chatTurn({ message: "Show it", dashboard: D, schema: BIG, source: SOURCE, provider: failing(new ModelError("provider_http_error", "The model server refused the key.", { status: 401 })) });
    expect(r.status).toBe("failed");
    if (r.status !== "failed") return;
    expect(r.error).toEqual({ code: "provider_http_error", message: "The model server refused the key.", status: 401 });
  });
});
