## Context

`compareReports` (`packages/evals/src/compare.ts`) marks a case as a drop when its pass fraction after is lower than before (exact cross-multiplication, so 4/5 against 8/10 is no drop) or when it is missing from `after`. The one re-run replaces the verdict of a dropped case when its re-run fraction is not lower than before. Exit 1 on any remaining drop or, with `--require-gain`, on no gain.

## Decisions

1. **Two tolerated shapes, nothing else.** A case that dropped (its fraction after is lower than before, and it is present in `after`) is tolerated when:
   - **(a) one run:** `before.runs === after.runs` and `after.passed === before.passed - 1`. The same repeat is required: 4/5 to 7/10 is not "one run" (the counts are not comparable run for run), so it blocks unless (b) applies.
   - **(b) low before:** `before.passed * 5 <= before.runs`, that is a fraction of at most 0.2 (1/5, 0/5, 2/10). "At most 1 of 5" is written as a fraction so that a run with another repeat is judged the same way; at 5 repeats it is exactly 0/5 and 1/5. A case at 0/5 before cannot drop, so in practice this is 1/5 to 0/5.
   A tolerated drop must still be a drop by the old definition: a case that did not fall is not listed.
2. **A missing case is never tolerated.** A case in `before` that is absent from `after` blocks as today, whatever its old count.
3. **The re-run.** The re-run holds only cases that dropped and are not tolerated (those are the ones that would block); a case already tolerated in the full run is not allowed in it (exit 2, as for any stray case). When a re-run exists for a case, the rule is applied to the re-run count instead of the full-run count: it holds if the re-run is not lower than before, or if the re-run is itself a tolerated drop under (a) or (b). So 3/5 to 1/5 with a re-run at 2/5 is tolerated (one run below before), and with a re-run at 1/5 still blocks. Reason: the re-run is the second measurement of the same case, and the same tolerance applies to every measurement.
4. **Output.** The table's last column says `DROP` for a blocking drop, `tolerated (one run)` for (a), `tolerated (was at most 1 of 5)` for (b); with a re-run it says `re-run 4/5` or `tolerated, re-run 2/5`. After the table a block "Tolerated drops" lists each such case with its before and after counts and the reason, in the text output and as a bullet list in `compare.md`, so it can be pasted into the pull request. The closing line says how many cases are blocking and how many were tolerated. A case that is both (a) and (b) (1/5 to 0/5) says (a).
5. **Exit codes.** Exit 1 if any blocking drop remains, or with `--require-gain` no gain. Exit 0 otherwise, also when tolerated drops exist; the closing line then reads "No case dropped beyond the tolerance. Accepted." and the tolerated drops are still printed. Exit 2 conditions are unchanged.
6. **Gain.** The overall pass rate used by `--require-gain` is unchanged (the full `after` run on the common cases). A tolerated drop counts in it like any other run.
7. **Documents.** `docs/model.md`: the heading "The rule is strict, with one re-run" becomes "The rule: no blocking drop, with a tolerance and one re-run" and the text states the two shapes, the re-run rule of decision 3 and that any other drop blocks; "Changing a prompt" says "no blocking drop after the one re-run" instead of "no dropped case"; the compare description says what a drop is and what is tolerated. The rule says it is relaxed by editing that file; this change is that edit, approved by the owner. The template line and the CI step name drop the word "no case drops" for "no blocking drop". The CI job runs `compare` and so follows the code.
8. **Records.** The committed run records and their `compare.md` are not edited (a merged record is never edited).

## Risks / Trade-offs

- A real regression of one run on several cases can pass. It is visible: every tolerated drop is listed in the output and in the pull request, and the owner reads the table; the overall rate still has to rise with `--require-gain`.
- Tolerance (b) lets a case that was already weak fall to zero. At 5 repeats it was one run of five; the owner accepted it.
- At other repeats the "one run" rule is stricter in relative terms (1 of 10 is a smaller fall than 1 of 5); it is kept literal because it is what the owner described.

## Open questions

- None; the owner approved both shapes.
