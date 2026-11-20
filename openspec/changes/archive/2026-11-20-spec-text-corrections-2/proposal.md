## Why

`app-shell-corrections` (archived in #452) replaced the whole requirement "No external requests and a self-contained build" and two statements of the result do not hold. An archived change is not edited, so they are corrected here as a MODIFIED delta with the whole requirement.

## What Changes

1. **The "Requests" scenario is back.** The whole-requirement replace dropped it, while the SHALL text still says requests go to relative `/api/v1/...` paths only. Its text is the one of the living spec before #452.
2. **"Built files" matches the list.** It said "the five namespace strings"; the requirement lists four XML namespace constants (SVG, XLink, MathML, XML), the `react.dev/errors/` base and the `c2pa` namespace name. The scenario now says that. The requirement text is unchanged.

Spec only; no code.

## Capabilities

### Modified Capabilities

- `app-shell`: "No external requests and a self-contained build".
