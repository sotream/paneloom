## Why

The requirement "No external requests and a self-contained build" of `app-shell` lists the allowed URL strings in the built files as the SVG namespace and the `c2pa` namespace name. The built JavaScript also holds strings of React DOM and of React's error decoder: the XLink, MathML and XML namespace constants and the base `https://react.dev/errors/`. They are constants and message text, never requested (the CSP would refuse a request anyway), but the text did not list them, so the tester's strict test of the scenario "Built files" failed. A merged change cannot be edited, so the list is corrected here.

## What Changes

- `app-shell`, "No external requests and a self-contained build": the allowed strings are listed exactly (below); the scenario "Built files" says the same.

## Capabilities

### Modified Capabilities

- `app-shell`: the requirement above.
