import type { Meta, StoryObj } from "@storybook/react-vite";
import { FormField, PasswordField, TextField } from "@paneloom/design-system";
import { Box, Row } from "./frame.js";
import { PlainSelect } from "./plain-select.js";

const meta = { title: "Forms/FormField", id: "formfield", component: FormField, parameters: { design: { figma: "FormField" } } } satisfies Meta<typeof FormField>;
export default meta;
type Story = StoryObj;

/** The error line has `CircleAlertIcon`. A label, the control and one line: the hint, or the error in its place (never both). `required` sets `aria-required` and adds nothing visible; `optional` adds " (optional)" to the label. */
export const States: Story = {
  render: () => (
    <Row>
      <Box>
        <FormField label="Key" help="Lowercase letters, digits, underscore, up to 32." required>
          {(c) => <TextField {...c} defaultValue="crm" />}
        </FormField>
      </Box>
      <Box>
        <FormField label="Key" help="Lowercase letters, digits, underscore, up to 32." error="Use up to 32 lowercase letters, digits or underscores, starting with a letter." required>
          {(c) => <TextField {...c} defaultValue="CRM" />}
        </FormField>
      </Box>
      <Box>
        <FormField label="Name" required>
          {(c) => <TextField {...c} />}
        </FormField>
      </Box>
      <Box>
        <FormField label="Schema" help="Defaults to public." optional>
          {(c) => <TextField {...c} />}
        </FormField>
      </Box>
      <Box>
        <FormField label="Connection URL" error="Enter the connection URL of the database." required>
          {(c) => <PasswordField {...c} autoComplete="off" />}
        </FormField>
      </Box>
    </Row>
  ),
};

/** The plain select, a read-only input and a native textarea in a field, drawn like a `TextField` by the class `pl-field-native`. */
export const NativeControls: Story = {
  render: () => (
    <Row>
      <Box>
        <FormField label="Currency" help="Used for amounts of this source.">
          {(c) => <PlainSelect field={c} label="Currency" options={["USD", "EUR"]} />}
        </FormField>
      </Box>
      <Box>
        <FormField label="Dashboard" help="A report belongs to one dashboard.">
          {(c) => <input id={c.id} aria-describedby={c["aria-describedby"]} readOnly value="Shop sales" className="pl-field-native pl-field-native--readonly pl-t-control" />}
        </FormField>
      </Box>
      <Box>
        <FormField label="Columns to hide" help="One column per line." optional>
          {(c) => <textarea id={c.id} aria-describedby={c["aria-describedby"]} aria-invalid={c["aria-invalid"]} className="pl-field-native pl-t-control" rows={3} />}
        </FormField>
      </Box>
      <Box>
        <FormField label="Columns to hide" error="Use up to 100 lines of 1 to 128 characters." optional>
          {(c) => <textarea id={c.id} aria-describedby={c["aria-describedby"]} aria-invalid={c["aria-invalid"]} className="pl-field-native pl-t-control" rows={3} defaultValue="x" />}
        </FormField>
      </Box>
    </Row>
  ),
};
