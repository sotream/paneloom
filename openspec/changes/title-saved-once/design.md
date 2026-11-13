## Context

`TitleField` (`packages/frontend/src/canvas/settings.tsx`) commits on Enter and on blur. `commit()` compares the draft with the widget's title (`current`), which only changes when the save has finished and the new version has replaced the widget. During the save the two differ, so a second commit passes the check.

## Decisions

1. `commit()` returns at once while a commit of this field is in flight (a ref, not state, so it holds within the same tick). It is released when the save settles, successfully or not; a failed save still restores the draft to the current title.
2. The checks stay as they are: an unchanged title saves nothing, an invalid title shows the error and saves nothing.

## Risks / Trade-offs

- None known: a person who edits the title again while a save is in flight cannot (the input is disabled), and the next commit after the save compares with the new title.

## Open questions

- None.
