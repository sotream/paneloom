import { describe, expect, it } from "vitest";

// the harness reads TEST_DATABASE_URL when it is loaded, so it is imported inside the test
describe.skipIf(!process.env.TEST_DATABASE_URL)("startService", () => {
  it("kills a service that never becomes ready before it throws", async () => {
    const { freePort, get } = await import("./helpers.js");
    const { startService } = await import("./api-harness.js");
    // the service listens on `own` while the harness polls another port, so it is alive but never ready
    const own = await freePort();
    await expect(startService({ PORT: String(own), DATABASE_URL: "postgres://u:p@127.0.0.1:1/db" }, { reset: false, readyMs: 2000 })).rejects.toThrow("timed out");
    await expect(get(own, "/livez")).rejects.toThrow();
  }, 30_000);
});
