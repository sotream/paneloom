import { Button } from "./Button.js";
import { ChevronDownIcon } from "./icons.js";
import { Tooltip } from "./Tooltip.js";

export type DataNoteProps = {
  /** One line that says what the data component did with the data (folded, cut, sorted). Truncates. */
  summary: string;
  /** At most one action to see the rest; absent when there is nothing more to show. */
  action?: { label: string; onClick: () => void };
  /** The whole text when `summary` is several notes joined into one line: the summary takes the keyboard focus and a tooltip lists these lines. */
  detail?: string;
};

/** The line under a chart or table: plain text and one ghost button, not a live region. */
export function DataNote({ summary, action, detail }: DataNoteProps) {
  const text = <p className="pl-note__summary pl-t-label" {...(detail !== undefined && { tabIndex: 0 })}>{summary}</p>;
  return (
    <div className="pl-note">
      {detail !== undefined ? <Tooltip text={detail}>{text}</Tooltip> : text}
      {action && (
        <Button variant="ghost" size="s" icon={<ChevronDownIcon />} onClick={action.onClick}>
          {action.label}
        </Button>
      )}
    </div>
  );
}
