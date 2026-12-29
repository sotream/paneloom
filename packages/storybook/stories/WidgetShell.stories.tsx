import { useState, type ReactNode } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { BarChart, DataTable, MergedMarker, TableChartIcon, Hint, INSPECTOR_PANEL_ID, InspectorPanel, KpiCard, SegmentedControl, LineChart, ProgressBar, Skeleton, WidgetDragChip, WidgetShell, barRatios, type ShellState } from "@paneloom/design-system";
import { Frame, Row, Stack } from "./frame.js";

const meta = { title: "Widgets/WidgetShell", id: "widgetshell", component: WidgetShell, parameters: { design: { figma: "WidgetShell" } } } satisfies Meta<typeof WidgetShell>;
export default meta;
type Story = StoryObj;

const body = <KpiCard value="1,284" current={61} previous={52} polarity="higher_is_better" comparison="vs Sep" series={[40, 44, 43, 50, 52, 49, 58, 61]} />;

const base = { title: "Leads", period: "Last 8 months", canEdit: true } as const;
const states: Record<ShellState, ReactNode> = {
  ready: <WidgetShell {...base} state="ready" body={body} />,
  loading: <WidgetShell {...base} state="loading" elapsed="3.1 s" />,
  assembling: <WidgetShell {...base} state="assembling" progress={{ status: "2 of 3 done", current: "choosing chart", step: "2/3" }} />,
  error: <WidgetShell {...base} state="error" errorCode="E_QUERY_TIMEOUT" errorMessage="The query took longer than the limit." />,
  slow: <WidgetShell {...base} state="slow" elapsed="14.2 s" />,
  empty: <WidgetShell {...base} state="empty" emptyDetail="Nothing was recorded between these dates." />,
  low_confidence: <WidgetShell {...base} state="low_confidence" body={body} hint="Assumed 'leads' means signups with a verified email." />,
};

const half = "calc(var(--layout-row-unit) * 4)";

/** Every state of the shell, from the query lifecycle. */
export const AllStates: Story = {
  render: () => (
    <Row>
      {(Object.keys(states) as ShellState[]).map((s) => (
        <Stack key={s}>
          <p className="pl-t-caption">{s}</p>
          <Frame cols={4} rows={4}>
            {states[s]}
          </Frame>
        </Stack>
      ))}
    </Row>
  ),
};

/** Errors: the footer action is a ghost `s` button with an icon (`sparkles` for "Ask AI to fix", `rotate-cw` for Retry); the reason is at most two lines, then "…" with a tooltip; a widget 2 rows high shows no error code. */
export const Errors: Story = {
  render: () => {
    const fix = { label: "Ask AI to fix", onClick: () => {} };
    const heavy = "This query is too heavy to run. Narrow the period or add a filter.";
    const long = "This query is expected to be very heavy for the data source. Narrow the period or add a filter.";
    return (
      <Row>
        <Stack>
          <p className="pl-t-caption">Retry, 4 x 2, one line, no code</p>
          <Frame cols={4} rows={2}>
            <WidgetShell {...base} state="error" errorMessage="The query took longer than the limit." />
          </Frame>
        </Stack>
        <Stack>
          <p className="pl-t-caption">Ask AI to fix, 4 x 2, two lines</p>
          <Frame cols={4} rows={2}>
            <WidgetShell {...base} state="error" errorTitle="This query is too heavy" errorMessage={long} errorAction={fix} />
          </Frame>
        </Stack>
        <Stack>
          <p className="pl-t-caption">Ask AI to fix, 3 x 2, two lines</p>
          <Frame cols={3} rows={2}>
            <WidgetShell {...base} state="error" errorTitle="This query is too heavy" errorMessage={heavy} errorAction={fix} />
          </Frame>
        </Stack>
        <Stack>
          <p className="pl-t-caption">3 x 2, cut with the whole reason in a tooltip</p>
          <Frame cols={3} rows={2}>
            <WidgetShell {...base} state="error" errorTitle="This query is too heavy" errorMessage={`${long} It is expected to sort or group about 12 million rows, and the limit is 5 million.`} errorAction={fix} />
          </Frame>
        </Stack>
        <Stack>
          <p className="pl-t-caption">Retry, 4 x 4, with the code</p>
          <Frame cols={4} rows={4}>
            <WidgetShell {...base} state="error" errorCode="E_QUERY_TIMEOUT" errorMessage="The query took longer than the limit." />
          </Frame>
        </Stack>
      </Row>
    );
  },
};

