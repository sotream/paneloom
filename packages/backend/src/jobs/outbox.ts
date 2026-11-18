import { createHash } from "node:crypto";
import type { NoticeEvent, NoticeItem, UnavailableClass } from "../notify/notice.js";
import { UNAVAILABLE_CLASSES } from "../notify/notice.js";
import type { FireResult, JobRow } from "./lease-types.js";
import type { RunClass } from "./run-widget.js";

/** The `target` of an email delivery: the SHA-256 of the lower-cased address, never the address (also the key of the per-recipient budget). */
export const emailTarget = (address: string): string => createHash("sha256").update(address.toLowerCase()).digest("hex");

/** One delivery row per recipient (email) and per attached destination (webhook); `(run, target)` is unique, so a slot cannot queue a target twice. */
export function deliveriesFor(row: Pick<JobRow, "recipients">, destinationIds: readonly string[], event: NoticeEvent): NonNullable<FireResult["deliveries"]> {
  return [
    ...[...new Set(row.recipients.map(emailTarget))].map((target) => ({ channel: "email" as const, target, event })),
    ...[...new Set(destinationIds)].map((target) => ({ channel: "webhook" as const, target, event })),
  ];
}

/** The fixed class an `unavailable` item may carry (anything else is `error`); a run's own class names stay in the run record. */
export const unavailableClass = (c: RunClass): UnavailableClass => ((UNAVAILABLE_CLASSES as readonly string[]).includes(c) ? (c as UnavailableClass) : "error");

export const unavailableItem = (title: string, c: RunClass): NoticeItem => ({ title, status: "unavailable", value: null, formatted: "", class: unavailableClass(c) });
