# Review rules

These rules are for anyone reviewing a pull request here, human or agent, including `/code-review`.

## What a finding needs

- Every finding names a file and line and says what goes wrong: the input or state, and the wrong result. A finding without that evidence is dropped.
- A failing check (test, typecheck, lint, OpenSpec validation) is always Important.
- Style nits: at most five per review, and only when they change meaning or hide a bug.

## What to check in this repository

- **Spec first.** `docs/spec.md` and `openspec/specs/` are the source of truth. Code that disagrees with the spec is a finding, even if the code looks better. A feature change needs an approved OpenSpec change.
- **Read-only toward user data sources** (spec section 6). Any new write path to a user's database is Important.
- **Secrets.** No real credentials, no `.env` content, no keys in code, logs, fixtures or answers. Test values only.
- **Attribution.** No `Co-Authored-By`, no "Generated with", no AI attribution in commits or pull requests.
- **Types.** Vitest does not typecheck. Check that `pnpm -r typecheck` ran.
- **Stale pins.** A change to a prompt id, a prompt length, a settings key or a response shape must update every test that pins it, including backend integration tests. Search for the old value.
- **Tester files.** An implementation pull request must not edit `tester-*` files. Those are black-box tests written from the spec by a separate tester.
- **Prompts.** Existing prompt wording is never cut to fit a size bound; the bound moves instead. A prompt text change needs a recorded full eval run.
- **Docker** (spec section 12). Images stay non-root, read-only-filesystem compatible and digest-pinned.
- **No telemetry, no CDN.** Fonts and assets are self-hosted.
- **Visual glitches.** Flashes, jumps and layout shifts are findings even when the spec does not mention them.

## How to review

One reviewer finds the issues, a second checks each finding against the code before it is reported. One round is enough. The author fixes; the owner merges.