/** Hover, left to right: default 1 px `border-default`, hover 1 px `border-strong` (editors only, colour only, fast), selected 2 px `text-default` (the whole ladder with peek is `Ladder`). The hovered one is forced here with a class, so it shows without a pointer. A viewer's widget (no `canEdit`) has no hover. */
export const Hover: Story = {
  render: () => (
    <>
      <style>{`.force-hover .pl-shell { border-color: var(--color-border-strong); }`}</style>
      <Row>
        <Stack>
          <p className="pl-t-caption">Default</p>
          <Frame cols={4} rows={4}>
            <WidgetShell {...base} body={body} />
          </Frame>
        </Stack>
        <Stack>
          <p className="pl-t-caption">Hover (editor)</p>
          <div className="force-hover">
            <Frame cols={4} rows={4}>
              <WidgetShell {...base} body={body} />
            </Frame>
          </div>
        </Stack>
        <Stack>
          <p className="pl-t-caption">Selected</p>
          <Frame cols={4} rows={4}>
            <WidgetShell {...base} selected body={body} />
          </Frame>
        </Stack>
        <Stack>
          <p className="pl-t-caption">Viewer: no hover (point at it)</p>
          <Frame cols={4} rows={4}>
            <WidgetShell title="Leads" period="Last 8 months" body={body} />
          </Frame>
        </Stack>
      </Row>
    </>
  ),
};

/** `peek`: a chat summary row about this widget has the pointer or keyboard focus. 2 px `border-strong` drawn inside (1 px border plus a 1 px inset shadow), so the size does not change; no ARIA. */
export const Peek: Story = {
  render: () => (
    <Frame cols={4} rows={4}>
      <WidgetShell {...base} peek body={body} />
    </Frame>
  ),
};

/** The border ladder side by side, the heavier step winning: default 1 px `border-default`, hover 1 px `border-strong` (forced with a class here), peek 2 px `border-strong`, selected 2 px `text-default`. Then peek with selected (selected wins) and peek in `low_confidence` (it stays dashed). */
export const Ladder: Story = {
  render: () => (
    <>
      <style>{`.force-hover .pl-shell { border-color: var(--color-border-strong); }`}</style>
      <Row>
        {(
          [
            ["Default", <WidgetShell key="d" {...base} body={body} />],
            ["Hover (editor)", <div key="h" className="force-hover" style={{ display: "contents" }}><WidgetShell {...base} body={body} /></div>],
            ["Peek", <WidgetShell key="p" {...base} peek body={body} />],
            ["Selected", <WidgetShell key="s" {...base} selected body={body} />],
            ["Peek and selected", <WidgetShell key="ps" {...base} peek selected body={body} />],
            ["Peek, low_confidence", <WidgetShell key="pl" {...base} peek state="low_confidence" body={body} hint="Assumed 'leads' means signups with a verified email." />],
          ] as const
        ).map(([label, node]) => (
          <Stack key={label}>
            <p className="pl-t-caption">{label}</p>
            <Frame cols={4} rows={4}>
              {node}
            </Frame>
          </Stack>
        ))}
      </Row>
    </>
  ),
};

export const Selected: Story = {
  render: () => (
    <Frame cols={4} rows={4}>
      <WidgetShell {...base} selected body={body} />
    </Frame>
  ),
};

/** Show query is icon-only at every width (here 4 and 8 columns). */
export const NarrowShowQueryIcon: Story = {
  render: () => (
    <Frame cols={4} rows={4}>
      <WidgetShell {...base} columns={4} body={body} />
    </Frame>
  ),
};

export const WideShowQueryIcon: Story = {
  render: () => (
    <Frame cols={8} rows={4}>
      <WidgetShell {...base} columns={8} body={body} showQueryLabel="Show query of Leads" />
    </Frame>
  ),
};

export const QueryDisabledAndOpen: Story = {
  render: () => (
    <Row>
      <Frame cols={4} rows={4}>
        <WidgetShell {...base} state="loading" queryDisabled />
      </Frame>
      <Frame cols={4} rows={4}>
        <WidgetShell {...base} body={body} queryOpen showQueryLabel="Show query of Leads" />
      </Frame>
    </Row>
  ),
};

export const Parts: Story = {
  render: () => (
    <Stack>
      <Hint>Assumed the fiscal year starts in April.</Hint>
      <div style={{ width: half }}>
        <ProgressBar />
      </div>
      <div style={{ width: half }}>
        <Skeleton shape="bar" />
      </div>
      <div style={{ width: half, height: "calc(var(--layout-row-unit) * 2)" }}>
        <Skeleton shape="block" />
      </div>
    </Stack>
  ),
};

