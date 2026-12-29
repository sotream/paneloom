import { useCallback, useEffect, useId, useRef, useState } from "react";
import { ApiError, isAbort } from "../api.js";
import { useEnv } from "../env.js";
import { CSV_ACCEPT, CSV_HINT, csvFileProblem, quoted, replaceFailure } from "../messages.js";
import { ChatTypeIcon, ChevronLeftIcon, FileTextIcon } from "@paneloom/design-system";
import { affectedRows, fileLine, introSentence, keepSentence, stopTitle } from "../replace-model.js";
import type { ReplacePreview, ReplaceResponse, SourceView } from "../types.js";
import { Button, Dialog, DialogBody, DialogFooter, FileInput, Notice } from "../ui/index.js";

const isPreview = (p: unknown): p is ReplacePreview => {
  const o = p as Partial<ReplacePreview> | null;
  return typeof o?.affected === "number" && Array.isArray(o.dashboards) && typeof o.columns === "object" && o.columns !== null;
};

/**
 * "Replace file" of a CSV source: step 1 chooses the file and analyses it (`POST .../csv/preview`, nothing is written), step 2 asks, naming the dashboards
 * and the widgets the new columns would break, and `PUT .../csv?affected=N` replaces it. All state lives here, so a step can send the person back to the other. The two dialogs have their own `key`: the type of a mounted `Dialog` does not change, and each starts with its own focus.
 */
/** A ref for a box with a height bound, and whether its content is taller than it now (re-measured on resize). */
function useScrolls(): [(el: HTMLElement | null) => void, boolean] {
  const [scrolls, setScrolls] = useState(false);
  const observer = useRef<ResizeObserver | undefined>(undefined);
  const ref = useCallback((el: HTMLElement | null) => {
    observer.current?.disconnect();
    if (!el) return;
    const read = () => setScrolls(el.scrollHeight > el.clientHeight + 1);
    read();
    if (typeof ResizeObserver === "undefined") return;
    observer.current = new ResizeObserver(read);
    observer.current.observe(el);
  }, []);
  return [ref, scrolls];
}

