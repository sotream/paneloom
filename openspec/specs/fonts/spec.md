# fonts Specification

## Purpose
TBD - created by archiving change add-self-hosted-fonts. Update Purpose after archive.

## Requirements

### Requirement: Self-hosted fonts

The design-system package SHALL ship the Geist and Geist Mono variable `woff2` files and declare them in `fonts.css` with `@font-face` rules whose `font-family` equals the family names used by the typography tokens (`Geist`, `Geist Mono`), `font-display: swap` and relative `url()` values. `styles.css` SHALL import `fonts.css`. No stylesheet SHALL reference an `http` or `https` URL.

#### Scenario: Families match the tokens

- **WHEN** the typography tokens name the families `Geist` and `Geist Mono`
- **THEN** `fonts.css` declares exactly those two families

#### Scenario: Every file exists

- **WHEN** a `@font-face` rule names a file
- **THEN** that file exists under `src/fonts/` and its SHA-256 equals the one recorded in `src/fonts/SOURCES.md`

#### Scenario: No network reference

- **WHEN** any stylesheet of the package is scanned
- **THEN** it contains no `http://` or `https://` URL

### Requirement: Font licence

The package SHALL ship `src/fonts/OFL.txt`, the SIL Open Font License 1.1 text of the upstream, next to the font files, and `src/fonts/SOURCES.md` SHALL record the upstream repository, the npm version and the checksums.

#### Scenario: Licence next to the files

- **WHEN** the font files are present
- **THEN** `OFL.txt` and `SOURCES.md` are in the same folder
