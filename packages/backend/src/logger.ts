import { pino, type Logger, type DestinationStream } from "pino";
import type { LogLevel } from "./config.js";

export type Log = Logger;

/** JSON lines: level as label, ISO 8601 UTC time, message key `msg`, no pid/hostname. */
export function createLogger(level: LogLevel, destination?: DestinationStream): Log {
  return pino(
    {
      level,
      timestamp: () => `,"time":"${new Date().toISOString()}"`,
      formatters: { level: (label) => ({ level: label }), bindings: () => ({}) },
    },
    destination ?? pino.destination({ fd: 1, sync: true }),
  );
}

/** Removes the password (and the whole URL) of DATABASE_URL from a message. */
export function redact(text: string, databaseUrl: string): string {
  let out = text.split(databaseUrl).join("[redacted-url]");
  try {
    const pw = decodeURIComponent(new URL(databaseUrl).password);
    if (pw) out = out.split(pw).join("[redacted]");
  } catch {
    /* not a URL: nothing more to hide */
  }
  return out;
}
