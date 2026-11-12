import { PinFilledIcon } from "./icons.js";

export type ChoiceSourceProps = {
  /** Who made the choice: the AI, or a person (the filled pin marks a person). */
  who: "ai" | "you";
  /** Replaces the default text ("AI", "You"), for example "Set by Ana". The caller builds the sentence. */
  label?: string;
};

/**
 * A small badge that says who made a choice. Its text is its accessible text: it has no role and no `aria-label`, and the pin is decorative.
 * A long label is cut with an ellipsis; the full text is then in the `title`.
 */
export function ChoiceSource({ who, label }: ChoiceSourceProps) {
  const text = label ?? (who === "you" ? "You" : "AI");
  return (
    <span className={`pl-choice-source pl-choice-source--${who} pl-t-label`} {...(label !== undefined && { title: text })}>
      {who === "you" && <PinFilledIcon size={12} />}
      <span className="pl-choice-source__text">{text}</span>
    </span>
  );
}
