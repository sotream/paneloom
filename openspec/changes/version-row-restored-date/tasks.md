Spec only. The implementation of `version-history-list` in #575 already writes the plain date (`dateLabel`, never "Today"), so no code task is needed.

## 1. Tests

- [ ] 1.1 Tester: a black-box test for the scenario "Restored today". A revert of a version created today reads "Restored the version from <today's date>, HH:mm" and never "Today" or "Yesterday"
