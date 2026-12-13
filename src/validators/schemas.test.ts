import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { registerSchema, updateProfileSchema, updateReservationSchema } from "./schemas";

describe("updateReservationSchema.status", () => {
  test("accepts status: backup (409 hint advises setting backup)", () => {
    const result = updateReservationSchema.safeParse({ status: "backup" });
    assert.equal(result.success, true);
  });

  test("still accepts the existing statuses soft and primary", () => {
    assert.equal(updateReservationSchema.safeParse({ status: "soft" }).success, true);
    assert.equal(updateReservationSchema.safeParse({ status: "primary" }).success, true);
  });

  test("rejects an unknown status", () => {
    assert.equal(updateReservationSchema.safeParse({ status: "cancelled" }).success, false);
    assert.equal(updateReservationSchema.safeParse({ status: "" }).success, false);
  });
});

describe("registerSchema.municipalityCode", () => {
  const account = { cabinName: "Chata U Lesa", username: "novak", email: "novak@example.com", password: "Heslo-123456" };

  test("needs a municipality picked from the list, free text is not enough", () => {
    const result = registerSchema.safeParse({ ...account, weatherLocation: "Trebenice" });
    assert.equal(result.success, false);
    assert.equal(result.error?.issues[0].message, "Vyber nejbližší obec ze seznamu.");
  });

  test("accepts a RÚIAN municipality code", () => {
    assert.equal(registerSchema.safeParse({ ...account, municipalityCode: 591866 }).success, true);
  });
});

describe("updateProfileSchema.dashboardPrefs (#681)", () => {
  const full = {
    weather: false,
    cabinScene: true,
    sinceLast: true,
    laterAndFree: true,
    stayForecast: true,
    regionEvents: true,
    noticeboard: true,
    sceneMode: "static",
    simplifiedNoteDismissed: true,
  };

  test("accepts every known key, a partial object, null keys and null as a whole", () => {
    assert.equal(updateProfileSchema.safeParse({ dashboardPrefs: full }).success, true);
    assert.equal(updateProfileSchema.safeParse({ dashboardPrefs: { cabinScene: true } }).success, true);
    assert.equal(updateProfileSchema.safeParse({ dashboardPrefs: { weather: null, sceneMode: null } }).success, true);
    assert.equal(updateProfileSchema.safeParse({ dashboardPrefs: null }).success, true);
    assert.equal(updateProfileSchema.safeParse({ dashboardPrefs: {} }).success, true);
  });

  test("keeps the preferences in the parsed body", () => {
    const result = updateProfileSchema.safeParse({ dashboardPrefs: { sceneMode: "animated", noticeboard: false } });
    assert.deepEqual(result.data?.dashboardPrefs, { sceneMode: "animated", noticeboard: false });
  });

  test("rejects an unknown key", () => {
    const result = updateProfileSchema.safeParse({ dashboardPrefs: { weather: true, quickLinks: true } });
    assert.equal(result.success, false);
  });

  test("rejects a cabinId smuggled into the preferences", () => {
    assert.equal(updateProfileSchema.safeParse({ dashboardPrefs: { cabinId: "cizi-chata" } }).success, false);
  });

  test("rejects a value of the wrong type", () => {
    assert.equal(updateProfileSchema.safeParse({ dashboardPrefs: { weather: "true" } }).success, false);
    assert.equal(updateProfileSchema.safeParse({ dashboardPrefs: { cabinScene: 1 } }).success, false);
    assert.equal(updateProfileSchema.safeParse({ dashboardPrefs: { sceneMode: "hidden" } }).success, false);
    assert.equal(updateProfileSchema.safeParse({ dashboardPrefs: { simplifiedNoteDismissed: "yes" } }).success, false);
    assert.equal(updateProfileSchema.safeParse({ dashboardPrefs: [] }).success, false);
    assert.equal(updateProfileSchema.safeParse({ dashboardPrefs: "weather" }).success, false);
  });
});

describe("updateProfileSchema.dashboardPrefs.layout (#769)", () => {
  const parse = (layout: unknown) => updateProfileSchema.safeParse({ dashboardPrefs: { layout } });
  const ALL = ["now", "important", "cabinScene", "sinceLast", "laterAndFree", "stayForecast", "noticeboard"];

  test("accepts known blocks in both columns, an empty column and null, and keeps the layout", () => {
    assert.deepEqual(parse({ left: ["noticeboard", "now"], right: ["important"] }).data?.dashboardPrefs, { layout: { left: ["noticeboard", "now"], right: ["important"] } });
    assert.equal(parse({ left: [], right: ALL }).success, true);
    assert.equal(parse(null).success, true);
  });

  const invalid: [string, unknown][] = [
    ["an unknown block id", { left: ["now", "weather"], right: [] }],
    ["a duplicate in one column", { left: ["now", "now"], right: [] }],
    ["a duplicate across columns", { left: ["now"], right: ["now"] }],
    ["more than 7 items in a column", { left: [...ALL, "now"], right: [] }],
    ["an unknown key", { left: [], right: [], top: [] }],
    ["a missing column", { left: ["now"] }],
    ["an array instead of an object", ["now"]],
    ["a string instead of a column", { left: "now", right: [] }],
  ];
  for (const [name, layout] of invalid) {
    test(`rejects ${name}`, () => assert.equal(parse(layout).success, false));
  }
});

describe("updateProfileSchema.dashboardPrefs.order (#788)", () => {
  const parse = (dashboardPrefs: unknown) => updateProfileSchema.safeParse({ dashboardPrefs });
  const ALL = ["now", "important", "cabinScene", "sinceLast", "laterAndFree", "stayForecast", "noticeboard"];

  test("accepts known blocks in any order, a partial or empty list and null, and keeps the order", () => {
    assert.deepEqual(parse({ order: ["noticeboard", "now"] }).data?.dashboardPrefs, { order: ["noticeboard", "now"] });
    assert.equal(parse({ order: [...ALL].reverse() }).success, true);
    assert.equal(parse({ order: [] }).success, true);
    assert.equal(parse({ order: null }).success, true);
  });

  test("still accepts the old layout, also next to an order and as null", () => {
    assert.equal(parse({ layout: { left: ["now"], right: ["important"] } }).success, true);
    assert.deepEqual(parse({ order: ALL, layout: null }).data?.dashboardPrefs, { order: ALL, layout: null });
  });

  const invalid: [string, unknown][] = [
    ["an unknown block id", ["now", "weather"]],
    ["a duplicate", ["now", "now"]],
    ["more than 7 items", [...ALL, "now"]],
    ["a string instead of a list", "now"],
    ["an object instead of a list", { left: ["now"], right: [] }],
  ];
  for (const [name, order] of invalid) {
    test(`rejects ${name}`, () => assert.equal(parse({ order }).success, false));
  }
});
