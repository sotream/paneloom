import { describe, expect, it } from "vitest";
import { idLikeColumns } from "../src/index.js";
import type { SchemaTable } from "../src/types.js";

const table = (cols: [string, string][], name = "tickets"): SchemaTable => ({ name, kind: "table", columns: cols.map(([n, type]) => ({ name: n, type: type as never, nativeType: type, nullable: false })) });

describe("idLikeColumns", () => {
  it("takes the explicit id forms, in schema order, and leaves the rest", () => {
    const t = table([["id", "number"], ["ticket_no", "text"], ["order_number", "text"], ["customer_id", "number"], ["identity", "text"], ["valid", "boolean"], ["created_at", "timestamp"], ["invoice_code", "text"]]);
    expect(idLikeColumns(t)).toEqual(["id", "ticket_no", "order_number"]);
    expect(idLikeColumns(t, [], ["id"])).toEqual(["ticket_no", "order_number", "customer_id"]);
  });
  it("the bare names order, ticket and invoice are not signals; ticket_ order_ invoice_ plus ref/code/no/id are", () => {
    expect(idLikeColumns(table([["order", "number"], ["ticket", "text"], ["invoice", "text"]]))).toEqual([]);
    expect(idLikeColumns(table([["ticket_ref", "text"], ["order_code", "text"], ["invoice_no", "text"], ["order_id", "number"]]))).toEqual(["ticket_ref", "order_code", "invoice_no"]);
    expect(idLikeColumns(table([["ticket_title", "text"], ["order_total", "number"], ["grid", "number"], ["video", "text"]]))).toEqual([]);
  });
  it("names are compared in lower case, and uuid, _uuid, _num count", () => {
    expect(idLikeColumns(table([["ID", "number"], ["Ticket_No", "text"], ["uuid", "text"], ["row_uuid", "text"]]))).toEqual(["ID", "Ticket_No", "uuid"]);
    expect(idLikeColumns(table([["case_num", "text"]]))).toEqual(["case_num"]);
  });
  it("only text and number columns", () => {
    expect(idLikeColumns(table([["flag_id", "boolean"], ["row_id", "date"], ["blob_id", "other"], ["ok_id", "number"]]))).toEqual(["ok_id"]);
  });
  it("never a hidden column: as column, table.column or *.column, by the default redaction pattern, or by the denylist", () => {
    const t = table([["ticket_no", "text"], ["token_id", "text"], ["customer_name_id", "text"], ["owner_id", "number"], ["order_no", "text"]]);
    expect(idLikeColumns(t, ["ticket_no"])).toEqual(["order_no"]);
    expect(idLikeColumns(t, ["tickets.ticket_no"])).toEqual(["order_no"]);
    expect(idLikeColumns(t, ["*.ticket_no"])).toEqual(["order_no"]);
    expect(idLikeColumns(t, ["other.ticket_no"])).toEqual(["ticket_no", "order_no"]); // another table's column is not this one
    // token_id: the default redaction pattern; customer_name_id and owner_id: the category-values denylist
    expect(idLikeColumns(t)).toEqual(["ticket_no", "order_no"]);
  });
  it("at most three", () => {
    expect(idLikeColumns(table([["a_id", "number"], ["b_id", "number"], ["c_id", "number"], ["d_id", "number"]]))).toEqual(["a_id", "b_id", "c_id"]);
  });
});
