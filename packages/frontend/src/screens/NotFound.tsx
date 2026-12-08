import { EmptyState } from "@paneloom/design-system";
import { LinkButton, Screen } from "../ui/index.js";

export type NotFoundKind = "page" | "dashboard" | "source";

/** The designer's table (#907): "deleted" and "no access" are one screen, so nothing here tells them apart. */
const TEXT: Record<NotFoundKind, { heading: string; lines: string[]; button: string; href: string }> = {
  page: { heading: "Page not found", lines: ["The link may be wrong or out of date."], button: "Go to dashboards", href: "#/dashboards" },
  dashboard: {
    heading: "Can’t open this dashboard",
    lines: ["It was deleted, or you don’t have access.", "Ask the person who shared the link."],
    button: "Go to dashboards",
    href: "#/dashboards",
  },
  source: { heading: "Can’t open this source", lines: ["It was deleted, or you don’t have access.", "Ask an admin."], button: "Go to sources", href: "#/sources" },
};

/** A wrong address, a dashboard or a source the person cannot open: one `EmptyState` with `paneloom-09`; the `h1` is the hidden title, the `h2` shows the same words. */
export function NotFound({ kind = "page" }: { kind?: NotFoundKind }) {
  const t = TEXT[kind];
  return (
    <Screen title={t.heading} width="page" list>
      <EmptyState
        illustration="paneloom-09"
        heading={t.heading}
        actions={
          <LinkButton variant="secondary" href={t.href}>
            {t.button}
          </LinkButton>
        }
      >
        {t.lines.map((l) => (
          <span key={l} style={{ display: "block" }}>
            {l}
          </span>
        ))}
      </EmptyState>
    </Screen>
  );
}