export function ReplaceFile({ source, onDone, onGone, onCancel }: { source: SourceView; onDone: (r: ReplaceResponse) => void; onGone: () => void; onCancel: () => void }) {
  const { api } = useEnv();
  const [file, setFile] = useState<File>();
  const [fileError, setFileError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [warning, setWarning] = useState(false);
  const [preview, setPreview] = useState<ReplacePreview>();
  const [analysing, setAnalysing] = useState<AbortController>();
  const [replacing, setReplacing] = useState(false);
  // the list takes a tab stop only while it scrolls, so the keyboard can scroll it (spec: "the list takes keyboard focus when it scrolls")
  const [listRef, listScrolls] = useScrolls();
  const refocusFile = useRef(false);
  const described = useId();

  // after Cancel in the zone its button is gone: focus goes to the file control
  useEffect(() => {
    if (!analysing && !preview && refocusFile.current) {
      refocusFile.current = false;
      document.querySelector<HTMLInputElement>(".pl-dialog input[type=file]")?.focus();
    }
  }, [analysing, preview]);

  const cancel = () => {
    analysing?.abort();
    onCancel();
  };

  async function choose(files: File[]) {
    const problem = csvFileProblem(files);
    setNotice(undefined);
    const picked = files[0];
    if (problem || !picked) {
      setFile(undefined);
      setFileError(problem);
      return;
    }
    setFile(picked);
    setFileError(undefined);
    const ctl = new AbortController();
    setAnalysing(ctl);
    try {
      setPreview(await api.previewCsvReplacement(source.id, picked, ctl.signal));
      setAnalysing(undefined);
    } catch (err) {
      setAnalysing(undefined);
      if (isAbort(err)) {
        refocusFile.current = true;
        return;
      }
      const f = replaceFailure(err);
      if (f.at === "gone") return onGone();
      if (f.at === "file") setFileError(f.text);
      else setNotice(f.text);
    }
  }

  /** "Choose another file": step 1 again, with no file chosen and no request made. */
  const another = () => {
    setPreview(undefined);
    setFile(undefined);
    setFileError(undefined);
    setNotice(undefined);
    setWarning(false);
  };

  async function confirm() {
    if (!file || !preview || replacing) return;
    setReplacing(true);
    setNotice(undefined);
    setWarning(false);
    try {
      onDone(await api.replaceCsv(source.id, file, preview.affected));
    } catch (err) {
      setReplacing(false);
      const fresh = err instanceof ApiError && err.status === 409 && err.code === "widgets_affected" ? err.body?.["preview"] : undefined;
      if (isPreview(fresh)) {
        setPreview(fresh);
        setWarning(true);
        return;
      }
      const f = replaceFailure(err);
      if (f.at === "gone") return onGone();
      if (f.at === "form") return setNotice(f.text);
      // the file (it may have changed on disk) or the source changed: back to step 1
      setPreview(undefined);
      if (f.at === "file") setFileError(f.text);
      else setNotice(f.text);
    }
  }

  if (!preview) {
    return (
      <Dialog key="choose" type="upload" title={`Replace the file of ${quoted(source.name)}`} dirty={!!file} onClose={cancel}>
        <DialogBody>
          <p>{introSentence(source.dashboardCount ?? 0)}</p>
          {notice && <Notice tone="error">{notice}</Notice>}
          <FileInput
            label="CSV file"
            required
            help={CSV_HINT}
            accept={CSV_ACCEPT}
            file={file ?? null}
            uploading={!!analysing}
            onFiles={(files) => void choose(files)}
            onCancel={() => analysing?.abort()}
            {...(fileError !== undefined && { error: fileError })}
          />
        </DialogBody>
        <DialogFooter>
          <Button onClick={cancel}>Cancel</Button>
          <Button variant="primary" disabled>
            Replace file
          </Button>
        </DialogFooter>
      </Dialog>
    );
  }

  const n = preview.dashboards.length;
  const { groups, more } = affectedRows(preview);
  const danger = preview.affected > 0;
  return (
    <Dialog key="confirm" type="confirm" title={`Replace the file of ${quoted(source.name)}?`} describedBy={described} onClose={replacing ? () => undefined : cancel}>
      <DialogBody>
        <div id={described} className="dialog-text replace-confirm">
          <div className="replace-file">
            <FileTextIcon />
            <div className="replace-file__text">
              <p className="replace-file__name pl-t-body-strong">{file?.name}</p>
              <p className="replace-file__meta pl-t-label">{fileLine(preview)}</p>
            </div>
          </div>
          {!danger && <p>{keepSentence(n)}</p>}
          {danger && (
            <>
              <Notice tone="warning" title={stopTitle(preview.affected)} role="none">
                Columns they use are missing or have another type in the new file. You can edit the widgets afterwards.
              </Notice>
              <ul ref={listRef} className="replace-rows" tabIndex={listScrolls ? 0 : undefined} aria-label="Widgets that will stop working">
                {groups.map((g) => (
                  <li key={g.id}>
                    <strong>{g.title}</strong>
                    <ul>
                      {g.rows.map((r) => (
                        <li key={r.id}>
                          <span className="replace-rows__icon">
                            <ChatTypeIcon type={r.type} />
                          </span>
                          <span className="replace-rows__text">
                            <span className="replace-rows__title pl-t-body-strong">{r.title}</span>
                            <span className="replace-rows__reason pl-t-label">{r.reason}</span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
                {more > 0 && <li className="replace-rows__more">{`and ${more.toLocaleString("en-US")} more`}</li>}
              </ul>
            </>
          )}
          <p>The current data will be deleted. This can’t be undone.</p>
        </div>
        {warning && <Notice tone="warning">The affected widgets changed. Check the list and confirm again.</Notice>}
        {notice && <Notice tone="error">{notice}</Notice>}
        {replacing && (
          <p role="status" className="sr-only">
            Replacing the file.
          </p>
        )}
      </DialogBody>
      <DialogFooter
        start={
          <Button variant="link" icon={<ChevronLeftIcon />} onClick={another} disabled={replacing}>
            Choose another file
          </Button>
        }
      >
        <Button onClick={cancel} disabled={replacing} data-autofocus>
          Cancel
        </Button>
        <Button variant={danger ? "danger" : "primary"} onClick={() => void confirm()} disabled={replacing}>
          {replacing ? "Replacing…" : danger ? "Replace file anyway" : "Replace file"}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
