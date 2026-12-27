## Decisions

### Designer decision (https://github.com/sotream/paneloom/issues/1258)

**Decision**
- The bucket that holds today, and any bucket after it, is always partial, whatever dates the data has. This holds for weeks, months, quarters and years, in the time zone the query uses.
- The line is dashed from the last complete bucket on: here November to December to January.
- "Data until" is the latest date that is not after today: "data until 2 Dec 2026".
- A KPI compares the last complete period with the one before it, as it does now.

**Why**
- Three wrong rows in 8,978 switched off the protection against a false drop. The drop is what a person acts on first.
- "Has this month ended?" is a fact of the calendar. It needs no threshold and no model.

**Rejected**
- Ignoring future dates when they are under 1% of rows: a threshold to tune, and the calendar answers the question without it.
- Dropping future rows from the query: they can be right (due dates, bookings), and it would change the number silently.

### Question to Engineer: can `partialBuckets` say that the last two or more buckets are partial?

Not today: it is `{ first, last, from?, until? }` with booleans, and the line, sparkline and KPI assume one trailing point. Recommended and specified: add optional `lastCount` (present when 2 or more). `last` keeps its meaning, so existing clients and stored test data stay valid. Alternative considered: the date where the partial part starts; rejected, the client would have to compare bucket dates again.

### Engineering

- Time zone is UTC: both adapters run the session in UTC and buckets are cut in UTC. "Today" is the server's UTC date, passed to `runExtras` as `options.today` (default: now) so tests can fix it.
- Trailing partial = bucket's last day is today or later, or after `until`. The second half is the existing rule, applied to the latest non-future date.
- The first-end rule is unchanged. Hour and day buckets are unchanged.
- Bar charts have no partial marking today and get none here.
- Scheduled runs (alerts, reports) run without extras and are not affected.
