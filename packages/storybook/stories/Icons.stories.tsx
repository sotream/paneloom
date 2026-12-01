import { useState, type ReactElement } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { EyeIcon, ICON_CATALOGUE, IconButton, icons, MoonIcon, PinFilledIcon, PinIcon, SortAscIcon, SortDescIcon, SunIcon, type IconInfo, type IconKind } from "@paneloom/design-system";

const meta = { title: "Foundations/Icons" } satisfies Meta;
export default meta;
type Story = StoryObj;

type IconComponent = (props: { size?: number; className?: string }) => React.ReactElement;
type Entry = { name: string; Icon: IconComponent; info: IconInfo };

/**
 * The list is the exports of `icons.tsx`, not a list written here: a new icon shows up on its own, and one without an entry in the catalogue
 * (`icon-catalogue.ts`) stops this page, as the catalogue test does.
 */
function entries(): Entry[] {
  return Object.entries(icons)
    .filter(([name, value]) => name.endsWith("Icon") && typeof value === "function")
    .map(([name, Icon]) => {
      const info = ICON_CATALOGUE[name];
      if (!info) throw new Error(`${name} is exported by icons.tsx but has no entry in ICON_CATALOGUE (icon-catalogue.ts)`);
      return { name, Icon: Icon as IconComponent, info };
    });
}

const GROUPS: { kind: IconKind; title: string; note: string }[] = [
  { kind: "action", title: "Actions", note: "The icon of a control. Its gesture plays once when the control is hovered or takes keyboard focus." },
  { kind: "toggle", title: "Toggles", note: "The icon of a control with two states: each card is the real control, so press it. Hover and focus play the gesture of the icon shown now; after a press it does not replay while the pointer or focus stays." },
  { kind: "status", title: "Status", note: "Marks a state or a kind and is not a control. It stays still." },
];

/**
 * A toggle shows its press too: each card is the real control, built from the same components and props as the app (`IconButton`, `pressed`, `quietAfterPress`, the
 * icons' own `turn` and `shown`), and a click switches it. Hover and focus play the hover gesture of the icon shown now; after a press it does not replay while the
 * pointer or the focus stays (`data-quiet`, the rule of 26 Nov). A toggle that no pair here covers gets a plain button, so a new toggle icon still shows up.
 */
function ThemePair() {
  // as the top bar's ThemeToggle: the incoming icon turns in only after the first click
  const [dark, setDark] = useState(false);
  const [turn, setTurn] = useState(false);
  return <IconButton icon={dark ? <SunIcon turn={turn} /> : <MoonIcon turn={turn} />} aria-label={dark ? "Switch to light theme" : "Switch to dark theme"} quietAfterPress onClick={() => { setTurn(true); setDark(!dark); }} />;
}
function EyePair() {
  // as PasswordField: the slash is drawn when the value is shown and erased when it is hidden
  const [shown, setShown] = useState(false);
  return <IconButton icon={<EyeIcon shown={shown} />} pressed={shown} aria-label={`${shown ? "Hide" : "Show"} password`} onClick={() => setShown(!shown)} />;
}
function PinPair() {
  // as the pin of a field in the widget settings
  const [pinned, setPinned] = useState(false);
  return <IconButton icon={pinned ? <PinFilledIcon /> : <PinIcon />} aria-label="Pin Title" pressed={pinned} tooltip={pinned ? "Pinned: AI won't change this" : "Not pinned: AI can change this"} onClick={() => setPinned(!pinned)} />;
}
function SortPair() {
  // as the direction button of "Sort by": the icon shows the present direction, the name says it in words
  const [desc, setDesc] = useState(true);
  return <IconButton icon={desc ? <SortDescIcon /> : <SortAscIcon />} aria-label={desc ? "Sort direction: highest first" : "Sort direction: lowest first"} tooltip={desc ? "Highest first" : "Lowest first"} quietAfterPress onClick={() => setDesc(!desc)} />;
}
const PAIRS: { names: string[]; Control: () => ReactElement }[] = [
  { names: ["MoonIcon", "SunIcon"], Control: ThemePair },
  { names: ["EyeIcon"], Control: EyePair },
  { names: ["PinIcon", "PinFilledIcon"], Control: PinPair },
  { names: ["SortDescIcon", "SortAscIcon"], Control: SortPair },
];

