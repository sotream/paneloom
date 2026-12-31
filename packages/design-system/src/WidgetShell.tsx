import { TableChartIcon } from "./TableChartIcon.js";
import { GripVerticalIcon, PencilIcon } from "./icons.js";
import { useId, useLayoutEffect, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode, type Ref } from "react";
import { CircleAlertIcon, CircleDashedIcon, RotateCwIcon, SparklesIcon } from "./icons.js";
import { usePresence } from "./presence.js";
import { Button } from "./Button.js";
import { IconButton } from "./IconButton.js";
import { ShowQuery } from "./ShowQuery.js";
import { AlertBell, type AlertBellProps } from "./AlertBell.js";
import { Tooltip } from "./Tooltip.js";

/** The seven states of the shell; the same list as `widgetStates` in @paneloom/catalog (a test keeps them equal). */
export type ShellState = "ready" | "loading" | "assembling" | "error" | "slow" | "empty" | "low_confidence";

export type WidgetShellProps = {
  /** From the query lifecycle; the shell takes it as given. The model only ever sets low_confidence. */
  state?: ShellState;
  /** Combines with any state. */
  selected?: boolean;
  /** A chat summary row about this widget has the pointer or keyboard focus: a 2 px border-strong border. `selected` wins over it; it wins over hover. No ARIA. */
  peek?: boolean;
  title: string;
  /** Next to the title: the `MergedMarker` of a widget that shows no per-value label (a KPI whose query filters on a merged value). */
  marker?: ReactNode;
  /** The heading level of the title, 2 to 4. Default 2. */
  titleLevel?: 2 | 3 | 4;
  period?: string;
  /** After the period, "Not filtered by Stage": the text and the reasons (one line each) shown in a tooltip on hover and keyboard focus. The widget is not dimmed. */
  filterNote?: { text: string; reasons: readonly string[] };
  /** Exactly one catalog component. Shown in ready and low_confidence. */
  body?: ReactNode;
  /** The widget width in grid columns; Show query is always icon-only in the header (a tooltip names it), so it never cuts the title. */
  columns?: number;
  hasQuery?: boolean;
  /** With hasQuery: show Show query disabled, for example before a result exists. */
  queryDisabled?: boolean;
  /** Sets aria-expanded on Show query; absent means no attribute. */
  queryOpen?: boolean;
  /** Accessible name of Show query, for example "Show query for Leads". Default "Show query". */
  showQueryLabel?: string;
  /** Accessible name of Edit. Default "Edit". */
  editLabel?: string;
  canEdit?: boolean;
  /** aria-expanded on Edit (it opens the inspector's Edit tab: a disclosure, never aria-pressed). Default: the same as `selected`. */
  editExpanded?: boolean;
  /** The id of the inspector panel: `aria-controls` on Show query, Edit and the bell (`INSPECTOR_PANEL_ID`). */
  inspectorId?: string;
  /**
   * A chart's table toggle: an icon button first in the header (it changes the view in place; a divider follows it). It shows the action, not the state: while the chart is
   * shown (`table` false) the table icon and "Show as table", while the table is shown the chart icon of the widget (`chart`) and "Show as chart". The two icons morph on press.
   * A plain button: no aria-pressed, no wash.
   */
  tableToggle?: { table: boolean; chart: "BarChart" | "LineChart"; onClick: () => void };
  /** The widget has at least one alert (editor and admin only): the AlertBell in the right group, before Show query. */
  showAlert?: boolean;
  /** With `showAlert`: the bell's state, label ("Alerts: 1 triggered"), `pressed` and click. */
  alertBell?: AlertBellProps;
  onShowQuery?: () => void;
  onEdit?: () => void;
  onRetry?: () => void;
  onCancel?: () => void;
  onWiden?: () => void;
  /** error: replaces the title "Query failed" (a column that is missing or changed says so in the title). */
  errorTitle?: string;
  /** error: a short code, printed as given. */
  errorCode?: string;
  /** error: one sentence, printed as given. */
  errorMessage?: string;
  /** error: replaces Retry with this one ghost button (size s, `sparkles` icon); `null` leaves the footer out (text only). */
  errorAction?: { label: string; onClick: () => void } | null;
  /** empty: the title, which names the condition that made it empty. Default "No rows for this period". */
  emptyTitle?: string;
  /** empty: why nothing is shown, one sentence (for example what range the data covers). */
  emptyDetail?: string;
  /** empty: centre the title and the detail in the body (for a message that is not a list of conditions). */
  emptyCentred?: boolean;
  /** empty: the one action. Without it the footer keeps "Widen to last 90 days" (`onWiden`); `null` leaves the footer out (a period that is not the widget's to change). */
  emptyAction?: { label: string; onClick: () => void } | null;
  /** loading and slow: elapsed time as text, for example "14.2 s". */
  elapsed?: string;
  /** assembling: what is done, what is being chosen now, the step count. */
  progress?: { status: string; current?: string; step?: string };
  /** low_confidence: the assumption the model made. */
  hint?: string;
  /** How the content appears when it is ready: `rise` the first time (fade and a 4 px rise), `fade` when new data arrives after a filter or a refine. Absent: no animation. */
  appear?: "rise" | "fade";
  /** With `appear: "rise"`: the step (0 to 4) of the stagger among widgets that became ready together; the delay is the step times `--motion-stagger`. */
  staggerIndex?: number;
  /** A wash over the body for a widget changed through the chat: `in` fades it in and holds it, `out` fades it out. The caller times the hold and answers `onHighlightEnd`. Separate from `selected`. */
  highlight?: "in" | "out";
  onHighlightEnd?: (phase: "in" | "out") => void;
  /**
   * The widget can be moved: a grip button (`GripVerticalIcon`) in the left padding of the header, first in the tab order, visible on header hover (pointer devices), on keyboard
   * focus and while `dragging`. The header outside its buttons is the drag handle: a pointer down there or on the grip calls `onMoveStart`; the grip's click does nothing.
   */
  canMove?: boolean;
  /** The grip's accessible name, "Move <title>" from the canvas. Default "Move <title>". */
  moveLabel?: string;
  onMoveStart?: (e: PointerEvent<HTMLElement>) => void;
  /** Keys on the grip (the canvas moves the widget with the arrows). */
  onMoveKeyDown?: (e: KeyboardEvent<HTMLButtonElement>) => void;
  /** The grip button, so the canvas can keep the focus on it after a move. */
  moveRef?: Ref<HTMLButtonElement>;
  /** The widget is being moved: the grip stays visible. */
  dragging?: boolean;
  /** The corner square is the resize handle: shown on hover (fine pointers) and when selected, a 16 x 16 px hit area, not focusable. A pointer down calls `onResizeStart`. */
  canResize?: boolean;
  onResizeStart?: (e: PointerEvent<HTMLElement>) => void;
  /** The cursor of the resize handle: `ns-resize` where the corner changes only the height. Default `nwse-resize`. */
  resizeCursor?: "nwse-resize" | "ns-resize";
};

