import { useId } from "react";
import { Lightbulb, Funnel, Merge, GripVertical, ArrowDown, Ban, Download, ArrowDownWideNarrow, ArrowRight, CircleDashed, Code, Ellipsis, RotateCw, ChartBar, ChartColumn, ChartLine, Hash, Info, Table2, ArrowUp, ArrowUpNarrowWide, Bell, BellRing, Check, ChevronDown, ChevronLeft, ChevronRight, CircleAlert, Copy, Database, FileText, KeyRound, LayoutGrid, Link, LoaderCircle, Lock, Mail, Minus, Moon, PanelLeftClose, Pause, Pencil, Pin, Play, PlugZap, Plus, RotateCcw, Search, Send, Sparkles, Square, Sun, Trash2, TriangleAlert, Undo2, Upload, User, Users, Webhook, X } from "lucide-react";

export type IconProps = { size?: number; className?: string };

/** The class of an icon's gesture (`styles/icon-motion.css`) is added to the caller's class, so a custom `className` keeps the gesture. */
const withGesture = (className: string, gesture: string) => `${className} pl-gesture--${gesture}`;

/** An outline pin: a field the AI may change. Decorative: the button around it carries the name. */
export const PinIcon = ({ size = 16, className = "pl-icon" }: IconProps) => <Pin size={size} className={withGesture(className, "pin")} aria-hidden="true" />;

/** A filled pin: a field the AI will not change. Differs from `PinIcon` in shape, not only in colour. */
export const PinFilledIcon = ({ size = 16, className = "pl-icon" }: IconProps) => (
  <Pin size={size} className={withGesture(className, "pin-up")} fill="currentColor" aria-hidden="true" />
);

/** The undo arrow (Lucide `undo-2`). */
export const UndoIcon = ({ size = 16, className = "pl-icon" }: IconProps) => <Undo2 size={size} className={withGesture(className, "undo")} aria-hidden="true" />;

/** Lucide `info`: the marker of a merged value (`MergedMarker`). The i hops once when the button around it is hovered or focused. */
export const InfoIcon = ({ size = 16, className = "pl-icon" }: IconProps) => <Info size={size} className={withGesture(className, "info")} aria-hidden="true" />;

/** Lucide `plug-zap`: Test connection. The plug pushes in and the bolt flashes once. */
export const PlugZapIcon = ({ size = 16, className = "pl-icon" }: IconProps) => <PlugZap size={size} className={withGesture(className, "plug-zap")} aria-hidden="true" />;

/** Lucide `rotate-ccw`: Reset. One turn counter-clockwise, the reverse of the Retry spin (`pl-gesture-spin-back`). */
export const RotateCcwIcon = ({ size = 16, className = "pl-icon" }: IconProps) => <RotateCcw size={size} className={withGesture(className, "rotate-ccw")} aria-hidden="true" />;

/** Sorted downwards (Lucide `arrow-down-wide-narrow`): highest first, or descending. */
export const SortDescIcon = ({ size = 16, className = "pl-icon" }: IconProps) => <ArrowDownWideNarrow size={size} className={withGesture(className, "sort-desc")} aria-hidden="true" />;

/** Sorted upwards (Lucide `arrow-up-narrow-wide`): lowest first, or ascending. */
export const SortAscIcon = ({ size = 16, className = "pl-icon" }: IconProps) => <ArrowUpNarrowWide size={size} className={withGesture(className, "sort-asc")} aria-hidden="true" />;

/** A check mark (Lucide `check`): the current item of a menu, a checked box. */
export type CheckIconProps = IconProps & { gesture?: boolean };
/** `gesture`: the tick redraws when the button around it is hovered. Only for a check inside a button (the Copied state); a check that marks a state stays still. */
export const CheckIcon = ({ size = 16, className = "pl-icon", gesture = false }: CheckIconProps) => <Check size={size} className={gesture ? withGesture(className, "check") : className} aria-hidden="true" />;

