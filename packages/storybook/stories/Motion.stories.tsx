import { useEffect, useState, type ReactNode } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { LightbulbIcon, ArrowUpIcon, BarChart, IdeaCard, SourceChoiceCard, BellIcon, BellRingIcon, Button, ChatPanel, ChevronDownIcon, CopyButton, IconButton, PinIcon, PlusIcon, SendIcon, ShowQuery, RotateCcwIcon, DownloadIcon, UndoIcon, KpiCard, LineChart, Menu, MenuDivider, MenuItem, MoonIcon, PencilIcon, SparklesIcon, SunIcon, TrashIcon, WidgetShell, barRatios, ChartColumnIcon, ChartLineIcon, CheckIcon, ChevronLeftIcon, ChevronRightIcon, CloseIcon, DatabaseIcon, FileTextIcon, LayoutGridIcon, LinkIcon, MailIcon, PasswordField, PauseIcon, PinFilledIcon, PlayIcon, PlugZapIcon, SortAscIcon, SortDescIcon, Table2Icon, UploadIcon, WebhookIcon } from "@paneloom/design-system";
import { Frame, Row, Sized, Stack } from "./frame.js";
import { motionLeaves, TokenLine, valueText } from "./tokens.js";

const meta = { title: "Foundations/Motion", id: "motion", parameters: { design: { figma: "WidgetShell" } } } satisfies Meta;
export default meta;
type Story = StoryObj;

/** The motion tokens of the export (durations, easings, stagger) with their names and values; the stories below use them. */
export const Tokens: Story = {
  render: () => (
    <div style={{ maxWidth: 960 }}>
      {motionLeaves.map((leaf) => (
        <TokenLine key={leaf.path} name={leaf.name} value={valueText(leaf.value)} description={leaf.description} />
      ))}
    </div>
  ),
};

/**
 * Every story is at rest when it opens and plays on the button, so a screenshot or an accessibility check never catches it half way.
 * Under `prefers-reduced-motion: reduce` (the system setting, or rendering emulation in the browser's tools) nothing moves in any of them:
 * the same change is an opacity fade over the fast duration.
 */
function Replay({ label = "Play", children }: { label?: string; children: (n: number) => ReactNode }) {
  const [n, setN] = useState(0);
  return (
    <Stack>
      <div>
        <Button variant="secondary" onClick={() => setN(n + 1)}>{label}</Button>
      </div>
      <div key={n}>{children(n)}</div>
    </Stack>
  );
}

const kpi = <KpiCard value="1,284" current={61} previous={52} polarity="higher_is_better" comparison="vs Sep" series={[40, 44, 43, 50, 52, 49, 58, 61]} />;
const countries: [string, string, number][] = [["United States", "$58,420", 58420], ["United Kingdom", "$26,910", 26910], ["Germany", "$19,870", 19870], ["Canada", "$13,440", 13440], ["Netherlands", "$12,650", 12650]];
const rows = (order: typeof countries) => {
  const ratios = barRatios(order.map((c) => c[2]));
  return order.map((c, i) => ({ category: c[0], value: c[1], amount: ratios[i] ?? 0 }));
};

/** Widgets that become ready together fade in and rise 4 px, 60 ms apart in layout order, at most five positions: 0, 1, 2, 3, 4, 4 (the delay is at most 240 ms). The content is shown as soon as it is ready; only the start of the animation is offset. */
export const WidgetAppearAndStagger: Story = {
  render: () => (
    <Replay>
      {(n) => (
        <Row>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Frame key={i} cols={3} rows={2}>
              <WidgetShell title={`Widget ${i + 1}`} period="Last 8 months" columns={3} body={kpi} {...(n > 0 && { appear: "rise" as const, staggerIndex: i })} />
            </Frame>
          ))}
        </Row>
      )}
    </Replay>
  ),
};

/** The skeleton of an assembling widget cross-fades to the content over base; the content is already there. */
export const SkeletonToContent: Story = {
  render: () => {
    function Demo() {
      const [ready, setReady] = useState(false);
      return (
        <Stack>
          <div>
            <Button variant="secondary" onClick={() => setReady(!ready)}>{ready ? "Back to the skeleton" : "Content is ready"}</Button>
          </div>
          <Frame cols={4} rows={3}>
            <WidgetShell title="Leads" period="Last 8 months" columns={4} state={ready ? "ready" : "assembling"} progress={{ status: "2 of 3 done", current: "choosing chart", step: "2/3" }} body={kpi} {...(ready && { appear: "rise" as const })} />
          </Frame>
        </Stack>
      );
    }
    return <Demo />;
  },
};

