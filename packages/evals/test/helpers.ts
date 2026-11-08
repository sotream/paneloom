import { readFileSync } from "node:fs";
import type { Dashboard } from "@paneloom/catalog";

export const EXAMPLE_DASHBOARD = JSON.parse(readFileSync(new URL("../../catalog/fixtures/v2/crm-overview.json", import.meta.url), "utf8")) as Dashboard;
export const clone = <T>(v: T): T => structuredClone(v);
export const read = (rel: string) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");
