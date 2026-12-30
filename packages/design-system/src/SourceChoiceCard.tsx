import type { ReactNode } from "react";

export type SourceChoiceCardProps = {
  /** A 16 px icon, decorative. */
  icon: ReactNode;
  /** The first part of the card's accessible name. */
  title: string;
  /** The line under the title; the second part of the accessible name. */
  description: string;
  onSelect(): void;
};

/** A choice on the data step of the start screen (Figma 751:28120): an icon tile, a title and a line. One button named by its content, the title and then the line (WCAG 2.5.3: the visible text is in the name). */
export function SourceChoiceCard({ icon, title, description, onSelect }: SourceChoiceCardProps) {
  return (
    <button type="button" className="pl-choice-card" onClick={onSelect}>
      <span className="pl-choice-card__tile" aria-hidden="true">
        {icon}
      </span>
      <span className="pl-choice-card__text">
        <span className="pl-choice-card__title pl-t-body-strong">{title}</span>
        {" "}
        <span className="pl-choice-card__line pl-t-body">{description}</span>
      </span>
    </button>
  );
}
