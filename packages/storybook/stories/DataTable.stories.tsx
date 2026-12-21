import { ContractPage } from "./contract.js";
import { useState, type ReactNode } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { DataTable, ScrollArea, TableCell, TableHeaderCell, WidgetShell, nextSort, sortRows, type Sort, type TableColumn } from "@paneloom/design-system";
import { Box, Frame, Row, Stack } from "./frame.js";

const meta = { title: "Widgets/DataTable", id: "datatable", component: DataTable, parameters: { design: { figma: "DataTable" } } } satisfies Meta<typeof DataTable>;
export default meta;
type Story = StoryObj;

const columns: TableColumn[] = [
  { field: "account", label: "Account", type: "text", priority: 1 },
  { field: "plan", label: "Plan", type: "text", priority: 3 },
  { field: "country", label: "Country", type: "text", priority: 3 },
  { field: "mrr", label: "MRR, $", type: "number", priority: 1 },
  { field: "change", label: "Change", type: "delta", priority: 1, polarity: "higher_is_better" },
  { field: "seats", label: "Seats", type: "number", priority: 2 },
  { field: "renewal", label: "Renewal", type: "date", priority: 2 },
];

type Account = { account: string; plan: string; country: string; mrr: number; previous: number | null; seats: number | null; renewal: string };
const data: Account[] = [
  { account: "Northwind Labs", plan: "Enterprise", country: "United States", mrr: 4820, previous: 4540, seats: 48, renewal: "12 Jan" },
  { account: "Bluepeak Analytics", plan: "Enterprise", country: "United Kingdom", mrr: 4310, previous: 4530, seats: 41, renewal: "3 Mar" },
  { account: "Hollow Oak Studio", plan: "Pro", country: "Germany", mrr: 3960, previous: 3956, seats: 36, renewal: "28 Nov" },
  { account: "Kestrel Logistics Group International", plan: "Pro", country: "Canada", mrr: 3540, previous: 3457, seats: null, renewal: "15 Feb" },
  { account: "Marlow & Finch", plan: "Pro", country: "Netherlands", mrr: 3120, previous: 2980, seats: 30, renewal: "9 Dec" },
];

const num = (n: number | null) => (n === null ? null : n.toLocaleString("en-US"));
const asRows = (rows: Account[]) =>
  rows.map((r) => ({
    account: r.account,
    plan: r.plan,
    country: r.country,
    mrr: num(r.mrr),
    change: { current: r.mrr, previous: r.previous },
    seats: num(r.seats),
    renewal: r.renewal,
  }));

function Sortable({ summary }: { summary: string }) {
  const [sort, setSort] = useState<Sort | null>({ field: "mrr", direction: "desc" });
  const rows = sort ? sortRows(data, sort, (r, f) => (r as unknown as Record<string, number | string | null>)[f]) : data;
  return (
    <DataTable
      columns={columns}
      rows={asRows(rows)}
      sort={sort}
      onSortChange={(s) => setSort(nextSort(sort, s.field))}
      summary={summary}
      action={{ label: "Show 25 more", onClick: () => undefined }}
    />
  );
}

const shell = (title: string, body: ReactNode, cols: number, rows: number) => (
  <Frame key={title} cols={cols} rows={rows}>
    <WidgetShell title={title} period="Nov 2026" body={body} columns={cols} />
  </Frame>
);

/** The AI contract: what the model is told about this widget, read from the catalog entry, with the widget in its default state beside it. */
export const Contract: Story = { render: () => <ContractPage name="DataTable"><WidgetShell title="Top accounts" period="Nov 2026" columns={4} body={<Sortable summary="5 of 3,412 · by MRR" />} /></ContractPage> };

/** The wide table with every column, and the narrow one that drops the low-priority columns and says so in its note. Both measure their widget. Click a header to sort. */
export const Sizes: Story = {
  render: () => (
    <Row>
      {shell("Top accounts", <Sortable summary="Showing 5 of 3,412 accounts · sorted by MRR" />, 8, 6)}
      {shell("Top accounts (narrow)", <Sortable summary="5 of 3,412 · by MRR" />, 4, 4)}
    </Row>
  ),
};

/** The header cell and the cell types on their own. */
export const Parts: Story = {
  render: () => (
    <Stack>
      <table>
        <thead>
          <tr>
            <TableHeaderCell label="Account" />
            <TableHeaderCell label="MRR, $" align="end" sorted="desc" />
            <TableHeaderCell label="Change" align="end" />
          </tr>
        </thead>
        <tbody>
          <tr>
            <TableCell type="text">Northwind Labs</TableCell>
            <TableCell type="number">4,820</TableCell>
            <TableCell type="delta" delta={{ current: 4820, previous: 4540, polarity: "higher_is_better" }} />
          </tr>
          <tr>
            <TableCell type="text">Enterprise</TableCell>
            <TableCell type="threshold">98.2</TableCell>
            <TableCell type="missing" />
          </tr>
        </tbody>
      </table>
    </Stack>
  ),
};

