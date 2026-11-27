import { Code } from "lucide-react";
import { Button } from "./Button.js";
import { IconButton } from "./IconButton.js";

export type ShowQueryProps = {
  /** true: ghost Button with the text. false: IconButton, for narrow widgets (4 columns or fewer). */
  label?: boolean;
  /** s in a widget header, m next to Retry or Cancel in a widget body. */
  size?: "m" | "s";
  onClick?: () => void;
  /** Replaces the accessible name in both forms ("Show query for Leads"); the visible text and the tooltip stay "Show query" (voice control says what it sees). */
  ariaLabel?: string;
  /** Sets aria-expanded. Leave undefined for no attribute. */
  expanded?: boolean;
  /** The id of the panel it opens (`aria-controls`). */
  controls?: string;
  /** The native disabled attribute. */
  disabled?: boolean;
};

/** Opens the widget's query and source. */
export function ShowQuery({ label = true, size = "s", onClick, ariaLabel, expanded, controls, disabled }: ShowQueryProps) {
  const icon = <Code className="pl-icon pl-gesture--code" size={16} aria-hidden="true" />;
  return label ? (
    <Button variant="ghost" size={size} icon={icon} onClick={onClick} aria-label={ariaLabel} aria-expanded={expanded} aria-controls={controls} disabled={disabled}>
      Show query
    </Button>
  ) : (
    <IconButton icon={icon} aria-label={ariaLabel ?? "Show query"} tooltip="Show query" aria-expanded={expanded} aria-controls={controls} disabled={disabled} onClick={onClick} />
  );
}
