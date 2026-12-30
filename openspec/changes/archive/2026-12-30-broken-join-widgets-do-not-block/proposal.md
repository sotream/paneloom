## Why

"A save is checked without the hidden columns" now lets an unchanged broken widget through, and the requirement on relations still refused every save with a broken joined widget. The owner chose one rule (30 Dec).

## What Changes

- A save is refused for `join_no_relation` or `join_disabled` only when it adds or changes that widget.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `dashboards-api`: runs, copies and document checks use the relations of the source.

## Impact

Spec and tests only.
