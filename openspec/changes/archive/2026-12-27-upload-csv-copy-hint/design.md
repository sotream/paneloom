## Context

`UploadForm` in `packages/frontend/src/screens/Sources.tsx` renders the `info` Notice and passes `CSV_HINT` (`messages.ts`) to `FileInput`. `ReplaceFile.tsx` passes the same constant. Both facts of the Notice are already in `docs/install.md` and `docs/threat-model.md`.

## Decisions

Designer decisions, from https://github.com/sotream/paneloom/issues/1256

### 1. Remove the Notice

**Decision:** Remove this Notice from the Upload CSV dialog. Error Notices stay as they are.

**Why:** It is static text in a frame with an "!" icon, so it looks like a warning about the chosen file. It is a guarantee for the person who runs the server, not something the person uploading can act on. Both facts are already in `docs/install.md` and `docs/threat-model.md`. The Figma dialog has no Notice here. On 17 Nov we changed how this sentence looks, but did not question the sentence itself.

**Rejected:**
- Simpler wording in the same Notice: a frame that is always there teaches people to skip frames, including real warnings.
- Showing it only when the file has cells that start with "=": nothing breaks and there is nothing to do.

### 2. Say that the file is a copy

**Decision:** In Upload CSV only, the hint under the file field becomes: "Comma, semicolon or tab separated. Up to 50 MB, 1,000,000 rows and 200 columns. Paneloom keeps a copy: later changes to your file won't show here until you replace it." It is still one hint: it wraps, and an error replaces it as today.

**Why:** This is the one consequence worth knowing before "Upload". "Replace it" points to the "Replace file" action on Sources.

**Rejected:** The same sentence in "Replace the file of …": that dialog already explains that a newer version is being uploaded.

## Engineering decisions

- A second constant in `messages.ts`, `CSV_UPLOAD_HINT`, built from `CSV_HINT` plus the new sentence, so the limits are written once. `ReplaceFile.tsx` is not touched.
- No change to `FileDrop` or `FormField`: the hint already wraps and is replaced by the error.
- "Replace the file of a CSV source" says its hint is "the hint of Upload CSV" and quotes the old text. The text stays right, the attribution does not. It is a very long requirement, so the delta adds a short requirement instead of restating it, and the wording is corrected at archive.
- The requirements "Upload a CSV" and "Upload CSV uses the drop zone and says what to do" are split to keep each body short. Behaviour is unchanged apart from the two decisions.
- The scenario "Choose a file" of `form-components` still expects a "Key" field and the name `sales`. The form has no Key field and gives "Sales" (`source-screens`, `readable-names`); the delta corrects the scenario to the built behaviour.

There is no question to the engineer in the issue.
