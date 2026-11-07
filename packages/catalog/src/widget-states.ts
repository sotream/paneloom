import { deepFreeze } from "./catalog.js";

export type WidgetStateEntry = {
  /** One line, for people and for the renderer's tests. */
  meaning: string;
  /** Props the widget shell needs in this state. */
  shellProps: readonly string[];
};

/**
 * The states a widget shell can be in. The shell is the frame the renderer puts around every
 * widget; the model never emits it, so this is not part of the dashboard description and does not
 * change its version. The states match the designer's WidgetShell; truncation and the other cases of docs/spec.md section 7 are added as they are designed.
 */
export const widgetStates = deepFreeze({
  ready: { meaning: "The data arrived and the component shows it.", shellProps: ["title"] },
  loading: { meaning: "The query is running; the shell shows a progress bar and a short message.", shellProps: ["title"] },
  assembling: {
    meaning: "The model is still building the widget; the shell shows placeholders and what is done so far.",
    shellProps: ["title", "progress"],
  },
  error: {
    meaning: "The widget could not be shown; the shell shows a short message and a code, never raw error text.",
    shellProps: ["title", "errorCode"],
  },
  slow: { meaning: "The query runs longer than expected; the shell shows the elapsed time and offers to cancel.", shellProps: ["title", "elapsed"] },
  empty: { meaning: "The query returned no rows; the shell says so and offers a wider period.", shellProps: ["title", "emptyDetail"] },
  low_confidence: {
    meaning: "The model made an assumption it is unsure about; the shell shows the body and the assumption.",
    shellProps: ["title", "hint"],
  },
} satisfies Record<string, WidgetStateEntry>);

export type WidgetState = keyof typeof widgetStates;
