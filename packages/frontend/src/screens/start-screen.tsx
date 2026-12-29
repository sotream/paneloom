import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { DatabaseIcon, FileTextIcon, IdeaCard, Illustration, MessageBox, SourceChoiceCard } from "@paneloom/design-system";
import { isAbort } from "../api.js";
import { useIdeasMenu } from "../chat/ideas-menu.js";
import { SourceText, SourceTrigger } from "../chat/source-picker.js";
import { useEnv } from "../env.js";
import { useLoad } from "../hooks.js";
import {
  CHAT_NEW_PROMPT,
  DASHBOARD_EMPTY,
  START_CARD_CONNECT,
  START_CARD_UPLOAD,
  START_DATA_HEADING,
  START_DATA_LINE_ADMIN,
  START_DATA_LINE_OTHER,
  START_DESCRIBE_LINE,
  START_IDEA_HEADING,
  START_IDEA_LINE, START_WAITING_LINE,
  START_PLACEHOLDER,
} from "../messages.js";
import type { SourceView, Suggestion } from "../types.js";
import { AddSourceDialog, type AddChoice } from "./Sources.js";
import { beginFirstSource, playFirstSourceIn, playIdeaIn } from "./start-motion.js";

/** The column of the start screen and of the two canvases that share it: `paneloom-07` at 324 × 144 (its own ratio; 432 × 192 on a canvas), the heading, the line, then `children`. */
function Column({ heading, line, lineClass, className, children, rootRef }: { className?: string; heading?: ReactNode; line: ReactNode; lineClass?: string; children?: ReactNode; rootRef?: RefObject<HTMLDivElement | null> }) {
  return (
    <div className={className ? `start ${className}` : "start"} ref={rootRef}>
      <div className="start__art">
        <Illustration name="paneloom-07" />
      </div>
      {heading}
      <p className={lineClass ? `start__line ${lineClass} pl-t-body` : "start__line pl-t-body"}>{line}</p>
      {children}
    </div>
  );
}

/** The ideas of a source as cards, up to four, 2 × 2; nothing (and no space) with no suggestion or when the request fails. A card hands its text to `onPick`; it sends nothing. */
export function IdeaCards({ sourceId, onPick }: { sourceId: string; onPick: (text: string) => void }) {
  const { api } = useEnv();
  const [ideas] = useLoad(
    (s) => (sourceId ? api.suggestions(sourceId, s).catch((e: unknown) => (isAbort(e) ? Promise.reject(e) : { suggestions: [] as Suggestion[] })) : Promise.resolve({ suggestions: [] as Suggestion[] })),
    [sourceId],
  );
  const list = ideas.state === "ok" ? ideas.data.suggestions.slice(0, 4) : [];
  const el = useRef<HTMLDivElement>(null);
  // after a first source, the cards come up one after another (`start-screen-motion`); at any other time this does nothing
  useLayoutEffect(() => {
    if (el.current) playIdeaIn([...el.current.querySelectorAll<HTMLElement>(":scope > *")]);
  }, [list.length > 0]);
  if (list.length === 0) return null;
  return (
    <div className="start__ideas" role="group" aria-label="Ideas" ref={el}>
      {list.map((s) => (
        <IdeaCard key={s.text} text={s.text} type={s.type} onSelect={() => onPick(s.text)} />
      ))}
    </div>
  );
}

/** The canvas of an emptied dashboard that has a conversation ("Start from an idea"): the ideas put their text in the Ask AI panel's box. While the AI waits for an answer (`waiting`) it is the drawing and one line. */
export function IdeaCanvas({ sourceId, waiting = false, onPick }: { sourceId: string; waiting?: boolean; onPick: (text: string) => void }) {
  if (waiting) return <Column className="start--canvas" line={START_WAITING_LINE} lineClass="start__line--waiting" />;
  return (
    <Column className="start--canvas" heading={<h2 className="start__heading pl-t-heading">{START_IDEA_HEADING}</h2>} line={START_IDEA_LINE}>
      <IdeaCards sourceId={sourceId} onPick={onPick} />
    </Column>
  );
}

/** The canvas of an empty dashboard for a person who cannot send. */
export function EmptyForViewer() {
  return <Column className="start--canvas" line={DASHBOARD_EMPTY} />;
}