const weeks = ["12 Jan", "19 Jan", "26 Jan", "2 Feb", "9 Feb", "16 Feb", "23 Feb", "2 Mar", "9 Mar", "16 Mar", "23 Mar"];
const leads = [22, 19, 25, 6, 4, 21, 27, 24, 30, 28, 9];

/** The first appearance of a chart, when a dashboard is assembled or opened: the line, with its dashed last week, is drawn left to right and the bars grow from the axis, over the chart duration. A table and a KPI only fade in. */
export const ChartFirstDraw: Story = {
  render: () => (
    <Replay>
      {(n) => (
        <Row>
          <Frame cols={6} rows={4}>
            <WidgetShell
              title="New leads per week"
              period="Jan to Mar 2026"
              columns={6}
              body={
                <Sized>
                  {(size) => (
                    <LineChart {...size} draw={n > 0} series={[{ name: "New leads", values: leads, texts: leads.map(String) }]} xLabels={weeks} titles={weeks.map((w) => `Week of ${w}`)} formatY={String} partial={{ first: false, last: true, lastNote: "Partial week" }} ariaLabel="New leads per week" />
                  )}
                </Sized>
              }
            />
          </Frame>
          <Frame cols={6} rows={4}>
            <WidgetShell title="MRR by country" period="Nov 2026" columns={6} body={<BarChart rows={rows(countries)} draw={n > 0} />} />
          </Frame>
        </Row>
      )}
    </Replay>
  ),
};

/** A sort that needs no new query: each bar moves to its new place over slow, no bar changes length. Under reduced motion the rows fade out, are placed, and fade in. */
export const BarSort: Story = {
  render: () => {
    function Demo() {
      const [byName, setByName] = useState(false);
      const order = byName ? [...countries].sort((a, b) => a[0].localeCompare(b[0])) : countries;
      return (
        <Stack>
          <div>
            <Button variant="secondary" onClick={() => setByName(!byName)}>{byName ? "Sort by value" : "Sort by name"}</Button>
          </div>
          <Frame cols={6} rows={4}>
            <WidgetShell title="MRR by country" period="Nov 2026" columns={6} body={<BarChart rows={rows(order)} />} />
          </Frame>
        </Stack>
      );
    }
    return <Demo />;
  },
};

/** After a filter or a refine: the loading state as before, then the new data fades in over base, with no redraw and no growth. */
export const NewDataFades: Story = {
  render: () => {
    function Demo() {
      const [state, setState] = useState<"ready" | "loading">("ready");
      const [runs, setRuns] = useState(0);
      useEffect(() => {
        if (state !== "loading") return;
        const t = setTimeout(() => setState("ready"), 900);
        return () => clearTimeout(t);
      }, [state]);
      return (
        <Stack>
          <div>
            <Button variant="secondary" disabled={state === "loading"} onClick={() => { setRuns(runs + 1); setState("loading"); }}>Run again (a new query)</Button>
          </div>
          <Frame cols={6} rows={4}>
            <WidgetShell title="MRR by country" period="Nov 2026" columns={6} state={state} elapsed="0.4 s" body={<BarChart rows={rows(countries.map((c) => [c[0], c[1], c[2] + runs * 3000] as (typeof countries)[number]))} />} {...(runs > 0 && { appear: "fade" as const })} />
          </Frame>
        </Stack>
      );
    }
    return <Demo />;
  },
};

/** A widget changed through the chat: a wash of `accent-wash` over the body, in over base, held 1200 ms, out over slow. The widget does not move, and the wash is separate from the selected state (here both are on). */
export const HighlightOfAChangedWidget: Story = {
  render: () => {
    function Demo() {
      const [phase, setPhase] = useState<"in" | "out">();
      const [timer, setTimer] = useState<ReturnType<typeof setTimeout>>();
      useEffect(() => () => clearTimeout(timer), [timer]);
      return (
        <Stack>
          <div>
            <Button variant="secondary" onClick={() => setPhase("in")}>Change the widget</Button>
          </div>
          <Frame cols={4} rows={3}>
            <WidgetShell
              title="Leads"
              period="Last 8 months"
              columns={4}
              selected
              body={kpi}
              {...(phase && {
                highlight: phase,
                // the hold is a timer in the canvas code (HIGHLIGHT_HOLD_MS); the same value here
                onHighlightEnd: (ended: "in" | "out") => (ended === "in" ? setTimer(setTimeout(() => setPhase("out"), 1200)) : setPhase(undefined)),
              })}
            />
          </Frame>
        </Stack>
      );
    }
    return <Demo />;
  },
};

