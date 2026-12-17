// The line of snapshot-measures (model-prompt "The prompt tells the model about snapshot measures"). The spec fixes its content, not its characters
// (the owner reviews the text), so the characters are the ones the owner approved in the implementation, pinned here word for word.
export const SNAPSHOT_LINE =
  '- Daily rows of a table hold two kinds of number column. What happens on a day (books lent, fines paid) stays sum. What stands on a day (books on loan, fines owed) is a level, and its measure is { "agg": "sum_last", "field": <the level>, "dateField": <its date column>, "alias" }: two steps, the level summed across the other columns within each day, then its last day with data in each time bucket (in the period when there is no bucket). Every measure of such a query is sum_last with the same "dateField", and no bucket is "hour". An assumption names the measure, the last day of each bucket and what it was summed over: "Books on loan is the value on the last day of each month, summed over branches and genres." Example from another domain: books on loan per month is sum_last of on_loan by loaned_on; books lent per month is sum of lent.';
/** The line with its separator: the length the line adds to every system message. */
export const SNAPSHOT_ADDS = SNAPSHOT_LINE.length + 1;
/** Puts a system message back to its text before snapshot-measures. */
export const undoSnapshot = (t: string): string => t.replace(`${SNAPSHOT_LINE}\n`, "");
