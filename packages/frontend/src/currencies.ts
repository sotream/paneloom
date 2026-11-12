/** The currencies a source can have: the common ones first, then every other code the runtime knows. */
export const COMMON_CURRENCIES = ["USD", "EUR", "GBP", "UAH", "PLN", "JPY", "CHF", "CAD", "AUD"] as const;

export type CurrencyOption = { value: string; label: string };

function option(code: string, names: Intl.DisplayNames | undefined): CurrencyOption {
  const name = names?.of(code);
  return { value: code, label: name && name !== code ? `${code} · ${name}` : code };
}

/** `<code> · <name>` options in two groups: the common codes (those the runtime knows), then all the others by code. */
export function currencyGroups(): { common: CurrencyOption[]; others: CurrencyOption[] } {
  const all = new Set(Intl.supportedValuesOf("currency"));
  let names: Intl.DisplayNames | undefined;
  try {
    names = new Intl.DisplayNames(["en"], { type: "currency" });
  } catch {
    names = undefined;
  }
  const common = COMMON_CURRENCIES.filter((c) => all.has(c)).map((c) => option(c, names));
  const others = [...all].filter((c) => !(COMMON_CURRENCIES as readonly string[]).includes(c)).sort().map((c) => option(c, names));
  return { common, others };
}
