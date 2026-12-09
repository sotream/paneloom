import type { Meta, StoryObj } from "@storybook/react-vite";
import { JobState } from "@paneloom/design-system";
import { Row } from "./frame.js";

const meta = { title: "Feedback/JobState", id: "jobstate", component: JobState, parameters: { design: { figma: "JobState" } } } satisfies Meta<typeof JobState>;
export default meta;
type Story = StoryObj;

/** The four variants: a 20 px chip on `surface-sunken`, a 6 px dot (hidden from assistive technology) and the word, always shown. `paused` has a hollow `text-muted` dot and `text-muted` text. A report uses `ok`, `error` and `paused` only. */
export const Variants: Story = {
  render: () => (
    <Row>
      <JobState state="ok" />
      <JobState state="triggered" />
      <JobState state="error" />
      <JobState state="paused" />
    </Row>
  ),
};