/** The period is outside the data: the message centred, the bounds in the subline, the action in the footer. */
export const EmptyOutsideData: Story = {
  render: () => (
    <Row>
      <div style={{ width: half }}>
        <WidgetShell {...base} state="empty" emptyCentred emptyTitle="This period is outside the data" emptyDetail="Data covers 3 Jan – 25 Mar 2026." emptyAction={{ label: "Change period", onClick: () => undefined }} />
      </div>
    </Row>
  ),
};

/** A dashboard filter that could not be applied: "Not filtered by" after the period, the reasons in a tooltip (hover or focus the line). */
export const NotFilteredBy: Story = {
  render: () => (
    <Row>
      <div style={{ width: half }}>
        <WidgetShell {...base} state="ready" body={<p style={{ margin: 0 }}>Body</p>} filterNote={{ text: "Not filtered by Stage, Owner", reasons: ["Stage is a date here, the filter is a list", "No Owner column in this table"] }} />
      </div>
    </Row>
  ),
};

/** The empty state with a title that names the condition, a subline with the data's range and its own action. */
export const EmptyWithCondition: Story = {
  render: () => (
    <Row>
      <div style={{ width: half }}>
        <WidgetShell {...base} state="empty" emptyTitle="No leads from 1 to 28 Feb 2025" emptyDetail="Data covers Jan–Mar 2026" emptyAction={{ label: "Change period", onClick: () => undefined }} />
      </div>
    </Row>
  ),
};

/** The header icons: those that change the view in place first (Show as table), a divider, then those that open the inspector (Show query, Edit). The divider is shown only when both groups are present. */
export const HeaderIconOrder: Story = {
  render: () => (
    <Row>
      <Frame cols={4} rows={4}>
        <WidgetShell {...base} title="Leads by stage" body={body} tableToggle={{ table: false, chart: "BarChart", onClick: () => undefined }} />
      </Frame>
      <Frame cols={4} rows={4}>
        <WidgetShell {...base} title="Leads" body={body} />
      </Frame>
    </Row>
  ),
};

const weeks = ["5 Jan", "12 Jan", "19 Jan", "26 Jan", "2 Feb", "9 Feb", "16 Feb"];
const leads = [120, 132, 128, 151, 160, 149, 171];
const stages: [string, string, number][] = [["Won", "1,420", 1420], ["Qualified", "980", 980], ["Contacted", "640", 640], ["New", "310", 310]];
const stageRatios = barRatios(stages.map((s) => s[2]));

/**
 * The table toggle of a chart widget shows the action, not the state: "Show as table" with the `table-2` icon while the chart is shown, "Show as chart" with the icon of
 * the widget's chart (`chart-line` for a LineChart, `chart-column` for a BarChart) while the table is shown. Press it: the icons morph into each other (the cap and the grid
 * retract, the bars grow one after another or the line draws; back, the other way round). It is a plain button: no `aria-pressed`, no wash. Hover it: the grid of the table icon
 * redraws, the bars grow, the line draws; after a press the new icon is quiet until the pointer leaves and returns. Reduced motion: the icon swaps.
 */
function ToggleDemo({ chart, open }: { chart: "LineChart" | "BarChart"; open?: "query" | "edit" | "alerts" }) {
  const [table, setTable] = useState(false);
  const w = { title: chart === "LineChart" ? "Leads per week" : "Leads by stage", period: "Last 8 weeks", canEdit: true, showAlert: true, alertBell: { state: "ok", label: "Alerts: all OK", expanded: open === "alerts" }, inspectorId: INSPECTOR_PANEL_ID, queryOpen: open === "query", editExpanded: open === "edit" } as const;
  return (
    <Frame cols={6} rows={4}>
      <WidgetShell
        {...w}
        tableToggle={{ table, chart, onClick: () => setTable(!table) }}
        body={
          table ? (
            <p style={{ margin: 0 }} className="pl-t-body">The table of every fetched row.</p>
          ) : chart === "LineChart" ? (
            <LineChart width={520} height={200} series={[{ name: "New leads", values: leads, texts: leads.map(String) }]} xLabels={weeks} titles={weeks.map((x) => `Week of ${x}`)} formatY={String} ariaLabel="New leads per week" />
          ) : (
            <BarChart rows={stages.map((s, i) => ({ category: s[0], value: s[1], amount: stageRatios[i] ?? 0 }))} />
          )
        }
      />
    </Frame>
  );
}