const many = Array.from({ length: 13 }, (_, i) => data[i % data.length]!);

/** "Show all" in a fixed-height widget: the rows scroll in a `ScrollArea` (thin scrollbar in its own track, a soft fade over the bottom edge while more follows). The note reads "13 rows" at every scroll position; a table that fits has no scrollbar and no fade. */
export const Scrolling: Story = {
  render: () => (
    <Row>
      <Frame cols={6} rows={4}>
        <WidgetShell title="Top accounts" period="Nov 2026" columns={6} body={<DataTable columns={columns} rows={asRows(many)} summary="13 rows" scrollLabel="Top accounts table" />} />
      </Frame>
      <Frame cols={6} rows={4}>
        <WidgetShell title="Top accounts" period="Nov 2026" columns={6} body={<DataTable columns={columns} rows={asRows(data.slice(0, 3))} summary="3 rows" scrollLabel="Top accounts table" />} />
      </Frame>
    </Row>
  ),
};

const big = { length: 10_000, row: (i: number) => ({ ...asRows([data[i % data.length]!])[0]!, account: `Account ${i}` }) };
const wideCols: TableColumn[] = ["a", "b", "c", "d", "e"].map((f) => ({ field: f, label: `Column ${f}`, type: "text" as const, priority: 1 as const }));
const wideRows = [Object.fromEntries(wideCols.map((c) => [c.field, "x".repeat(60)]))];
const narrowCols: TableColumn[] = [
  { field: "account", label: "Account", type: "text", priority: 1 },
  { field: "mrr", label: "MRR, $", type: "number", priority: 1 },
];

/** canvas-table-windowing, issue 1204: 10,000 rows draw about 26; 32 px rows; the note reads "10,000 rows" at every position; keys ↑ ↓ PgUp PgDn Home End on the focused scroll area. */
export const TenThousandRows: Story = {
  render: () => (
    <Frame cols={6} rows={4}>
      <WidgetShell title="Top accounts" period="Nov 2026" columns={6} body={<DataTable columns={columns} rows={big} summary="10,000 rows" scrollLabel="Top accounts table" />} />
    </Frame>
  ),
};

/** 12 rows all drawn, no scrollbar; a value of 200 characters is cut at 280 px with its full text in the tooltip. */
export const WindowedSmallAndLong: Story = {
  render: () => (
    <Row>
      <Frame cols={6} rows={4}>
        <WidgetShell title="12 rows" period="Nov 2026" columns={6} body={<DataTable columns={narrowCols} rows={Array.from({ length: 12 }, (_, i) => ({ account: `Account ${i}`, mrr: "1,000" }))} summary="12 rows" scrollLabel="Twelve table" />} />
      </Frame>
      <Frame cols={6} rows={4}>
        <WidgetShell title="Long value" period="Nov 2026" columns={6} body={<DataTable columns={narrowCols} rows={[{ account: "y".repeat(200), mrr: "1" }]} summary="1 row" scrollLabel="Long table" />} />
      </Frame>
    </Row>
  ),
};

/** Columns wider than the widget scroll sideways under a sticky header; columns narrower than the widget stay at the start (not stretched). */
export const WidthsAgainstWidget: Story = {
  render: () => (
    <Row>
      <Frame cols={6} rows={4}>
        <WidgetShell title="Wide" period="Nov 2026" columns={6} body={<DataTable columns={wideCols} rows={wideRows} summary="1 row" scrollLabel="Wide table" width={2000} />} />
      </Frame>
      <Frame cols={6} rows={4}>
        <WidgetShell title="Narrow" period="Nov 2026" columns={6} body={<DataTable columns={narrowCols} rows={[{ account: "Northwind", mrr: "4,820" }]} summary="1 row" scrollLabel="Narrow table" />} />
      </Frame>
    </Row>
  ),
};

/** `ScrollArea` on its own, the box of tables, the SQL block and long lists: a bounded height, the same cue. */
export const ScrollAreaBox: Story = {
  render: () => (
    <Box>
      <ScrollArea role="region" tabIndex={0} aria-label="Long list" style={{ maxHeight: 120 }}>
        {Array.from({ length: 12 }, (_, i) => <p key={i} style={{ margin: 0, height: 32 }}>Row {i + 1}</p>)}
      </ScrollArea>
    </Box>
  ),
};
