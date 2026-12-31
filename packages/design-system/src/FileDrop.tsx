import { useEffect, useLayoutEffect, useRef, useState, type DragEvent } from "react";
import { Button } from "./Button.js";
import { fieldLabelId, type FieldControlProps } from "./FormField.js";
import { CircleAlertIcon, FileTextIcon, UploadIcon, CloseIcon } from "./icons.js";
import { ProgressBar } from "./WidgetShell.js";

/** "512 B", "2 KB", "1.5 MB": binary units (1 KB is 1024 bytes), one decimal below 10. */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const unit = bytes < 1024 * 1024 ? { n: bytes / 1024, name: "KB" } : { n: bytes / (1024 * 1024), name: "MB" };
  return `${unit.n >= 10 ? Math.round(unit.n) : Math.round(unit.n * 10) / 10} ${unit.name}`;
}

export type FileDropProps = Partial<FieldControlProps> & {
  /** The id of the file input; give it the `id` that `FormField` passes, so the field's label names the input and the group. */
  id: string;
  /** For the file chooser, for example `.csv,text/csv`. There is never `multiple`. */
  accept?: string;
  /** The chosen file (a `File` fits): shows the `selected` state, or `uploading` with `uploading`. */
  file?: { name: string; size: number } | null;
  uploading?: boolean;
  disabled?: boolean;
  /** What is wrong with the file, or why none can be sent (a sentence): shown inside the zone as the one `role="alert"`. An empty string is no error. */
  error?: string | undefined;
  /** Every file dropped or chosen, even more than one: the zone does not judge them, the screen does. */
  onFiles: (files: File[]) => void;
  /** Cancel while uploading. */
  onCancel?: () => void;
};

const carriesFiles = (e: Event | DragEvent) => ((e as DragEvent).dataTransfer?.types ?? []).includes("Files");

/**
 * A drop zone for one file. The control is a native `input type="file"` kept in the layout but visually hidden, with its label drawn as a Button:
 * Enter and Space on it open the chooser, so the zone is operable without a pointer. An error replaces the content of the zone (role="alert"),
 * so give `error` to this component and not to its `FormField`. One polite live region announces a selected file, the start of an upload and a cancel, never the error.
 */