/** The chevron of a field or a button that opens a list (Lucide `chevron-down`). In a button it dips on hover, the way the menu opens (`chevron` gesture). */
export const ChevronDownIcon = ({ size = 16, className = "pl-icon" }: IconProps) => <ChevronDown size={size} className={withGesture(className, "chevron")} aria-hidden="true" />;

/** A dash (Lucide `minus`): a box that is partly checked. */
export const MixedIcon = ({ size = 16, className = "pl-icon" }: IconProps) => <Minus size={size} className={className} aria-hidden="true" />;

/** The pencil (Lucide `pencil`): edit. */
export const PencilIcon = ({ size = 16, className = "pl-icon" }: IconProps) => <Pencil size={size} className={withGesture(className, "pencil")} aria-hidden="true" />;

/** Lucide `chevron-left` and `chevron-right`: the month navigation of the calendar. */
export const ChevronLeftIcon = ({ size = 16, className = "pl-icon" }: IconProps) => <ChevronLeft size={size} className={withGesture(className, "chevron-left")} aria-hidden="true" />;
export const ChevronRightIcon = ({ size = 16, className = "pl-icon" }: IconProps) => <ChevronRight size={size} className={withGesture(className, "chevron-right")} aria-hidden="true" />;

/** Lucide `trash-2`: delete. Used in the danger tone of a `MenuItem`. */
export const TrashIcon = ({ size = 16, className = "pl-icon" }: IconProps) => <Trash2 size={size} className={withGesture(className, "trash")} aria-hidden="true" />;

/**
 * Lucide `moon` and `sun`: the theme toggle shows the moon in the light theme and the sun in the dark one. Hover: the moon rocks, the rays of the sun turn slightly.
 * `turn`: the icon turns in when it mounts (a quarter turn and a fade over the base duration; a fade only under reduced motion). The toggle sets it only after the first
 * switch, so the icon of a page load is at rest.
 */
export type ThemeIconProps = IconProps & { turn?: boolean };
const turnIn = (className: string, turn: boolean) => (turn ? `${className} pl-icon--turn-in` : className);
export const MoonIcon = ({ size = 16, className = "pl-icon", turn = false }: ThemeIconProps) => <Moon size={size} className={turnIn(withGesture(className, "moon"), turn)} aria-hidden="true" />;
export const SunIcon = ({ size = 16, className = "pl-icon", turn = false }: ThemeIconProps) => <Sun size={size} className={turnIn(withGesture(className, "sun"), turn)} aria-hidden="true" />;

/** Lucide `link`: copy a link. */
export const LinkIcon = ({ size = 16, className = "pl-icon" }: IconProps) => <Link size={size} className={withGesture(className, "link")} aria-hidden="true" />;

/** Lucide `arrow-up`: the send button of the message box. */
/** Lucide `square`: the Stop button, drawn 8 by 8 with a 1.5 px radius by the message box's CSS. On hover and focus of its control it shrinks to 0.8 and returns. */
export const SquareIcon = ({ size = 16, className = "pl-icon" }: IconProps) => <Square size={size} className={withGesture(className, "square")} aria-hidden="true" />;
export const ArrowUpIcon = ({ size = 16, className = "pl-icon" }: IconProps) => <ArrowUp size={size} className={withGesture(className, "arrow-up")} aria-hidden="true" />;

/** Lucide `sparkles`: the Ask AI panel. `panel-left-close`: collapse it to the strip. */
/**
 * `morph`: the icon grows in when it mounts (from 0.6 with a slight turn, over the base duration; a fade only under reduced motion). The Ask AI panel sets it only
 * after the first collapse or expand, so the close button and the strip's Sparkles read as one control changing shape, and a page load shows both at rest.
 */
