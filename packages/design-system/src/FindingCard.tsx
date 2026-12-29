import type { ReactNode } from "react";
import { Button } from "./Button.js";
import { FormField } from "./FormField.js";
import { CloseIcon } from "./icons.js";
import { groupedCount, spellingText, hasInvisibleDifference, type Spelling } from "./spellings.js";
import { TextField } from "./TextField.js";

/** At most this many chips show on a card; the rest are "and k more". */
export const FINDING_CHIPS_MAX = 5;

export type FindingEdit = {
  value: string;
  onChange(value: string): void;
  onCancel(): void;
  /** `Merge` (or `Save`): sends the name. */
  onSubmit(): void;
  /** The error line of an invalid name; `Merge` stays disabled while there is one or the name is empty. */
  error?: string;
  /** The submit button's label. Default "Merge". */
  submitLabel?: string;
  disabled?: boolean;
};

export type FindingCardProps = {
  /** "4 spellings", "1 new spelling": before the arrow of the header. */
  lead: string;
  /** The proposed name after the arrow, written in curly quotes by the card. Stays in the header while `edit` is open. */
  name: string;
  /** "50 rows". */
  rows: string;
  spellings: readonly Spelling[];
  /** Spellings of the group that are not listed (the engine's cut): "and k more" after the chips. */
  more?: number;
  /** One line that names what differs ("One spelling ends with a space."). */
  note?: string | undefined;
  /** `compact`: the header and the chips of a long list, with no buttons under them. */
  variant?: "full" | "compact";
  /** The name field inside the card (`Edit name`). */
  edit?: FindingEdit | undefined;
  /** The actions under the card (a `FindingActions` row); not drawn on a compact card. */
  children?: ReactNode;
};

/**
 * A finding of spellings of one value, as a card in the chat: the header "4 spellings → “Kyiv”" and its rows, one chip per spelling with its rows (a spelling with an invisible
 * difference in straight quotes and the monospace style), one note line, and the actions. `Edit name` opens a field "Name shown on charts" inside the card, with no dialog.
 */
export function FindingCard({ lead, name, rows, spellings, more = 0, note, variant = "full", edit, children }: FindingCardProps) {
  const shown = spellings.slice(0, FINDING_CHIPS_MAX);
  const left = Math.max(0, spellings.length - shown.length) + more;
  // the header stays as it is while the name is edited: the field is where the new name is typed, the header changes when Merge made the rule
  const head = `${lead} → “${name}”`;
  return (
    <div className="pl-finding" data-variant={variant} role="group" aria-label={head}>
      <div className="pl-finding__head">
        <p className="pl-finding__title pl-t-body-strong">{head}</p>
        <p className="pl-finding__rows pl-t-label">{rows}</p>
      </div>
      <ul className="pl-finding__chips" aria-label="Spellings">
        {shown.map((s) => (
          <li key={s.value} className="pl-finding__chip pl-t-label">
            <span className={hasInvisibleDifference(s.value) ? "pl-finding__value pl-t-code" : "pl-finding__value"}>{spellingText(s.value)}</span>
            <span className="pl-finding__count">{groupedCount(s.rows)}</span>
          </li>
        ))}
        {left > 0 && <li className="pl-finding__left pl-t-label">and {left} more</li>}
      </ul>
      {note && <p className="pl-finding__note pl-t-caption">{note}</p>}
      {edit && (
        <div className="pl-finding__edit">
          <FormField label="Name shown on charts" {...(edit.error !== undefined && { error: edit.error })}>
            {(c) => (
              <TextField
                {...c}
                value={edit.value}
                maxLength={100}
                autoFocus
                onChange={(e) => edit.onChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.nativeEvent.isComposing && !edit.disabled && !edit.error && edit.value.trim() !== "") {
                    e.preventDefault();
                    edit.onSubmit();
                  } else if (e.key === "Escape") {
                    e.stopPropagation();
                    edit.onCancel();
                  }
                }}
              />
            )}
          </FormField>
          <div className="pl-finding__actions">
            <Button variant="ghost" size="s" icon={<CloseIcon />} onClick={edit.onCancel}>
              Cancel
            </Button>
            <Button size="s" disabled={edit.disabled === true || !!edit.error || edit.value.trim() === ""} onClick={edit.onSubmit}>
              {edit.submitLabel ?? "Merge"}
            </Button>
          </div>
        </div>
      )}
      {!edit && variant === "full" && children}
    </div>
  );
}

