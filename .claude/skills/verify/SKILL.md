---
name: verify
description: How to check a change in this repository before committing or merging. Use before every commit, before calling work done, and when a brief says "run the checks".
---

# Verify a change

Run every command from the repository root (or the worktree root) unless a step says otherwise. Show the output of each step; a step that was skipped is reported as skipped, with the reason.

## 0. Setup

```bash
export PATH="$HOME/.nvm/versions/node/v26.13.1/bin:$PATH"
pnpm install --frozen-lockfile --offline
```

Vitest does not typecheck, so a green test run says nothing about types.

## 1. Always

```bash
pnpm -r typecheck
pnpm lint
```

## 2. Unit tests of every package the change touches

```bash
pnpm --filter @paneloom/<package> test   # catalog, model, data, design-system, evals, frontend, backend
```

Some tests drive built output (for example `packages/evals/dist/cli.js`), so run `pnpm build` first on a fresh clone.

## 3. Storybook, when stories or design-system components change

```bash
pnpm --filter @paneloom/storybook build-storybook
A11Y_BROWSER="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" pnpm --filter @paneloom/storybook test
```

Browser suites skip silently without `A11Y_BROWSER`, which looks like a pass.

When a component's text, size or layout changes, also run the layout checks; they are not part of `pnpm test` and run only in CI's a11y job:

```bash
pnpm --filter @paneloom/storybook layout
```

## 4. Integration tests, when the backend, a prompt, a page or a migration changes

They need a PostgreSQL of your own on 127.0.0.1. Use a unique container name and a free port, and stop the container at the end:

```bash
docker run -d --rm --name pl-<task>-pg -e POSTGRES_PASSWORD=<test value> -p 127.0.0.1:<port>:5432 postgres:16
export TEST_DATABASE_URL=postgres://postgres:<test value>@127.0.0.1:<port>/postgres
export A11Y_BROWSER="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
cd packages/backend && npx vitest run -c vitest.integration.config.ts test/<file>.integration.test.ts
```

- Run the files that cover the change. A prompt-id or prompt-length change also needs the files that pin prompt ids and lengths (`grep -rl "generate@\|chat@\|length" packages/backend/test`).
- The full suite (`pnpm test:integration` with `TEST_DATABASE_URL`) takes about an hour. Run it once on `main` after a batch, under `caffeinate -i -w $$`, not per pull request.
- Afterwards check `ps` for `cli.js serve` processes started under your worktree and stop them by PID.

## 5. OpenSpec changes

```bash
npx --offline @fission-ai/openspec@1.16.0 validate <change> --strict
```

Each requirement body must stay under 500 characters.

## 6. Something that should fail

Exercise the changed behaviour once from the user's side (a request, a page or a command), and try one input that must be refused. Report what you saw.

## Rules that a check cannot see

- Never edit `tester-*` files when implementing a feature; they are black-box tests written from the spec.
- Never cut existing prompt wording to fit a size bound; move the bound.
- Any prompt text change needs a full billed eval run, and billed runs need the owner's approval.
