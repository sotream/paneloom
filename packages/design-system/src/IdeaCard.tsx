import { ChartBarIcon, ChartLineIcon, HashIcon, Table2Icon } from "./icons.js";

export type IdeaType = "KpiCard" | "LineChart" | "BarChart" | "DataTable";

export type IdeaCardProps = {
  /** The request: the card's text and its accessible name. */
  text: string;
  /** The widget it would build; picks the glyph. */
  type: IdeaType;
  onSelect(): void;
};

const GLYPH: Record<IdeaType, () => React.JSX.Element> = {
  KpiCard: () => <HashIcon />,
  LineChart: () => <ChartLineIcon />,
  // our BarChart draws horizontal bars, so `chart-bar` and not `chart-column`
  BarChart: () => <ChartBarIcon />,
  DataTable: () => <Table2Icon />,
};

/** An idea for a first request (Figma 747:27090): a glyph tile and the request on one line, cut with an ellipsis. One button; the whole text is its `title`. */
export function IdeaCard({ text, type, onSelect }: IdeaCardProps) {
  return (
    <button type="button" className="pl-idea pl-t-body" title={text} onClick={onSelect}>
      <span className="pl-idea__glyph" aria-hidden="true">
        {GLYPH[type]()}
      </span>
      <span className="pl-idea__text">{text}</span>
    </button>
  );
}
