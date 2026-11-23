// A port of update_csvs.rb of AdventureWorks for Postgres (github.com/lorint/AdventureWorks-for-Postgres, commit b474991f),
// which turns Microsoft's AdventureWorks CSV files into files that the port's install.sql can \copy.
//
// Copyright (c) 2020 Polangeles LTD.
//
// All rights reserved.
//
// MIT License.
//
// Permission is hereby granted, free of charge, to any person obtaining a copy
// of this software and associated documentation files (the "Software"), to deal
// in the Software without restriction, including without limitation the rights
// to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
// copies of the Software, and to permit persons to whom the Software is
// furnished to do so, subject to the following conditions:
//
// The above copyright notice and this permission notice shall be included in
// all copies or substantial portions of the Software.
//
// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
// IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
// FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
// AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
// LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
// OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
// THE SOFTWARE.

/** Ruby's String#strip: leading whitespace, and trailing whitespace or NUL. */
const rubyStrip = (s) => s.replace(/^[\t\n\v\f\r ]+/, "").replace(/[\0\t\n\v\f\r ]+$/, "");

/** One field of a `+|` file, as the Ruby script maps it: hierarchyid NULs, XML parts quoted, a tab in a field quoted. */
function field(part, index) {
  part = index === 0 && part === "\u0000" ? "00" : part.replaceAll("\u0000", "");
  if (part[0] === "<" && part.at(-1) === ">") return `"${part}"`;
  if (part[1] === "<" && part.at(-1) === ">") return `"${part.slice(1)}"`;
  return part.includes("\t") ? `"${part}"` : part;
}

/**
 * Converts one CSV file of the AdventureWorks OLTP zip. Returns the new text, or null when the file needs no change
 * (the Ruby script leaves it alone). Pure: it reads and writes nothing.
 */
export function convertCsv(text) {
  const lines = text.split(/(?<=\n)/);
  if (lines.length === 0 || lines[0] === "") return null;
  let first = lines[0];
  let needed = false;
  let pipes = false;
  let cleaning = false;
  if (first.includes("+|")) pipes = needed = cleaning = true;
  if (first.startsWith("﻿")) {
    lines[0] = first = first.slice(1);
    needed = true;
  }
  if (first.includes("&|") || first.includes("\tE6100000010C")) needed = cleaning = true;
  if (!needed) return null;

  let out = "";
  let pending = "";
  for (let line of lines) {
    if (pipes) {
      line = line.replaceAll("|474946383961", "|\\x474946383961").replaceAll('"', '""'); // GIF data as hex
      let end;
      while ((end = line.indexOf("&|")) !== -1) {
        pending += rubyStrip(line.slice(0, end));
        const parts = pending.split("+|");
        while (parts.length > 0 && parts.at(-1) === "") parts.pop(); // Ruby's split drops trailing empty fields
        out += parts.map(field).join("\t") + "\n";
        pending = "";
        line = line.slice(end + 2);
      }
      if (rubyStrip(line) !== "") pending += line.replace(/\r?\n/g, "\\n");
    } else if (cleaning) {
      out += line
        .replaceAll('"', '""')
        .replace(/&\|\n/g, "\n")
        .replace(/&\|\r\n/g, "\n")
        .replaceAll("\tE6100000010C", "\t\\xE6100000010C") // geospatial data as hex
        .replace(/\r\n/g, "\n");
    } else {
      out += line;
    }
  }
  return out;
}
