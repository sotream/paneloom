import type { BlockList } from "node:net";
import type { Config } from "../config.js";
import type { Log } from "../logger.js";
import type pg from "pg";
import { Budgets } from "./budget.js";
import { RunSlots } from "./runs.js";
import { SlidingWindow } from "./window.js";

export type LimitConfig = Pick<Config, "limits" | "budgets">;

/** Everything the request path needs to throttle: windows are per process, budgets shared. */
export interface Limits {
  requests: SlidingWindow | undefined;
  model: SlidingWindow | undefined;
  authFailures: SlidingWindow | undefined;
  /** Calls of `/auth/callback` to the provider that did not end in a sign-in, per address. Apart from `authFailures`, which also refuses the valid sessions of an address. */
  callbackFailures: SlidingWindow | undefined;
  /** `POST /sources/test` and `POST /sources` (they open a connection to a host the caller names), per actor. */
  sourceTest: SlidingWindow | undefined;
  /** `POST /sources/test` only, one window for all actors (an admin can make any number of tokens). */
  sourceTestGlobal: SlidingWindow | undefined;
  /** `POST .../widgets/:widgetId/export`, per actor. */
  export: SlidingWindow | undefined;
  /** "Run now" and "test send" of alerts, reports and webhook destinations, per actor. */
  jobActions: SlidingWindow | undefined;
  runs: RunSlots;
  trust: BlockList | undefined;
  budgets: Budgets;
  sourceQueryBudget: number;
  modelTokenBudget: number;
}

const MINUTE = 60_000;
const make = (limit: number, now: () => number) => (limit > 0 ? new SlidingWindow(limit, MINUTE, now) : undefined);

export function createLimits(config: LimitConfig, pool: pg.Pool, log: Log, now: () => number = Date.now): Limits {
  return {
    requests: make(config.limits.requests, now),
    model: make(config.limits.model, now),
    authFailures: make(config.limits.authFailures, now),
    callbackFailures: make(config.limits.authFailures, now),
    sourceTest: make(config.limits.sourceTest, now),
    sourceTestGlobal: make(config.limits.sourceTestGlobal, now),
    export: make(config.limits.export, now),
    jobActions: make(config.limits.jobActions, now),
    runs: new RunSlots(config.limits.runsPerActor, config.limits.runsPerSource),
    trust: config.limits.trust,
    budgets: new Budgets(pool, log, now),
    sourceQueryBudget: config.budgets.sourceQueries,
    modelTokenBudget: config.budgets.modelTokens,
  };
}
