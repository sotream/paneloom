import { randomBytes } from "node:crypto";

const TRACEPARENT = /^00-([0-9a-f]{32})-([0-9a-f]{16})-([0-9a-f]{2})$/;

/** The trace id and flags of a valid W3C `traceparent` value; undefined for anything else. */
export function parseTraceparent(value: unknown): { traceId: string; flags: string } | undefined {
  if (typeof value !== "string") return undefined;
  const m = TRACEPARENT.exec(value.trim());
  if (!m) return undefined;
  const [, traceId, parentId, flags] = m as unknown as [string, string, string, string];
  if (/^0+$/.test(traceId) || /^0+$/.test(parentId)) return undefined;
  return { traceId, flags };
}

const hex = (bytes: number): string => {
  for (;;) {
    const h = randomBytes(bytes).toString("hex");
    if (!/^0+$/.test(h)) return h;
  }
};

export const newTraceId = (): string => hex(16);
export const newSpanId = (): string => hex(8);
export const formatTraceparent = (traceId: string, spanId: string, flags: string): string => `00-${traceId}-${spanId}-${flags}`;