/** A LineChart widget: the toggle is "Show as table" (table-2); press it and it becomes "Show as chart" with the line icon. */
export const TableToggleLineChart: Story = { render: () => <ToggleDemo chart="LineChart" /> };

/** A BarChart widget: the toggle is "Show as table"; press it and it becomes "Show as chart" with the bars icon. */
export const TableToggleBarChart: Story = { render: () => <ToggleDemo chart="BarChart" /> };

/**
 * The inspector's tab is open: the button that opened it has `accent-wash` and `aria-expanded="true"` with `aria-controls` naming the panel; the others have
 * `aria-expanded="false"`. Pick the tab: Show query on the Query tab, Edit on the Edit tab, the bell on the Alerts tab. Nothing else in the header is washed (the table toggle never is).
 * The panel is a real `InspectorPanel`, so the id that `aria-controls` names is in the page.
 */
function InspectorDemo() {
  const [tab, setTab] = useState("query");
  return (
    <Row>
      <Stack>
        <SegmentedControl label="Open tab" value={tab} onChange={setTab} options={[{ value: "query", label: "Query" }, { value: "edit", label: "Edit" }, { value: "alerts", label: "Alerts" }]} />
        <ToggleDemo chart="LineChart" open={tab as "query" | "edit" | "alerts"} />
      </Stack>
      <div style={{ height: 320, display: "flex" }}>
        <InspectorPanel title="Leads per week" meta="Line chart · Last 8 weeks" mode="push" onClose={() => undefined}>
          <p className="pl-t-body" style={{ margin: 0 }}>The {tab} tab.</p>
        </InspectorPanel>
      </div>
    </Row>
  );
}

export const InspectorTabOpen: Story = { render: () => <InspectorDemo /> };

/** `TableChartIcon` on its own, at 16 px and at 96 px: the table state is Lucide `table-2`, the chart states are `chart-column` and `chart-line`. Press to morph; the glyph is the action's icon. */
export const TableChartIconStates: Story = {
  render: () => {
    const Demo = ({ chart }: { chart: "BarChart" | "LineChart" }) => {
      const [glyph, setGlyph] = useState<"table" | "chart">("table");
      return (
        <Stack>
          <button type="button" className="pl-button pl-button--secondary pl-button--m" onClick={() => setGlyph(glyph === "table" ? "chart" : "table")}>
            Morph ({chart})
          </button>
          <Row>
            <TableChartIcon glyph={glyph} chart={chart} />
            <TableChartIcon glyph={glyph} chart={chart} size={96} />
          </Row>
        </Stack>
      );
    };
    return (
      <Row>
        <Demo chart="BarChart" />
        <Demo chart="LineChart" />
      </Row>
    );
  },
};

/**
 * Move and resize (`canMove`, `canResize`). The grip (`GripVerticalIcon`, 16 px, `icon-muted`) sits in the left padding beside the title, which does not move. It shows on
 * header hover (pointer devices), on keyboard focus (with the ring) and while the widget is dragged; otherwise it is invisible but stays in the tab order (Tab into the first one).
 * The corner square is the resize handle (16 x 16 px hit area), shown on hover. Hover and focus are forced here with classes, so they show without a pointer.
 */
export const MoveAndResize: Story = {
  render: () => (
    <>
      <style>{`.force-hover .pl-shell__grip { color: var(--color-icon-muted); } .force-hover .pl-shell__handle--resize { display: block; } .force-focus .pl-shell__grip { color: var(--color-icon-muted); box-shadow: var(--pl-ring); }`}</style>
      <Row>
        {(
          [
            ["At rest", ""],
            ["Header hover", "force-hover"],
            ["Grip focus", "force-focus"],
            ["Dragged", "dragging"],
            ["Last in its row (height only)", "force-hover"],
          ] as const
        ).map(([label, mode]) => (
          <Stack key={label}>
            <p className="pl-t-caption">{label}</p>
            <div className={mode === "dragging" ? undefined : mode} style={{ display: "contents" }}>
              <Frame cols={4} rows={4}>
                <WidgetShell {...base} title={`Leads: ${label}`} body={body} canMove moveLabel={`Move Leads: ${label}`} canResize dragging={mode === "dragging"} resizeCursor={label.startsWith("Last") ? "ns-resize" : "nwse-resize"} />
              </Frame>
            </div>
          </Stack>
        ))}
      </Row>
    </>
  ),
};

