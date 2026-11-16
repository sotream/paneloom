## Decisions

- **Source.** The `geist` npm package, exact version 1.9.0 (published 2026-10-30), not 1.9.2 (published the day before this change) because of the release-age policy. The files are downloaded once, checked against the package checksum, and committed with their SHA-256 in `src/fonts/SOURCES.md`. The package is not added to any `package.json`.
- **Format.** Variable `woff2` only: every current browser supports it, and one file per family covers all weights the tokens use.
- **Licence.** `src/fonts/OFL.txt` from the same package, next to the files, with the copyright line of the upstream.
- **No network at build.** `copy-styles.mjs` copies `src/fonts/` into `dist/` with the CSS.

## Open questions

- Whether the file names inside 1.9.0 match the assumption (`Geist[wght].woff2`, `GeistMono[wght].woff2`): checked when the files are taken, the spec scenarios use the names found.
