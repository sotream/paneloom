## Decisions

- **Override, not a bump.** The vulnerable copy is two levels down (`@storybook/react-vite` > docgen plugin). No Storybook or docgen release inside the release-age policy is known to declare `glob ^14` (`@storybook/react-vite` `10.6.6` is too new anyway). An override is the minimal change and follows the existing `minimatch` override.
- **Version `14.0.3`.** Satisfies `>= 14.0.2`, is older than the release-age window, and is not the very new `14.0.4`. The age is checked again at implementation time with `npm view glob time`; if the install refuses it, use `14.0.2`.
- **Major version crossing.** The plugin asks for `^13.0.1`. Whether it only uses the stable `glob` API is checked by building Storybook (`pnpm --filter @paneloom/storybook build-storybook`). If that fails, drop the override and record accepted risk: a note in `docs/threat-model.md` saying the finding is dev-only, not in the image and not reachable. Dismissing the Dependabot alert (reason "tolerable risk") is an action on GitHub and stays with the owner.
- **No CI change.** The `audit` job keeps `--audit-level=high`. Lowering it to `moderate` is a separate decision.
- **Runtime image.** Unchanged. The check below proves `glob` is absent from the prod graph.
