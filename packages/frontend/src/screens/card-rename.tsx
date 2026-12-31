import { useEffect, useRef, useState } from "react";

/** A card's title (a dashboard's, a source's) as an input: Enter or leaving the field saves (an empty or unchanged value cancels), Escape cancels; focus goes back to the title's link after Enter or Escape. */
export function CardRename({ title, label, maxLength, disabled, className = "title-input--card", onSave, onCancel }: { title: string; label: string; maxLength: number; disabled?: boolean; /** The source page edits in the page title's style. */ className?: string; onSave: (title: string, byKey: boolean) => void; onCancel: (byKey: boolean) => void }) {
  const [draft, setDraft] = useState(title);
  const input = useRef<HTMLInputElement>(null);
  const done = useRef(false);
  useEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, []);
  const t = draft.trim();
  // Enter, then the blur it causes, saves once
  const commit = (byKey: boolean) => {
    if (done.current) return;
    done.current = true;
    if (t === "" || t === title) onCancel(byKey);
    else onSave(t, byKey);
  };
  return (
    <input
      ref={input}
      className={className}
      aria-label={label}
      value={draft}
      disabled={disabled}
      maxLength={maxLength}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        if (document.hasFocus()) commit(false);
      }}
      onKeyDown={(e) => {
        // an Enter or Escape that ends an IME composition is not a save or a cancel
        if (e.nativeEvent.isComposing || e.keyCode === 229) return;
        if (e.key === "Escape") {
          e.preventDefault();
          done.current = true;
          onCancel(true);
        } else if (e.key === "Enter") {
          e.preventDefault();
          commit(true);
        }
      }}
    />
  );
}