export type MorphIconProps = IconProps & { morph?: boolean };
const morphIn = (className: string, morph: boolean) => (morph ? `${className} pl-icon--morph-in` : className);
export const SparklesIcon = ({ size = 16, className = "pl-icon", morph = false }: MorphIconProps) => <Sparkles size={size} className={morphIn(withGesture(className, "sparkles"), morph)} aria-hidden="true" />;
export const PanelCloseIcon = ({ size = 16, className = "pl-icon", morph = false }: MorphIconProps) => <PanelLeftClose size={size} className={morphIn(withGesture(className, "panel-close"), morph)} aria-hidden="true" />;

/** Lucide `x`: clear (the scope chip). */
export const CloseIcon = ({ size = 16, className = "pl-icon" }: IconProps) => <X size={size} className={withGesture(className, "x")} aria-hidden="true" />;

/**
 * The password eye (Lucide `eye`, drawn here because the slash needs its own parts). One `eye` in a `<g>` with a separate slash across it (Lucide's `eye-off` has a broken
 * outline, so it is not used). `shown`: the slash is drawn (the value is shown); false erases it backwards (`stroke-dashoffset` in `form.css`). The gap beside the slash is a
 * mask, so it is the button's own colour in every state. Hover: the eye blinks (`.pl-gesture--eye g > *` in `icon-motion.css`).
 */
export type EyeIconProps = IconProps & { shown?: boolean };
export const EyeIcon = ({ size = 16, className = "pl-icon", shown = false }: EyeIconProps) => {
  const mask = `pl-eye-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={withGesture(`${className} pl-eye`, "eye")} data-shown={shown} aria-hidden="true">
      <defs>
        <mask id={mask} maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">
          <rect x="0" y="0" width="24" height="24" fill="white" stroke="none" />
          <path className="pl-eye__gap" d="m2 2 20 20" pathLength="1" stroke="black" strokeWidth={4} />
        </mask>
      </defs>
      <g mask={`url(#${mask})`}>
        <path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" />
        <circle cx="12" cy="12" r="3" />
      </g>
      <path className="pl-eye__slash" d="m2 2 20 20" pathLength="1" />
    </svg>
  );
};
/** `upload` and `file-text`: the drop zone. `circle-alert`: the error line of a field. */
export const UploadIcon = ({ size = 16, className = "pl-icon" }: IconProps) => <Upload size={size} className={withGesture(className, "upload")} aria-hidden="true" />;
export const FileTextIcon = ({ size = 16, className = "pl-icon" }: IconProps) => <FileText size={size} className={withGesture(className, "file-text")} aria-hidden="true" />;
export const CircleAlertIcon = ({ size = 16, className = "pl-icon" }: IconProps) => <CircleAlert size={size} className={className} aria-hidden="true" />;

/** Lucide `ban`: access closed (a revoked token stays in the list, where `trash-2` would say deleted). Still. */
export const BanIcon = ({ size = 16, className = "pl-icon" }: IconProps) => <Ban size={size} className={className} aria-hidden="true" />;

/** Lucide `triangle-alert`: the warning tone of a `Notice`. */
export const TriangleAlertIcon = ({ size = 16, className = "pl-icon" }: IconProps) => <TriangleAlert size={size} className={className} aria-hidden="true" />;

/** Lucide `plus` (add, create), `database` (a database source, the Sources empty tile) and `layout-grid` (the Dashboards empty tile, the empty thumbnail's label). */
export const PlusIcon = ({ size = 16, className = "pl-icon" }: IconProps) => <Plus size={size} className={withGesture(className, "plus")} aria-hidden="true" />;
export const DatabaseIcon = ({ size = 16, className = "pl-icon" }: IconProps) => <Database size={size} className={withGesture(className, "database")} aria-hidden="true" />;
export const LayoutGridIcon = ({ size = 16, className = "pl-icon" }: IconProps) => <LayoutGrid size={size} className={withGesture(className, "layout-grid")} aria-hidden="true" />;

