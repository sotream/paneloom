import { ContractPage } from "./contract.js";
import type { ReactNode } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { KpiCard, WidgetShell } from "@paneloom/design-system";
import { Frame, Row } from "./frame.js";

const meta = { title: "Widgets/KpiCard", id: "kpicard", component: KpiCard, parameters: { design: { figma: "KpiCard" } } } satisfies Meta<typeof KpiCard>;
export default meta;
type Story = StoryObj;

const series = [40, 44, 43, 50, 52, 49, 58, 61];
const card = (title: string, body: ReactNode, cols = 3, rows = 3) => (
  <Frame key={title} cols={cols} rows={rows}>
    <WidgetShell title={title} period="Last 8 months" body={body} columns={cols} />
  </Frame>
);

/** The AI contract: what the model is told about this widget, read from the catalog entry, with the widget in its default state beside it. */
export const Contract: Story = { render: () => <ContractPage name="KpiCard"><WidgetShell title="Leads" period="Last 8 months" columns={2} body={<KpiCard value="1,284" current={61} previous={52} polarity="higher_is_better" comparison="vs Sep" />} /></ContractPage> };

/** Both variants in a widget shell. */
export const Variants: Story = {
  render: () => (
    <Row>
      {card("Leads", <KpiCard value="1,284" current={61} previous={52} polarity="higher_is_better" comparison="vs Sep" series={series} />)}
      {card("Leads (compact)", <KpiCard variant="compact" value="1,284" current={61} previous={52} polarity="higher_is_better" comparison="vs Sep" />, 3, 2)}
    </Row>
  ),
};

/** The last month is partial: the card shows the last complete month and its change; the sparkline keeps the partial point, hollow. */
export const PartialPeriod: Story = {
  render: () => (
    <Row>{card("Leads", <KpiCard value="38" current={38} previous={32} polarity="higher_is_better" comparison="vs Sep" series={[32, 38, 44]} seriesPartialEnd />)}</Row>
  ),
};

/** The same change with each polarity: higher is better, lower is better, and neutral (the default). */
export const Polarity: Story = {
  render: () => (
    <Row>
      {(["higher_is_better", "lower_is_better", "neutral"] as const).map((polarity) =>
        card(polarity, <KpiCard value="4.8%" current={4.8} previous={4.2} polarity={polarity} comparison="vs Sep" series={series} />),
      )}
      {card("polarity not set", <KpiCard value="4.8%" current={4.8} previous={4.2} comparison="vs Sep" series={series} />)}
    </Row>
  ),
};

export const WithNote: Story = {
  render: () => card("Revenue", <KpiCard value="92k" current={92} previous={88} polarity="higher_is_better" comparison="vs Sep" notes={["no data Aug"]} series={[40, 44, null, 50, 52, 49, 58, 61]} />),
};

const NOTES = ["9 of 3,436 rows have no Amount", "Ticket no repeats: 400 rows, 380 distinct"];
const REASON = "The model was unsure about this widget. Check the query before relying on it.";
const line = <KpiCard variant="inline" value="$184,260" current={61} previous={52} polarity="higher_is_better" comparison="vs Sep" series={series} notes={[{ text: REASON, lowConfidence: true }, ...NOTES]} />;
const lowCard = (cols: number, narrow = false) => (
  <Frame cols={cols} rows={2}>
    <div style={narrow ? { width: 207, height: "100%" } : { height: "100%" }}>
      <WidgetShell title="Won amount" period="Last 8 months" state="low_confidence" columns={cols} body={line} />
    </div>
  </Frame>
);

/** Low confidence and two notes: the reason is under the change, "+2 notes" opens all three; a 3 x 2 card is 160 px high, with no footer hint, also at 207 px. */
export const BadgeAndNotes: Story = { render: () => <Row>{lowCard(3)}{lowCard(3, true)}</Row> };

/** A 160 px high widget `width` px wide. */
const two = (title: string, body: ReactNode, width: number, low = false) => (
  <div key={title} style={{ width, height: 160 }}>
    <WidgetShell title={title} body={body} columns={3} {...(low && { state: "low_confidence" as const })} />
  </div>
);
const SEVERAL = ["3 tickets dated after today excluded", "Partial month · data until 2 Dec", "52 of 79 rows have no CSAT score"];
const LONG = "948 of 3,044 rows with VAT are not counted · data until 31 Aug 2026, sales after this date are recorded with VAT";

/** The cases of Figma 1141:20799: one note that fits, several (press the button), a note longer than two lines, low confidence, beside a sparkline; then a meter and a 160 px wide card. */
export const Notes: Story = {
  render: () => (
    <Row>
      {two("Number of tickets", <KpiCard variant="inline" value="8,960" notes={[{ text: SEVERAL[0]!, leftOut: true }]} />, 248)}
      {two("Average CSAT score", <KpiCard variant="inline" value="3.76" notes={[{ text: SEVERAL[0]!, leftOut: true }, ...SEVERAL.slice(1)]} />, 248)}
      {two("Total sales", <KpiCard variant="inline" value="14,597,786" notes={[{ text: LONG, leftOut: true }]} />, 248)}
      {two("Total sales, as stored", <KpiCard variant="inline" value="21,749,341" notes={[{ text: "The amounts are added with and without VAT", lowConfidence: true }, "52 of 79 rows have no Amount"]} />, 248, true)}
      {two("Average first response time", <KpiCard variant="inline" value="242 min" current={104.2} previous={100} polarity="lower_is_better" comparison="vs Oct" series={series} notes={[{ text: "4 values of 99,999 excluded", leftOut: true }, SEVERAL[1]!]} />, 336)}
      {two("Disk used", <KpiCard variant="inline" value="91%" current={91} threshold={{ limit: 80 }} notes={[LONG, SEVERAL[1]!]} />, 248)}
      {two("Average CSAT score, narrow", <KpiCard variant="inline" value="3.76" current={104.6} previous={100} comparison="vs Sep" notes={SEVERAL} />, 160)}
    </Row>
  ),
};

