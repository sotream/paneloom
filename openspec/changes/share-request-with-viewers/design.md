## Context

The copy route builds `forAi` from `buildForAi`. Today `includeRequests` is true only for `editor` and `admin` (`rank(role) >= rank("editor")`). The request and the edit instructions are stored in `dashboard_versions.request` and read by the route with the widget id.

## Decisions

1. **One rule for every role.** The request lines go into `forAi` whatever the role. `includeRequests` and the role check in the route are removed, so there is no flag left that could hide them by mistake. A test per role (viewer, editor, admin) keeps it.
2. **No request, no lines.** A dashboard written by hand or before requests were kept has no stored request; its `forAi` has no request lines for any role and no empty section.
3. **Tell the writer.** Because a viewer can now read the request through "Copy for AI", the Build screen says so under the field, once, in fixed text: "Your request is kept with the dashboard and is visible to everyone who can open it." It sits with the field's help text, is part of the field's accessible description, and does not change with the role (only editors and admins see the Build screen). The AI-edit field of the Edit tab is not changed here: its instruction is also kept, but the Edit tab is still being redrawn by the designer; the sentence for it is an open question.
4. **Nothing new is stored or exposed elsewhere.** The audit log keeps its own copy for admins as before. The route still needs only the `viewer` role, runs nothing on the source and reads no row.

## Risks / Trade-offs

- A request may hold something a person did not want others to read (a name, a number). Mitigation: the sentence on the Build screen, and the text already was readable for editors and admins. Requests already stored become readable to viewers when this lands; that is the owner's decision and is stated in the changelog.
- `docs/security.md` and `docs/threat-model.md` said a viewer gets the text without the request; both are updated in the implementation PR.

## Open questions

- Should the AI-edit field of the Edit tab carry the same sentence? Default: yes, when the designer's Edit tab arrives; not in this change.
