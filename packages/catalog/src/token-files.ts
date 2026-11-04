import { TokenError, mergeTokenTrees, type TokenSource } from "./tokens.js";

/** `name.json` and `name.light.json` are the base (light) theme, `name.dark.json` is the dark theme. */
export const TOKEN_FILE_PATTERN = /^([a-z0-9]+(?:-[a-z0-9]+)*)(?:\.(light|dark))?\.json$/;

/**
 * Groups parsed token files by their names and merges each theme into one tree. Files are merged in
 * sorted name order, so the result does not depend on the order they were read in. Pure: the caller
 * reads the files.
 */
export function groupTokenFiles(files: readonly TokenSource[]): { base: unknown; dark: unknown | undefined } {
  const base: TokenSource[] = [];
  const dark: TokenSource[] = [];
  for (const file of [...files].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
    const m = TOKEN_FILE_PATTERN.exec(file.name);
    if (!m) {
      throw new TokenError(`${file.name}: not a token file name (expected name.json, name.light.json or name.dark.json)`);
    }
    (m[2] === "dark" ? dark : base).push(file);
  }
  if (base.length === 0) throw new TokenError("no token files (expected name.json or name.light.json)");
  return { base: mergeTokenTrees(base), dark: dark.length > 0 ? mergeTokenTrees(dark) : undefined };
}
