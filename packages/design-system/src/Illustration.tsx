import { illustrations } from "./illustrations.generated.js";

export type IllustrationName = keyof typeof illustrations;

export type IllustrationProps = {
  /** `paneloom-01` to `paneloom-08` ("Where each illustration goes"). Drawn inline so it follows the theme's colour variables. */
  name: IllustrationName;
};

/** An empty-state drawing at its own size (440 × 240; 07 is 720 × 320, 08 is 240 × 160), never wider than its container. Decoration only: `aria-hidden`, no pointer events. */
export function Illustration({ name }: IllustrationProps) {
  const Drawing = illustrations[name];
  return <Drawing />;
}
