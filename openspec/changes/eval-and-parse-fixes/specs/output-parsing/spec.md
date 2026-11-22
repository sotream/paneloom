## ADDED Requirements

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
