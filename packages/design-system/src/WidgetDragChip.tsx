import { ChatTypeIcon } from "./Chat.js";

export type WidgetDragChipProps = { title: string; component: "KpiCard" | "LineChart" | "BarChart" | "DataTable" };

/** What the pointer carries while a widget is moved (Figma 899:5359): the type icon of a change row and the title, one line. Hidden from assistive technology: the canvas announces the move. */
export function WidgetDragChip({ title, component }: WidgetDragChipProps) {
  return (
    <div className="pl-drag-chip" aria-hidden="true">
      <ChatTypeIcon type={component} />
      <span className="pl-drag-chip__title pl-t-title">{title}</span>
    </div>
  );
}