/** The jobs (alerts, reports, webhooks): Lucide `bell` (AlertBell, the Alerts empty state at 24 px), `mail` and `webhook` (Sends to), `play` (Run now, Preview email), `send` (Send test), `pause`. */
export const BellIcon = ({ size = 16, className = "pl-icon" }: IconProps) => <Bell size={size} className={withGesture(className, "bell")} aria-hidden="true" />;
/** Lucide `bell-ring`: AlertBell when an alert has fired. Its gesture rings: the bell and the clapper swing, the waves stay. */
export const BellRingIcon = ({ size = 16, className = "pl-icon" }: IconProps) => <BellRing size={size} className={withGesture(className, "bell-ring")} aria-hidden="true" />;
export const MailIcon = ({ size = 16, className = "pl-icon" }: IconProps) => <Mail size={size} className={withGesture(className, "mail")} aria-hidden="true" />;
export const WebhookIcon = ({ size = 16, className = "pl-icon" }: IconProps) => <Webhook size={size} className={withGesture(className, "webhook")} aria-hidden="true" />;
export const PlayIcon = ({ size = 16, className = "pl-icon" }: IconProps) => <Play size={size} className={withGesture(className, "play")} aria-hidden="true" />;
export const SendIcon = ({ size = 16, className = "pl-icon" }: IconProps) => <Send size={size} className={withGesture(className, "send")} aria-hidden="true" />;
export const PauseIcon = ({ size = 16, className = "pl-icon" }: IconProps) => <Pause size={size} className={withGesture(className, "pause")} aria-hidden="true" />;

/** Lucide `loader-circle`: the busy spinner of the sign-in button (one turn per second). */
export const LoaderCircleIcon = ({ size = 16, className = "pl-icon" }: IconProps) => <LoaderCircle size={size} className={`${className} pl-spinner`} aria-hidden="true" />;

/** The access icons of the Share dialog (Lucide `search`, `user`, `users`, `key-round`, `lock`; `copy` below). No gesture for the first five: the designer named none for them. */
export const SearchIcon = ({ size = 16, className = "pl-icon" }: IconProps) => <Search size={size} className={className} aria-hidden="true" />;
export const UserIcon = ({ size = 16, className = "pl-icon" }: IconProps) => <User size={size} className={className} aria-hidden="true" />;
export const UsersIcon = ({ size = 16, className = "pl-icon" }: IconProps) => <Users size={size} className={className} aria-hidden="true" />;
export const KeyRoundIcon = ({ size = 16, className = "pl-icon" }: IconProps) => <KeyRound size={size} className={className} aria-hidden="true" />;
export const LockIcon = ({ size = 16, className = "pl-icon" }: IconProps) => <Lock size={size} className={className} aria-hidden="true" />;
/** Lucide `copy`. Inside a button the front sheet peels off on hover (`copy` gesture); outside a control it stays still. */
export const CopyIcon = ({ size = 16, className = "pl-icon" }: IconProps) => <Copy size={size} className={withGesture(className, "copy")} aria-hidden="true" />;

/** Lucide `table-2`, `chart-column` and `chart-line` as plain icons (the header's table toggle draws them with `TableChartIcon`). Hover: the grid redraws, the bars grow, the line draws. */
export const Table2Icon = ({ size = 16, className = "pl-icon" }: IconProps) => <Table2 size={size} className={withGesture(className, "table-2")} aria-hidden="true" />;
export const ChartColumnIcon = ({ size = 16, className = "pl-icon" }: IconProps) => <ChartColumn size={size} className={withGesture(className, "chart-column")} aria-hidden="true" />;
export const ChartLineIcon = ({ size = 16, className = "pl-icon" }: IconProps) => <ChartLine size={size} className={withGesture(className, "chart-line")} aria-hidden="true" />;

