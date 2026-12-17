// The line of snapshot-measures (model-prompt "The prompt tells the model about snapshot measures"). The spec fixes its content, not its characters
// (the owner reviews the text), so the characters are the ones the owner approved in the implementation, pinned here word for word.
export const SNAPSHOT_LINE =
  '- A number column that is a level on a date (what stands on that day, such as books on loan or copies in stock) in a table of daily rows is totalled in two steps: { "agg": "sum_last", "field": <the level>, "dateField": <its date column>, "alias" } sums it across the other columns within each day, then takes the last day with data of each time bucket (of the period when there is no bucket); summing a level over days multiplies it, so never use sum for one. Every measure of such a query is sum_last with the same "dateField", and no bucket is "hour". What happens on a day (books lent, fines paid) stays sum. An assumption names the measure, the last day of each bucket and what it was summed over: "Books on loan is the value on the last day of each month, summed over branches and genres." Example from another domain: books on loan per month is sum_last of on_loan by loaned_on; books lent per month is sum of lent.';
/** The line with its separator: the length the line adds to every system message. */
export const SNAPSHOT_ADDS = SNAPSHOT_LINE.length + 1;
/** Puts a system message back to its text before snapshot-measures. */
export const undoSnapshot = (t: string): string => t.replace(`${SNAPSHOT_LINE}\n`, "");