/** The data step: no source. An admin gets two cards that open the dialogs of the Sources page over the screen; anyone else is told to ask one. */
function DataStep({ admin, onAdded }: { admin: boolean; onAdded: (s: SourceView) => void }) {
  const [adding, setAdding] = useState<AddChoice | null>(null);
  const slots = { csv: useRef<HTMLDivElement>(null), postgres: useRef<HTMLDivElement>(null) };
  const root = useRef<HTMLDivElement>(null);
  return (
    <Column rootRef={root} heading={<h2 className="start__heading pl-t-heading">{START_DATA_HEADING}</h2>} line={admin ? START_DATA_LINE_ADMIN : START_DATA_LINE_OTHER}>
      {admin && (
        <div className="start__cards">
          <div ref={slots.csv} className="start__slot">
            <SourceChoiceCard icon={<FileTextIcon />} title={START_CARD_UPLOAD.title} description={START_CARD_UPLOAD.description} onSelect={() => setAdding("csv")} />
          </div>
          <div ref={slots.postgres} className="start__slot">
            <SourceChoiceCard icon={<DatabaseIcon />} title={START_CARD_CONNECT.title} description={START_CARD_CONNECT.description} onSelect={() => setAdding("postgres")} />
          </div>
        </div>
      )}
      {adding && (
        <AddSourceDialog
          choice={adding}
          keys={[]}
          onDone={(s) => {
            // the cards, heading and line leave from a copy while the describe step comes in under it
            beginFirstSource(root.current);
            setAdding(null);
            onAdded(s);
          }}
          onCancel={() => {
            // Cancel, the close button and Escape return focus to the card that opened the dialog
            const slot = slots[adding === "csv" ? "csv" : "postgres"].current;
            setAdding(null);
            window.setTimeout(() => slot?.querySelector("button")?.focus(), 0);
          }}
        />
      )}
    </Column>
  );
}

/**
 * The describe step: the field with the source trigger inside it, and the ideas under it. The field is the design system's `MessageBox`, named by the heading; Enter
 * sends. A source that cannot change (the dashboard has had a widget) is shown as text in the trigger's place.
 */
function DescribeStep({
  sources,
  source,
  sourceId,
  changeable,
  text,
  onText,
  onSource,
  onAdded,
  onSend,
}: {
  sources: SourceView[];
  source: SourceView | undefined;
  sourceId: string;
  changeable: boolean;
  text: string;
  onText: (t: string) => void;
  onSource: (id: string) => void | Promise<boolean>;
  onAdded?: ((s: SourceView) => void) | undefined;
  onSend: (text: string, plain?: boolean) => void;
}) {
  const headingId = useId();
  // the text an idea card put in the field while the person has not typed since ("The source trigger in the field"); any input makes it the person's own
  const idea = useRef(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => playFirstSourceIn(root.current), []);
  // the field has focus when the step is shown (on opening the page, and after a source was added from the data step)
  useEffect(() => box.current?.focus(), []);
  const menu = useIdeasMenu({
    sourceId,
    text,
    box,
    maxLength: 2000,
    // a field that holds exactly a picked request is an unedited idea, as if it came from a card
    onText: (t, isIdea) => {
      idea.current = isIdea;
      onText(t);
    },
  });
  const pick = (picked: string) => {
    idea.current = true;
    onText(picked);
    const el = box.current;
    el?.focus();
    // the caret goes to the end, after the text is in the field
    window.setTimeout(() => el?.setSelectionRange(picked.length, picked.length), 0);
  };
  // a new source clears the field only when it holds an unedited idea; the same source changes nothing
  // (a move that the server refuses keeps it)
  const choose = (sid: string) => {
    const wasIdea = idea.current;
    void Promise.resolve(onSource(sid)).then((ok) => {
      if (ok === false || !wasIdea || !idea.current) return;
      idea.current = false;
      onText("");
    });
  };
  return (
    <Column rootRef={root} heading={<h2 id={headingId} className="start__heading pl-t-heading">{CHAT_NEW_PROMPT}</h2>} line={START_DESCRIBE_LINE}>
      <div className="start__field">
        <MessageBox
          label={CHAT_NEW_PROMPT}
          labelledBy={headingId}
          placeholder={START_PLACEHOLDER}
          value={text}
          onChange={(t) => {
            idea.current = false;
            onText(t);
          }}
          onSend={() => {
            const t = text.trim();
            if (t) onSend(t, idea.current);
          }}
          textareaRef={box}
          maxLength={2000}
          {...menu.props}
          leading={changeable ? <SourceTrigger sources={sources} sourceId={sourceId} onSource={choose} onAdded={onAdded} /> : source && <SourceText source={source} />}
        />
      </div>
      <IdeaCards sourceId={sourceId} onPick={pick} />
    </Column>
  );
}

/** The start screen: the data step while the person has no source, the describe step once there is one. */
export function StartScreen(p: {
  sources: SourceView[];
  admin: boolean;
  sourceId: string;
  /** The trigger may change the source (a draft, or an empty dashboard whose source is not locked). */
  changeable: boolean;
  text: string;
  onText: (t: string) => void;
  onSource: (id: string) => void | Promise<boolean>;
  onAdded?: ((s: SourceView) => void) | undefined;
  onSend: (text: string, plain?: boolean) => void;
}) {
  if (p.sources.length === 0) return <DataStep admin={p.admin} onAdded={(s) => p.onAdded?.(s)} />;
  return <DescribeStep sources={p.sources} source={p.sources.find((s) => s.id === p.sourceId)} sourceId={p.sourceId} changeable={p.changeable} text={p.text} onText={p.onText} onSource={p.onSource} onAdded={p.onAdded} onSend={p.onSend} />;
}
