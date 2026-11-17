## Why

The designer's message of 2026-11-17 (point 1) delivers an animated logo: the letter P assembled from parts in 1.7 s, three SVG files. She says where it may be used and where it may not. This change is spec only: it fixes what is added, where it appears, how it is made safe under the app's Content Security Policy (her in-page file carries an inline `<style>` element and a `style` attribute, both of which the CSP blocks) and how each rule is checked, so the implementation can be reviewed against it.

### Her words (the source, verbatim)

> Пересилаю анімоване лого — це збірка P з деталей, 1,7 с. Воно не для інтерфейсу, а як невелика деталь на вході. Використовуємо його лише в трьох місцях, щоразу один програш без циклу:

English: I am sending the animated logo: it is a P assembled from parts, 1.7 s. It is not for the interface but a small detail at the entrance. We use it in three places only, each time one play, no loop:

> README — версії paneloom-p-animated-light.svg і -dark.svg через <picture> (код нижче). У цих файлах є відступи, щоб на GitHub не обрізались краї під час руху.

English: README: the versions paneloom-p-animated-light.svg and -dark.svg through <picture> (code below). These files have padding so that GitHub does not crop the edges during the movement.

> Екран першого запуску, поки дані ще не підключені — файл paneloom-p-animated.svg, вбудований у сторінку. Чорні частини мають currentColor, тож колір береться з теми (text-default), помаранчевий однаковий в обох темах. Щоб програти анімацію ще раз, достатньо перевставити елемент.

English: The first-run screen, while data is not connected yet: the file paneloom-p-animated.svg, embedded in the page. The black parts have currentColor, so the colour comes from the theme (text-default); the orange is the same in both themes. To play the animation again it is enough to re-insert the element.

> Третє місце — мій кейс у портфоліо, тобі тут нічого робити не треба.

English: The third place is my portfolio case; nothing for you to do here.

> Чого не робимо: не використовуємо як індикатор завантаження (для цього вже є скелетони) і не ставимо в хедер, там лишається статична P. Вбудовуй SVG на сторінку лише один раз, бо інакше повторяться id. Якщо лого потрібне ще десь, став <img>.

English: What we do not do: we do not use it as a loading indicator (skeletons already exist for that) and we do not put it in the header, where the static P stays. Embed the SVG on a page only once, because otherwise the ids repeat. If the logo is needed anywhere else, use <img>.

> Reduced motion уже враховано: тоді одразу показується готова P.

English: Reduced motion is already handled: then the finished P is shown at once.

Her `<picture>` code for the README:

```html
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="paneloom-p-animated-dark.svg">
  <img src="paneloom-p-animated-light.svg" alt="Paneloom" width="114">
</picture>
```

## What Changes

- **README:** the two README files (`paneloom-p-animated-light.svg`, `paneloom-p-animated-dark.svg`) are committed byte for byte as she made them under `docs/images/` (next to the existing README screenshots), and the README shows her `<picture>` snippet, unchanged except that the two file names get the `docs/images/` path, width 114, directly under the `# Paneloom` heading.
- **First-run screen:** the in-page file is added to the frontend as an asset and drawn inline, once, on the Sources screen when the sources load and there are none ("No data source yet..."), above the first-run sentence. It plays once with no loop; it plays again each time that empty state is inserted (the screen mounts, or the list becomes empty and the block appears), never on a re-render. Under reduced motion the finished P is there at once (her own rule in the file).
- **CSP-safe by a minimal edit:** the CSP stays `style-src 'self'`. The two things in her file the CSP blocks move out: the `<style>` block moves, unchanged, into a project stylesheet `packages/frontend/src/ui/paneloom-p.css` (scoped to `#paneloom-p` as she wrote it), and `style="overflow:visible"` becomes `class="logo-p"` with the rule `.logo-p { overflow: visible; }` in the same stylesheet. The geometry, ids, colours and keyframes are untouched. The asset in the repo is her file with exactly those two edits, and a test proves it by rebuilding her file from the asset and the stylesheet and comparing its SHA-256.
- **Where it never appears:** not as a loading indicator (the skeletons stay), not in the top bar (the top bar keeps its brand as it is), not on any other screen. Anywhere else the logo is an `<img>`; for now the only `<img>` use is the README.
- **Tokens-only exception:** the literal durations and curves in `paneloom-p.css` are the one allowed exception to "every animation takes its time from a token". The exception is that one file, by name, in the one test that checks it.
- **Tests, docs, changelog** as listed in `tasks.md`.

## Capabilities

### New Capabilities

- `animated-logo`: the asset and its CSP-safe form, the README picture, the first-run use, the places it must not appear, accessibility and motion rules, the single-instance rule, and the checks.

### Modified Capabilities

- `source-screens`: the first-run state shows the logo (one added requirement; the existing "Sources list and first run" text is unchanged).

## Impact

- `packages/frontend`: `src/assets/paneloom-p-animated.svg`, `src/ui/paneloom-p.css`, `src/ui/index.tsx` (one component, `PaneloomLogo`), `src/main.tsx` (the stylesheet import), `src/screens/Sources.tsx`, `src/vite-env.d.ts` (none expected: `vite/client` already types `?raw`), tests (`test/paneloom-logo.test.tsx`, `test/motion.test.tsx` exception, `test/theme.test.ts` list, `test/build.test.ts`).
- `docs/images/` (two SVG files), `README.md`, `docs/ui.md`, `CHANGELOG.md`.
- The backend, its CSP and `docs/security.md` do not change. No dependency is added: the SVG is a `?raw` import, which Vite supports without a plugin.
- No token is added or changed.

## Out of scope

- The other points of the same message (Dialog and Notice in Figma, the delete dialog rework, the danger `MenuItem` icon side): they belong to other changes.
- The portfolio use (hers), a favicon or a static P brand mark (see "To confirm with her"), any other screen, any other `<img>` use, a replay control, and any change to the animation itself.
