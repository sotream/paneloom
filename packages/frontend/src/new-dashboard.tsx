import { useSyncExternalStore, type ReactNode } from "react";
import { Button } from "@paneloom/design-system";
import { LinkButton } from "./ui/index.js";
import { LAST_SOURCE_KEY, writeStored } from "./chat/model.js";

// ---- a dashboard being created: from the click on a New dashboard button until it is on screen, failed, or there was nothing to create
let busy = false;
const listeners = new Set<() => void>();
export function setCreating(b: boolean): void {
  if (busy === b) return;
  busy = b;
  listeners.forEach((l) => l());
}
export const useCreating = (): boolean =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    () => busy,
  );

/**
 * A button that goes to `#/dashboards/new`. While a dashboard is being created it is a disabled button with a spinner (a second click on the link would make a second
 * dashboard). With `sourceId` the new dashboard starts on that source (the choice the chat panel remembers).
 */
export function NewDashboardButton({ children, variant = "primary", size = "m", icon, sourceId, label, onNavigate, "aria-describedby": describedBy }: { children: string; variant?: "primary" | "secondary"; size?: "m" | "s"; icon?: ReactNode; sourceId?: string; label?: string; onNavigate?: (href: string) => void; "aria-describedby"?: string }) {
  const creating = useCreating();
  if (creating)
    return (
      <Button variant={variant} size={size} disabled aria-busy="true" {...(label && { "aria-label": label })} {...(describedBy && { "aria-describedby": describedBy })} icon={<span className="spinner" aria-hidden="true" />}>
        {children}
      </Button>
    );
  return (
    <LinkButton
      variant={variant}
      size={size}
      icon={icon}
      href="#/dashboards/new"
      {...(label && { "aria-label": label })}
      {...(describedBy && { "aria-describedby": describedBy })}
      onClick={() => {
        if (sourceId) writeStored(LAST_SOURCE_KEY, sourceId);
        setCreating(true);
        onNavigate?.("#/dashboards/new");
      }}
    >
      {children}
    </LinkButton>
  );
}
