// Writes the rows of the upgrade fixture through the HTTP API of the code that is running (the previous version).
// Usage: node make-fixture.mjs BASE_URL TOKEN SOURCE_URL V1_DASHBOARD_JSON
// Test values only. See README.md in this directory.
/* global fetch */
import { readFileSync } from "node:fs";

const [base, token, sourceUrl, file] = process.argv.slice(2);
const api = async (method, path, body) => {
  const res = await fetch(base + path, {
    method,
    headers: { authorization: `Bearer ${token}`, ...(body === undefined ? {} : { "content-type": "application/json" }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await res.text();
  if (res.status >= 300) throw new Error(`${method} ${path} ${res.status} ${text}`);
  return text ? JSON.parse(text) : null;
};

const doc = JSON.parse(readFileSync(file, "utf8"));
const bar = doc.widgets.find((w) => w.component === "BarChart");
bar.pinned = ["/props/title"];

const src = await api("POST", "/api/v1/sources", { key: "crm", name: "CRM", type: "postgres", url: sourceUrl, schema: "crm" });
const d = await api("POST", "/api/v1/dashboards", { sourceId: src.id, dashboard: doc });
const v2 = { ...doc, title: "CRM overview, second save" };
await api("PUT", `/api/v1/dashboards/${d.id}`, { baseVersion: 1, dashboard: v2 });
const v3 = { ...v2, title: "CRM overview, third save" };
await api("PUT", `/api/v1/dashboards/${d.id}`, { baseVersion: 2, dashboard: v3 });
await api("POST", `/api/v1/dashboards/${d.id}/widgets/${doc.widgets[0].id}/run`);
console.log(JSON.stringify({ source: src.id, dashboard: d.id }));
