import { useRef, type ReactNode } from "react";
import { DataNote, noteRoom } from "@paneloom/design-system";
import { useBox } from "../hooks.js";

/**
 * A widget's body and the notes under it, inside the box the shell gives (`noted--fill`: the body's height, whatever the notes). The body part takes
 * what the notes leave (it measures its own box); under `min` px (the widget's minimum) two or more notes are one line, the whole text in its tooltip
 * ("The notes collapse into one line"). Not measured yet: every note on its own line.
 */
export function Noted({ notes, min, children }: { notes: readonly string[]; min: number; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const box = useBox(ref);
  const collapsed = box !== null && noteRoom(box.height, notes.length, min).collapsed;
  return (
    <div className="noted--fill" ref={ref}>
      {children}
      {notes.length > 0 && (
        <div className="data-notes">
          {collapsed ? <DataNote summary={notes.join(" · ")} detail={notes.join("\n")} /> : notes.map((n, i) => <DataNote key={`${i}:${n}`} summary={n} />)}
        </div>
      )}
    </div>
  );
}
