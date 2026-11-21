import type { ReactNode } from "react";
import { carried } from "./chat/model.js";
import { LinkButton } from "./ui/index.js";

// ---- the source a source card's Create dashboard opened the draft on: kept in this tab's memory. Reading does not clear it (a StrictMode effect reads twice);
// the next New dashboard press overwrites it, and the first stored draft clears it.
let picked: string | undefined;
/** The source named by the last button that opened a draft, if it has not been stored yet. */
export function draftSourceFromCard(): string | undefined {
  return picked;
}
/** Forgets the card's source: the first request of its draft stored it. */
export function clearDraftSource(): void {
  picked = undefined;
}
/** Sign-out: the tab's draft memory (the card's source, the unsent message and title) goes. */
export function forgetDraftMemory(): void {
  picked = undefined;
  carried.title = "";
  carried.text = "";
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
