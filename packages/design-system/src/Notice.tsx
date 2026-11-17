import type { ReactNode } from "react";
import { CheckIcon, CircleAlertIcon, TriangleAlertIcon } from "./icons.js";

export type NoticeTone = "info" | "success" | "warning" | "error";

export type NoticeProps = {
  /** `info` (default): a neutral fact. `success`: something worked. `warning`: it partly worked and is still usable. `error`: it failed; say what to do next. */
  tone?: NoticeTone;
  /** A short line above the message (`body-strong`). Optional. */
  title?: string;
  /**
   * Default: `status` for `info` and `success`, `alert` for `warning` and `error`. `none` is for text that is part of the page and present on load (it has no role);
   * `status` or `alert` override the tone's role: say why at the call site.
   */
  role?: "alert" | "status" | "none";
  /** The message. The notice's text is the title and this, nothing else (the icon has no text). */
  children: ReactNode;
};

const ICON = { info: CircleAlertIcon, success: CheckIcon, warning: TriangleAlertIcon, error: CircleAlertIcon } as const;

/**
 * An inline message in a page, a dialog or a panel: not a toast, not a widget state. The tone is the 2 px left edge and the icon (every tone has its own icon,
 * `info` and `error` differ by the edge, the role and the words); the text stays `text-default` and `text-muted`. It has no margin: the container spaces it.
 */
export function Notice({ tone = "info", title, role, children }: NoticeProps) {
  const Icon = ICON[tone];
  const r = role ?? (tone === "warning" || tone === "error" ? "alert" : "status");
  return (
    <div className={`pl-notice pl-notice--${tone}`} role={r === "none" ? undefined : r}>
      <Icon className="pl-icon pl-notice__icon" />
      <div className="pl-notice__text">
        {title && <p className="pl-notice__title pl-t-body-strong">{title}</p>}
        <div className="pl-notice__message pl-t-body">{children}</div>
      </div>
    </div>
  );
}