/** A pointer down on one of these inside the header is the control's own, not a drag (the grip is the exception: it may start one). */
const NOT_A_HANDLE = "button:not(.pl-shell__grip), a, input, select, textarea, [tabindex]";

const cx = (...parts: (string | false | undefined)[]) => parts.filter(Boolean).join(" ");

export function Skeleton({ shape = "bar" }: { shape?: "bar" | "block" }) {
  return <div className={`pl-skeleton pl-skeleton--${shape}`} aria-hidden="true" />;
}

export function ProgressBar() {
  return (
    <div className="pl-progress" aria-hidden="true">
      <div className="pl-progress__indicator" />
    </div>
  );
}

export function Hint({ children }: { children: ReactNode }) {
  return (
    <div className="pl-hint">
      <CircleDashedIcon />
      <p className="pl-hint__text pl-t-label">{children}</p>
    </div>
  );
}

export function WidgetShell(p: WidgetShellProps) {
  const Title = `h${p.titleLevel ?? 2}` as "h2" | "h3" | "h4";
  const state = p.state ?? "ready";
  const selected = p.selected ?? false;
  const assembling = state === "assembling";
  const hasQuery = p.hasQuery ?? true;
  const bell = p.showAlert ? p.alertBell : undefined;
  const centred = state === "loading" || state === "slow";
  const noteId = useId();
  const hasFooter = state !== "ready" && state !== "loading" && !(state === "error" && p.errorAction === null);
  // the skeleton of an assembling widget cross-fades to its content: it stays, out of the flow, while it fades
  const skeleton = usePresence<HTMLDivElement>(assembling);
  const slotClass = cx("pl-shell__slot", p.appear && "pl-appear", p.appear === "fade" && "pl-appear--fade");
  const slotStyle = p.appear === "rise" && p.staggerIndex ? ({ "--stagger-index": Math.min(4, p.staggerIndex) } as CSSProperties) : undefined;

  return (
    <section
      className={cx("pl-shell", state === "low_confidence" && "pl-shell--low-confidence", p.peek && "pl-shell--peek", selected && "pl-shell--selected", p.dragging && "pl-shell--dragging")}
      role="group"
      aria-label={p.title}
      aria-busy={state === "loading" || assembling || state === "slow" ? true : undefined}
      data-state={state}
      data-selected={selected}
      data-editable={p.canEdit ? "true" : undefined}
    >
      {centred && <ProgressBar />}

      <div
        className={cx("pl-shell__header", p.canMove && "pl-shell__header--movable")}
        onPointerDown={
          p.canMove
            ? (e) => {
                const hit = (e.target as Element).closest(NOT_A_HANDLE);
                if (hit && e.currentTarget.contains(hit)) return;
                p.onMoveStart?.(e);
              }
            : undefined
        }
      >
        {p.canMove && (
          <button type="button" className="pl-shell__grip" aria-label={p.moveLabel ?? `Move ${p.title}`} ref={p.moveRef} onKeyDown={p.onMoveKeyDown}>
            <GripVerticalIcon />
          </button>
        )}
        <div className={cx("pl-shell__heading", p.filterNote && !assembling && "pl-shell__heading--note")}>
          {p.marker ? (
            <div className="pl-shell__title-row">
              <Title className="pl-shell__title pl-t-title">{p.title}</Title>
              {p.marker}
            </div>
          ) : (
            <Title className="pl-shell__title pl-t-title">{p.title}</Title>
          )}
          {assembling ? (
            <div className="pl-shell__period-slot">
              <Skeleton shape="bar" />
            </div>
          ) : (
            <div className={p.filterNote ? "pl-shell__meta" : undefined} style={p.filterNote ? undefined : { display: "contents" }}>
              {p.period !== undefined && <p className="pl-shell__period pl-t-axis">{p.period}</p>}
              {p.filterNote && (
                <>
                  <Tooltip text={p.filterNote.reasons.join("\n")}>
                    <span className="pl-shell__note pl-t-axis" tabIndex={0} aria-describedby={noteId} data-testid="filter-note">
                      {p.period !== undefined ? "· " : ""}
                      {p.filterNote.text}
                    </span>
                  </Tooltip>
                  <span id={noteId} className="pl-shell__sr">{p.filterNote.reasons.join(". ")}</span>
                </>
              )}
            </div>
          )}
        </div>
        {!assembling && (
          <div className="pl-shell__actions">
            {/* The icons that change the view in place come first (Show as table), then a divider, then the icons that open the inspector. */}
            {p.tableToggle && <IconButton icon={<TableChartIcon glyph={p.tableToggle.table ? "chart" : "table"} chart={p.tableToggle.chart} />} aria-label={p.tableToggle.table ? "Show as chart" : "Show as table"} quietAfterPress onClick={p.tableToggle.onClick} />}
            {p.tableToggle && (bell || hasQuery || p.canEdit) && <span role="separator" aria-orientation="vertical" className="pl-shell__divider" />}
            {bell && <AlertBell {...bell} controls={p.inspectorId} />}
            {hasQuery && <ShowQuery label={false} size="s" onClick={p.onShowQuery} ariaLabel={p.showQueryLabel} expanded={p.queryOpen} controls={p.inspectorId} disabled={p.queryDisabled} />}
            {p.canEdit && <IconButton icon={<PencilIcon />} aria-label={p.editLabel ?? "Edit"} aria-expanded={p.editExpanded ?? selected} aria-controls={p.inspectorId} onClick={p.onEdit} />}
          </div>
        )}
      </div>

      <div className={cx("pl-shell__body", (centred || state === "error" || (state === "empty" && p.emptyCentred)) && "pl-shell__body--centred", hasFooter && "pl-shell__body--with-footer", state === "error" && "pl-shell__body--error")}>
        {(state === "ready" || state === "low_confidence") && <div className={slotClass} style={slotStyle}>{p.body}</div>}
        {!assembling && skeleton.mounted && <div className="pl-skeleton pl-skeleton--block pl-leave" aria-hidden="true" ref={skeleton.ref} data-state={skeleton.state} onAnimationEnd={skeleton.onAnimationEnd} />}
        {assembling && <Skeleton shape="block" />}
        {state === "loading" && <CentredMessage message="Running query" meta={p.elapsed} />}
        {state === "slow" && <CentredMessage message="Still running" meta={p.elapsed} />}
        {state === "error" && (
          <div className="pl-state pl-state--error" role="alert">
            <div className="pl-state__title-row">
              <CircleAlertIcon className="pl-icon pl-state__icon" />
              <p className="pl-state__title pl-t-body-strong">{p.errorTitle ?? "Query failed"}</p>
            </div>
            {p.errorCode !== undefined && <p className="pl-state__code pl-t-code">{p.errorCode}</p>}
            {p.errorMessage !== undefined && <Reason text={p.errorMessage} />}
          </div>
        )}
        {state === "empty" && (
          <div className={p.emptyCentred ? "pl-state pl-state--centred pl-state--wrap" : "pl-state pl-state--start"}>
            <p className="pl-state__title pl-t-body-strong">{p.emptyTitle ?? "No rows for this period"}</p>
            {p.emptyDetail !== undefined && <p className="pl-state__detail pl-t-label">{p.emptyDetail}</p>}
          </div>
        )}
        {p.highlight && <div className="pl-shell__wash" data-phase={p.highlight} aria-hidden="true" onAnimationEnd={(e) => e.target === e.currentTarget && p.highlight && p.onHighlightEnd?.(p.highlight)} />}
      </div>

      {assembling && (
        <div className="pl-shell__footer pl-shell__footer--progress pl-t-label">
          <span className="pl-shell__progress-text">
            {p.progress?.status}
            {p.progress?.current !== undefined && (
              <>
                {" · "}
                <span className="pl-shell__progress-now">{p.progress.current}</span>
              </>
            )}
          </span>
          {p.progress?.step !== undefined && <span className="pl-t-data">{p.progress.step}</span>}
        </div>
      )}
      {state === "error" && p.errorAction !== null && (
        <div className="pl-shell__footer pl-shell__footer--error">
          {p.errorAction ? (
            <Button variant="ghost" size="s" icon={<SparklesIcon />} onClick={p.errorAction.onClick}>
              {p.errorAction.label}
            </Button>
          ) : (
            <Button variant="ghost" size="s" icon={<RotateCwIcon />} onClick={p.onRetry}>
              Retry
            </Button>
          )}
        </div>
      )}
      {state === "slow" && (
        <div className="pl-shell__footer">
          <Button variant="secondary" size="m" onClick={p.onCancel}>
            Cancel query
          </Button>
        </div>
      )}
      {state === "empty" && p.emptyAction !== null && (
        <div className="pl-shell__footer">
          <Button variant="secondary" size="m" onClick={p.emptyAction?.onClick ?? p.onWiden}>
            {p.emptyAction?.label ?? "Widen to last 90 days"}
          </Button>
        </div>
      )}
      {state === "low_confidence" && p.hint !== undefined && (
        <div className="pl-shell__footer pl-shell__footer--hint">
          <Hint>{p.hint}</Hint>
        </div>
      )}

      {p.canResize ? (
        <div className="pl-shell__handle pl-shell__handle--resize" aria-hidden="true" style={{ cursor: p.resizeCursor ?? "nwse-resize" }} onPointerDown={p.onResizeStart} />
      ) : (
        selected && <div className="pl-shell__handle" aria-hidden="true" />
      )}
    </section>
  );
}

/** The reason of an error: at most two lines, then "…"; when cut it is focusable and a tooltip holds the whole text. */
function Reason({ text }: { text: string }) {
  const [el, setEl] = useState<HTMLParagraphElement | null>(null);
  const [cut, setCut] = useState(false);
  useLayoutEffect(() => {
    if (!el) return;
    // the clamped box hides its other lines from scrollHeight: the height without the clamp is the one to compare
    const measure = () => {
      const clamped = el.clientHeight;
      el.classList.add("pl-state__reason--full");
      const full = el.scrollHeight;
      el.classList.remove("pl-state__reason--full");
      setCut(full > clamped + 1);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [el, text]);
  return (
    <Tooltip text={cut ? text : ""} anchor>
      <p ref={setEl} className="pl-state__detail pl-state__reason pl-t-label" {...(cut && { tabIndex: 0 })}>
        {text}
      </p>
    </Tooltip>
  );
}

function CentredMessage({ message, meta }: { message: string; meta?: string | undefined }) {
  return (
    <div className="pl-state pl-state--centred pl-t-label" role="status">
      <p className="pl-state__message">{message}</p>
      {meta !== undefined && <p className="pl-state__meta pl-t-data">{meta}</p>}
    </div>
  );
}
