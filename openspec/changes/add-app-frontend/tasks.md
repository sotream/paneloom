## 1. Package, shell, theme

- [ ] 1.1 `@paneloom/frontend`: dependencies and exact-pinned dev dependencies (`jsdom`, Testing Library), `frontend -> catalog` edge, tsconfig paths, vitest config with jsdom; Dockerfile `deps` stage unchanged (spec `app-shell`)
- [ ] 1.2 `src/ui/` primitives, `src/theme.css` (light and dark, contrast pairs), tokens import, `public/favicon.svg`, `index.html` meta, `src/messages.ts`
- [ ] 1.3 `api` module over injected `fetch`, token handling, hash router, sign-in screen, layout and navigation, focus and skip link
- [ ] 1.4 Tests: every scenario of `app-shell` (including the built-output test)

## 2. Sources and settings screens

- [ ] 2.1 Sources list, connect form, CSV upload with cancel, delete dialog (spec `source-screens`)
- [ ] 2.2 Data overview with samples toggle
- [ ] 2.3 Settings screen (spec `settings-screen`)
- [ ] 2.4 Tests: every scenario of both specs

## 3. Canvas

- [ ] 3.1 Chart maths (`scale`, `niceTicks`, `linePaths`, `barRects`) with unit tests
- [ ] 3.2 `KpiCard`, `LineChart`, `BarChart`, `DataTable`, `Filter` renderers and the table toggle
- [ ] 3.3 Grid placement at three widths; progressive runner (4 at a time, abort, slow, retry, empty, truncated, low confidence)
- [ ] 3.4 Tests: every scenario of `canvas`

## 4. Build flow and tools

- [ ] 4.1 Build screen: generate, cancel, partial, clarification loop, failures, open by id (spec `build-flow`)
- [ ] 4.2 Query view, point edit with clarification, undo, dashboards list (spec `widget-tools`)
- [ ] 4.3 Tests: every scenario of both specs

## 5. Serving and image

- [ ] 5.1 Backend static handler, headers, `STATIC_DIR` validation and docs (spec `static-serving`)
- [ ] 5.2 Dockerfile builds the frontend into `/app/public`; image smoke test fetches `/`
- [ ] 5.3 Tests: unit tests of the handler, integration test with a built frontend, raw-socket traversal cases
- [ ] 5.4 `docs/ui.md` (screens, states, contrast pairs, CSP rule, the group 5 swap)

## 6. Closing

- [ ] 6.1 `pnpm check` and the integration run pass locally; CI is green
