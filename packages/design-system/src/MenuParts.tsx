import { useId, type ReactNode } from "react";
import { LoaderCircleIcon } from "./icons.js";

export type MenuSectionProps = { label: string; children: ReactNode };

/** A group of items under a label (28 px, `label` text style, `text-subtle`). The label is not an item: the arrow keys skip it. */
export function MenuSection({ label, children }: MenuSectionProps) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className="pl-menu-section">
      <div id={id} className="pl-menu-section__label pl-t-label">
        {label}
      </div>
      {children}
    </div>
  );
}

export type MenuMessageProps = { kind: "empty" | "loading"; children: ReactNode };

/** A row of text in a menu that is not an item: `empty` shows its text; `loading` shows the turning loader before it, in a `status` region. */
export function MenuMessage({ kind, children }: MenuMessageProps) {
  return kind === "loading" ? (
    // a listbox may hold options and groups only: the status region sits in a group of its own
    <div role="group" className="pl-menu-message-group">
      <div role="status" className="pl-menu-message pl-t-control">
        <LoaderCircleIcon />
        <span>{children}</span>
      </div>
    </div>
  ) : (
    <div role="presentation" className="pl-menu-message pl-t-control">
      {children}
    </div>
  );
}