export const NoComparison: Story = { render: () => card("Revenue", <KpiCard value="92k" series={series} />) };

export const WithThreshold: Story = {
  render: () => (
    <Row>
      {card("Disk used (below)", <KpiCard value="62%" current={62} threshold={{ limit: 80 }} series={series} />)}
      {card("Disk used (above)", <KpiCard value="91%" current={91} threshold={{ limit: 80 }} series={series} />)}
    </Row>
  ),
};

/** A value shortened by the money rule keeps its exact text as a tooltip: hover, or Tab to the value. */
export const ExactValue: Story = {
  render: () => (
    <Row>
      {card("Total pipeline", <KpiCard value="€1,344,500" valueTitle="€1,344,500.00" current={61} previous={52} polarity="higher_is_better" comparison="vs Sep" series={series} />)}
    </Row>
  ),
};

const narrow = (title: string, body: ReactNode, width: number) => (
  <div key={title} style={{ width, height: 248 }}>
    <WidgetShell title={title} period="This quarter" body={body} columns={3} />
  </div>
);

/** Under a card width of 260 px the value takes the kpi-m size (a container query on the card) and keeps its sparkline: a 207 px widget, as with the inspector open on a 6-column grid. */
export const NarrowCard: Story = {
  render: () => (
    <Row>
      {narrow("Revenue", <KpiCard value="$184,260" current={184260} previous={176850} polarity="higher_is_better" comparison="vs Sep" series={series} />, 207)}
      {card("Revenue (wide)", <KpiCard value="$184,260" current={184260} previous={176850} polarity="higher_is_better" comparison="vs Sep" series={series} />)}
    </Row>
  ),
};

/** A value that does not fit even at kpi-m is replaced by its short text ($1.3B) with the full value as the tooltip (hover or Tab to it): never an ellipsis. */
export const TooLongForTheCard: Story = {
  render: () => (
    <Row>
      {narrow("Total pipeline", <KpiCard value="$1,344,500,000" shortValue="$1.3B" current={61} previous={52} polarity="higher_is_better" comparison="vs Sep" series={series} />, 207)}
    </Row>
  ),
};

/** A widget whose card (the shell body inside its padding) is `card` px wide, `rows` grid rows high. */
const sized = (title: string, body: ReactNode, card: number, rows: number) => (
  <div key={title} style={{ width: `${card}px`, height: `calc(var(--layout-row-unit) * ${rows} + var(--layout-gutter) * ${rows - 1})` }}>
    <WidgetShell title={title} period="Last 8 months" body={body} />
  </div>
);

/**
 * `inline` (2 rows, 160 px, a row of KPI cards): the value in kpi-m with the change under it, as compact, and the sparkline at their right. The sparkline is drawn only from a card
 * width of 240 px (a container query) and with a series: at 220 px, or without a series, the card looks as compact.
 */
export const Inline: Story = {
  render: () => (
    <Row>
      {sized("Leads (220 px)", <KpiCard variant="inline" value="1,284" current={61} previous={52} polarity="higher_is_better" comparison="vs Sep" series={series} />, 220, 2)}
      {sized("Leads (280 px)", <KpiCard variant="inline" value="1,284" current={61} previous={52} polarity="higher_is_better" comparison="vs Sep" series={series} />, 280, 2)}
      {sized("Disk used (280 px)", <KpiCard variant="inline" value="91%" current={91} threshold={{ limit: 80 }} series={series} />, 280, 2)}
      {sized("Leads (no series)", <KpiCard variant="inline" value="1,284" current={61} previous={52} polarity="higher_is_better" comparison="vs Sep" />, 280, 2)}
    </Row>
  ),
};

/** `default` at 4 rows (336 px), as high as a line chart beside it: the sparkline takes the height left under the value and the change. */
export const DefaultFourRows: Story = {
  render: () => <Row>{card("Leads (4 rows)", <KpiCard value="1,284" current={61} previous={52} polarity="higher_is_better" comparison="vs Sep" series={series} />, 3, 4)}</Row>,
};

const longNote = <KpiCard variant="inline" value="$184,260" current={184260} previous={160784} polarity="higher_is_better" comparison="vs Sep" notes={["9 of 3,436 rows have no Amount", "Ticket no repeats: 400 rows, 380 distinct"]} />;

/** The change is never cut: "+1 note" is beside it in a 248 px card and on its own line under it in a 160 px one, where the note takes one line. */
export const LongNote: Story = { render: () => <Row>{sized("Won amount (248 px)", longNote, 248, 2)}{sized("Won amount (160 px)", longNote, 160, 2)}</Row> };
