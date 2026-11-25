## Context

Input: the designer's comment on #524 (24 November) and the Figma frame "Reports · New report · Dashboard prefilled · Light · 1440" (node 609:23768) with the Select state `readonly` (node 609:23764 in set 252:1821), read through the Figma MCP. Only the design decisions of her comment are taken.

Today (`main` at 408dc728): `report-dialog.tsx` keeps the dashboard in `useState(report?.dashboardId ?? chosen ?? "")` and renders it with `SelectInput`, `disabled` for an existing report; `choose` starts `false` ("All KPI cards") for a new report; Name has no placeholder; the submit button is enabled and an empty Name gives "Enter a name for this report." on submit. `SelectInput` renders `NativeSelect`: `span.pl-select` with `select.pl-field-native.pl-t-control` and `ChevronDownIcon`.

Figma tokens of `state=readonly`: 240 × `size-control-m` (32), `radius-control`, fill `surface-sunken`, no stroke, the value in `text-default` at `space-3` from the left, the same text style as `state=default` (`body-strong` in Figma; the code's `pl-field-native` uses `control`, which stays), the chevron layer hidden. `state=default` has `surface-default`, a `border-control` stroke and the chevron in `icon-subtle`.

## Decisions

1. **Read-only Dashboard, only from the dashboard menu.** Her comment scopes it to ⋯ → Email report…. "New report" keeps the editable select; "Edit report" keeps its `disabled` select (the dashboard is fixed there too, but her decision does not name it; open question 2).
2. **The read-only select is a read-only text input, not a select.** A native `select` has no `readonly`, and `disabled` takes it out of the tab order and greys it, which is not her state. So `SelectInput` with `readOnly` renders `input.pl-field-native.pl-field-native--readonly` with `readonly`, the same label, `aria-describedby` and value text, and no chevron. It is focusable, a screen reader reads "Dashboard, Shop sales, read only", and it has no list to open. It shows the focus ring when focused by keyboard.
3. **Hint, card default and disabled button use what exists.** The hint is the native `placeholder` (it stays while focused and goes when the person types, exactly as she describes) in `text-subtle`, as `form.css` already draws placeholders. "All KPI cards" is already the default of a new report. The mockup's footer label "Save" comes from the Edit state; the new-report footer stays "Cancel" and "Create report", and her "Save disabled" applies to "Create report". It is `disabled` (native) while `name.trim()` is empty, so neither a click nor Enter in a field submits; the existing message "Enter a name for this report." stays for any other path that submits (none in this state).
4. **No Preview in the prefilled state** (her open question). A new report has no Preview by the living text ("New report has no preview"), and the preview is `POST /reports/{id}/run`, which needs a saved report. The mockup's Preview, "Preview email" and "Send test" are left over from the Edit state, as she notes for the subject. So the question of the subject while Name is empty does not arise and no new text is written. If she wants a preview before saving (it needs a new read-only route and is out of scope), the engineer's proposal for the subject would be the server's subject with the dashboard's title in place of the name, "[Paneloom] Report: Shop sales" (open question 1).
5. **The mockup's title "New report" is not taken**: her comment does not name it, and the dialog title of a new report is "Email report" in the spec and the code. Asked as open question 3.

## Non-goals

- No API change, no new route. A dashboard the caller may view but not edit still shows Email report… by the role rule of `app-navigation`; Create report then fails as any `POST /reports` refused by the server, with the alert form's error rule. Unchanged here.

## Open questions (owner / designer)

1. Preview subject while Name is empty. Recommendation: no Preview in a new report (decision 4), as specified today. Engineer's proposal for the designer, only if she wants a preview before saving: "[Paneloom] Report: <dashboard title>" until a name is typed.
2. Should "Edit report" use the new `readonly` Select for its fixed Dashboard instead of `disabled`? Recommendation: yes, in a later delta; it is the same fact (a report belongs to one dashboard).
3. Should "New report" from the Reports page also get the Name hint and the disabled "Create report"? And is the title of the new-report dialog "Email report" (spec) or "New report" (mockup)? Recommendation: hint and disabled button for both entries, for one behaviour; keep the title "Email report" unless she changes it.
