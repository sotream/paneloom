## MODIFIED Requirements

### Requirement: No external requests and a self-contained build

The built app SHALL make no request to another origin: no `http(s)://` or `//` URL in `index.html`, the CSS, or the JavaScript other than these strings, which are constants and message text and are never requested: the XML namespace constants `http://www.w3.org/2000/svg` (SVG), `http://www.w3.org/1999/xlink` (XLink), `http://www.w3.org/1998/Math/MathML` (MathML) and `http://www.w3.org/XML/1998/namespace` (XML) held by React DOM, the base `https://react.dev/errors/` of React's error messages, and, in the designer's static P, the namespace name `http://c2pa.org/manifest` (an attribute of her file); no web font, no analytics, no CDN. Requests of the app SHALL be to relative `/api/v1/...` paths only.

#### Scenario: Built files

- **WHEN** `vite build` has run and `dist` is searched for `https?://` and `//` URLs
- **THEN** the only matches are the four XML namespace constants (SVG, XLink, MathML and XML), the `react.dev/errors/` base and the `c2pa` namespace name listed above, and `index.html` references only relative `/assets/` files and `/favicon.svg`

#### Scenario: Requests

- **WHEN** every scenario of this change ran with the recording `API`
- **THEN** every recorded path starts with `/api/v1/`