/** `WidgetDragChip` (Figma 899:5359): what the pointer carries while a widget is moved, the type icon and the title on one line. It is hidden from assistive technology (the canvas announces the move). */
export const DragChip: Story = {
  render: () => (
    <Stack>
      <WidgetDragChip title="Revenue" component="KpiCard" />
      <WidgetDragChip title="Signups over time" component="LineChart" />
      <WidgetDragChip title="Deals by stage" component="BarChart" />
      <WidgetDragChip title="Latest orders" component="DataTable" />
    </Stack>
  ),
};

/** A long title on the drag chip is cut with “…” at 240 px. */
export const DragChipLongTitle: Story = {
  render: () => <WidgetDragChip title="Monthly recurring revenue by plan and region over the last year" component="LineChart" />,
};

const KYIV = [{ value: "Kyiv", rows: 5 }, { value: "kyiv", rows: 3 }, { value: "KYIV", rows: 2 }, { value: "Kyiv ", rows: 1 }];

/**
 * The marker (i) after a merged value, in a bar chart label, a table cell and next to the title of a card that shows no per-value label (a KPI whose query filters on a merged
 * value). It is a focusable button named “Merged from 4 spellings”; hover, focus or a press opens the popover in the top layer, so the widget's `overflow` does not clip it.
 */
export const MergedValues: Story = {
  render: () => (
    <Row>
      <Frame cols={4} rows={3}>
        <WidgetShell
          title="Orders by city"
          period="Nov 2026"
          columns={4}
          body={<BarChart rows={[{ category: "Kyiv", value: "$58,420", amount: 1, merged: { spellings: KYIV } }, { category: "Lviv", value: "$26,910", amount: 0.46 }, { category: "Odesa", value: "$19,870", amount: 0.34 }]} />}
        />
      </Frame>
      <Frame cols={4} rows={3}>
        <WidgetShell
          title="Orders from Kyiv"
          period="Nov 2026"
          columns={4}
          marker={<MergedMarker spellings={KYIV} />}
          body={<KpiCard value="1,284" current={61} previous={52} polarity="higher_is_better" comparison="vs Sep" />}
        />
      </Frame>
      <Frame cols={6} rows={3}>
        <WidgetShell
          title="Customers"
          period="Nov 2026"
          columns={6}
          body={
            <DataTable
              columns={[{ field: "city", label: "City", type: "text", priority: 1 }, { field: "customers", label: "Customers", type: "number", priority: 1 }]}
              rows={[{ city: { text: "Kyiv", merged: { spellings: KYIV } }, customers: "412" }, { city: "Lviv", customers: "208" }, { city: "Odesa", customers: "177" }]}
              summary="3 rows"
            />
          }
        />
      </Frame>
    </Row>
  ),
};

const SEVEN = Array.from({ length: 7 }, (_, i) => ({ value: i === 6 ? "Kyiv " : i === 5 ? "KYIV" : `kyiv${i}`, rows: 10 - i }));

/** The popover open: the title, up to five spellings (the largest first, each in the monospace style with its rows at the right, an invisible difference in quotes), “and 2 more” for seven, and who decided; past five the last line links to the Value rules list. */
export const MergedPopoverOpen: Story = {
  render: () => (
    <Row>
      <div style={{ minHeight: 200, minWidth: 260 }}><MergedMarker spellings={KYIV} byline="Merged by you" defaultOpen /></div>
      <div style={{ minHeight: 260, minWidth: 260 }}><MergedMarker spellings={SEVEN} byline="Merged by Ana" listHref="#value-rules" defaultOpen /></div>
    </Row>
  ),
};

/** The popover of a marker at the bottom of a widget whose body hides its overflow: it is fully visible over the next widget, and opens above the marker when there is no room below. */
export const MergedPopoverNotClipped: Story = {
  render: () => (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--layout-gutter)", width: "calc(var(--layout-row-unit) * 4)" }}>
      <Frame cols={4} rows={2}>
        <WidgetShell title="Orders from Kyiv" period="Nov 2026" columns={4} marker={<MergedMarker spellings={KYIV} />} body={<KpiCard variant="compact" value="1,284" />} />
      </Frame>
      <Frame cols={4} rows={2}>
        <WidgetShell title="Orders from Lviv" period="Nov 2026" columns={4} body={<KpiCard variant="compact" value="208" />} />
      </Frame>
    </div>
  ),
};
