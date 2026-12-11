import { ContractPage } from "./contract.js";
import type { ReactNode } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { ChartTooltip, LegendItem, LineChart, WidgetShell, type LineChartProps, type LineSeriesData } from "@paneloom/design-system";
import { Frame, Row, Sized, Stack } from "./frame.js";

const meta = { title: "Widgets/LineChart", id: "linechart", component: LineChart, parameters: { design: { figma: "LineChart" } } } satisfies Meta<typeof LineChart>;
export default meta;
type Story = StoryObj;

/** Eleven weeks, 12 Jan to 23 Mar; the last week is partial (the data runs until 25 Mar). */
const xLabels = ["12 Jan", "19 Jan", "26 Jan", "2 Feb", "9 Feb", "16 Feb", "23 Feb", "2 Mar", "9 Mar", "16 Mar", "23 Mar"];
const titles = xLabels.map((l) => `Week of ${l}`);
const series = (name: string, values: number[], text: (n: number) => string = String): LineSeriesData => ({ name, values, texts: values.map(text) });

const newLeads = series("New leads", [22, 19, 25, 6, 4, 21, 27, 24, 30, 28, 9]);
const linkedin = series("LinkedIn", [12, 10, 14, 3, 2, 11, 15, 13, 17, 16, 5]);
const website = series("Website", [7, 6, 8, 2, 1, 7, 8, 7, 9, 8, 3]);
const referral = series("Referral", [3, 3, 3, 1, 1, 3, 4, 4, 4, 4, 1]);
const response = series("Avg first response", [18, 20, 26, 22, 19, 17, 28, 21, 19, 16, 14], (n) => `${n} h`);

const partialLast = { first: false, last: true, lastNote: "Partial week · data until 25 Mar" };
const note = { summary: "Last week is partial · data until 25 Mar" };
const base = { xLabels, titles, formatY: String, partial: partialLast, note };

const shell = (title: string, cols: number, rows: number, chart: (size: { width: number; height: number }) => ReactNode) => (
  <Frame key={title} cols={cols} rows={rows}>
    <WidgetShell title={title} period="Jan to Mar 2026" columns={cols} body={<Sized>{chart}</Sized>} />
  </Frame>
);
const chart = (over: Partial<LineChartProps> & Pick<LineChartProps, "series" | "ariaLabel">) => (size: { width: number; height: number }) => <LineChart {...base} {...size} {...over} />;

/** The AI contract: what the model is told about this widget, read from the catalog entry, with the widget in its default state beside it. */
export const Contract: Story = { render: () => <ContractPage name="LineChart"><WidgetShell title="New leads per week" period="Jan to Mar 2026" columns={4} body={<Sized>{chart({ series: [newLeads], ariaLabel: "New leads per week" })}</Sized>} /></ContractPage> };

/** One series in the shell: dates, four gridlines, a dashed last week with a hollow point, the note under the plot. */
export const InShell: Story = {
  render: () => shell("New leads per week", 6, 4, chart({ series: [newLeads], ariaLabel: "New leads per week" })),
};

/** The last point hovered: the crosshair, no dot on the line, a card with the partial note. Hover or Tab and arrow keys move it. */
export const TooltipOnPartialPoint: Story = {
  render: () => shell("New leads per week", 6, 4, chart({ series: [newLeads], initialActive: 10, ariaLabel: "New leads per week" })),
};

/** Three series with a legend above the plot; every series gets the partial-bucket treatment. */
export const Legend: Story = {
  render: () => shell("Leads by channel", 6, 4, chart({ series: [linkedin, website, referral], labels: "legend", ariaLabel: "Leads by channel per week" })),
};

const KYIV_RULE = { spellings: [{ value: "Kyiv", rows: 5 }, { value: "kyiv", rows: 3 }, { value: "KYIV", rows: 2 }, { value: "Kyiv ", rows: 1 }] };
const merged = (s: LineSeriesData): LineSeriesData => ({ ...s, merged: KYIV_RULE });

