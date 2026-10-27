import { createPostgresAdapter } from "../src/index.js";
import type { ConformanceSubject } from "../src/conformance/index.js";
import { unsafeExecuteForTests } from "../src/testing/index.js";
import { DATA_DB, READER_URL, port } from "./env.js";
import { lockEvents } from "./pg.js";

export const adapter = createPostgresAdapter();

export function postgresSubject(over: Partial<ConformanceSubject> = {}): ConformanceSubject & { calls: { setup: number; teardown: number } } {
  const calls = { setup: 0, teardown: 0 };
  return {
    name: "postgres",
    adapter: adapter as never,
    calls,
    async setup() {
      calls.setup++;
      return { config: { url: READER_URL(), schema: "fx" }, teardown: async () => void calls.teardown++ };
    },
    blockQueries: () => lockEvents(),
    attemptWrite: (connection) => unsafeExecuteForTests(connection, "INSERT INTO fx.accounts VALUES (3, 'c@example.com')", [], { readOnlyTransaction: false, commit: true }),
    badConfigs: [
      { config: { url: "postgres://u:pw-canary-3@127.0.0.1:1/db" }, secret: "pw-canary-3" },
      { config: { url: `postgres://fx_reader:pw-canary-4@127.0.0.1:${port()}/${DATA_DB}`, schema: "fx" }, secret: "pw-canary-4" },
    ],
    ...over,
  };
}
