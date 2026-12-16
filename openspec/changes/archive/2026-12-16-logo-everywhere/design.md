## Decisions

Source: designer's answers on https://github.com/sotream/paneloom/issues/1075 (comment "Designer: answers to both questions", written before the #1076 merge; repeated in her last comment).

1. **Decision:** the word is `icon-muted` on the dark sign-in canvas too (`#B9B6AE` on dark).
   **Why:** that is how every sign-in frame is drawn, and `Logo` is one component with one word colour; `text-default` there would make the word differ from the top bar next to it.
   **Rejected:** keeping `text-default` because the issue listed only AppNav and the card (a gap in her text).

2. **Decision:** the compact sign-in card shows the logo at 28 px high, the same as AppNav.
   **Why:** 20 px was the height of the old Geist P; the handwritten word at 20 px has lowercase letters that are too small (decision of 11 Dec), and Figma draws 28 px in the card, the glass card, the form and the dark panel.
   **Rejected:** 20 px in the card and 28 px in the top bar (two heights for one mark).

Rule: wherever `Logo` is drawn, the word is `icon-muted` and the full logo is 28 px high.

## Notes

- The canvas logo is already 28 px high in code (`.signin-logo-img`); only its colour (`.signin-logo` sets `text-default`) changes.
- The compact block keeps its other distances (12 px to the headline, 32 px to the form); only the logo height grows.