/** A theme toggle as the top bar has it: the incoming icon turns in, but only after the first click, so the story opens at rest. */
function ThemeToggleDemo() {
  const [dark, setDark] = useState(false);
  const [turn, setTurn] = useState(false);
  return (
    <IconButton
      icon={dark ? <SunIcon turn={turn} /> : <MoonIcon turn={turn} />}
      aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
      quietAfterPress
      onClick={() => { setTurn(true); setDark(!dark); }}
    />
  );
}

function Labelled({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div style={{ display: "grid", justifyItems: "start", gap: "var(--space-2)", minWidth: 160 }}>
      {children}
      <span className="pl-t-label" style={{ color: "var(--color-text-subtle)" }}>{label}</span>
    </div>
  );
}

/**
 * One gesture per icon, played once when the control is hovered or takes keyboard focus (Tab), never on load and never in a loop: the lid of the bin lifts, the pencil
 * writes, the small stars of Sparkles twinkle. Third set (issue 543): every icon inside a control reacts. A toggle has a hover gesture for the icon it shows now and the change
 * animation on press; the hover never previews the press, and the icon a press has just brought in stays quiet until the pointer leaves and returns (or focus comes back):
 * the theme toggle (sun: the rays turn slightly; moon: it rocks; the press keeps its turn) and the password eye (it blinks; the press draws and erases the slash).
 * No gesture on a device without hover; none under reduced motion (the theme icon only fades, the slash changes at once).
 */
