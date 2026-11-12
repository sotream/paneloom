import { describe, expect, it } from "vitest";
import { CATEGORY_CHARS, CATEGORY_MAX, PERSONAL } from "../src/postgres/introspect.js";

describe("category values: the personal-data list", () => {
  it("matches the column names that suggest personal data", () => {
    for (const n of [
      "email", "E_Mail", "phone", "mobile", "telephone", "tel", "fax", "name", "first_name", "last_name", "full_name", "customer_name", "requester_name", "address", "street", "city",
      "zip", "postal_code", "Zip", "city_name", "ip", "ip_address", "client_ip", "birth_date", "dob", "passport_no", "license", "licence_id", "account_number", "account_no", "salary", "income", "lat", "lon", "geo",
    ])
      expect(PERSONAL.test(n), n).toBe(true);
  });
  it("leaves ordinary category names alone", () => {
    for (const n of ["status", "kind", "metric", "region", "stage", "source", "channel", "priority", "cluster", "host", "owner", "country_code", "tier", "unit", "device_type", "ipad", "capacity", "velocity", "hotel", "template", "platform", "salon", "longest", "nameplate_kind"])
      expect(PERSONAL.test(n), n).toBe(false);
  });
  it("limits are 20 values of 64 characters", () => {
    expect([CATEGORY_MAX, CATEGORY_CHARS]).toEqual([20, 64]);
  });
});
