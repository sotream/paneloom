/** A name for a source from the file's name: `ariel_product_metrics.csv` is "Ariel product metrics". Only separators become spaces and the first letter is capital; the rest keeps its case. */
export function nameFromFile(fileName: string): string {
  const base = fileName.replace(/\.[^.]*$/, "");
  const spaced = base.replace(/[_\-.\s]+/g, " ").trim();
  if (spaced === "") return base;
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}
