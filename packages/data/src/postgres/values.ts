import pg from "pg";
import type { JsonValue } from "../types.js";

const num = (s: string): JsonValue => {
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
};
const TS = /^(\d{4,})-(\d\d)-(\d\d) (\d\d):(\d\d):(\d\d)(\.\d+)?(?:([+-])(\d\d)(?::?(\d\d))?)?$/;

function timestamp(s: string, zoned: boolean): JsonValue {
  const m = TS.exec(s);
  if (!m) return s; // infinity, BC dates: keep the PostgreSQL text
  const ms = m[7] === undefined ? 0 : Math.round(Number(m[7]) * 1000);
  let t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6]), ms);
  if (zoned && m[8] !== undefined) {
    const off = Number(m[9]) * 60 + Number(m[10] ?? 0);
    t -= (m[8] === "-" ? -1 : 1) * off * 60_000;
  }
  return new Date(t).toISOString();
}

const parsers: Record<number, (s: string) => JsonValue> = {
  16: (s) => s === "t",
  20: num, 21: num, 23: num, 700: num, 701: num, 1700: num,
  1082: (s) => s,
  1114: (s) => timestamp(s, false),
  1184: (s) => timestamp(s, true),
};
const text = (s: string): JsonValue => s;

/** Per-connection type parsers: numbers, booleans and ISO strings; everything else stays PostgreSQL text. */
export const types = {
  getTypeParser: (oid: number) => parsers[oid] ?? text,
} as unknown as pg.CustomTypesConfig;
