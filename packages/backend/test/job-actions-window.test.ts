import pg from "pg";
import { describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.js";
import { createLimits } from "../src/limits/index.js";
import { createLogger } from "../src/logger.js";

const env = { DATABASE_URL: "postgres://u:p@localhost:5432/db", AUTH_TOKEN: "ab12CD34ef56GH78ij90KL12mn34OP56", SECRET_KEY: "00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff", OLLAMA_HOST: "http://127.0.0.1:11434", OLLAMA_MODEL: "m" };

describe("RATE_LIMIT_JOB_ACTIONS window (a test clock)", () => {
  it("refuses the third call of an actor in a minute with a retry-after, leaves another actor alone, and accepts a call after the window", () => {
    let now = 1_000_000;
    const config = loadConfig({ ...env, RATE_LIMIT_JOB_ACTIONS: "2" }, "serve");
    const pool = new pg.Pool({ connectionString: env.DATABASE_URL });
    const w = createLimits(config, pool, createLogger("silent"), () => now).jobActions!;
    void pool.end();
    expect([w.take("a"), w.take("a")]).toEqual([true, true]);
    now += 10_000;
    expect(w.take("a")).toBe(false);
    expect(w.retryAfter("a")).toBe(50); // the first call leaves the window 60 s after it was made
    expect(w.take("b")).toBe(true);
    now += 49_999;
    expect(w.take("a")).toBe(false); // still inside the minute of the first call
    now += 2;
    expect(w.take("a")).toBe(true); // the first call is out of the window: a call succeeds again
    expect(w.take("a")).toBe(true);
    expect(w.take("a")).toBe(false);
  });

  it("0 turns the window off", () => {
    const config = loadConfig({ ...env, RATE_LIMIT_JOB_ACTIONS: "0" }, "serve");
    const pool = new pg.Pool({ connectionString: env.DATABASE_URL });
    expect(createLimits(config, pool, createLogger("silent")).jobActions).toBeUndefined();
    void pool.end();
  });
});
