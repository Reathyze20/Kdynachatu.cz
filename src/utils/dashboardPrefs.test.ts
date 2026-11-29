import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_DASHBOARD_LAYOUT, DEFAULT_DASHBOARD_PREFS, effectiveDashboardLayout, effectiveDashboardPrefs, mergeDashboardPrefs } from "./dashboardPrefs";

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
  const DEFAULT = {
    left: ["now", "important"],
    right: ["cabinScene", "sinceLast", "laterAndFree", "stayForecast", "noticeboard"],
  };

  test("without a stored layout, the default one: today's desktop columns", () => {
    assert.deepEqual(effectiveDashboardLayout(null), DEFAULT);
    assert.deepEqual(effectiveDashboardLayout(undefined), DEFAULT);
    assert.deepEqual(effectiveDashboardLayout({ weather: false }), DEFAULT);
    assert.deepEqual(effectiveDashboardLayout({ layout: null }), DEFAULT);
    assert.deepEqual(DEFAULT_DASHBOARD_LAYOUT, DEFAULT);
  });

  test("a complete stored layout is returned as stored", () => {
    const stored = { left: ["noticeboard", "now", "cabinScene", "important"], right: ["stayForecast", "sinceLast", "laterAndFree"] } as const;
    assert.deepEqual(effectiveDashboardLayout({ layout: { left: [...stored.left], right: [...stored.right] } }), stored);
  });

  test("a missing block is added back to its default column at its default position, or at the end of a shorter column", () => {
    assert.deepEqual(effectiveDashboardLayout({ layout: { left: ["noticeboard"], right: ["now"] } }), {
      left: ["noticeboard", "important"],
      right: ["cabinScene", "sinceLast", "laterAndFree", "stayForecast", "now"],
    });
    assert.deepEqual(effectiveDashboardLayout({ layout: { left: ["now", "important"], right: ["cabinScene", "noticeboard"] } }), {
      left: ["now", "important"],
      right: ["cabinScene", "sinceLast", "laterAndFree", "stayForecast", "noticeboard"],
    });
  });

  test("unknown ids and duplicates are dropped, the first occurrence wins", () => {
    const stored = { left: ["now", "quickLinks", "now"], right: ["important", "now", 7] } as never;
    assert.deepEqual(effectiveDashboardLayout({ layout: stored }), {
      left: ["now"],
      right: ["cabinScene", "sinceLast", "laterAndFree", "stayForecast", "noticeboard", "important"],
    });
  });

  test("a malformed stored layout falls back to the default", () => {
    assert.deepEqual(effectiveDashboardLayout({ layout: "now" } as never), DEFAULT);
    assert.deepEqual(effectiveDashboardLayout({ layout: ["now"] } as never), DEFAULT);
    assert.deepEqual(effectiveDashboardLayout({ layout: { left: "now", right: null } } as never), DEFAULT);
    assert.deepEqual(effectiveDashboardLayout("layout" as never), DEFAULT);
  });
});

describe("mergeDashboardPrefs with a layout (#769)", () => {
  test("a new layout replaces the stored one as a whole, nothing is merged", () => {
    const stored = { weather: false, layout: { left: ["now", "important"], right: ["noticeboard"] } } as const;
    const change = { layout: { left: ["noticeboard"], right: ["now"] } } as const;
    assert.deepEqual(mergeDashboardPrefs(structuredClone(stored) as never, structuredClone(change) as never), {
      weather: false,
      layout: { left: ["noticeboard"], right: ["now"] },
    });
  });

  test("layout: null removes it, so the default layout applies again", () => {
    assert.deepEqual(mergeDashboardPrefs({ weather: false, layout: { left: ["now"], right: [] } }, { layout: null }), { weather: false });
  });
});
