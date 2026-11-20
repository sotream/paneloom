import { Button } from "./Button.js";
import { ChevronDownIcon } from "./icons.js";

export type DataNoteProps = {
  /** One line that says what the data component did with the data (folded, cut, sorted). Truncates. */
  summary: string;
  /** At most one action to see the rest; absent when there is nothing more to show. */
  action?: { label: string; onClick: () => void };
};

/** The line under a chart or table: plain text and one ghost button, not a live region. */
export function DataNote({ summary, action }: DataNoteProps) {
  return (
    <div className="pl-note">
      <p className="pl-note__summary pl-t-label">{summary}</p>
      {action && (
        <Button variant="ghost" size="s" icon={<ChevronDownIcon />} onClick={action.onClick}>
          {action.label}
        </Button>
      )}
    </div>
  );
}
