import { createElement, Fragment, type ReactNode } from "react";
import { formatValue } from "./charts/format.js";

/**
 * The currencies a source can have: the active codes of ISO 4217 List One (SIX Group), each with the ISO 3166 alpha-2 codes of the entities List One names for it.
 * Source: List One, published 2026-09-17 (SIX Group; the XML has no amendment number) (the withdrawn BGN, ANG, HRK, SLL, ZWL and CUC are gone). To update it when SIX publishes an amendment: a pull request; nothing is fetched.
 * Left out on purpose: funds and X-codes that are no country's money (BOV CHE CHW CLF COU MXV USN UYI UYW, XAD XAG XAU XBA XBB XBC XBD XDR XPD XPT XSU XTS XUA XXX);
 * `VED` (List One has it, the Node 26 runtime does not, and a row must be one the server accepts: `Intl.supportedValuesOf("currency")`).
 * Names are not kept here: labels come from `Intl.DisplayNames`.
 */
const LIST_ONE: Record<string, string> = {
  AED: "AE", AFN: "AF", ALL: "AL", AMD: "AM", AOA: "AO", ARS: "AR", AUD: "AU CC CX HM KI NF NR TV", AWG: "AW", AZN: "AZ",
  BAM: "BA", BBD: "BB", BDT: "BD", BHD: "BH", BIF: "BI", BMD: "BM", BND: "BN", BOB: "BO", BRL: "BR", BSD: "BS", BTN: "BT", BWP: "BW", BYN: "BY", BZD: "BZ",
  CAD: "CA", CDF: "CD", CHF: "CH LI", CLP: "CL", CNY: "CN", COP: "CO", CRC: "CR", CUP: "CU", CVE: "CV", CZK: "CZ",
  DJF: "DJ", DKK: "DK FO GL", DOP: "DO", DZD: "DZ", EGP: "EG", ERN: "ER", ETB: "ET",
  EUR: "AD AT AX BE BG BL CY DE EE ES EU FI FR GF GP GR HR IE IT LT LU LV MC ME MF MQ MT NL PM PT RE SI SK SM TF VA YT",
  FJD: "FJ", FKP: "FK", GBP: "GB GG IM JE", GEL: "GE", GHS: "GH", GIP: "GI", GMD: "GM", GNF: "GN", GTQ: "GT", GYD: "GY",
  HKD: "HK", HNL: "HN", HTG: "HT", HUF: "HU", IDR: "ID", ILS: "IL", INR: "IN BT", IQD: "IQ", IRR: "IR", ISK: "IS",
  JMD: "JM", JOD: "JO", JPY: "JP", KES: "KE", KGS: "KG", KHR: "KH", KMF: "KM", KPW: "KP", KRW: "KR", KWD: "KW", KYD: "KY", KZT: "KZ",
  LAK: "LA", LBP: "LB", LKR: "LK", LRD: "LR", LSL: "LS", LYD: "LY", MAD: "MA EH", MDL: "MD", MGA: "MG", MKD: "MK", MMK: "MM", MNT: "MN", MOP: "MO", MRU: "MR", MUR: "MU", MVR: "MV", MWK: "MW", MXN: "MX", MYR: "MY", MZN: "MZ",
  NAD: "NA", NGN: "NG", NIO: "NI", NOK: "NO BV SJ", NPR: "NP", NZD: "NZ CK NU PN TK", OMR: "OM",
  PAB: "PA", PEN: "PE", PGK: "PG", PHP: "PH", PKR: "PK", PLN: "PL", PYG: "PY", QAR: "QA", RON: "RO", RSD: "RS", RUB: "RU", RWF: "RW",
  SAR: "SA", SBD: "SB", SCR: "SC", SDG: "SD", SEK: "SE", SGD: "SG", SHP: "SH", SLE: "SL", SOS: "SO", SRD: "SR", SSP: "SS", STN: "ST", SVC: "SV", SYP: "SY", SZL: "SZ",
  THB: "TH", TJS: "TJ", TMT: "TM", TND: "TN", TOP: "TO", TRY: "TR", TTD: "TT", TWD: "TW", TZS: "TZ", UAH: "UA", UGX: "UG",
  USD: "US AS BQ EC FM GU HT IO MH MP PA PR PW SV TC TL UM VG VI", UYU: "UY", UZS: "UZ", VES: "VE", VND: "VN", VUV: "VU", WST: "WS",
  XAF: "CF CG CM GA GQ TD", XCD: "AG AI DM GD KN LC MS VC", XCG: "CW SX", XOF: "BF BJ CI GW ML NE SN TG", XPF: "NC PF WF",
  YER: "YE", ZAR: "ZA LS NA", ZMW: "ZM", ZWG: "ZW",
};

export const CURRENCIES: readonly { code: string; regions: readonly string[] }[] = Object.entries(LIST_ONE)
  .map(([code, regions]) => ({ code, regions: regions.split(" ") }))
  .sort((a, b) => (a.code < b.code ? -1 : 1));

export type CurrencyOption = { value: string; label: string; trailing?: ReactNode; terms: string[] };

const names = (type: "currency" | "region") => {
  try {
    return new Intl.DisplayNames(["en"], { type });
  } catch {
    return undefined;
  }
};
const symbolOf = (code: string): string => {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency: code, currencyDisplay: "narrowSymbol" }).formatToParts(0).find((p) => p.type === "currency")?.value ?? code;
  } catch {
    return code;
  }
};

/** The rows in code order. A stored code outside the list (set through the API, `HRK`) is one more row at its place. */
export function currencyOptions(stored?: string | null): CurrencyOption[] {
  const cur = names("currency");
  const reg = names("region");
  const rows = stored && !CURRENCIES.some((c) => c.code === stored) ? [...CURRENCIES, { code: stored, regions: [] }].sort((a, b) => (a.code < b.code ? -1 : 1)) : CURRENCIES;
  return rows.map(({ code, regions }) => {
    const label = cur?.of(code) ?? code;
    const symbol = symbolOf(code);
    return {
      value: code,
      label,
      trailing: symbol === code ? code : createElement(Fragment, null, `${code} · `, createElement("bdi", null, symbol)),
      terms: [symbol, ...regions.map((r) => reg?.of(r) ?? r)],
    };
  });
}

/** The locale's currency (the first row by code that has the language's region), then USD, EUR and GBP, no code twice. */
export function suggestedCurrencies(language: string): string[] {
  let region: string | undefined;
  try {
    region = new Intl.Locale(language).maximize().region;
  } catch {
    region = undefined;
  }
  const own = region ? CURRENCIES.find((c) => c.regions.includes(region))?.code : undefined;
  return [...new Set([...(own ? [own] : []), "USD", "EUR", "GBP"])];
}

const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
/** Substring of the label, the code, the symbol or a region name, ignoring case and accents. */
export function currencyMatch(o: CurrencyOption, query: string): boolean {
  const q = fold(query);
  return [o.label, o.value, ...o.terms].some((t) => fold(t).includes(q));
}

/** 1240.5 as a table cell of that currency shows it, the plain number for none. */
export const currencyExample = (code: string | null): string => formatValue(1240.5, "currency", { currency: code });
