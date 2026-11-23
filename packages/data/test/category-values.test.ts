import { describe, expect, it } from "vitest";
import { CATEGORY_CHARS, CATEGORY_MAX, PERSONAL } from "../src/postgres/introspect.js";

describe("category values: the personal-data list", () => {
  it("matches the column names that suggest personal data", () => {
    for (const n of [
      "email", "E_Mail", "phone", "mobile", "telephone", "tel", "fax", "name", "first_name", "last_name", "full_name", "customer_name", "requester_name", "reviewername", "ReviewerName", "reviewer_name", "address", "street", "city",
      "zip", "postal_code", "Zip", "city_name", "ip", "ip_address", "client_ip", "birth_date", "dob", "passport_no", "license", "licence_id", "account_number", "account_no", "salary", "income", "lat", "lon", "geo",
      "subject", "Subject", "body", "email_body", "description", "comment", "comments", "note", "notes", "message", "text", "created_text", "title", "job_title", "summary", "content",
      "owner", "Owner", "lead_owner", "assignee", "agent", "user_agent", "manager", "rep", "sales_rep", "author", "reviewer", "approver", "created_by", "updated_by",
    ])
      expect(PERSONAL.test(n), n).toBe(true);
  });
  it("leaves ordinary category names alone", () => {
    for (const n of ["status", "kind", "metric", "region", "stage", "source", "channel", "priority", "cluster", "host", "country_code", "tier", "unit", "device_type", "ipad", "capacity", "velocity", "hotel", "template", "platform", "salon", "longest", "nameplate_kind", "status", "stage", "kind", "metric", "priority", "channel", "repo", "report_type", "contextual", "subjective", "bodywork", "notebook", "textile", "ownership", "agenda"])
      expect(PERSONAL.test(n), n).toBe(false);
  });
  it("the new groups: free text and people get no values, a status or a stage still does", () => {
    for (const n of ["owner", "subject"]) expect(PERSONAL.test(n), n).toBe(true);
    for (const n of ["status", "stage"]) expect(PERSONAL.test(n), n).toBe(false);
  });
  it("limits are 20 values of 64 characters", () => {
    expect([CATEGORY_MAX, CATEGORY_CHARS]).toEqual([20, 64]);
  });
});
