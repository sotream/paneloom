## Decisions

- **Enforced by code, not by the prompt.** A prompt asks the model to keep a field and a small model sometimes will not. The code restores the pinned fields after the answer, so the guarantee does not depend on the model or on the prompt text.
- **What can be pinned: a closed set of paths.** `/props/<key>` for any key of the widget's props, and `/query/orderBy`. Not `component`, `layout`, `id`, `confidence` or the rest of `query`: changing the measure, the grouping or the filters changes what the widget means, and the designer decided that building queries by hand is not for the MVP. A new pinnable path is a spec change.
- **A pin is a path, not a value.** The value lives where it always lives (`props.polarity`); `pinned` only says "a person set this". A pinned path that is absent in the widget is allowed and means "keep it absent" (a person removed the field).
- **Restore before validation.** `editWidget` takes the model's candidate, replaces `pinned` with the old list, copies each pinned path from the old widget (or removes it when the old widget had none), and only then validates. No extra model call is needed for the common case. If the restored widget is invalid (for example the model changed the component and a pinned prop does not exist on the new one), the issues go to the one repair call like any invalid answer; if the repair also fails, the edit fails and the widget is unchanged.
- **`restored`.** The edit result carries the list of pinned paths whose value the model's answer had changed. It is empty when the model kept them. It is a list of paths only, never values.
- **Only people set `pinned`.** `generateDashboard` removes `pinned` from every widget the model writes, and `editWidget` ignores the model's `pinned` (it keeps the old one). A person sets it through the dashboard save.
- **A valid dashboard check.** `pinned` is validated like the rest: at most 8 entries, no duplicates, each from the closed set, and a `/props/<key>` entry must name a key the widget's component accepts. A pin on `/props/polarity` of a `LineChart` is invalid.
- **Additive.** The field is optional and absent in every dashboard saved before; the dashboard version stays 1 and no migration is added.
- **Versions.** `pinned` is part of the document, so every version stores it and revert restores it with the content.
- **No pins on regenerate.** A new generation is a new dashboard. Carrying pins over would need a way to match old and new widgets, which the MVP does not have.

## Open questions

- For the designer: how a pinned field looks, and how the app explains that AI left a field alone (`restored` is the data for that message).
- For the owner: when to teach the prompt about pinned fields, which needs the measured eval.
