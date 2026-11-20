import type { ReactNode } from "react";
import { CompactBlock } from "./Frame.js";

/**
 * The top of a card: in the compact view the logo block first, then the heading (the one `h1`) with its subtitle as one animated item.
 * The subtitle shows in the compact view too (Figma 537:15131).
 */
export function Heading({ compact, title, sub }: { compact: boolean; title: string; sub?: string }) {
  return (
    <>
      {compact && <CompactBlock />}
      <div data-form-item="">
        <h1 className="signin-title">{title}</h1>
        {sub && <p className="signin-sub pl-t-body">{sub}</p>}
      </div>
    </>
  );
}

/** The footer line of a card (the last animated item). */
export function Foot({ children }: { children: ReactNode }) {
  return (
    <p className="signin-foot pl-t-label" data-form-item="">
      {children}
    </p>
  );
}
