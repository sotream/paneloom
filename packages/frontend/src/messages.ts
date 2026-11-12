import { ApiError } from "./api.js";

export const GENERIC = "Something went wrong. Try again.";
export const RATE_LIMITED = "Too many requests. Wait a moment and try again.";

/**
 * Fixed English sentences for failures. Raw server text never reaches the screen, so no URL or SQL leaks.
 * `map` keys are an API error code ("source_key_taken") or an HTTP status ("413"); the code wins.
 */
export function errorText(e: unknown, map: Record<string, string> = {}): string {
  if (e instanceof ApiError && e.status === 429) return RATE_LIMITED;
  if (e instanceof ApiError) return (e.code && map[e.code]) || map[String(e.status)] || GENERIC;
  return GENERIC;
}

/** Sentences for a model failure code, shared by the build screen and the point edit. */
export const modelFailure: Record<string, string> = {
  provider_unreachable: "The model could not be reached. Check that the model server is running and its settings are correct.",
  provider_timeout: "The model took too long to answer.",
  remote_not_allowed: "This server is set to use a remote model, which is not allowed. See Settings.",
};
export const modelFailureDefault = "The model could not build a valid dashboard. Try rephrasing your request.";

export const sourceErrors: Record<string, string> = {
  source_not_found: "That data source no longer exists.",
  source_unreachable: "The data source could not be reached.",
};

export const KEY_PATTERN = /^[a-z][a-z0-9_]{0,31}$/;
export const KEY_HELP = "Use lowercase letters, digits and underscore, starting with a letter.";

/** The inspector's Query tab. */
export const NOT_RUN = "Run the widget to see its SQL.";
/** The label of a category (a bar, a text cell, an x label, a filter option) whose value is missing. */
export const EMPTY_CATEGORY = "(empty)";
export const NO_NOTES = "The AI left no notes for this widget.";
export const POLARITY_CONFLICT = "The dashboard changed in the meantime, so your change was not saved. Try again.";
export const COPY_LOAD_FAILED = "Could not get the text. Try again.";

/** What category values are, under "Where your data goes" and as the help of the admin switch. */
export const CATEGORY_VALUES_HELP = "The distinct values of columns that hold at most 20 short values, such as a status. Never from hidden columns or columns that look personal.";

/** Under the request field of the Build screen: the request is kept with the dashboard and shown in "Copy for AI" to every role. */
export const REQUEST_VISIBLE = "Your request is kept with the dashboard and is visible to everyone who can open it.";
