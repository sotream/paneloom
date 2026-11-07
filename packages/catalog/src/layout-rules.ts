import { deepFreeze } from "./catalog.js";

// Values equal the layout-* tokens in tokens/export/dimension.json (a test keeps them in step).
export const layoutRules = deepFreeze({
  columns: 12,
  rowUnitPx: 72,
  gutterPx: 16,
  widgetPaddingPx: 20,
  maxRows: 200,
  maxWidgets: 24,
  pairings: [
    {
      name: "filter-above-targets",
      description:
        "A Filter widget sits on a row that is not below the row of any widget it targets (props.targets, or every other non-Filter widget when omitted).",
    },
  ],
});