/** Lucide `ellipsis`: the "⋯" of an icon `Menu`. The dots wave left to right. */
export const EllipsisIcon = ({ size = 16, className = "pl-icon" }: IconProps) => <Ellipsis size={size} className={withGesture(className, "ellipsis")} aria-hidden="true" />;
/** Lucide `code`: Show query. The brackets spread and return. */
export const CodeIcon = ({ size = 16, className = "pl-icon" }: IconProps) => <Code size={size} className={withGesture(className, "code")} aria-hidden="true" />;
/** Lucide `rotate-cw`: Retry. One turn clockwise (`rotate-ccw` is Reset, the other way). */
export const RotateCwIcon = ({ size = 16, className = "pl-icon" }: IconProps) => <RotateCw size={size} className={withGesture(className, "rotate")} aria-hidden="true" />;

/**
 * Status icons: they mark a state and are not controls, so they have no gesture and never move, in a control or out of it.
 * The change of a `Delta` (Lucide `arrow-up`, `arrow-down`, `arrow-right`), the arrow of the sorted column header (`arrow-up`, `arrow-down`)
 * and the hint line of a widget state (`circle-dashed`). They are not `ArrowUpIcon` or `SortAscIcon`, which are controls' icons with a gesture.
 */
export const TrendUpIcon = ({ size = 16, className = "pl-icon" }: IconProps) => <ArrowUp size={size} className={className} aria-hidden="true" />;
export const TrendDownIcon = ({ size = 16, className = "pl-icon" }: IconProps) => <ArrowDown size={size} className={className} aria-hidden="true" />;
export const TrendFlatIcon = ({ size = 16, className = "pl-icon" }: IconProps) => <ArrowRight size={size} className={className} aria-hidden="true" />;
export const SortedAscIcon = ({ size = 16, className = "pl-icon" }: IconProps) => <ArrowUp size={size} className={className} aria-hidden="true" />;
export const SortedDescIcon = ({ size = 16, className = "pl-icon" }: IconProps) => <ArrowDown size={size} className={className} aria-hidden="true" />;
export const CircleDashedIcon = ({ size = 16, className = "pl-icon" }: IconProps) => <CircleDashed size={size} className={className} aria-hidden="true" />;

/** Lucide `download`: the Query tab's export buttons. The arrow drops and returns; the tray stays. */
export const DownloadIcon = ({ size = 16, className = "pl-icon" }: IconProps) => <Download size={size} className={withGesture(className, "download")} aria-hidden="true" />;

/** Lucide `hash`: the glyph of a number idea (an IdeaCard). The upright strokes draw, then the crossbars. */
export const HashIcon = ({ size = 16, className = "pl-icon" }: IconProps) => <Hash size={size} className={withGesture(className, "hash")} aria-hidden="true" />;
/** Lucide `funnel`: the mark of a Filter (a change row). Status: it marks a kind and stays still. */
export const FunnelIcon = ({ size = 16, className = "pl-icon" }: IconProps) => <Funnel size={size} className={className} aria-hidden="true" />;

/** Lucide `merge`: the mark of a value rule (a change row). Status: it marks a kind and stays still. */
export const MergeIcon = ({ size = 16, className = "pl-icon" }: IconProps) => <Merge size={size} className={className} aria-hidden="true" />;

/** Lucide `chart-bar`: the glyph of a bar chart idea (an IdeaCard, `BarChart`). The bars draw out from the axis one after another. */
export const ChartBarIcon = ({ size = 16, className = "pl-icon" }: IconProps) => <ChartBar size={size} className={withGesture(className, "chart-bar")} aria-hidden="true" />;

/** Lucide `grip-vertical`: the move grip of a widget (`WidgetShell` `canMove`). It marks where to hold the widget and stays still. */
export const GripVerticalIcon = ({ size = 16, className = "pl-icon" }: IconProps) => <GripVertical size={size} className={className} aria-hidden="true" />;
export const LightbulbIcon = ({ size = 16, className = "pl-icon" }: IconProps) => <Lightbulb size={size} className={withGesture(className, "lightbulb")} aria-hidden="true" />;