/** A series whose name a merge rule made carries the (i) marker after it in the legend. With end labels (SVG text) the marker sits in a legend line of the merged series only; one series has no legend and no marker. */
export const MergedValue: Story = {
  render: () => (
    <Row>
      {shell("Leads by city", 6, 4, chart({ series: [merged({ ...linkedin, name: "Kyiv" }), website, referral], labels: "legend", ariaLabel: "Leads by city per week" }))}
      {shell("Leads by city (end labels)", 6, 4, chart({ series: [merged({ ...linkedin, name: "Kyiv" }), website, referral], labels: "end", ariaLabel: "Leads by city per week" }))}
    </Row>
  ),
};

/** A threshold: hatch above the limit, a dashed line with its label, and a ringed dot where the line goes beyond it. */
export const Threshold: Story = {
  render: () =>
    shell("Avg first response", 6, 4, chart({ series: [response], threshold: { value: 24, label: "Target 24 h", bad: "above" }, formatY: (n) => String(n), ariaLabel: "Average first response per week" })),
};

/** A threshold with three lines: the chart skips series slot 2, so the lines are series 1, 3 and 4. */
export const ThresholdSeveral: Story = {
  render: () =>
    shell("Response by team", 6, 4, chart({ series: [response, series("Team B", [14, 16, 22, 26, 17, 15, 20, 18, 17, 12, 11], (n) => `${n} h`), series("Team C", [10, 12, 14, 15, 12, 11, 13, 12, 11, 9, 8], (n) => `${n} h`)], labels: "legend", threshold: { value: 24, label: "Target 24 h", bad: "above" }, formatY: (n) => String(n), ariaLabel: "Response time by team per week" })),
};

/** The tooltip where two of three series are over the target: their values in the threshold colour and one note naming them. */
export const TooltipSeveralOverTarget: Story = {
  render: () =>
    shell("Response by team", 6, 4, chart({ series: [series("Team A", [14, 16, 18, 20, 17, 15, 20, 18, 17, 12, 11], (n) => `${n} h`), series("Team B", [14, 16, 22, 26, 27, 15, 20, 18, 17, 12, 11], (n) => `${n} h`), series("Team C", [10, 12, 14, 25, 28, 11, 13, 12, 11, 9, 8], (n) => `${n} h`)], labels: "legend", threshold: { value: 24, label: "Target 24 h", bad: "above" }, initialActive: 4, formatY: (n) => String(n), ariaLabel: "Response time by team per week" })),
};

/** Names at the line ends instead of a legend; the plot is 84 px narrower. */
export const EndLabels: Story = {
  render: () => shell("Leads by channel", 6, 4, chart({ series: [linkedin, website, referral], labels: "end", ariaLabel: "Leads by channel per week" })),
};

/** The small size: one series, two ticks per axis. */
export const Small: Story = {
  render: () => shell("New leads per week", 4, 3, chart({ series: [newLeads], size: "4x3", ariaLabel: "New leads per week" })),
};

/** The parts alone: a legend item and the tooltip card with a partial note. */
export const Parts: Story = {
  render: () => (
    <Stack>
      <Row>
        <ul style={{ display: "flex", gap: "var(--space-4)", margin: 0, padding: 0, listStyle: "none" }}>
          <LegendItem name="LinkedIn" series={1} />
          <LegendItem name="Website" series={2} />
          <LegendItem name="Referral" series={3} />
        </ul>
      </Row>
      <ChartTooltip title="Week of 23 Mar" rows={[{ name: "New leads", series: 1, value: "9" }]} notes={["Partial week · data until 25 Mar"]} />
      <ChartTooltip
        title="Week of 23 Feb"
        rows={[{ name: "LinkedIn", series: 1, value: "15" }, { name: "Website", series: 2, value: "8" }, { name: "Referral", series: 3, value: "4" }]}
      />
    </Stack>
  ),
};

/** A currency axis: compact ticks without the currency, "UAH" once above the axis on its own row; the tooltip keeps the exact value. */
const uah = series("Revenue", [42000, 51500, 47200, 63000, 71800, 69000, 88000, 92500, 100000, 96400, 81000], (n) => `UAH ${n.toLocaleString("en-US")}`);
const compact = (n: number) => (n >= 1000 ? `${n / 1000}K` : String(n));
export const CurrencyCaption: Story = {
  render: () => shell("Revenue per week", 6, 4, chart({ series: [uah], formatY: compact, yCaption: "UAH", initialActive: 8, ariaLabel: "Revenue per week" })),
};
