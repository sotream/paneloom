## ADDED Requirements

### Requirement: The info icon

`packages/design-system/src/icons.tsx` SHALL export `InfoIcon` (Lucide `info`, a circle with a lowercase i), self-hosted with the other icons through the one import of `lucide-react`, with its gesture class by `withGesture` as every icon. It SHALL be in the icon catalogue and its story. It is used by the marker of `merged-value-marker`.

#### Scenario: One import

- **WHEN** the guard test of "One source for icons" runs
- **THEN** it passes, and `InfoIcon` is an export of `icons.tsx` and renders the Lucide `info` paths
