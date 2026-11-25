import { describe, expect, it } from "vitest";
import { ZONE_RENAMES, currentZone, offsetText, utcOffset, zoneLabel, zoneMatches, zoneOptions } from "../src/time-zones.js";

const NOW = new Date("2026-11-25T12:00:00Z");
const LIST = ["Europe/Kiev", "Asia/Calcutta", "America/Sao_Paulo", "Europe/Lisbon", "Asia/Ho_Chi_Minh"];
const rows = (o = zoneOptions(LIST, "Europe/Kiev", undefined, NOW)) => o.map((r) => `${r.label} ${r.trailing}`);

describe("time-zones", () => {
  it("the rename table is sound: both names are accepted and have the same offset in January and July", () => {
    const year = new Date().getUTCFullYear();
    for (const [from, to] of Object.entries(ZONE_RENAMES)) {
      for (const d of [new Date(Date.UTC(year, 0, 15)), new Date(Date.UTC(year, 6, 15))]) {
        expect(() => new Intl.DateTimeFormat("en", { timeZone: from }), from).not.toThrow();
        expect(() => new Intl.DateTimeFormat("en", { timeZone: to }), to).not.toThrow();
        expect(utcOffset(from, d), `${from} -> ${to}`).toBeDefined();
        expect(utcOffset(from, d), `${from} -> ${to}`).toBe(utcOffset(to, d));
      }
    }
  });

  it("every renamed zone the browser lists is in the table", () => {
    for (const id of Intl.supportedValuesOf("timeZone")) if (/Kiev|Calcutta|Saigon|Buenos_Aires/.test(id)) expect(ZONE_RENAMES[id]).toBeDefined();
  });

  it("old names become current names, once; a UTC row is added when missing", () => {
    expect(zoneOptions(LIST, "Europe/Kiev", undefined, NOW).map((r) => r.value).sort()).toEqual(["America/Sao_Paulo", "Asia/Ho_Chi_Minh", "Asia/Kolkata", "Europe/Kyiv", "Europe/Lisbon", "UTC"]);
    expect(zoneOptions(["Europe/Kyiv", "UTC", "Europe/Kiev"], "Europe/Kyiv", undefined, NOW).map((r) => r.value).sort()).toEqual(["Europe/Kyiv", "UTC"]);
  });

  it("a stored zone the list lacks is added under its current name", () => {
    expect(zoneOptions(["Europe/Lisbon"], "Europe/Lisbon", "Europe/Uzhgorod", NOW).map((r) => r.value)).toContain("Europe/Kyiv");
  });

  it("labels, offsets and order", () => {
    expect(currentZone("Europe/Kiev")).toBe("Europe/Kyiv");
    expect(zoneLabel("Asia/Saigon")).toBe("Ho Chi Minh");
    expect(zoneLabel("UTC")).toBe("UTC");
    expect(offsetText(120)).toBe("UTC+2");
    expect(offsetText(330)).toBe("UTC+5:30");
    expect(offsetText(-180)).toBe("UTC−3");
    expect(offsetText(0)).toBe("UTC+0");
    expect(rows()).toEqual(["Sao Paulo UTC−3", "Lisbon UTC+0", "UTC UTC+0", "Kyiv UTC+2", "Kolkata UTC+5:30", "Ho Chi Minh UTC+7"]);
  });

  const find = (q: string) => zoneOptions(LIST, "Europe/Kiev", undefined, NOW).filter((o) => zoneMatches(o, q)).map((o) => o.label);
  it("search by city, id, old name and offset", () => {
    expect(find("kyiv")).toEqual(["Kyiv"]);
    expect(find("Kiev")).toEqual(["Kyiv"]);
    expect(find("europe/kyiv")).toEqual(["Kyiv"]);
    expect(find("ho chi")).toEqual(["Ho Chi Minh"]);
    expect(find("+5:30")).toEqual(["Kolkata"]);
    for (const q of ["UTC+2", "GMT+2", "+2", " utc +2 "]) expect(find(q)).toEqual(["Kyiv"]);
    expect(find("−3")).toEqual(["Sao Paulo"]);
    expect(find("-3")).toEqual(["Sao Paulo"]);
    expect(find("+0")).toEqual(["Lisbon", "UTC"]);
    expect(find("Ukraine")).toEqual([]);
  });

  it("hours only matches the whole hour: +5 finds +5, +5:30 and +5:45", () => {
    const set = zoneOptions(["Asia/Karachi", "Asia/Kolkata", "Asia/Kathmandu", "Asia/Dhaka"], "Asia/Karachi", undefined, NOW);
    expect(set.filter((o) => zoneMatches(o, "+5")).map((o) => o.label)).toEqual(["Karachi", "Kolkata", "Kathmandu"]);
    expect(set.filter((o) => zoneMatches(o, "+5:30")).map((o) => o.label)).toEqual(["Kolkata"]);
  });
});
