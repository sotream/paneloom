import { Code } from "lucide-react";
import { Button } from "./Button.js";
import { IconButton } from "./IconButton.js";

export type ShowQueryProps = {
  /** true: ghost Button with the text. false: IconButton, for narrow widgets (4 columns or fewer). */
  label?: boolean;
  /** s in a widget header, m next to Retry or Cancel in a widget body. */
  size?: "m" | "s";
  onClick?: () => void;
};

/** Opens the widget's query and source. */
export function ShowQuery({ label = true, size = "s", onClick }: ShowQueryProps) {
  const icon = <Code className="pl-icon" size={16} aria-hidden="true" />;
  return label ? (
    <Button variant="ghost" size={size} icon={icon} onClick={onClick}>
      Show query
    </Button>
  ) : (
    <IconButton icon={icon} aria-label="Show query" onClick={onClick} />
  );
}
