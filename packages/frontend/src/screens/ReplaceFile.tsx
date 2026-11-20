import { useEffect, useId, useRef, useState } from "react";
import { ApiError, isAbort } from "../api.js";
import { useEnv } from "../env.js";
import { CSV_ACCEPT, CSV_HINT, csvFileProblem, quoted, replaceFailure } from "../messages.js";
import { affectedRows, dashboardsSentence, newFileLine, REPLACE_LIST_CAP } from "../replace-model.js";
import type { ReplacePreview, SourceView } from "../types.js";
import { Button, Dialog, DialogBody, DialogFooter, FileInput, Name, Notice } from "../ui/index.js";

const isPreview = (p: unknown): p is ReplacePreview => {
  const o = p as Partial<ReplacePreview> | null;
  return typeof o?.affected === "number" && Array.isArray(o.dashboards) && typeof o.columns === "object" && o.columns !== null;
};

/**
 * "Replace file" of a CSV source: step 1 chooses the file and analyses it (`POST .../csv/preview`, nothing is written), step 2 asks, naming the dashboards
 * and the widgets the new columns would break, and `PUT .../csv?affected=N` replaces it. All state lives here, so a step can send the person back to the other. The two dialogs have their own `key`: the type of a mounted `Dialog` does not change, and each starts with its own focus.
 */
export function ReplaceFile({ source, onDone, onGone, onCancel }: { source: SourceView; onDone: (s: SourceView) => void; onGone: () => void; onCancel: () => void }) {
  const { api } = useEnv();
  const [file, setFile] = useState<File>();
  const [fileError, setFileError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [warning, setWarning] = useState(false);
  const [preview, setPreview] = useState<ReplacePreview>();
  const [analysing, setAnalysing] = useState<AbortController>();
  const [replacing, setReplacing] = useState(false);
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

  async function confirm() {
    if (!file || !preview || replacing) return;
    setReplacing(true);
    setNotice(undefined);
    setWarning(false);
    try {
      onDone((await api.replaceCsv(source.id, file, preview.affected)).source);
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
        </DialogFooter>
      </Dialog>
    );
  }

  const n = preview.dashboards.length;
  const { groups, more } = affectedRows(preview);
  return (
    <Dialog key="confirm" type="confirm" title={`Replace the file of ${quoted(source.name)}?`} describedBy={described} onClose={replacing ? () => undefined : cancel}>
      <DialogBody>
        <div id={described} className="dialog-text">
          <p>{dashboardsSentence(n)}</p>
          {n > 0 && (
            <ul className="dialog-list" tabIndex={0} aria-label="Dashboards on this source">
              {preview.dashboards.slice(0, REPLACE_LIST_CAP).map((d) => (
                <li key={d.id}>
                  <Name>{d.title}</Name>
                </li>
              ))}
              {n > REPLACE_LIST_CAP && <li>{`and ${n - REPLACE_LIST_CAP} more`}</li>}
            </ul>
          )}
          <p className="help">{newFileLine(preview)}</p>
          {preview.affected > 0 && (
            <>
              <p>Widgets that use a column the new file lacks, or has with another type, will show an error until you edit them:</p>
              <ul className="dialog-list" tabIndex={0} aria-label="Affected widgets">
                {groups.map((g) => (
                  <li key={g.id}>
                    <Name>{g.title}</Name>
                    <ul>
                      {g.rows.map((r) => (
                        <li key={r.id}>{r.text}</li>
                      ))}
                    </ul>
                  </li>
                ))}
                {more > 0 && <li>{`and ${more} more`}</li>}
              </ul>
            </>
          )}
        </div>
        {warning && <Notice tone="warning">The affected widgets changed. Check the list and confirm again.</Notice>}
        {notice && <Notice tone="error">{notice}</Notice>}
        {replacing && (
          <p role="status" className="sr-only">
            Replacing the file.
          </p>
        )}
      </DialogBody>
      <DialogFooter>
        <Button onClick={cancel} disabled={replacing}>
          Cancel
        </Button>
        <Button variant="primary" onClick={() => void confirm()} disabled={replacing}>
          Replace file
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
