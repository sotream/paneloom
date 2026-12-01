import type { Meta, StoryObj } from "@storybook/react-vite";
import { ICON_CATALOGUE, IconButton, icons, type IconInfo, type IconKind } from "@paneloom/design-system";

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
  { kind: "toggle", title: "Toggles", note: "The icon of a control with two states. It has a hover gesture too, and the press change belongs to the control." },
  { kind: "status", title: "Status", note: "Marks a state or a kind and is not a control. It stays still." },
];

const frame = { display: "inline-flex", alignItems: "center", justifyContent: "center", width: "var(--size-control-s)", height: "var(--size-control-s)", flex: "none", color: "var(--color-icon-muted)" } as const;

function Card({ entry }: { entry: Entry }) {
  const { name, Icon, info } = entry;
  return (
    <li style={{ display: "flex", alignItems: "flex-start", gap: "var(--space-3)", padding: "var(--space-3)", border: "1px solid var(--color-border-default)", borderRadius: "var(--radius-widget)", background: "var(--color-surface-default)", minWidth: 0 }}>
      {info.kind === "status" ? (
        <span style={frame}>
          <Icon />
        </span>
      ) : (
        <IconButton icon={<Icon />} aria-label={name} />
      )}
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-1)", minWidth: 0 }}>
        <p className="pl-t-body-strong" style={{ margin: 0, color: "var(--color-text-default)", overflowWrap: "anywhere" }}>{name}</p>
        <p className="pl-t-label" style={{ margin: 0, color: "var(--color-text-muted)" }}>
          Lucide <span style={{ color: "var(--color-text-default)" }}>{info.lucide}</span> · {info.kind}
        </p>
        <p className="pl-t-label" style={{ margin: 0, color: "var(--color-text-muted)" }}>{info.gesture}</p>
      </div>
    </li>
  );
}

function IconGrid() {
  const all = entries();
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)" }}>
      <p className="pl-t-body" style={{ margin: 0, color: "var(--color-text-muted)", maxWidth: "64ch" }}>
        Every icon of the design system, from the exports of icons.tsx. Hover a button, or move to it with the keyboard, to see its gesture. Under reduced motion nothing moves.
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
              {group.map((entry) => (
                <Card key={entry.name} entry={entry} />
              ))}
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
