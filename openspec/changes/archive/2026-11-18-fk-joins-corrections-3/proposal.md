## Why

The requirement "Runs, copies and document checks use the relations of the source" (`fk-joins`, `dashboards-api`) says a stored widget whose foreign key was dropped fails to run as `422 query_rejected` "with the existing fixed message and no mention of the relation", and its scenario "A dropped foreign key" says "the fixed message, nothing about a relation". The fixed message of a refused query is `The query was rejected (<code>).`, so for this case it is `The query was rejected (join_no_relation).`: the code is a fixed word of the service's own vocabulary and says nothing about which key, constraint or table was meant. Decided by the lead: that is the intended answer, and what must never appear is a key, a constraint or a table name. The code already answers so (`execute-widget.ts` writes the code into the fixed sentence); the text did not say it, and the tester's test read "nothing about a relation" as "no `relation` in the body". A merged change cannot be edited, so it is corrected here.

## What Changes

- `dashboards-api`, "Runs, copies and document checks use the relations of the source": the answer for a dropped or hidden foreign key is `422 query_rejected` with `The query was rejected (join_no_relation).`; no key, constraint or table name appears. The scenario "A dropped foreign key" says so.

## Capabilities

### Modified Capabilities

- `dashboards-api` (the requirement added by `fk-joins`, not yet archived).