export const IconGestures: Story = {
  render: () => (
    <Stack>
      <Row>
        <Labelled label="Edit (IconButton)"><IconButton icon={<PencilIcon />} aria-label="Edit" /></Labelled>
        <Labelled label="Delete (IconButton)"><IconButton icon={<TrashIcon />} aria-label="Delete" /></Labelled>
        <Labelled label="Open Ask AI (strip)"><IconButton icon={<SparklesIcon />} aria-label="Open Ask AI" /></Labelled>
        <Labelled label="Theme: click"><ThemeToggleDemo /></Labelled>
      </Row>
      <Row>
        <Labelled label="Ask AI (Button)"><Button variant="primary" icon={<SparklesIcon />}>Ask AI</Button></Labelled>
        <Labelled label="Disabled: no gesture"><IconButton icon={<TrashIcon />} aria-label="Delete (disabled)" disabled /></Labelled>
        <Labelled label="Menu: hover or arrow to Delete">
          <Menu label="Dashboard actions">
            <MenuItem icon={<PencilIcon />} onSelect={() => {}}>Rename</MenuItem>
            <MenuDivider />
            <MenuItem icon={<TrashIcon />} tone="danger" onSelect={() => {}}>Delete dashboard</MenuItem>
          </Menu>
        </Labelled>
      </Row>
      <Row>
        <Labelled label="Alerts: ok"><IconButton icon={<BellIcon />} aria-label="Alerts" /></Labelled>
        <Labelled label="Alerts: triggered (bell-ring)"><IconButton icon={<BellRingIcon />} aria-label="Alerts: 1 triggered" /></Labelled>
        <Labelled label="Pin"><IconButton icon={<PinIcon />} aria-label="Pin" /></Labelled>
        <Labelled label="Undo"><IconButton icon={<UndoIcon />} aria-label="Undo" /></Labelled>
        <Labelled label="Reset (rotate-ccw)"><IconButton icon={<RotateCcwIcon />} aria-label="Reset" /></Labelled>
        <Labelled label="Download (the Query tab's export): the arrow drops"><Button variant="secondary" size="s" icon={<DownloadIcon />}>Export CSV</Button></Labelled>
        <Labelled label="Add (Button)"><Button variant="secondary" icon={<PlusIcon />}>Add widget</Button></Labelled>
        <Labelled label="Opens a menu: chevron only"><Button variant="secondary" icon={<PlusIcon />} trailingIcon={<ChevronDownIcon />}>Add source</Button></Labelled>
        <Labelled label="Send"><IconButton icon={<SendIcon />} aria-label="Send" /></Labelled>
      </Row>
      <Row>
        <Labelled label="Copy"><CopyButton label="Copy SQL" getText={() => "select 1"} /></Labelled>
        <Labelled label="Show query (code)"><ShowQuery onClick={() => {}} /></Labelled>
        <Labelled label="Ask AI: collapse and open"><ChatToggleDemo /></Labelled>
      </Row>
      <Row>
        <Labelled label="Test connection (plug-zap)"><Button variant="ghost" icon={<PlugZapIcon />}>Test connection</Button></Labelled>
        <Labelled label="Run now (play)"><Button variant="ghost" icon={<PlayIcon />}>Run now</Button></Labelled>
        <Labelled label="Pause"><IconButton icon={<PauseIcon />} aria-label="Pause" /></Labelled>
        <Labelled label="Upload"><Button variant="secondary" icon={<UploadIcon />}>Upload CSV</Button></Labelled>
        <Labelled label="Copy link (link)"><IconButton icon={<LinkIcon />} aria-label="Copy link" /></Labelled>
        <Labelled label="Close (x)"><IconButton icon={<CloseIcon />} aria-label="Close" /></Labelled>
        <Labelled label="Calendar: previous"><IconButton icon={<ChevronLeftIcon />} aria-label="Previous month" /></Labelled>
        <Labelled label="Calendar: next"><IconButton icon={<ChevronRightIcon />} aria-label="Next month" /></Labelled>
        <Labelled label="Send (arrow-up)"><IconButton icon={<ArrowUpIcon />} aria-label="Send message" /></Labelled>
        <Labelled label="Sort ascending"><IconButton icon={<SortAscIcon />} aria-label="Sort ascending" /></Labelled>
        <Labelled label="Sort descending"><IconButton icon={<SortDescIcon />} aria-label="Sort descending" /></Labelled>
      </Row>
      <Row>
        <Labelled label="Show as table (table-2): the grid redraws"><IconButton icon={<Table2Icon />} aria-label="Show as table" /></Labelled>
        <Labelled label="Chart icon (chart-column): bars grow"><IconButton icon={<ChartColumnIcon />} aria-label="Show as chart" /></Labelled>
        <Labelled label="Chart icon (chart-line): the line draws"><IconButton icon={<ChartLineIcon />} aria-label="Show as chart" /></Labelled>
        <Labelled label="Ideas (lightbulb): the glass redraws from the base up"><IconButton icon={<LightbulbIcon />} aria-label="Ideas" /></Labelled>
        <Labelled label="More ideas (lightbulb on a Button)"><Button variant="ghost" size="s" icon={<LightbulbIcon />}>More ideas</Button></Labelled>
        <Labelled label="Menu items: database, file-text, mail, webhook">
          <Menu label="Add source">
            <MenuItem leadingIcon={<FileTextIcon />} onSelect={() => {}}>CSV file</MenuItem>
            <MenuItem leadingIcon={<DatabaseIcon />} onSelect={() => {}}>PostgreSQL</MenuItem>
            <MenuItem icon={<MailIcon />} onSelect={() => {}}>Email report…</MenuItem>
            <MenuItem icon={<WebhookIcon />} onSelect={() => {}}>Webhook</MenuItem>
          </Menu>
        </Labelled>
        <Labelled label="Layout grid (cells pulse)"><Button variant="secondary" icon={<LayoutGridIcon />}>Dashboards</Button></Labelled>
        <Labelled label="Unpin (pin-filled): pulls up"><IconButton icon={<PinFilledIcon />} aria-label="Unpin" /></Labelled>
        <Labelled label="Copied (check): the tick redraws"><IconButton icon={<CheckIcon gesture />} aria-label="Copied" /></Labelled>
      </Row>
      <Row>
        <Labelled label="Password eye: hover blinks, click draws the slash"><div style={{ width: 240 }}><PasswordField aria-label="Token" autoComplete="off" defaultValue="secret" /></div></Labelled>
        <Labelled label="Theme: hover, then click, then leave and hover again"><ThemeToggleDemo /></Labelled>
      </Row>
      <Row>
        <Labelled label="KPI card (hash): glyph draws on hover"><div style={{ width: 280 }}><IdeaCard text="Total revenue" type="KpiCard" onSelect={() => {}} /></div></Labelled>
        <Labelled label="Bar chart card (chart-bar): glyph draws on hover"><div style={{ width: 280 }}><IdeaCard text="Top 10 customers by revenue" type="BarChart" onSelect={() => {}} /></div></Labelled>
        <Labelled label="Source card (database): icon draws on hover"><div style={{ width: 280 }}><SourceChoiceCard icon={<DatabaseIcon />} title="PostgreSQL" description="Connect a database" onSelect={() => {}} /></div></Labelled>
      </Row>
    </Stack>
  ),
};

/** The close button and the strip's Sparkles: click to collapse, click the stars to open. The icon that appears grows in; on load both are at rest. */
function ChatToggleDemo() {
  const [collapsed, setCollapsed] = useState(false);
  return (
    <div style={{ display: "flex", height: 160, border: "1px solid var(--color-border-subtle)" }}>
      <ChatPanel collapsed={collapsed} onCollapsedChange={setCollapsed} footer={null}>
        <div />
      </ChatPanel>
    </div>
  );
}
