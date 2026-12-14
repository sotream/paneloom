import { describe, expect, it, vi } from "vitest";
import { DataError } from "@paneloom/data";
import { ApiError } from "../src/api/util.js";
import { readFailure } from "../src/api/access.js";
import { classOf } from "../src/jobs/run-widget.js";
import { retryInSlot } from "../src/jobs/policy.js";

const log = { warn: vi.fn() };
const deps = { log } as never;
const src = { id: "s1" };
const run = (code: string, own?: (r?: string) => ApiError) => readFailure(deps, src, new DataError(code as never, "driver text SELECT secret"), own as never) as ApiError;

describe("schema read failures", () => {
  it.each([["connection_failed", 502, "source_unreachable"], ["connection_closed", 502, "source_unreachable"], ["timeout", 504, "query_timeout"], ["permission_denied", 502, "source_error"], ["execution_failed", 502, "source_error"], ["unsupported_capability", 502, "source_error"]])("%s", (code, status, apiCode) => {
    log.warn.mockClear();
    const e = run(code);
    expect(e).toBeInstanceOf(ApiError);
    expect([e.status, e.code]).toEqual([status, apiCode]);
    expect(e.message).not.toMatch(/driver|secret/);
    expect(log.warn).toHaveBeenCalledOnce();
    expect(JSON.stringify(log.warn.mock.calls)).toBe(JSON.stringify([[{ code, sourceId: "s1" }, "schema read failed"]]));
  });
  it("source_error has the fixed message", () => expect(run("execution_failed").message).toBe("The data source returned an error."));
  it("cancelled passes up unchanged, unlogged", () => {
    log.warn.mockClear();
    const e = readFailure(deps, src, new DataError("cancelled", "x")) as DataError;
    expect(e).toBeInstanceOf(DataError);
    expect(log.warn).not.toHaveBeenCalled();
  });
  it("a caller with its own onUnreachable gets every code", () => {
    const own = () => new ApiError(422, "source_unreachable", "x");
    for (const c of ["permission_denied", "timeout", "connection_failed"]) expect(run(c, own).status).toBe(422);
  });
  it("jobs: source_error is internal and not retried, query_timeout is retried", () => {
    expect(classOf(new ApiError(502, "source_error", "x"))).toBe("internal");
    expect(retryInSlot(1, "internal").retry).toBe(false);
    expect(classOf(new ApiError(504, "query_timeout", "x"))).toBe("query_timeout");
    expect(retryInSlot(1, "query_timeout").retry).toBe(true);
  });
});
