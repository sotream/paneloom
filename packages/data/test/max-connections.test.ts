import { describe, expect, it } from "vitest";
import { DataError, createPostgresAdapter } from "../src/index.js";

// validated before any network access, so no database is needed
describe("maxConnections of connect", () => {
  const adapter = createPostgresAdapter();
  it.each([0, 101, 1.5, "4", null, -1])("rejects %s as invalid_config", async (maxConnections) => {
    const e = await adapter.connect({ url: "postgres://u:p@127.0.0.1:1/db", maxConnections } as never).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(DataError);
    expect((e as DataError).code).toBe("invalid_config");
  });

  it("accepts 1 to 100 (then fails on the unreachable address, not on the configuration)", async () => {
    for (const maxConnections of [1, 100]) {
      const e = await adapter.connect({ url: "postgres://u:p@127.0.0.1:1/db", maxConnections }).catch((x: unknown) => x);
      expect((e as DataError).code).toBe("connection_failed");
    }
  });
});
