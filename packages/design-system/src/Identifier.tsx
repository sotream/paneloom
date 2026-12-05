import { Fragment } from "react";
import { identifierParts } from "./page-table.js";

/** A snake_case name that may break after `_` (a `<wbr>` after each underscore), never inside a word. */
export function Identifier({ children }: { children: string }) {
  return (
    <>
      {identifierParts(children).map((part, i) => (
        <Fragment key={i}>
          {i > 0 && <wbr />}
          {part}
        </Fragment>
      ))}
    </>
  );
}
