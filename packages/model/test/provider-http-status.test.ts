import { describe, expect, it } from "vitest";
import { ModelError, createScriptedProvider, generateDashboard } from "../src/index.js";
import { REQUEST, SCHEMA, SOURCE } from "./helpers.js";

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
