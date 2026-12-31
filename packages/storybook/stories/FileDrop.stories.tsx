import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button, FileDrop, FormField } from "@paneloom/design-system";
import { Box, Row } from "./frame.js";

const meta = { title: "Forms/FileDrop", id: "filedrop", component: FileDrop, parameters: { design: { figma: "FileDrop" } } } satisfies Meta<typeof FileDrop>;
export default meta;
type Story = StoryObj;

const HINT = "Comma, semicolon or tab separated. Up to 50 MB, 1,000,000 rows and 200 columns.";
const FILE = { name: "sales.csv", size: 2150 };

type ZoneProps = { file?: typeof FILE; uploading?: boolean; disabled?: boolean; error?: string; label: string };
function Zone({ label, error, ...rest }: ZoneProps) {
  return (
    <Box>
      <FormField label={label} help={HINT} required>
        {(c) => <FileDrop {...c} accept=".csv,.tsv,text/csv,text/tab-separated-values" onFiles={() => undefined} onCancel={() => undefined} error={error} {...rest} />}
      </FormField>
    </Box>
  );
}

/** Starts a drag over the zone when the story is on screen, so the dragover look can be looked at. */
function Dragging({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const transfer = new DataTransfer();
    transfer.items.add(new File([""], "sales.csv", { type: "text/csv" }));
    ref.current?.querySelector('[role="group"]')?.dispatchEvent(new DragEvent("dragenter", { bubbles: true, cancelable: true, dataTransfer: transfer }));
  }, []);
  return <div ref={ref}>{children}</div>;
}

/** The zone uses the icons `UploadIcon` and `FileTextIcon`. Every state in a row: default, dragover, selected, uploading, error (the message is inside the zone), disabled. */
export const States: Story = {
  render: () => (
    <Row>
      <Zone label="Default" />
      <Dragging><Zone label="Drag over" /></Dragging>
      <Zone label="Selected" file={FILE} />
      <Zone label="Uploading" file={FILE} uploading />
      <Zone label="Error" file={FILE} error="That is not a CSV or TSV file. Choose a file that ends in .csv or .tsv. In a spreadsheet, use Save as and pick CSV." />
      <Zone label="Error, no file" error="Drop one file at a time. Choose the file you want to upload." />
      <Zone label="Disabled" disabled />
    </Row>
  ),
};

/** Works: choose or drop a file, then "Upload" shows the uploading state for a moment; Cancel goes back to the file. Two files at once get the error of the screen. */
export const Interactive: Story = {
  render: function Render() {
    const [file, setFile] = useState<typeof FILE | undefined>();
    const [uploading, setUploading] = useState(false);
    const [error, setError] = useState<string | undefined>();
    return (
      <Box>
        <FormField label="CSV file" help={HINT} required>
          {(c) => (
            <FileDrop
              {...c}
              error={error}
              accept=".csv,.tsv,text/csv,text/tab-separated-values"
              file={file}
              uploading={uploading}
              onFiles={(files) => {
                setError(files.length > 1 ? "Drop one file at a time. Choose the file you want to upload." : undefined);
                if (files.length === 1 && files[0]) setFile({ name: files[0].name, size: files[0].size });
              }}
              onCancel={() => setUploading(false)}
            />
          )}
        </FormField>
        <p style={{ margin: "var(--space-3) 0 0" }}>
          <Button variant="primary" disabled={!file || uploading} onClick={() => setUploading(true)}>Upload</Button>
        </p>
      </Box>
    );
  },
};
