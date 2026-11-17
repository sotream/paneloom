import { expect, it } from "vitest";
import { deriveSourceKey } from "@paneloom/catalog/source-key";
import { nameFromFile } from "../src/source-name.js";

it.each([
  ["ariel_product_metrics.csv", "Ariel product metrics"],
  ["Q3-Sales Report.CSV", "Q3 Sales Report"],
  ["orders.v2.csv", "Orders v2"],
  ["продажі_2024.csv", "Продажі 2024"],
  ["__.csv", "__"],
  ["data", "Data"],
])("%s -> %s", (file, name) => {
  expect(nameFromFile(file)).toBe(name);
});

it("the key under the field is still the file's own name", () => {
  expect(deriveSourceKey(nameFromFile("ariel_product_metrics.csv"))).toBe("ariel_product_metrics");
});
