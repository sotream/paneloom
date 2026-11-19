import { useId, useState, type ReactNode } from "react";
import { ChevronDownIcon, ChevronRightIcon } from "./icons.js";

export type DisclosureProps = {
  /** The row's label in `body-strong` ("Advanced"). */
  label: string;
  /** What is inside, in words ("1 check · quiet for 1 h · no data is an error"). */
  summary?: string;
  /** Controlled: the app opens it when a field inside holds a non-default value or a server error points inside. Absent: the component keeps its own state. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** The fields; not rendered while collapsed, so they are out of the tab order. */
  children: ReactNode;
};

/** A 28 px row that is one button with `aria-expanded` and `aria-controls`; the fields follow `space-4` below it, with no frame or indent. */
export function Disclosure({ label, summary, open, onOpenChange, children }: DisclosureProps) {
  const id = useId();
  const [own, setOwn] = useState(false);
  const isOpen = open ?? own;
  const toggle = () => {
    if (open === undefined) setOwn(!isOpen);
    onOpenChange?.(!isOpen);
  };
  return (
    <div className="pl-disclosure">
      <button type="button" className="pl-disclosure__row" aria-expanded={isOpen} aria-controls={id} onClick={toggle}>
        {isOpen ? <ChevronDownIcon className="pl-icon pl-disclosure__chevron" /> : <ChevronRightIcon className="pl-icon pl-disclosure__chevron" />}
        <span className="pl-disclosure__label pl-t-body-strong">{label}</span>
        {summary && <span className="pl-disclosure__summary pl-t-label">{summary}</span>}
      </button>
      <div id={id} className="pl-disclosure__body" hidden={!isOpen}>
        {isOpen && children}
      </div>
    </div>
  );
}
