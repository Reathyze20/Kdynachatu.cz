import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_DASHBOARD_LAYOUT,
  DEFAULT_DASHBOARD_PREFS,
  effectiveDashboardLayout,
  effectiveDashboardOrder,
  effectiveDashboardPrefs,
  mergeDashboardPrefs,
  presentDashboardPrefs,
} from "./dashboardPrefs";

describe("effectiveDashboardPrefs (#681)", () => {
  test("null and undefined give the defaults: weather on, other blocks off, animated scene, note not dismissed", () => {
    const defaults = {
      weather: true,
      cabinScene: false,
      sinceLast: false,
      laterAndFree: false,
      stayForecast: false,
      regionEvents: false,
      noticeboard: false,
      sceneMode: "animated",
      simplifiedNoteDismissed: false,
    };
    assert.deepEqual(effectiveDashboardPrefs(null), defaults);
    assert.deepEqual(effectiveDashboardPrefs(undefined), defaults);
    assert.deepEqual(DEFAULT_DASHBOARD_PREFS, defaults);
  });

  test("partial preferences override only the stored keys, null keys fall back to the default", () => {
    assert.deepEqual(effectiveDashboardPrefs({ weather: false, cabinScene: true, sceneMode: null }), {
      ...DEFAULT_DASHBOARD_PREFS,
      weather: false,
      cabinScene: true,
    });
  });

  test("full preferences are returned as stored", () => {
    const full = {
      weather: false,
      cabinScene: true,
      sinceLast: true,
      laterAndFree: true,
      stayForecast: true,
      regionEvents: true,
      noticeboard: true,
      sceneMode: "static" as const,
      simplifiedNoteDismissed: true,
    };
    assert.deepEqual(effectiveDashboardPrefs(full), full);
  });

  test("a malformed stored value (not an object, wrong types, unknown keys) falls back to the defaults", () => {
    assert.deepEqual(effectiveDashboardPrefs("weather" as never), DEFAULT_DASHBOARD_PREFS);
    assert.deepEqual(effectiveDashboardPrefs([] as never), DEFAULT_DASHBOARD_PREFS);
    assert.deepEqual(
      effectiveDashboardPrefs({ weather: "no", sceneMode: "hidden", quickLinks: true } as never),
      DEFAULT_DASHBOARD_PREFS,
    );
  });
});

describe("mergeDashboardPrefs (#681)", () => {
  test("a change is merged into the stored preferences, other keys stay", () => {
    assert.deepEqual(mergeDashboardPrefs({ weather: false, cabinScene: true }, { cabinScene: false, sceneMode: "static" }), {
      weather: false,
      cabinScene: false,
      sceneMode: "static",
    });
  });

  test("first change for a user without stored preferences", () => {
    assert.deepEqual(mergeDashboardPrefs(null, { noticeboard: true }), { noticeboard: true });
  });

  test("a null key removes it, so it falls back to the default", () => {
    assert.deepEqual(mergeDashboardPrefs({ weather: false, sceneMode: "static" }, { weather: null }), { sceneMode: "static" });
  });

  test("null as a whole resets everything to the defaults", () => {
    assert.equal(mergeDashboardPrefs({ weather: false }, null), null);
  });

  test("an empty change leaves the stored preferences as they are", () => {
    assert.deepEqual(mergeDashboardPrefs({ weather: false }, {}), { weather: false });
  });
});

describe("effectiveDashboardLayout (#769)", () => {
  const DEFAULT = { left: ["now", "important"], right: ["cabinScene", "sinceLast", "laterAndFree", "stayForecast", "noticeboard"] };
  const effective = (layout: unknown) => effectiveDashboardLayout({ layout } as never);

  test("without a valid stored layout, the default one: today's desktop columns", () => {
    assert.deepEqual(DEFAULT_DASHBOARD_LAYOUT, DEFAULT);
    for (const stored of [null, undefined, { weather: false }, { layout: null }, "layout"]) assert.deepEqual(effectiveDashboardLayout(stored as never), DEFAULT);
    for (const layout of ["now", ["now"], { left: "now", right: null }]) assert.deepEqual(effective(layout), DEFAULT);
  });

  test("a complete stored layout is returned as stored", () => {
    const stored = { left: ["noticeboard", "now", "cabinScene", "important"], right: ["stayForecast", "sinceLast", "laterAndFree"] };
    assert.deepEqual(effective(structuredClone(stored)), stored);
  });

  test("a missing block goes back to its default column at its default position, or to the end of a shorter column", () => {
    assert.deepEqual(effective({ left: ["noticeboard"], right: ["now"] }), {
      left: ["noticeboard", "important"],
      right: ["cabinScene", "sinceLast", "laterAndFree", "stayForecast", "now"],
    });
    assert.deepEqual(effective({ left: ["now", "important"], right: ["cabinScene", "noticeboard"] }), DEFAULT);
  });

  test("unknown ids and duplicates are dropped, the first occurrence wins", () => {
    assert.deepEqual(effective({ left: ["now", "quickLinks", "now"], right: ["important", "now", 7] }), {
      left: ["now"],
      right: ["cabinScene", "sinceLast", "laterAndFree", "stayForecast", "noticeboard", "important"],
    });
  });
});

describe("mergeDashboardPrefs with a layout (#769)", () => {
  test("a new layout replaces the stored one as a whole, null removes it so the default applies", () => {
    const stored = { weather: false, layout: { left: ["now", "important"], right: ["noticeboard"] } } as never;
    assert.deepEqual(mergeDashboardPrefs(stored, { layout: { left: ["noticeboard"], right: ["now"] } }), {
      weather: false,
      layout: { left: ["noticeboard"], right: ["now"] },
    });
    assert.deepEqual(mergeDashboardPrefs(stored, { layout: null }), { weather: false });
  });
});

