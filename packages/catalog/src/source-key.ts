/** Ukrainian and Russian Cyrillic, letter by letter. It runs before NFKD: NFKD turns `й` into `и` plus a mark and `ї` into `і` plus a diaeresis. */
const CYRILLIC: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "h", ґ: "g", д: "d", е: "e", є: "ye", ж: "zh", з: "z", и: "y", і: "i", ї: "yi", й: "y", к: "k", л: "l", м: "m",
  н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "kh", ц: "ts", ч: "ch", ш: "sh", щ: "shch", ь: "", ъ: "", ю: "yu", я: "ya",
  ы: "y", э: "e", ё: "yo", "'": "", "’": "", ʼ: "", "`": "",
};

const MAX = 32;
const cut = (s: string, n: number) => s.slice(0, n).replace(/_+$/, "");

/**
 * The key of a source made from its name: `^[a-z][a-z0-9_]{0,31}$`, not in `taken` (`_2`, `_3`, ... on a collision, the base cut so that the whole
 * stays within 32 characters). Pure: the backend and the app both use it, so the hint in the dialog is what the server produces.
 * `Shop orders` is `shop_orders`, `Продажі 2024` is `prodazhi_2024`, `2024 Sales` is `s_2024_sales`, `销售` is `source`.
 */
export function deriveSourceKey(name: string, taken: Iterable<string> = []): string {
  const lower = name.normalize("NFC").toLowerCase();
  const latin = Array.from(lower, (c) => CYRILLIC[c] ?? c).join("");
  let base = latin.normalize("NFKD").replace(/\p{M}/gu, "").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  if (base === "") base = "source";
  if (/^[0-9]/.test(base)) base = `s_${base}`;
  base = cut(base, MAX);
  const used = new Set(taken);
  let key = base;
  for (let n = 2; used.has(key); n++) {
    const suffix = `_${n}`;
    key = cut(base, MAX - suffix.length) + suffix;
  }
  return key;
}
