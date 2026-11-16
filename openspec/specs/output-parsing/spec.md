# output-parsing Specification

## Purpose
TBD - created by archiving change add-model-layer. Update Purpose after archive.

## Requirements

### Requirement: Extracting one JSON object

`parseModelOutput(text)` SHALL be pure and SHALL never throw. It SHALL return `ParseResult`: `{ ok: true, kind: "json", value, extractedFrom: "plain" | "fence" }`, `{ ok: true, kind: "clarification", clarification: Clarification }`, or `{ ok: false, error: { code, message } }`, with `code` one of `empty_output`, `not_json`, `invalid_json`, `prose_around_json`, `multiple_json`, `json_too_large`, `json_too_deep`, `invalid_clarification`, and `message` a single line of at most 200 characters that does not contain any part of `text`. The text is processed as follows, in this order:

1. A value that is not a string, or a string that is empty after removing surrounding whitespace and a leading byte-order mark (U+FEFF), gives `empty_output`.
2. A string longer than 1048576 characters gives `json_too_large`.
3. If the trimmed text is a single JSON value, that value is the result with `extractedFrom` `"plain"`. If that value is not an object (an array, a string, a number, a boolean, `null`), the result is `not_json`.
4. Else, if the trimmed text is exactly one fenced block, that is, it starts with three backticks, optionally followed by `json` and spaces or tabs, then a line break, then the content, a line break and three backticks and nothing else, the content is parsed as in step 3 with `extractedFrom` `"fence"`; content that is not valid JSON gives `invalid_json`.
5. Else the text is searched for JSON objects (a `{` that starts a balanced object, braces inside strings not counted): none and no `{` at all gives `not_json`; a `{` but no balanced object that parses gives `invalid_json`; two or more objects, or two or more fenced blocks, give `multiple_json`; exactly one object with any other non-whitespace text around it (prose, an opening sentence, a closing remark, a fence with text outside it) gives `prose_around_json`.
6. A parsed value nested deeper than 32 levels of objects and arrays gives `json_too_deep` (checked before parsing, so a deeply nested text never overflows the stack).

When the result of steps 3 or 4 is an object with exactly one key, `clarification`, it SHALL be validated as a clarification: `{ "question": string, "options": string[] }` with no other key, `question` 1 to 200 characters after trimming, 2 to 4 `options` of 1 to 80 characters after trimming, all different after trimming, and no string containing a control character other than a space, a bidirectional control or a zero-width character; the result is then `kind` `"clarification"` with the trimmed strings, and an invalid shape gives `invalid_clarification`. Any other object, including one with a `clarification` key and other keys, is returned as `kind` `"json"`.

#### Scenario: Plain object

- **WHEN** `parseModelOutput('{"a":1}')` and `parseModelOutput('  \n{"a": 1}\n ')` are called
- **THEN** both return `{ ok: true, kind: "json", value: { a: 1 }, extractedFrom: "plain" }`

#### Scenario: Fenced block

- **WHEN** `parseModelOutput('```json\n{"a":1}\n```')`, `parseModelOutput('```\n{"a":1}\n```')` and the same with surrounding blank lines are called
- **THEN** each returns `{ ok: true, kind: "json", value: { a: 1 }, extractedFrom: "fence" }`

#### Scenario: Prose is rejected

- **WHEN** `parseModelOutput` is called with `Here is your dashboard: {"a":1}`, `{"a":1} Hope this helps!`, `Sure!\n```json\n{"a":1}\n```\nLet me know.`, ````json\n{"a":1}\n``` done`
- **THEN** each returns `{ ok: false, error: { code: "prose_around_json", ... } }`

#### Scenario: Other failures

- **WHEN** `parseModelOutput` is called with `""`, `"   "`, `undefined`, `42`, `null` (the value); with `I cannot do that.`; with `{"a":`; with `{"a":1} {"b":2}`; with two fenced blocks; with `[1,2]`, `"text"`, `42`, `true`, `null` (as JSON text); with a fence whose content is `not json`
- **THEN** the codes are, in order: `empty_output`, `empty_output`, `empty_output`, `empty_output`, `empty_output`, `not_json`, `invalid_json`, `multiple_json`, `multiple_json`, `not_json`, `not_json`, `not_json`, `not_json`, `not_json`, `invalid_json`

#### Scenario: Size and depth

- **WHEN** a string of 1048577 characters, a text of an object containing 33 nested arrays (34 levels), a text of exactly 32 levels in total, and a text of 100000 nested arrays are parsed
- **THEN** the codes are `json_too_large`, `json_too_deep`, success, `json_too_deep`; and no call throws or takes longer than 1 second

#### Scenario: Prototype keys

- **WHEN** `parseModelOutput('{"__proto__":{"polluted":true},"a":1}')` is called
- **THEN** the result is `ok` with an own key `__proto__` in `value` and `({}).polluted` is `undefined`

#### Scenario: A BOM is ignored

- **WHEN** the text is a U+FEFF followed by `{"a":1}`
- **THEN** the result is `{ ok: true, kind: "json", value: { a: 1 }, extractedFrom: "plain" }`

#### Scenario: No echo

- **WHEN** a failing text contains the canary `CANARY-9a2`
- **THEN** the error `message` does not contain it

### Requirement: Clarifications

A valid clarification SHALL be returned as `{ ok: true, kind: "clarification", clarification: { question, options } }`.

#### Scenario: Valid

- **WHEN** `parseModelOutput('{"clarification":{"question":" Which period? ","options":["Last 30 days","This year"," All time"]}}')` is called
- **THEN** the result is `{ ok: true, kind: "clarification", clarification: { question: "Which period?", options: ["Last 30 days", "This year", "All time"] } }`

#### Scenario: Bounds

- **WHEN** a clarification has 2 options, and one has 4 options
- **THEN** both are accepted; with 1 option, 5 options, an empty list, a missing `options`, a non-array `options`, an option that is not a string, an empty or blank option, an option of 81 characters, a question of 201 characters or empty, two options that are equal after trimming (`"A"` and `" A "`), an extra key next to `question` and `options`, an option with a line feed in it, the result is `{ ok: false, error: { code: "invalid_clarification" } }`

#### Scenario: Not a clarification

- **WHEN** the objects `{"clarification":{"question":"Which?","options":["A","B"]},"version":1}`, `{"clarification":5,"version":1}` and `{"clarification":5}` are parsed
- **THEN** the first two results have `kind` `"json"` (the object is returned as it is, for the validator to judge) and the third is `{ ok: false, error: { code: "invalid_clarification" } }`

#### Scenario: Fenced clarification

- **WHEN** the valid clarification is wrapped in a fenced block
- **THEN** the result is a clarification, as for plain text
