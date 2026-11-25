import { describe, expect, it } from "vitest";
import { ModelError, createScriptedProvider } from "@paneloom/model";
import { evalCases, runEvals, toMarkdown } from "../src/index.js";
import { errorKey } from "../src/report.js";

const leads = evalCases.filter((c) => c.id === "crm-total-leads");
const refused = (status: number) => new ModelError("provider_http_error", "The model server answered with an error status.", { status });

describe("an errored run names the HTTP status of a provider_http_error", () => {
  it("errorCodes keys the code with the status; the error carries status", async () => {
    const r = await runEvals({ cases: leads, provider: createScriptedProvider({ responses: [refused(429)], onExhausted: "repeat-last" }) });
    expect(r.cases[0]).toMatchObject({ outcome: "error", error: { code: "provider_http_error", status: 429 }, errorCodes: { "provider_http_error 429": 1 } });
  });

  it("the markdown has the failure line and the table row with the key", async () => {
    const r = await runEvals({ cases: leads, provider: createScriptedProvider({ responses: [refused(429)], onExhausted: "repeat-last" }) });
    const md = toMarkdown(r);
    expect(md).toContain("- `crm-total-leads`: error provider_http_error 429: The model server answered with an error status.");
    expect(md).toContain("| provider_http_error 429 | 1 |");
  });

  it("other codes and a missing status keep the plain code", () => {
    expect(errorKey({ code: "provider_timeout", status: 504 })).toBe("provider_timeout");
    expect(errorKey({ code: "provider_http_error" })).toBe("provider_http_error");
    expect(errorKey({ code: "provider_http_error", status: 401 })).toBe("provider_http_error 401");
  });
});
