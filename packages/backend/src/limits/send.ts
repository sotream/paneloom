import type { Metrics } from "../metrics.js";
import type { Budgets, Verdict } from "./budget.js";

const HOUR_MS = 3_600_000;

/** The send budgets, shared by replicas through the internal store: the kind is also the metrics label. */
const WINDOW_MS = { notify_email: HOUR_MS, notify_email_recipient: 24 * HOUR_MS, notify_webhook: HOUR_MS } as const;
export type SendBudget = keyof typeof WINDOW_MS;

/**
 * Takes one send from a budget (`key`: "all" for email, a hash of the address for a recipient, the destination id for a webhook; never an address),
 * or refuses it. Fails closed: a count that cannot be read is a refusal (`unavailable`), because an unbounded send is worse than a late one. `limit` 0 is off.
 */
export async function takeSend(budgets: Budgets, metrics: Pick<Metrics, "budgetRejected">, kind: SendBudget, key: string, limit: number): Promise<Verdict> {
  const v = await budgets.reserve(kind, key, limit, WINDOW_MS[kind], 1);
  if (!v.ok) metrics.budgetRejected(kind);
  return v;
}