export function FileDrop({ id, accept, file, uploading = false, disabled = false, error, onFiles, onCancel, ...aria }: FileDropProps) {
  const [over, setOver] = useState(false);
  const depth = useRef(0); // dragenter minus dragleave: moving between children never reaches 0
  const [status, setStatus] = useState("");
  const inert = disabled || uploading;
  const hasError = !!error;
  const errorId = `${id}-error`;
  const described = hasError ? errorId : aria["aria-describedby"];

  // A file dropped beside the zone would be opened by the browser, and the page and its form lost.
  useEffect(() => {
    const stop = (e: Event) => {
      if (carriesFiles(e)) e.preventDefault();
    };
    window.addEventListener("dragover", stop);
    window.addEventListener("drop", stop);
    return () => {
      window.removeEventListener("dragover", stop);
      window.removeEventListener("drop", stop);
    };
  }, []);

  // What changes is announced; what is there at the start is not.
  const chosen = useRef(file ? `${file.name}|${file.size}` : "");
  useEffect(() => {
    const now = file ? `${file.name}|${file.size}` : "";
    if (now !== chosen.current && file) setStatus(`${file.name}, ${formatFileSize(file.size)}, ready to upload.`);
    chosen.current = now;
  }, [file]);
  const wasUploading = useRef(uploading);
  useEffect(() => {
    if (uploading && !wasUploading.current && file) setStatus(`Uploading ${file.name}.`);
    wasUploading.current = uploading;
  }, [uploading, file]);
  // "Couldn’t read this file" needs one file to speak of: the chosen one, or the single one handed on just before the error came
  const single = useRef(false);
  const [one, setOne] = useState(false);
  useLayoutEffect(() => {
    if (!error) return;
    setOne(single.current);
    single.current = false;
  }, [error]);
  const titled = !!file || one;
  const take = (files: File[]) => {
    if (files.length === 0) return;
    single.current = files.length === 1;
    onFiles(files);
  };

  const enter = (e: DragEvent) => {
    if (inert || !carriesFiles(e)) return;
    e.preventDefault();
    depth.current += 1;
    setOver(true);
  };
  const leave = () => {
    if (inert) return;
    depth.current = Math.max(0, depth.current - 1);
    if (depth.current === 0) setOver(false);
  };
  const drop = (e: DragEvent) => {
    if (inert || !carriesFiles(e)) return;
    e.preventDefault();
    depth.current = 0;
    setOver(false);
    take([...e.dataTransfer.files]);
  };

  return (
    <div
      role="group"
      aria-labelledby={fieldLabelId(id)}
      aria-describedby={described}
      className="pl-filedrop"
      data-state={hasError ? "error" : undefined}
      data-dragover={over ? "true" : undefined}
      data-disabled={disabled ? "true" : undefined}
      data-uploading={uploading ? "true" : undefined}
      onDragEnter={enter}
      onDragOver={(e) => {
        if (!inert && carriesFiles(e)) e.preventDefault();
      }}
      onDragLeave={leave}
      onDrop={drop}
    >
      <input
        id={id}
        type="file"
        accept={accept}
        disabled={inert}
        aria-describedby={described}
        aria-invalid={hasError ? true : aria["aria-invalid"]}
        aria-required={aria["aria-required"]}
        className="pl-filedrop__input"
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = ""; // choosing the same file again must fire a change
          take(files);
        }}
      />
      {hasError ? (
        <div className="pl-filedrop__row pl-filedrop__row--empty pl-filedrop__row--error">
          <CircleAlertIcon />
          {titled && <p className="pl-filedrop__error pl-t-body-strong">Couldn’t read this file</p>}
          <p id={errorId} role="alert" className={titled ? "pl-filedrop__error pl-t-label" : "pl-filedrop__error pl-t-body-strong"}>
            {error}
          </p>
          <label htmlFor={id} className="pl-button pl-button--secondary pl-button--s pl-t-control pl-filedrop__button">
            {titled ? "Choose another file" : "Choose file"}
          </label>
        </div>
      ) : file ? (
        <>
          <div className="pl-filedrop__row">
            <FileTextIcon />
            <span className={`pl-filedrop__name ${uploading ? "pl-t-body-strong" : "pl-t-control"}`}>{file.name}</span>
            <span className="pl-filedrop__size pl-t-control">{formatFileSize(file.size)}</span>
            {uploading ? (
              <Button
                size="s"
                variant="ghost"
                icon={<CloseIcon />}
                onClick={() => {
                  setStatus("Upload cancelled.");
                  onCancel?.();
                }}
              >
                Cancel
              </Button>
            ) : (
              <label htmlFor={id} className="pl-button pl-button--secondary pl-button--m pl-t-control pl-filedrop__button">
                Choose another file
              </label>
            )}
          </div>
          {uploading && (
            <div role="progressbar" aria-label={`Uploading ${file.name}`} className="pl-filedrop__bar">
              <ProgressBar />
            </div>
          )}
        </>
      ) : (
        <div className="pl-filedrop__row pl-filedrop__row--empty">
          <UploadIcon />
          <span className="pl-filedrop__prompt pl-t-body-strong">Drop a CSV file here, or</span>
          <label htmlFor={id} className="pl-button pl-button--secondary pl-button--s pl-t-control pl-filedrop__button">
            Choose file
          </label>
        </div>
      )}
      {over && !inert && (
        <div className="pl-filedrop__over">
          <UploadIcon />
          <p className="pl-t-body-strong">Drop to upload</p>
          <p className="pl-filedrop__limits pl-t-label">Up to 50 MB · comma, semicolon or tab separated</p>
        </div>
      )}
      <div role="status" aria-live="polite" className="pl-filedrop__status">
        {status}
      </div>
    </div>
  );
}
