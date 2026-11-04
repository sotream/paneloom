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
 * change its version. More states from docs/spec.md section 7 are added here as they are designed.
 */
export const widgetStates = deepFreeze({
  ready: { meaning: "The data arrived and the component shows it.", shellProps: ["title"] },
  loading: { meaning: "The query is running; the shell shows a placeholder of the final size.", shellProps: ["title"] },
  error: {
    meaning: "The widget could not be shown; the shell shows a short message and a code, never raw error text.",
    shellProps: ["title", "errorCode"],
  },
} satisfies Record<string, WidgetStateEntry>);

export type WidgetState = keyof typeof widgetStates;
