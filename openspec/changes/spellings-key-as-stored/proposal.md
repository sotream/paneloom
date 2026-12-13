## Why

The final run of `value-rules-in-prompt` showed Sonnet 5.5 writing assumptions such as "Priority values are shown as stored" about a column with no rule, without a `spellings` entry naming the column. Under the eval check as the spec defines it (#1052), Sonnet `rules-no-assumption` is 1/5 (#1051). An earlier wording that listed "counted apart, merged, cleaned or as stored" in the data line made Sonnet tag most of these lines; the final wording dropped that list from the data line, and the key line only says "counted or merged".

Today the reader sees no difference: an assumption is hidden only for a column with a rule. The `spellings` key is what lets the app tie such a line to its column later, so the model should give it for every spelling assumption, as the spec already says.

## What Changes

- The key line says which assumptions need an entry in the same four words as the eval check: "how the spellings of a column are taken (counted apart, merged, cleaned or as stored)". The data line is unchanged.
- All eight prompt tables move to `generate` 171 to 178 and chat 173 to 180; size and room bounds move by the added characters (no text is cut).
- Measurement: an A/B, then one full Haiku and Sonnet run, within the owner's budget (raised to 45 USD on 2026-12-13).

## Capabilities

### Modified Capabilities

- `model-prompt`: the key line names the four ways.
- `prompt-builder`: new prompt versions and size bounds.

## Impact

`packages/model/src/prompt.ts`, `packages/model/src/types.ts`, the prompt tests (hashes, sizes, room), `docs/model.md`, an eval record in `docs/eval-runs/spellings-key-as-stored/`. No API, UI or schema change.
