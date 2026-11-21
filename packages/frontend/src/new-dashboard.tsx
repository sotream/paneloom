import type { ReactNode } from "react";
import { LinkButton } from "./ui/index.js";

// ---- the source a source card's Create dashboard opened the draft on: kept in this tab's memory until the draft takes it (the top bar's New dashboard sets none)
let picked: string | undefined;
/** The source named by the button that opened the draft, once. */
export function takeDraftSource(): string | undefined {
  const s = picked;
  picked = undefined;
  return s;
}

/**
 * A button that goes to `#/dashboards/new`. It sends nothing (the draft stores on its first request), so it has no busy state. With `sourceId` the draft starts
 * on that source.
 */
export function NewDashboardButton({ children, variant = "primary", size = "m", icon, sourceId, label, onNavigate, "aria-describedby": describedBy }: { children: string; variant?: "primary" | "secondary"; size?: "m" | "s"; icon?: ReactNode; sourceId?: string; label?: string; onNavigate?: (href: string) => void; "aria-describedby"?: string }) {
  return (
    <LinkButton
      variant={variant}
      size={size}
      icon={icon}
      href="#/dashboards/new"
      {...(label && { "aria-label": label })}
      {...(describedBy && { "aria-describedby": describedBy })}
      onClick={() => {
        picked = sourceId;
        onNavigate?.("#/dashboards/new");
      }}
    >
      {children}
    </LinkButton>
  );
}
