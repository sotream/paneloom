## 1. Compare

- [ ] 1.1 `compare.ts`: the tolerance of decision 1 to 3 (one run at the same repeat, or a before fraction of at most 0.2; a missing case never; the re-run judged by the same rule; a tolerated case in the re-run is exit 2), the output of decision 4 (column text, "Tolerated drops" block in text and `compare.md`, closing line), exit codes of decision 5
- [ ] 1.2 Tests in `compare.test.ts`: 5/5 to 4/5 and 3/5 to 2/5 tolerated; 5/5 to 3/5 blocks; 1/5 to 0/5 tolerated; 2/5 to 1/5 tolerated as one run, 2/5 to 0/5 blocks; 4/5 to 7/10 blocks (not the same repeat), 1/5 to 1/10 stays blocking only if lower and not within (b), a missing case blocks; the re-run cases (3/5 to 1/5, re-run 2/5 tolerated, re-run 1/5 blocks; a tolerated case in the re-run is exit 2); exit 0 with tolerated drops, exit 1 with `--require-gain` and no gain; the text and `compare.md` hold the Tolerated drops block; a run with no drop is unchanged
- [ ] 1.3 CLI test for the printed output and `--out`

## 2. Documents

- [ ] 2.1 `docs/model.md` (decision 7), `.github/pull_request_template.md`, the step name and comment in `.github/workflows/ci.yaml`, `CHANGELOG.md`

## 3. Closing

- [ ] 3.1 `pnpm check` and `pnpm build` pass; no file under `docs/eval-runs/` changed
