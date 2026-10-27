import { z } from "zod";
import { catalog, componentNames } from "./catalog.js";
import { layoutRules } from "./layout-rules.js";
import { dashboardSchema } from "./schema.js";
import { DASHBOARD_VERSION } from "./migrate.js";

const DRAFT = "https://json-schema.org/draft/2020-12/schema";

function jsonSchema(schema: z.ZodType): Record<string, unknown> {
  const { $schema: _drop, ...rest } = z.toJSONSchema(schema, { target: "draft-2020-12" }) as Record<string, unknown>;
  void _drop;
  return rest;
}

/** The generated files, as [path relative to the package root, content]. Pure: the CLI writes them. */
export function generatedFiles(): [string, string][] {
  const dashboard = {
    $schema: DRAFT,
    $id: `urn:paneloom:schema:dashboard:${DASHBOARD_VERSION}`,
    title: `Paneloom dashboard description, version ${DASHBOARD_VERSION}`,
    description:
      "Structural rules only. Layout, data-requirement, alias, filter-target and schema-aware rules need validateDashboard from @paneloom/catalog.",
    ...jsonSchema(dashboardSchema),
  };
  const catalogFile = {
    version: DASHBOARD_VERSION,
    layout: layoutRules,
    components: componentNames.map((name) => {
      const e = catalog[name];
      return { name, usage: e.usage, variants: e.variants, size: e.size, data: e.data, propsSchema: jsonSchema(e.props) };
    }),
  };
  const out = (v: unknown) => JSON.stringify(v, null, 2) + "\n";
  return [
    [`schema/dashboard.v${DASHBOARD_VERSION}.schema.json`, out(dashboard)],
    [`schema/catalog.v${DASHBOARD_VERSION}.json`, out(catalogFile)],
  ];
}
