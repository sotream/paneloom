import { describe, expect, it } from "vitest";
import { legacyTarget, parseHash } from "../src/router.js";

describe("parseHash", () => {
  it.each([
    ["", { name: "root" }],
    ["#/", { name: "root" }],
    ["#/dashboards", { name: "dashboards" }],
    ["#/dashboards/new", { name: "new" }],
    ["#/dashboards/abc", { name: "dashboard", id: "abc" }],
    ["#/dashboards/a%20b", { name: "dashboard", id: "a b" }],
    ["#/sources", { name: "sources" }],
    ["#/sources/s1", { name: "source", id: "s1" }],
    ["#/settings/general", { name: "settings", tab: "general" }],
    ["#/settings/data-privacy", { name: "settings", tab: "data-privacy" }],
    ["#/settings/access-tokens", { name: "settings", tab: "access-tokens" }],
    ["#/settings/nope", { name: "notfound" }],
    ["#/settings", { name: "notfound" }],
    ["#/dashboards/a/b", { name: "notfound" }],
    ["#/settings/webhooks", { name: "settings", tab: "webhooks" }],
    ["#/alerts", { name: "alerts", tab: "alerts" }],
    ["#/alerts/reports", { name: "alerts", tab: "reports" }],
    ["#/alerts/activity", { name: "alerts", tab: "activity" }],
    ["#/alerts/activity?source=s1", { name: "alerts", tab: "activity", source: "s1" }],
    ["#/settings/activity", { name: "notfound" }],
    ["#/alerts/nope", { name: "notfound" }],
    ["#/dashboards/d1/alerts/w1", { name: "dashboard", id: "d1", alerts: { widgetId: "w1" } }],
    ["#/dashboards/d1/alerts/w1/a1", { name: "dashboard", id: "d1", alerts: { widgetId: "w1", alertId: "a1" } }],
    ["#/dashboards/d1/alerts", { name: "notfound" }],
    ["#/dashboards/d1/alerts/w1/a1/x", { name: "notfound" }],
    ["#/dashboards/d1?widget=w1", { name: "dashboard", id: "d1", widget: "w1" }],
    ["#/dashboards/d1?other=1", { name: "dashboard", id: "d1" }],
    ["#/nope", { name: "notfound" }],
  ])("%s", (hash, route) => expect(parseHash(hash)).toEqual(route));

  it("an old address is not a route of its own (the app replaces it first)", () => {
    for (const h of ["#/build", "#/build/abc", "#/access"]) expect(parseHash(h)).toEqual({ name: "notfound" });
  });
});

describe("legacyTarget", () => {
  it.each([
    ["#/build", "#/dashboards/new"],
    ["#/build/abc", "#/dashboards/abc"],
    ["#/build/a%20b", "#/dashboards/a%20b"],
    ["#/access", "#/settings/access-tokens"],
    ["#/settings", "#/settings/general"],
    ["#/settings/activity", "#/alerts/activity"],
  ])("%s -> %s", (old, now) => expect(legacyTarget(old)).toBe(now));

  it("leaves the new addresses alone", () => {
    for (const h of ["", "#/", "#/dashboards", "#/dashboards/new", "#/settings/general", "#/sources", "#/build/a/b", "#/access/x"]) expect(legacyTarget(h)).toBeUndefined();
  });
});
