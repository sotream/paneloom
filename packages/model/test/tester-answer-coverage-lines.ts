// answer-coverage (model-prompt, "The chat prompt asks for the filter of each option"): the line of the scenario "The line", copied
// from the delta spec word for word. It is in `chat` and `chat-repair` where a question is allowed, and nowhere else.
export const ROWS_LINE =
  '- When the options count different rows of one table, "clarification" also has "rows": { "table": <table>, "filters": [<one list per option, in the same order: the query filters that answer would use, [] for every row>] }. Leave "rows" out when the options differ only in measure, column or grouping. An option that leaves rows out starts with "Only"; no option holds a number of rows or a date range, the app counts them. Example from another domain: the options "Only fines with tax", "Only fines without tax" and "Add them as stored" have "filters": [[{ "field": "tax_included", "op": "eq", "value": true }], [{ "field": "tax_included", "op": "eq", "value": false }], []].';
export const ROWS_ADDS = ROWS_LINE.length + 1;
/** The prompt without the line, to compare with the texts and hashes recorded before it. */
export const undoCoverage = (t: string): string => t.split(ROWS_LINE + "\n").join("");
