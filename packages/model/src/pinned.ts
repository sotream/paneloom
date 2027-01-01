import { PINNED_PATH } from "@paneloom/catalog";

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

/** Deep equality of parsed JSON values; an absent value equals only another absent value. */
function same(a: unknown, b: unknown): boolean {
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((x, i) => same(x, b[i]));
  if (isObj(a)) {
    if (!isObj(b)) return false;
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every((k) => Object.hasOwn(b, k) && same(a[k], b[k]));
  }
  return Object.is(a, b);
}

/** The pinned paths of a widget (as the validator accepts them); anything else reads as no pins. */
export function readPinned(widget: unknown): string[] {
  const list = isObj(widget) ? widget["pinned"] : undefined;
  return Array.isArray(list) ? list.filter((p): p is string => typeof p === "string" && PINNED_PATH.test(p)) : [];
}

const segments = (path: string): [string, string] => {
  const [, parent, key] = path.split("/") as [string, string, string];
  return [parent, key];
};

/** A copy of the widget without `pinned` and `unasked`: the model never writes either (`unasked` is the code's own mark, `asked-filters`). */
export function stripPinned<T>(widget: T): T {
  if (!isObj(widget) || !("pinned" in widget || "unasked" in widget)) return widget;
  const { pinned: _pinned, unasked, ...rest } = widget;
  void _pinned;
  void unasked;
  return rest as T;
}

const COLUMN_POLARITY = /^\/props\/columns\/([^/]+)\/polarity$/;
const columnOf = (widget: Obj, field: string): Obj | undefined => {
  const props = widget["props"];
  const columns = isObj(props) ? props["columns"] : undefined;
  return Array.isArray(columns) ? columns.find((c): c is Obj => isObj(c) && c["field"] === field) : undefined;
};

/**
 * Puts every pinned path of `before` back into the model's `candidate` and gives `candidate` the old `pinned`.
 * `restored` lists the pinned paths whose value the candidate had changed: paths only, never values.
 * A pinned path that `before` lacks is removed from the candidate.
 * A pinned column polarity goes back to the candidate's column with the same `field`; when the candidate no longer
 * has that column as a delta column there is nothing to restore and the pin is dropped from the kept `pinned`.
 */
export function restorePinned(before: unknown, candidate: Obj): { widget: Obj; restored: string[] } {
  const old = isObj(before) ? before : {};
  const pins = readPinned(old);
  const widget: Obj = stripPinned(structuredClone(candidate));
  const restored: string[] = [];
  const dropped = new Set<string>();
  for (const path of pins) {
    const column = COLUMN_POLARITY.exec(path);
    if (column) {
      const field = column[1]!;
      const target = columnOf(widget, field);
      if (!target || target["type"] !== "delta") {
        dropped.add(path);
        continue;
      }
      const oldValue = columnOf(old, field)?.["polarity"];
      if (!same(oldValue, target["polarity"])) restored.push(path);
      if (oldValue === undefined) delete target["polarity"];
      else target["polarity"] = structuredClone(oldValue);
      continue;
    }
    const [parent, key] = segments(path);
    const oldParent = old[parent];
    const oldValue = isObj(oldParent) ? oldParent[key] : undefined;
    const candParent = widget[parent];
    const candValue = isObj(candParent) ? candParent[key] : undefined;
    if (!same(oldValue, candValue)) restored.push(path);
    if (oldValue === undefined) {
      if (isObj(candParent)) delete candParent[key];
    } else {
      const target = isObj(candParent) ? candParent : (widget[parent] = {} as Obj);
      target[key] = structuredClone(oldValue);
    }
  }
  if (Array.isArray(old["pinned"])) widget["pinned"] = (old["pinned"] as unknown[]).filter((p) => typeof p !== "string" || !dropped.has(p));
  return { widget, restored };
}
