## 1. Override

- [x] 1.1 Check `npm view glob time` shows `14.0.3` older than the release-age window; add `glob: 14.0.3` to `overrides` in `pnpm-workspace.yaml`; resolve the `minimatch` override against `glob`'s `^11.0.5`; run `pnpm install` and commit the lock file
- [x] 1.2 Prove it: `pnpm why glob -r` shows only `14.0.3`; `pnpm audit` reports no vulnerabilities; `pnpm why glob -r --prod` shows nothing
- [x] 1.3 `pnpm --filter @paneloom/storybook build-storybook` succeeds and the repository's usual checks pass; after the merge `gh api repos/sotream/paneloom/dependabot/alerts/3` shows the alert fixed
- [ ] 1.4 If 1.3 fails: revert the override and write the accepted-risk note described in the design instead
