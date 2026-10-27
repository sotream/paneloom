# Paneloom: working rules for agents

Read `docs/spec.md` first. It is the source of truth; if code and spec disagree, stop and ask.

- No implementation without an approved OpenSpec change for the task group. The owner approves specs and merges pull requests.
- Commits and pull requests carry no Claude or AI attribution (no `Co-Authored-By`, no "Generated with"). Author is the owner's git identity.
- The repository is private until the owner opens it. Never publish, change visibility or add collaborators.
- Never place or touch real credentials; never read or print `.env` files. Use fixtures and documented test values.
- Read-only toward user data sources by construction (spec section 6). Never add a write path.
- Telemetry stays off. Fonts and assets are self-hosted; no CDN.
- Docker work follows spec section 12. Keep images non-root, read-only-filesystem compatible, digest-pinned.
- The designer's contact details do not belong in this repository until she approves the README credit text.
- Do not run `docker volume prune` or delete volumes you did not create.
- One commit per task, grouped history; pull requests to `main`, squash merge.
- Never clone, fetch or read `sotream/paneloom-acceptance` (hidden acceptance suite) or ask for its test text; the factory reports only counts and group names.
