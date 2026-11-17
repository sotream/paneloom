import { wellFormed } from "./csv.js";

/** Characters that never reach a file name: path separators and the ones Windows refuses, controls, DEL, line separators, zero-width and bidirectional controls. */
// eslint-disable-next-line no-control-regex -- removing control characters is the point
const BAD = new RegExp("[/\\\\:*?\"<>|\\u0000-\\u001F\\u007F-\\u009F\\u2028\\u2029\\u200B-\\u200F\\u2060\\uFEFF\\u061C\\u202A-\\u202E\\u2066-\\u2069]", "g");
const DEVICE = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])\s*(?:\.|$)/i;
const MAX_CODE_POINTS = 100;

/** One name from one text: the steps of the spec, in order. An empty result means the text had nothing usable. */
function clean(text: string): string {
  const s = wellFormed(text).normalize("NFC").replace(BAD, " ").replace(/\s+/g, " ").replace(/^[\s.-]+/, "");
  return [...s].slice(0, MAX_CODE_POINTS).join("").replace(/[\s.]+$/, "").replace(/^[\s.-]+/, "");
}

/**
 * `Content-Disposition` of a file and its name. The name is made from the widget's title (else its id, else `export`) and nothing else; `suffix` is
 * `-truncated` or empty, `ext` is `csv` or `xlsx`. The quoted `filename` is ASCII, `filename*` carries the whole name (RFC 5987).
 */
export function contentDisposition(title: string | undefined, widgetId: string, ext: "csv" | "xlsx", truncated: boolean): { name: string; header: string } {
  let base = clean(title ?? "") || clean(widgetId) || "export";
  if (DEVICE.test(base)) base = `_${base}`;
  const name = `${base}${truncated ? "-truncated" : ""}.${ext}`;
  const ascii = [...name].map((c) => (/[A-Za-z0-9 ._-]/.test(c) ? c : "_")).join("");
  const star = encodeURIComponent(name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return { name, header: `attachment; filename="${ascii}"; filename*=UTF-8''${star}` };
}
