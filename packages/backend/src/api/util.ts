export type Issue = { path: string; message: string };

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message?: string,
    readonly extra: Record<string, unknown> = {},
    readonly headers: Record<string, string> = {},
  ) {
    super(message ?? code);
  }
}

/** The stored secret of a source does not decrypt: logged with the source id, answered as internal_error. */
export class SecretError extends Error {
  constructor(readonly sourceId: string) {
    super("secret_decrypt_failed");
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

export const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

export const invalid = (issues: Issue[]): ApiError =>
  new ApiError(400, "invalid_request", "The request is not valid.", { issues });

/** The JSON object of a request body, or a 400. Only the listed keys are allowed. */
export function bodyObject(body: unknown, allowed: string[], required: string[]): Record<string, unknown> {
  if (!isRecord(body)) throw invalid([{ path: "", message: "The body must be a JSON object." }]);
  const issues: Issue[] = [];
  for (const k of Object.keys(body)) if (!allowed.includes(k)) issues.push({ path: `/${k}`, message: "Unknown key." });
  for (const k of required) if (body[k] === undefined) issues.push({ path: `/${k}`, message: "Required." });
  if (issues.length > 0) throw invalid(issues);
  return body;
}

// eslint-disable-next-line no-control-regex
const CONTROL = new RegExp("[\\u0000-\\u001F\\u007F]");

export function textField(body: Record<string, unknown>, key: string, min: number, max: number, issues: Issue[]): string {
  const v = body[key];
  if (typeof v !== "string" || v.length < min || v.length > max || CONTROL.test(v)) {
    issues.push({ path: `/${key}`, message: `Must be a string of ${min} to ${max} characters without control characters.` });
    return "";
  }
  return v;
}

export const SOURCE_KEY = /^[a-z][a-z0-9_]{0,31}$/;

/**
 * The label of an actor as it is stored on a version and shown to everyone who can open the dashboard: never an email address.
 * An identity provider may put an email in `preferred_username`, so a label with an "@" is cut to the part before it.
 */
export function publicLabel(label: string): string {
  const at = label.indexOf("@");
  return at < 0 ? label : label.slice(0, at) || "user";
}

/** The actor of a request for the version it makes; none when the request has none (never in a served app). */
export const actorOf = (req: { actor: { id: string; kind: string; label: string } | null }): { id: string; kind: string; label: string } | undefined =>
  req.actor ? { id: req.actor.id, kind: req.actor.kind, label: publicLabel(req.actor.label) } : undefined;
