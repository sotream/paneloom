## Why

`version-history-list` says the date in "Restored the version from <date>, HH:mm" is "written as the day label is". The day label reads "Today" and "Yesterday" for the last two days, so a version restored from today would read "Restored the version from Today, 14:02". The owner decided on 21 Nov 2026 that this text always shows the plain date.

## What Changes

- `dialog-notice` (`MODIFIED`, whole requirement "Version row"): in "Restored the version from <date>, HH:mm" the date is always a plain date ("Nov 21, 14:02", with the year only when it is not the current year, the way the day label writes a date), and never "Today" or "Yesterday". Only that sentence changes.
- New scenario "Restored today".
- The day labels of the groups ("Today", "Yesterday", "Nov 15") do not change.

## Capabilities

### Modified Capabilities

- `dialog-notice`: "Version row" (added by `version-history-list`, not yet archived), whole.

## Archive order

Archive after `version-history-list`. This change is written from the text of `version-history-list`'s "Version row", which is not in `openspec/specs` yet.

## Impact

None. The implementation in #575 (`dateLabel` in the Version history body) already writes the plain date.
