export type CountBadgeProps = {
  /** A whole number. 0 or less draws nothing; 100 or more draws "99+". */
  count: number;
  className?: string;
};

/**
 * The count mark of a nav item or a tab: 16 px high, at least 16 px wide, rounded by half its height, `surface-inverse` with the digits in `text-inverse`.
 * It is `aria-hidden`: the control it sits in names the count in its own label (`countLabel`), read once with the label.
 */
export function CountBadge({ count, className }: CountBadgeProps) {
  if (count <= 0) return null;
  return (
    <span className={["pl-count-badge", "pl-t-caption", className].filter(Boolean).join(" ")} aria-hidden="true">
      {count >= 100 ? "99+" : count}
    </span>
  );
}
