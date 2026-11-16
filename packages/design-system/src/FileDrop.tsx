import { useEffect, useRef, useState, type DragEvent } from "react";
import { Button } from "./Button.js";
import { fieldLabelId, type FieldControlProps } from "./FormField.js";
import { FileTextIcon, UploadIcon } from "./icons.js";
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
  /** Every file dropped or chosen, even more than one: the zone does not judge them, the screen does. */
  onFiles: (files: File[]) => void;
  /** Cancel while uploading. */
  onCancel?: () => void;
};

const carriesFiles = (e: Event | DragEvent) => ((e as DragEvent).dataTransfer?.types ?? []).includes("Files");

/**
 * A drop zone for one file. The control is a native `input type="file"` kept in the layout but visually hidden, with its label drawn as a Button:
 * Enter and Space on it open the chooser, so the zone is operable without a pointer. The text of an error is the `FormField` line under the zone.
 * One polite live region inside announces a selected file, the start of an upload, a cancel and the error.
 */
export function FileDrop({ id, accept, file, uploading = false, disabled = false, state = "default", onFiles, onCancel, ...aria }: FileDropProps) {
  const [over, setOver] = useState(false);
  const depth = useRef(0); // dragenter minus dragleave: moving between children never reaches 0
  const [status, setStatus] = useState("");
  const inert = disabled || uploading;
  const described = aria["aria-describedby"];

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
  const announced = useRef("");
  useEffect(() => {
    // the error text is the description line; it is read from there after every render, so a new message is announced too
    const text = state === "error" && described ? (document.getElementById(described)?.textContent ?? "") : "";
    if (text !== "" && text !== announced.current) setStatus(text);
    announced.current = text;
  });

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
    const files = [...e.dataTransfer.files];
    if (files.length > 0) onFiles(files);
  };

  return (
    <div
      role="group"
      aria-labelledby={fieldLabelId(id)}
      aria-describedby={described}
      className="pl-filedrop"
      data-state={state === "error" ? "error" : undefined}
      data-dragover={over ? "true" : undefined}
      data-disabled={disabled ? "true" : undefined}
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
        aria-invalid={aria["aria-invalid"]}
        aria-required={aria["aria-required"]}
        className="pl-filedrop__input"
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = ""; // choosing the same file again must fire a change
          if (files.length > 0) onFiles(files);
        }}
      />
      {file ? (
        <>
          <div className="pl-filedrop__row">
            <FileTextIcon />
            <span className="pl-filedrop__name pl-t-control">{file.name}</span>
            <span className="pl-filedrop__size pl-t-control">{formatFileSize(file.size)}</span>
            {uploading ? (
              <Button
                size="s"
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
          <span className="pl-filedrop__prompt pl-t-control">Drop a CSV file here, or</span>
          <label htmlFor={id} className="pl-button pl-button--secondary pl-button--m pl-t-control pl-filedrop__button">
            Choose file
          </label>
        </div>
      )}
      <div role="status" aria-live="polite" className="pl-filedrop__status">
        {status}
      </div>
    </div>
  );
}
