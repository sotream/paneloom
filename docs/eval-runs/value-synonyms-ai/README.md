# value-synonyms-ai: eval record

`paneloom-eval synonyms --provider anthropic --repeat 5`, 14 cases (the 4 scripted-only cases are skipped for a live provider), 70 runs per model. Haiku 5.5 (`claude-haiku-5-5`) and Sonnet 5.5 (`claude-sonnet-5-5`).

| Run | Commit | Haiku | Sonnet | USD |
| --- | --- | --- | --- | --- |
| first | `b12752ca` | 70/70 | 63/70 | 0.068 |
| after fixes | `ac9a9361` | 70/70 | 70/70 | 0.062 |

First run, Sonnet failures and root causes:
- `syn-typos-left-alone` 0/5 and `syn-abbreviation` 2 of 5 failed with `invalid`: Sonnet put prose before or after the JSON object. Code fix: `parseSynonyms` takes the one top-level object with the single key `groups` out of the text; member checks stay strict.
- `syn-typos-left-alone`: "Lviw" is a plausible transliteration, not a typing mistake (case fix: "Lvib").
- `syn-abbreviation`: "New York" is also a state, so leaving it out is right (case fix: values "NYC", "New York City", "Boston").

Only `report.json` and `report.md` are committed.