describe("effectiveDashboardOrder (#788)", () => {
  const DEFAULT = ["now", "important", "cabinScene", "sinceLast", "laterAndFree", "stayForecast", "noticeboard"];

  test("without a stored order or layout, the default order: today's mobile order", () => {
    for (const stored of [null, undefined, "order", [], { weather: false }, { order: null }, { order: "now" }, { layout: null }]) {
      assert.deepEqual(effectiveDashboardOrder(stored as never), DEFAULT);
    }
  });

  test("a complete stored order is returned as stored", () => {
    const order = ["noticeboard", "stayForecast", "now", "cabinScene", "important", "laterAndFree", "sinceLast"] as const;
    assert.deepEqual(effectiveDashboardOrder({ order: [...order] }), order);
  });

  test("unknown ids and duplicates are dropped, the first occurrence wins", () => {
    assert.deepEqual(
      effectiveDashboardOrder({ order: ["noticeboard", "quickLinks", "now", "noticeboard", 7, "important", "cabinScene", "sinceLast", "laterAndFree", "stayForecast"] } as never),
      ["noticeboard", "now", "important", "cabinScene", "sinceLast", "laterAndFree", "stayForecast"],
    );
  });

  test("a missing block goes back to its default position", () => {
    assert.deepEqual(effectiveDashboardOrder({ order: ["noticeboard", "now"] }), [
      "noticeboard", "important", "cabinScene", "sinceLast", "laterAndFree", "stayForecast", "now",
    ]);
    assert.deepEqual(effectiveDashboardOrder({ order: ["important", "laterAndFree", "noticeboard"] }), [
      "now", "important", "cabinScene", "sinceLast", "laterAndFree", "stayForecast", "noticeboard",
    ]);
    assert.deepEqual(effectiveDashboardOrder({ order: [] }), DEFAULT);
  });

  test("without an order, a stored two-column layout becomes left column then right column", () => {
    const layout = { left: ["noticeboard", "now", "cabinScene"], right: ["stayForecast", "important", "sinceLast", "laterAndFree"] };
    assert.deepEqual(effectiveDashboardOrder({ layout } as never), [
      "noticeboard", "now", "cabinScene", "stayForecast", "important", "sinceLast", "laterAndFree",
    ]);
  });

  test("an incomplete layout is read the way the overview shows it today, missing blocks in their default column", () => {
    assert.deepEqual(effectiveDashboardOrder({ layout: { left: ["noticeboard"], right: ["now"] } } as never), [
      "noticeboard", "important", "cabinScene", "sinceLast", "laterAndFree", "stayForecast", "now",
    ]);
  });

  test("a stored order wins over a stored layout", () => {
    const order = ["stayForecast", "now", "important", "cabinScene", "sinceLast", "laterAndFree", "noticeboard"];
    assert.deepEqual(effectiveDashboardOrder({ order, layout: { left: ["noticeboard"], right: ["now"] } } as never), order);
  });
});

describe("mergeDashboardPrefs with an order (#788)", () => {
  const order = ["noticeboard", "now", "important", "cabinScene", "sinceLast", "laterAndFree", "stayForecast"] as const;

  test("a new order replaces the stored one as a whole, null removes it", () => {
    const stored = { weather: false, order: ["now", "important"] } as never;
    assert.deepEqual(mergeDashboardPrefs(stored, { order: [...order] }), { weather: false, order });
    assert.deepEqual(mergeDashboardPrefs(stored, { order: null }), { weather: false });
  });

  test("the new client sends order with layout: null, so the old format disappears", () => {
    const stored = { layout: { left: ["now"], right: ["important"] } } as never;
    assert.deepEqual(mergeDashboardPrefs(stored, { order: [...order], layout: null }), { order });
  });

  test("a layout from an older client without an order replaces the stored order, so its change is not lost", () => {
    const stored = { weather: false, order: [...order] } as never;
    const layout = { left: ["important"], right: ["now"] } as const;
    assert.deepEqual(mergeDashboardPrefs(stored, { layout: { left: [...layout.left], right: [...layout.right] } }), { weather: false, layout });
    // Změna, která na pořadí nesahá, uložené pořadí nechá
    assert.deepEqual(mergeDashboardPrefs(stored, { cabinScene: true }), { weather: false, order, cabinScene: true });
  });
});

describe("presentDashboardPrefs (#788)", () => {
  test("a user who never set anything stays null and preferences without an order or layout stay as stored", () => {
    assert.equal(presentDashboardPrefs(null), null);
    assert.equal(presentDashboardPrefs("weather"), null);
    assert.deepEqual(presentDashboardPrefs({ weather: false, sceneMode: "static" }), { weather: false, sceneMode: "static" });
  });

  test("with a stored order or layout, the normalized order is added and the rest stays as stored", () => {
    const layout = { left: ["important"], right: ["now"] };
    assert.deepEqual(presentDashboardPrefs({ weather: false, layout }), {
      weather: false,
      layout,
      order: ["important", "cabinScene", "sinceLast", "laterAndFree", "stayForecast", "noticeboard", "now"],
    });
    assert.deepEqual(presentDashboardPrefs({ sceneMode: "static", order: ["noticeboard", "now", "noticeboard"] }), {
      sceneMode: "static",
      order: ["noticeboard", "important", "cabinScene", "sinceLast", "laterAndFree", "stayForecast", "now"],
    });
  });
});
