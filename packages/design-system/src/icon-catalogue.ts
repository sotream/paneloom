/**
 * The catalogue of `icons.tsx`: for each icon its Lucide name, its kind and its gesture in one line. The Storybook page `Foundations / Icons` reads it
 * together with the exports of `icons.tsx`, and a test fails for an icon that has no entry (and for an entry that has no icon), so a new icon cannot be added without them.
 *
 * `action`: the icon of a control; the gesture plays once on hover or keyboard focus of the control around it.
 * `toggle`: the icon of a control with two states; it has a hover gesture like an action, and the press change, where there is one, belongs to the control.
 * `status`: marks a state or a kind and is not a control; it stays still and has no `pl-gesture--*` class.
 */
export type IconKind = "action" | "toggle" | "status";
export type IconInfo = { lucide: string; kind: IconKind; gesture: string };

export const ICON_CATALOGUE: Readonly<Record<string, IconInfo>> = {
  // actions
  UndoIcon: { lucide: "undo-2", kind: "action", gesture: "The arrow tilts back and returns." },
  InfoIcon: { lucide: "info", kind: "action", gesture: "The i hops and returns (the merged-value marker)." },
  PlugZapIcon: { lucide: "plug-zap", kind: "action", gesture: "The plug pushes in and the bolt flashes once." },
  RotateCcwIcon: { lucide: "rotate-ccw", kind: "action", gesture: "One turn counter-clockwise." },
  RotateCwIcon: { lucide: "rotate-cw", kind: "action", gesture: "One turn clockwise." },
  ChevronDownIcon: { lucide: "chevron-down", kind: "action", gesture: "The chevron dips, the way a menu opens." },
  ChevronLeftIcon: { lucide: "chevron-left", kind: "action", gesture: "Nudges left and returns." },
  ChevronRightIcon: { lucide: "chevron-right", kind: "action", gesture: "Nudges right and returns." },
  PencilIcon: { lucide: "pencil", kind: "action", gesture: "The pencil writes: it tips about its point and returns." },
  TrashIcon: { lucide: "trash-2", kind: "action", gesture: "The lid of the bin lifts and falls back." },
  LinkIcon: { lucide: "link", kind: "action", gesture: "The two links pull apart and snap back." },
  SquareIcon: { lucide: "square", kind: "action", gesture: "The square shrinks to 0.8 and returns (the Stop button)." },
  ArrowUpIcon: { lucide: "arrow-up", kind: "action", gesture: "The arrow lifts 2 px and returns." },
  SparklesIcon: { lucide: "sparkles", kind: "action", gesture: "The large star breathes and the small ones twinkle." },
  PanelCloseIcon: { lucide: "panel-left-close", kind: "action", gesture: "The arrow nudges left, the way the panel goes." },
  CloseIcon: { lucide: "x", kind: "action", gesture: "A quarter turn about the centre." },
  UploadIcon: { lucide: "upload", kind: "action", gesture: "The arrow rises and returns; the tray stays." },
  FileTextIcon: { lucide: "file-text", kind: "action", gesture: "The lines of text appear one after another." },
  PlusIcon: { lucide: "plus", kind: "action", gesture: "A quarter turn about the centre." },
  DatabaseIcon: { lucide: "database", kind: "action", gesture: "The inner line hops and returns." },
  LayoutGridIcon: { lucide: "layout-grid", kind: "action", gesture: "The four cells breathe one after another." },
  BellIcon: { lucide: "bell", kind: "action", gesture: "The bell swings from its top, the clapper a beat later." },
  BellRingIcon: { lucide: "bell-ring", kind: "action", gesture: "The bell and the clapper swing; the waves stay." },
  MailIcon: { lucide: "mail", kind: "action", gesture: "The flap lifts and settles." },
  WebhookIcon: { lucide: "webhook", kind: "action", gesture: "The three arms flash one after another." },
  PlayIcon: { lucide: "play", kind: "action", gesture: "Nudges forward and returns." },
  SendIcon: { lucide: "send", kind: "action", gesture: "Flies up and to the right, and returns." },
  PauseIcon: { lucide: "pause", kind: "action", gesture: "The two bars close in and return." },
  Table2Icon: { lucide: "table-2", kind: "action", gesture: "The grid lines redraw, the header line first." },
  ChartColumnIcon: { lucide: "chart-column", kind: "action", gesture: "The bars draw one after another." },
  ChartLineIcon: { lucide: "chart-line", kind: "action", gesture: "The line draws itself." },
  CopyIcon: { lucide: "copy", kind: "action", gesture: "The front sheet peels off and returns." },
  CodeIcon: { lucide: "code", kind: "action", gesture: "The two brackets spread and return." },
  DownloadIcon: { lucide: "download", kind: "action", gesture: "The arrow drops and returns; the tray stays." },
  EllipsisIcon: { lucide: "ellipsis", kind: "action", gesture: "The three dots wave from left to right." },

  // toggles
  PinIcon: { lucide: "pin", kind: "toggle", gesture: "The pin presses down and returns (a field the AI may change)." },
  PinFilledIcon: { lucide: "pin", kind: "toggle", gesture: "The filled pin is pulled up and returns (a field the AI will not change)." },
  SortDescIcon: { lucide: "arrow-down-wide-narrow", kind: "toggle", gesture: "The arrow steps down and returns; the bars stay." },
  SortAscIcon: { lucide: "arrow-up-narrow-wide", kind: "toggle", gesture: "The arrow steps up and returns; the bars stay." },
  MoonIcon: { lucide: "moon", kind: "toggle", gesture: "The moon rocks a little; a press turns the new icon in." },
  SunIcon: { lucide: "sun", kind: "toggle", gesture: "The rays turn slightly; a press turns the new icon in." },
  EyeIcon: { lucide: "eye", kind: "toggle", gesture: "The eye blinks; a press draws or erases the slash (`shown`)." },

  // status
  CheckIcon: { lucide: "check", kind: "status", gesture: "Still. With `gesture`, in a button (the Copied state), the tick redraws on hover." },
  MixedIcon: { lucide: "minus", kind: "status", gesture: "Still: a box that is partly checked." },
  CircleAlertIcon: { lucide: "circle-alert", kind: "status", gesture: "Still: the error line of a field." },
  TriangleAlertIcon: { lucide: "triangle-alert", kind: "status", gesture: "Still: a warning (a Notice, a threshold)." },
  LoaderCircleIcon: { lucide: "loader-circle", kind: "status", gesture: "No hover gesture: it spins once a second while a button is busy." },
  SearchIcon: { lucide: "search", kind: "status", gesture: "Still: the mark of a search field." },
  UserIcon: { lucide: "user", kind: "status", gesture: "Still: a person." },
  UsersIcon: { lucide: "users", kind: "status", gesture: "Still: a group." },
  KeyRoundIcon: { lucide: "key-round", kind: "status", gesture: "Still: a token or a key." },
  BanIcon: { lucide: "ban", kind: "status", gesture: "Still: access closed (Revoke)." },
  LockIcon: { lucide: "lock", kind: "status", gesture: "Still: a restricted item." },
  TrendUpIcon: { lucide: "arrow-up", kind: "status", gesture: "Still: the value went up (a Delta)." },
  TrendDownIcon: { lucide: "arrow-down", kind: "status", gesture: "Still: the value went down (a Delta)." },
  TrendFlatIcon: { lucide: "arrow-right", kind: "status", gesture: "Still: the value did not change (a Delta)." },
  SortedAscIcon: { lucide: "arrow-up", kind: "status", gesture: "Still: the column is sorted ascending." },
  SortedDescIcon: { lucide: "arrow-down", kind: "status", gesture: "Still: the column is sorted descending." },
  CircleDashedIcon: { lucide: "circle-dashed", kind: "status", gesture: "Still: the hint line of a widget state." },
  HashIcon: { lucide: "hash", kind: "action", gesture: "The upright strokes draw, then the crossbars." },
  MergeIcon: { lucide: "merge", kind: "status", gesture: "Still: the mark of a value rule (a change row)." },
  FunnelIcon: { lucide: "funnel", kind: "status", gesture: "Still: the mark of a Filter (a change row)." },
  ChartBarIcon: { lucide: "chart-bar", kind: "action", gesture: "The bars draw out from the axis one after another." },
  LightbulbIcon: { lucide: "lightbulb", kind: "action", gesture: "The glass of the bulb redraws from the base up; the two base strokes stay still." },
  GripVerticalIcon: { lucide: "grip-vertical", kind: "status", gesture: "Still: the move grip of a widget (WidgetShell `canMove`)." },
};
