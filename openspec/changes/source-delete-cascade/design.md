## Context

`dashboards.source_id` is `ON DELETE RESTRICT`, which is why the route refuses. Versions cascade from their dashboard. The audit table has no foreign keys, so rows outlive both. A CSV source owns a dataset in the sandbox database that the route already drops.

## Decisions

1. **The caller confirms a number, not a flag.** `?dashboards=N` ties the deletion to what the person saw. A dashboard created in the meantime changes the count and the call fails with the new list. A flag such as `?cascade=true` would delete a dashboard nobody saw.
2. **One transaction for the rows.** Delete the dashboards, then the source (the RESTRICT is satisfied), write the audit rows, commit. The CSV dataset is dropped after the commit, as an idempotent step (`dataset_not_found` ignored), so a failure leaves a source row that is already gone and an orphan dataset, never the reverse; the orphan is logged at `error` with the dataset id for the operator. (The alternative, dropping first, could leave dashboards pointing at no data.)
3. **Audit text.** Titles are in the audit log only as the person typed or the model wrote them; they are already in `audit.text` for generate rows, so this adds no new class of data. The deletion row of the source says "Deleted source <name> with N dashboards"; each dashboard row says "Deleted dashboard <title>". The log is admin-only.
4. **Roles.** The route stays `admin` (sources are an admin matter). Editors can delete dashboards but not sources, so a cascade never lets an editor delete what an admin owns.
5. **Dialog.** An `alertdialog`; focus starts on Cancel (`data-autofocus`, as `ConfirmDelete` already does), Escape and the scrim cancel. The list is a `ul` inside the described-by text so a screen reader reads the consequence before the buttons. The sentence reads "N dashboards use this source and will be deleted too: A, B" ("1 dashboard uses this source and will be deleted too: A"; omitted when N is 0), the titles being the list. The button's name includes the count; it is disabled while busy. On `dashboards_changed` the dialog updates the list and count and shows "The dashboards changed. Check the list and confirm again."
6. **Danger styles** are the designer's (point 11). The danger Button is only the confirm button of a destructive dialog: `status-error` fill, `status-error-hover` on hover (token from #190), `text-on-accent` text, disabled like the primary's. It is not used for other buttons or inline controls.
7. **Menu.** The source row has a ⋯ menu, shown to admins only; Delete is always the last item, after a `MenuDivider` (1 px `border-default`, `space-1` above and below), with `trash-2` and the label in `status-error` (`MenuItem tone="danger"`). The dashboard page's ⋯ menu (change `app-navigation`) follows the same rule.

## Risks

- A person with thousands of dashboards: the list is capped at 100 titles in the dialog with "and M more"; the count is exact.
- Audit rows grow by N + 1 per deletion; the table already grows per run.
- Migration widening a CHECK constraint takes a brief lock on `audit`; fine at this size, noted in the changelog.