export type RowFindingCardProps = {
  /** "After today" or the value. */
  title: string;
  /** "3 of 8,978 rows". */
  rows: string;
  /** What excluding them does. */
  text: string;
  /** The actions (a `FindingActions` row). */
  children?: ReactNode;
};

/** The card of a finding about unusual rows: the look of a spelling merge, with a sentence in place of the chips. */
export function RowFindingCard({ title, rows, text, children }: RowFindingCardProps) {
  return (
    <div className="pl-finding" data-variant="rows" role="group" aria-label={title}>
      <div className="pl-finding__head">
        <p className="pl-finding__title pl-t-body-strong">{title}</p>
        <p className="pl-finding__rows pl-t-label">{rows}</p>
      </div>
      <p className="pl-finding__text pl-t-label">{text}</p>
      {children}
    </div>
  );
}

export type ValueCardProps = {
  /** The value's name. */
  name: string;
  /** "413 rows". */
  rows: string;
  spellings: readonly Spelling[];
};

/** One value of a merge, as a card: its name, its rows and every spelling as a chip. */
export function ValueCard({ name, rows, spellings }: ValueCardProps) {
  return (
    <div className="pl-finding" data-variant="value" role="group" aria-label={name}>
      <div className="pl-finding__head">
        <p className="pl-finding__title pl-t-title">{name}</p>
        <p className="pl-finding__rows pl-t-label">{rows}</p>
      </div>
      <ul className="pl-finding__chips" aria-label="Spellings">
        {spellings.map((s) => (
          <li key={s.value} className="pl-finding__chip pl-t-label">
            <span className={hasInvisibleDifference(s.value) ? "pl-finding__value pl-t-code" : "pl-finding__value"}>{spellingText(s.value)}</span>
            <span className="pl-finding__count">{groupedCount(s.rows)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export type FindingSummaryProps = {
  /** "47 groups · 1,204 rows · 13%" (or "50+ groups · … · 13% of the rows read"). */
  headline: string;
  /** The largest groups: a title (“Kyiv”) and what it holds ("4 spellings · 50 rows"). */
  top: readonly { title: string; meta: string }[];
  /** "and 44 more". */
  more?: string;
  /** The honest line of the limit ("The numbers are for the first 100,000 rows read."). */
  limit?: string;
  children?: ReactNode;
};

/** The card of a finding of more than 20 groups: one headline with the share of rows affected, the three largest groups, "and N more", the limit line, then the actions. */
export function FindingSummary({ headline, top, more, limit, children }: FindingSummaryProps) {
  return (
    <div className="pl-finding" data-variant="summary" role="group" aria-label={headline}>
      <p className="pl-finding__title pl-t-body-strong">{headline}</p>
      <ul className="pl-finding__top" aria-label="Largest groups">
        {top.map((g) => (
          <li key={g.title} className="pl-finding__top-row pl-t-label">
            <span className="pl-finding__top-title">{g.title}</span>
            <span className="pl-finding__count">{g.meta}</span>
          </li>
        ))}
      </ul>
      {more && <p className="pl-finding__left pl-t-label">{more}</p>}
      {limit && <p className="pl-finding__note pl-t-caption">{limit}</p>}
      {children}
    </div>
  );
}

/** The actions of a card or a set, aligned to the right of the panel: the dismissive ones on the left of the row (`ghost`), the main action last (`secondary`). */
export function FindingActions({ children }: { children: ReactNode }) {
  return (
    <div className="pl-finding__actions" role="group" aria-label="Actions">
      {children}
    </div>
  );
}

/** A quiet result line of a review ("Merged 4 spellings as “Kyiv”."): `label`, `text-muted`, no card. */
export function FindingLine({ children }: { children: ReactNode }) {
  return <p className="pl-finding__line pl-t-label">{children}</p>;
}
