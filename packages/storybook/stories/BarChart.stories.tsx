import { ContractPage } from "./contract.js";
import type { ReactNode } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { BarChart, BarRow, WidgetShell, barRatios, foldOther, visibleBarCount } from "@paneloom/design-system";
import { Frame, Row, Stack } from "./frame.js";

const meta = { title: "Widgets/BarChart", id: "barchart", component: BarChart, parameters: { design: { figma: "BarChart" } } } satisfies Meta<typeof BarChart>;
export default meta;
type Story = StoryObj;

const countries: [string, number][] = [
  ["United States", 58420], ["United Kingdom", 26910], ["Germany", 19870], ["Canada", 13440], ["Netherlands", 12650], ["France", 9980], ["Sweden", 8730],
  ["Spain", 6100], ["Italy", 5900], ["Poland", 5200], ["Ireland", 4800], ["Norway", 4300], ["Denmark", 3900], ["Austria", 3400], ["Belgium", 2900], ["Finland", 2400],
];
const money = (n: number) => `$${n.toLocaleString("en-US")}`;

const toRows = (items: { category: string; value: number; kind?: "default" | "other" }[]) => {
  const ratios = barRatios(items.map((i) => i.value));
  return items.map((i, n) => ({ category: i.category, value: money(i.value), amount: ratios[n] ?? 0, ...(i.kind && { kind: i.kind }) }));
};

/** The body of a 6x4 widget: 336 px less the header (56), the padding (8 and 20) and the 1 px border of the shell. */
const BODY_6X4 = 250;
const all = countries.map(([category, value]) => ({ category, value }));
// 12 summable categories: the rows that fit above the note, the Other row among them
const twelve = all.slice(0, 12);
const kept = visibleBarCount(BODY_6X4, twelve.length) - 1;
const folded = foldOther(twelve, { top: kept, summable: true });
const eight = all.slice(0, 8);
const top5 = countries.slice(0, 5).map(([category, value]) => ({ category, value }));

const shell = (title: string, body: ReactNode, cols: number, rows: number) => (
  <Frame key={title} cols={cols} rows={rows}>
    <WidgetShell title={title} period="Nov 2026" body={body} columns={cols} />
  </Frame>
);

const noop = () => undefined;

/** The AI contract: what the model is told about this widget, read from the catalog entry, with the widget in its default state beside it. */
export const Contract: Story = { render: () => <ContractPage name="BarChart"><WidgetShell title="MRR by country" period="Nov 2026" columns={4} body={<BarChart rows={toRows(top5)} />} /></ContractPage> };

/** Seven countries and Other with the note that says what was folded; and five countries with nothing to note. */
export const Folded: Story = {
  render: () => (
    <Row>
      {shell("MRR by country", <BarChart rows={toRows(folded)} note={{ summary: `Top ${kept} of ${twelve.length} countries · 80% of total`, action: { label: "Show all", onClick: noop } }} />, 6, 4)}
      {shell("MRR by country (top 5)", <BarChart rows={toRows(top5)} />, 6, 3)}
    </Row>
  ),
};

const tied = ["Item 1", "Item 2", "Item 3", "Item 4", "Item 5", "Item 6", "Item 7", "Item 8", "Item 9", "Item 10", "Item 11", "Item 12", "Item 13", "Item 14", "Item 15"];

/** Equal values: the label column grows with a wide widget (30% of the width, 112 to 240 px), long labels that differ at the end keep a tooltip on hover and focus, and the note says the tie in words. */
export const TiesAndWideLabels: Story = {
  render: () => (
    <Row>
      {shell(
        "Rows by metric",
        <BarChart rows={tied.slice(0, 6).map((c) => ({ category: `${c}: a long label that differs only at its end`, value: "1", amount: 1 }))} note={{ summary: "Top 6 of 15 categories · 40% of total · 9 more tied at 1", action: { label: "Show all", onClick: noop } }} />,
        12,
        4,
      )}
      {shell("Rows by metric (all equal)", <BarChart rows={tied.slice(0, 6).map((c) => ({ category: c, value: "1", amount: 1 }))} note={{ summary: "15 categories, all at 1", action: { label: "Show all", onClick: noop } }} />, 6, 4)}
    </Row>
  ),
};

/** Eight categories on a 6x4 widget: all fit, so there is no note and the free height stays empty. */
export const EightFit: Story = {
  render: () => <Row>{shell("MRR by country (8)", <BarChart rows={toRows(foldOther(eight, { top: eight.length, summable: true }))} />, 6, 4)}</Row>,
};

/** Rows alone: a default row, a category too long for its label, and the Other row. */
export const Rows: Story = {
  render: () => (
    <Stack>
      <ul style={{ width: "calc(var(--layout-row-unit) * 1.5 * 4)", maxWidth: "100%", margin: 0, padding: 0, listStyle: "none" }}>
        <BarRow category="United States" value="$58,420" ratio={1} />
        <BarRow category="A category name that is far too long for its label" value="$26,910" ratio={0.46} />
        <BarRow category="Other (9)" value="$34,260" ratio={0.59} kind="other" />
        <BarRow category="(No country)" value="$1,200" ratio={0.02} empty />
      </ul>
    </Stack>
  ),
};

/** Compact values with the currency; the exact value is in a tooltip on a shortened value (hover or Tab to it). */
export const CompactValues: Story = {
  render: () => {
    const items = [["Kyiv", 147320], ["Lviv", 90240], ["Odesa", 11510], ["Dnipro", 1634]] as const;
    const ratios = barRatios(items.map(([, v]) => v));
    const short = (v: number) => (v >= 10000 ? `UAH ${Number((v / 1000).toPrecision(3))}K` : `UAH ${v.toLocaleString("en-US")}`);
    const rows = items.map(([category, v], n) => ({ category, value: short(v), exact: `UAH ${v.toLocaleString("en-US")}`, amount: ratios[n] ?? 0 }));
    return <Row>{shell("Revenue by city", <BarChart rows={rows} />, 6, 3)}</Row>;
  },
};
