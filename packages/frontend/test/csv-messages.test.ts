import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { ApiError } from "../src/api.js";
import { csvFailure, csvFileProblem, csvReasonText, csvServerReasons, replaceFailure } from "../src/messages.js";

// The frontend does not depend on the backend packages, so the codes are read from the source text of `@paneloom/data` (a file read, not an import):
// a loader code added there without a message here fails this test.
const source = readFileSync(resolve(import.meta.dirname, "../../data/src/errors.ts"), "utf8");
const dataErrorCodes = [...(/export const dataErrorCodes = \[([^\]]*)\]/.exec(source)?.[1] ?? "").matchAll(/"([a-z_]+)"/g)].map((m) => m[1] as string);

const unprocessable = (reason?: string, row?: number) => new ApiError(422, "csv_invalid", { error: "csv_invalid", ...(reason && { reason }), ...(row !== undefined && { row }) });

describe("the CSV error table", () => {
  it("reads the codes of the loader", () => {
    expect(dataErrorCodes.length).toBeGreaterThan(20);
    expect(dataErrorCodes).toContain("csv_malformed");
  });

  it("has a message for every csv_ code of the loader, so a new code cannot ship unmapped", () => {
    for (const code of dataErrorCodes.filter((c) => c.startsWith("csv_"))) expect(Object.hasOwn(csvReasonText, code), code).toBe(true);
    for (const code of Object.keys(csvReasonText)) expect(dataErrorCodes, code).toContain(code);
  });

  it("names only codes the loader has for the failures of the server's sandbox", () => {
    for (const code of csvServerReasons) expect(dataErrorCodes, code).toContain(code);
    for (const code of csvServerReasons) expect(csvFailure(unprocessable(code)).at, code).toBe("form");
  });

  it("puts a problem of the file on the zone and of the server on the form", () => {
    for (const code of dataErrorCodes.filter((c) => c.startsWith("csv_"))) expect(csvFailure(unprocessable(code)).at, code).toBe("file");
    expect(csvFailure(unprocessable()).at).toBe("file");
    expect(csvFailure(unprocessable("anything_new")).text).toBe(csvFailure(unprocessable()).text);
    expect(csvFailure(unprocessable("__proto__")).at).toBe("file");
    expect(csvFailure(new ApiError(503, "csv_disabled")).at).toBe("form");
    expect(csvFailure(new ApiError(409, "source_key_taken")).at).toBe("form");
  });

  it("a busy upload (429 csv_busy) is told apart from the rate limit and stays on the form", () => {
    const busy = csvFailure(new ApiError(429, "csv_busy"));
    expect(busy.at).toBe("form");
    expect(busy.text).not.toBe(csvFailure(new ApiError(429)).text);
  });

  it("uses the row of a malformed file only when there is one", () => {
    const text = csvFailure(unprocessable("csv_malformed", 7)).text;
    expect(text).toMatch(/^Row 7 could not be read\. Row 1 is the column names\./);
    expect(text).toMatch(/comma, semicolon or tab/);
    expect(text).not.toMatch(/separated by commas/);
    expect(csvFailure(unprocessable("csv_malformed")).text).toBe(csvReasonText["csv_malformed"]);
  });

  it("holds no code, status or identifier in any message", () => {
    const texts = [
      ...Object.values(csvReasonText),
      ...[413, 415, 403, 503, 0, 500, 429].map((s) => csvFailure(new ApiError(s)).text),
      ...[undefined, "csv_empty", "csv_malformed", "permission_denied", "x"].map((r) => csvFailure(unprocessable(r, 3)).text),
      csvFailure(new ApiError(429, "csv_busy")).text,
      csvFailure(new Error("boom")).text,
      csvFileProblem([new File([], "a.csv"), new File([], "b.csv")]) ?? "",
      csvFileProblem([new File(["x"], "a.txt", { type: "text/plain" })]) ?? "",
      csvFileProblem([new File([], "a.csv")]) ?? "",
    ];
    for (const t of texts) {
      expect(t, t).not.toBe("");
      expect(t, t).not.toMatch(/csv_|source_|payload_|unsupported_|permission_denied|execution_failed|error code|\b(400|403|409|413|415|422|429|500|503)\b/);
      expect(t, t).toMatch(/\.$/);
    }
  });
});

describe("the checks before a file is sent", () => {
  it("accepts one .csv or .tsv file, or a text/csv or text/tab-separated-values file, that is not empty and not above 50 MB", () => {
    expect(csvFileProblem([new File(["a"], "Sales.CSV")])).toBeUndefined();
    expect(csvFileProblem([new File(["a"], "sales.tsv")])).toBeUndefined();
    expect(csvFileProblem([new File(["a"], "data.txt", { type: "text/tab-separated-values" })])).toBeUndefined();
    expect(csvFileProblem([new File(["a"], "export", { type: "text/csv" })])).toBeUndefined();
    expect(csvFileProblem([])).toBeUndefined();
  });
  it("refuses the others, first problem first", () => {
    expect(csvFileProblem([new File(["a"], "a.csv"), new File(["a"], "b.csv")])).toMatch(/^Drop one file at a time\./);
    expect(csvFileProblem([new File(["a"], "a.txt")])).toMatch(/^That is not a CSV or TSV file\./);
    expect(csvFileProblem([new File(["a"], "data.txt", { type: "text/plain" })])).toMatch(/^That is not a CSV or TSV file\./);
    expect(csvFileProblem([new File([], "a.csv")])).toMatch(/^The file is empty\./);
    const sized = (size: number) => Object.defineProperty(new File(["a"], "a.csv"), "size", { value: size });
    expect(csvFileProblem([sized(52_428_801)])).toMatch(/^That file is larger than 50 MB\./);
    expect(csvFileProblem([sized(52_428_800)])).toBeUndefined();
  });
});

describe("the failures of replacing a file", () => {
  it("say who may, and the state of the source, in plain words", () => {
    expect(replaceFailure(new ApiError(403)).text).toBe("Only an admin can replace a file.");
    expect(replaceFailure(new ApiError(404, "source_not_found")).at).toBe("gone");
    expect(replaceFailure(new ApiError(409, "source_changed")).at).toBe("changed");
    expect(replaceFailure(new ApiError(409, "source_not_csv")).at).toBe("form");
    expect(replaceFailure(unprocessable("csv_empty")).at).toBe("file");
    expect(replaceFailure(new ApiError(415)).text).toMatch(/^Only CSV or TSV files/);
  });
});
