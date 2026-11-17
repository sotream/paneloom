## MODIFIED Requirements

### Requirement: No external requests and a self-contained build

The built app SHALL make no request to another origin: no `http(s)://` or `//` URL in `index.html`, the CSS, or the JavaScript other than XML namespace constants of SVG (`http://www.w3.org/2000/svg`) and, in the designer's static P, the namespace name `http://c2pa.org/manifest` (an attribute of her file, never requested), no web font, no analytics, no CDN. Requests of the app SHALL be to relative `/api/v1/...` paths only.

#### Scenario: Built files

- **WHEN** `vite build` has run and `dist` is searched for `https?://` and `//` URLs
- **THEN** the only matches are the SVG namespace and the `c2pa` namespace name of the static P, and `index.html` references only relative `/assets/` files and `/favicon.svg`

#### Scenario: Requests

- **WHEN** every scenario of this change ran with the recording `API`
- **THEN** every recorded path starts with `/api/v1/`
