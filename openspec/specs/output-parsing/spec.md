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

### Requirement: Parse errors that help the repair

An `invalid_clarification` SHALL name its cause in its `message`, in the form of the other parse errors with a detail: "The clarification does not have the required shape (<cause>).", where the cause is the first rule the clarification breaks, in the order of the checks: `clarification is not an object`, `it needs exactly the keys question and options`, `the question is not a string`, `options is not a list`, `the question is empty`, `the question has <n> characters; at most 200`, `the question has a control or invisible character`, `it has <n> option(s); give 2 to 4`, and for the option at 1-based position `<k>`: `option <k> is not a string`, `option <k> is empty`, `option <k> has <n> characters; at most 80`, `option <k> has a control or invisible character`, `option <k> repeats an earlier option`. The cause holds counts and positions only, never a piece of the text, and the message stays one line of at most 200 characters. The flows pass the message on as the repair prompt's issue (as today), so no prompt text and no prompt id changes.

Where the strict parse fails and mending is allowed, the parser SHALL also drop a stray double quote that stands outside a string after the last value, with the comma before it (`{"outcome":"message","text":"Done.","}` reads as `{"outcome":"message","text":"Done."}`). A quote followed by anything but closing brackets and spaces is not touched, and an answer that is still not valid JSON fails as before.

#### Scenario: The cause of an invalid clarification

- **WHEN** a clarification has an option of 83 characters at position 2, a question of 201 characters, 1 option, 5 options, two options equal after trimming, an option that is a number, an empty first option, or an extra key
- **THEN** the messages end with `(option 2 has 83 characters; at most 80).`, `(the question has 201 characters; at most 200)`, `(it has 1 option; give 2 to 4)`, `(it has 5 options; give 2 to 4)`, `(option 2 repeats an earlier option)`, `(option 2 is not a string)`, `(option 1 is empty)` and `(it needs exactly the keys question and options)`, and no message holds a piece of the answer

#### Scenario: The repair is told

- **WHEN** a generate answer is a clarification with one option and the next answer is a valid dashboard
- **THEN** the repair prompt's issues are `[{ code: "invalid_clarification", path: "", message: "The clarification does not have the required shape (it has 1 option; give 2 to 4)." }]` and the result is `ok`

#### Scenario: A stray quote after the last value

- **WHEN** the answer is `{"outcome":"message","text":"I can only change the selected widget.","}` (a billed Haiku chat answer that failed both attempts)
- **THEN** it parses as `{ outcome: "message", text: "I can only change the selected widget." }`, while `{"a":"` is still `invalid_json`

### Requirement: A chat question that carries its outcome

In a chat turn (`chat`, `chat-repair`), an answer object with exactly the keys `outcome` and `clarification`, `outcome` being `"clarification"`, SHALL be read as `{ "clarification": <the same value> }`, with every rule of "Clarifications" and "Parse errors that help the repair". Any other object SHALL be read as today. `generate`, `repair`, `edit` and `edit-repair` SHALL NOT read it. Since `full-run2-prompt-fixes`, the chat prompt shows the question in this wrapped form (`model-prompt` "The chat question carries its outcome in the prompt") and its examples in the plain form; both SHALL stay accepted and SHALL give the same result.

#### Scenario: The wrapped question of the billed run

- **WHEN** a chat turn with a question allowed gets `{"outcome":"clarification","clarification":{"question":"Best by which measure?","options":["Lead count","Won amount","Lead amount"]}}` (Haiku's first attempt in `chat-clarify-vague`)
- **THEN** the turn ends with `outcome` `"clarify"`, the question "Best by which measure?" and the three options, after one provider call, with no repair prompt

#### Scenario: The same as the plain form

- **WHEN** the wrapped form and the plain form `{"clarification":{…}}` of the same question are each given to a chat turn
- **THEN** both give the same result and the same trace outcome for the attempt

#### Scenario: A wrapped question that breaks the shape

- **WHEN** a chat turn gets `{"outcome":"clarification","clarification":{"question":"Which?","options":["A"]}}`
- **THEN** the attempt fails with `invalid_clarification` and the cause `it has 1 option(s); give 2 to 4`, as the plain form would

#### Scenario: Not the wrapped form

- **WHEN** a chat turn gets `{"outcome":"clarification","clarification":{"question":"Which?","options":["A","B"]},"text":"x"}` or `{"outcome":"clarify","clarification":{"question":"Which?","options":["A","B"]}}`
- **THEN** each is read as today: an `invalid_value` issue at `/outcome` and a repair

#### Scenario: No question allowed

- **WHEN** a chat turn with 2 earlier clarifications gets the wrapped form of a valid question
- **THEN** the attempt is `clarification_not_allowed`, as for the plain form

#### Scenario: Generate does not read it

- **WHEN** `parseModelOutput` (the reading of `generate`, `repair`, `edit` and `edit-repair`) gets the wrapped form of a valid question
- **THEN** the result has `kind` `"json"` and the object is returned as it is

#### Scenario: The form the prompt shows

- **WHEN** a chat turn with a question allowed gets `{"outcome":"clarification","clarification":{"question":"Best by which measure?","options":["Won amount","Lead count","Average amount"]}}`, the form of the clarification line of the chat prompt
- **THEN** the turn ends with `outcome` `"clarify"` after one provider call, and the plain form `{"clarification":{…}}` of the same question gives the same result

### Requirement: A chat question can carry the rows of its options

In a chat turn the clarification MAY have a third key `rows`: `{ "table", "filters" }`, where `filters` has one list of query conditions per option, in order, on columns of that table. This extends "it needs exactly the keys question and options". A `rows` of any other shape SHALL be dropped and the question read without it, with no issue and no repair. `generate`, `repair`, `edit` and `edit-repair` SHALL read the key as before.

#### Scenario: A question with rows

- **WHEN** a chat question has three options and `rows.filters` has three lists, the last one empty
- **THEN** the result has the question, the options and `rows`

#### Scenario: A list is missing

- **WHEN** there are three options and two lists
- **THEN** the result is the question with its options and no `rows`

#### Scenario: Options cut to three

- **WHEN** four options and four lists come back
- **THEN** the first three of both are kept

#### Scenario: Outside the chat

- **WHEN** a `generate` answer has the key
- **THEN** it is `invalid_clarification`, as today

### Requirement: Rows beside the clarification

In a chat turn, an answer with `rows` next to `clarification`, with or without `outcome` `"clarification"`, SHALL be read as if `rows` were inside it; a valid `rows` inside wins. A `rows` of any other shape SHALL be dropped there too, with no issue and no repair. This extends "exactly the keys `outcome` and `clarification`" of "A chat question that carries its outcome"; any other extra key SHALL be read as before.

#### Scenario: The form of the billed screen

- **WHEN** a chat turn gets `{"outcome":"clarification","clarification":{"question":"Which?","options":["A","B"]},"rows":{"table":"bills","filters":[[{"field":"paid","op":"eq","value":true}],[]]}}`
- **THEN** the turn ends with `outcome` `"clarify"` and `rows`, after one provider call

#### Scenario: A bad list beside it

- **WHEN** the same answer has one list for two options
- **THEN** the result is the question with its options and no `rows`, after one provider call
