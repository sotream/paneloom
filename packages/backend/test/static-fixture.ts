import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const OUTSIDE = "outside-canary-text";

/** A built-app folder `S` (returned) with a file `OUTSIDE.txt` next to it and a symlink out of `assets/`. */
export function makeStaticDir(): string {
  const base = mkdtempSync(join(tmpdir(), "paneloom-static-"));
  const s = join(base, "S");
  mkdirSync(join(s, "assets"), { recursive: true });
  writeFileSync(join(s, "index.html"), '<!doctype html><title>x</title><div id="root"></div>');
  writeFileSync(join(s, "assets/app-abc.js"), "console.log(1)");
  writeFileSync(join(s, "assets/app-abc.css"), "body{}");
  writeFileSync(join(s, "favicon.svg"), '<svg xmlns="http://www.w3.org/2000/svg"/>');
  writeFileSync(join(base, "OUTSIDE.txt"), OUTSIDE);
  symlinkSync(join(base, "OUTSIDE.txt"), join(s, "assets/link.txt"));
  return s;
}

export const CSP =
  "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";
