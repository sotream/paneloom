import { humanField } from "@paneloom/catalog/describe-query";

/** A name for a source from the file's name: `ariel_product_metrics.csv` is "Ariel product metrics"; the one rule of `humanField`. */
export function nameFromFile(fileName: string): string {
  return humanField(fileName.replace(/\.[^.]*$/, ""));
}
