import { DataError, dataErrorCodes } from "@paneloom/data";
import { describe, expect, it } from "vitest";
import { csvUploadError, takeCsvSlot } from "../src/api/sources.js";

describe("csvUploadError", () => {
  it("maps every loader code: 413, 503 or 422 csv_invalid with reason (a new code cannot ship unmapped)", () => {
    for (const code of dataErrorCodes) {
      const e = csvUploadError(new DataError(code, "x"));
      if (code === "csv_too_large") expect([e.status, e.code]).toEqual([413, "payload_too_large"]);
      else if (code === "connection_failed") expect([e.status, e.code]).toEqual([503, "csv_disabled"]);
      else expect([e.status, e.code, e.extra["reason"]]).toEqual([422, "csv_invalid", code]);
    }
  });

  it("carries row only when the loader gives one", () => {
    expect(csvUploadError(new DataError("csv_malformed", "x", { details: { row: 2, reason: "r" } })).extra).toEqual({ reason: "csv_malformed", row: 2 });
    expect(csvUploadError(new DataError("csv_empty", "x")).extra).toEqual({ reason: "csv_empty" });
  });

  it("has one slot: a second take answers 429 csv_busy until the first is released", () => {
    const release = takeCsvSlot();
    expect(() => takeCsvSlot()).toThrowError(expect.objectContaining({ status: 429, code: "csv_busy" }));
    release();
    takeCsvSlot()();
  });
});