const frame = { display: "inline-flex", alignItems: "center", justifyContent: "center", width: "var(--size-control-s)", height: "var(--size-control-s)", flex: "none", color: "var(--color-icon-muted)" } as const;

const cardStyle = { display: "flex", alignItems: "flex-start", gap: "var(--space-3)", padding: "var(--space-3)", border: "1px solid var(--color-border-default)", borderRadius: "var(--radius-widget)", background: "var(--color-surface-default)", minWidth: 0 } as const;
const column = { display: "flex", flexDirection: "column", gap: "var(--space-1)", minWidth: 0 } as const;

/** One card: the control (or the still icon) and the texts of one or more icons (a toggle's pair shows both). */
function CardShell({ control, members }: { control: ReactElement; members: Entry[] }) {
  const lucide = [...new Set(members.map((m) => m.info.lucide))].join(" / ");
  return (
    <li style={cardStyle}>
      {control}
      <div style={column}>
        <p className="pl-t-body-strong" style={{ margin: 0, color: "var(--color-text-default)", overflowWrap: "anywhere" }}>{members.map((m) => m.name).join(" ↔ ")}</p>
        <p className="pl-t-label" style={{ margin: 0, color: "var(--color-text-muted)" }}>
          Lucide <span style={{ color: "var(--color-text-default)" }}>{lucide}</span> · {members[0]!.info.kind}
        </p>
        {members.map((m) => (
          <p key={m.name} className="pl-t-label" style={{ margin: 0, color: "var(--color-text-muted)" }}>
            {members.length > 1 && <span style={{ color: "var(--color-text-default)" }}>{m.name}: </span>}
            {m.info.gesture}
          </p>
        ))}
      </div>
    </li>
  );
}

function Card({ entry }: { entry: Entry }) {
  const { name, Icon, info } = entry;
  const control =
    info.kind === "status" ? (
      <span style={frame}>
        <Icon />
      </span>
    ) : (
      <IconButton icon={<Icon />} aria-label={name} />
    );
  return <CardShell control={control} members={[entry]} />;
}

/** The toggles: a pair (or the eye) per card as its real control, then a plain card for a toggle no pair covers. */
function ToggleCards({ group }: { group: Entry[] }) {
  const covered = new Set(PAIRS.flatMap((p) => p.names));
  const byName = new Map(group.map((e) => [e.name, e]));
  return (
    <>
      {PAIRS.map(({ names, Control }) => {
        const members = names.map((n) => byName.get(n)).filter((e): e is Entry => e !== undefined);
        return members.length === 0 ? null : <CardShell key={names.join("-")} control={<Control />} members={members} />;
      })}
      {group.filter((e) => !covered.has(e.name)).map((entry) => (
        <Card key={entry.name} entry={entry} />
      ))}
    </>
  );
}

function IconGrid() {
  const all = entries();
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)" }}>
      <p className="pl-t-body" style={{ margin: 0, color: "var(--color-text-muted)", maxWidth: "64ch" }}>
        Every icon of the design system, from the exports of icons.tsx. Hover a button, or move to it with the keyboard, to see its gesture; press a toggle to see its change. Under reduced motion nothing moves.
      </p>
      {GROUPS.map(({ kind, title, note }) => {
        const group = all.filter((e) => e.info.kind === kind);
        return (
          <section key={kind} aria-labelledby={`icons-${kind}`} style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
            <div>
              <h2 id={`icons-${kind}`} className="pl-t-heading" style={{ margin: 0, color: "var(--color-text-default)" }}>{title} ({group.length})</h2>
              <p className="pl-t-label" style={{ margin: 0, color: "var(--color-text-muted)" }}>{note}</p>
            </div>
            <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: "var(--space-3)" }}>
              {kind === "toggle" ? (
                <ToggleCards group={group} />
              ) : (
                group.map((entry) => <Card key={entry.name} entry={entry} />)
              )}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

/** Follows the theme of the toolbar. */
export const Catalogue: Story = { render: () => <IconGrid /> };

/** Light and dark next to each other. */
export const LightAndDark: Story = { render: () => <IconGrid />, globals: { theme: "side-by-side" } };
