import type { DashboardBlockId, DashboardLayout, DashboardPrefs, DashboardSceneMode } from "../types";

// Preference Přehledu (#681, spec #677). Uložené jsou jen hodnoty, které si uživatel změnil;
// zbytek doplní výchozí: Počasí zapnuté, ostatní přepínatelné bloky vypnuté, scéna animated.

export interface EffectiveDashboardPrefs {
  weather: boolean;
  cabinScene: boolean;
  sinceLast: boolean;
  laterAndFree: boolean;
  stayForecast: boolean;
  regionEvents: boolean;
  noticeboard: boolean;
  sceneMode: DashboardSceneMode;
  simplifiedNoteDismissed: boolean;
}

export const DEFAULT_DASHBOARD_PREFS: Readonly<EffectiveDashboardPrefs> = Object.freeze({
  weather: true,
  cabinScene: false,
  sinceLast: false,
  laterAndFree: false,
  stayForecast: false,
  regionEvents: false,
  noticeboard: false,
  sceneMode: "animated",
  simplifiedNoteDismissed: false,
});

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Složí uložené preference s výchozími. Chybějící klíč, null nebo hodnota špatného typu = výchozí. */
export function effectiveDashboardPrefs(stored: DashboardPrefs | null | undefined): EffectiveDashboardPrefs {
  const result: EffectiveDashboardPrefs = { ...DEFAULT_DASHBOARD_PREFS };
  if (!isPlainObject(stored)) return result;
  for (const key of Object.keys(DEFAULT_DASHBOARD_PREFS) as (keyof EffectiveDashboardPrefs)[]) {
    const value = stored[key];
    if (key === "sceneMode") {
      if (value === "animated" || value === "static") result.sceneMode = value;
    } else if (typeof value === "boolean") {
      result[key] = value;
    }
  }
  return result;
}

/**
 * Sloučí změnu z `PATCH /users/me` s uloženými preferencemi. Klíč s null se smaže (vrátí se na výchozí),
 * null místo celého objektu smaže všechno. Vstup je už ověřený Zod schématem.
 */
export function mergeDashboardPrefs(stored: DashboardPrefs | null | undefined, change: DashboardPrefs | null): DashboardPrefs | null {
  if (change === null) return null;
  const merged: Record<string, unknown> = isPlainObject(stored) ? { ...stored } : {};
  for (const [key, value] of Object.entries(change)) {
    if (value === null) delete merged[key];
    else if (value !== undefined) merged[key] = value;
  }
  return merged as DashboardPrefs;
}

/** Přesouvatelné bloky Přehledu (#769, spec #768). */
export const DASHBOARD_BLOCK_IDS = ["now", "important", "cabinScene", "sinceLast", "laterAndFree", "stayForecast", "noticeboard"] as const satisfies readonly DashboardBlockId[];

/** Výchozí rozložení = dnešní desktop. Frontend ho zrcadlí v `overviewBlocks.ts`. */
export const DEFAULT_DASHBOARD_LAYOUT: Readonly<DashboardLayout> = Object.freeze<DashboardLayout>({
  left: ["now", "important"],
  right: ["cabinScene", "sinceLast", "laterAndFree", "stayForecast", "noticeboard"],
});

const isBlockId = (value: unknown): value is DashboardBlockId => (DASHBOARD_BLOCK_IDS as readonly unknown[]).includes(value);

/**
 * Uložené rozložení po normalizaci: neznámá id a duplicity zahodí (platí první výskyt), chybějící blok
 * vrátí do jeho výchozího sloupce na výchozí pozici (nebo na konec, když je sloupec kratší). Chybějící nebo neplatné = výchozí.
 */
export function effectiveDashboardLayout(stored: DashboardPrefs | null | undefined): DashboardLayout {
  const layout: unknown = isPlainObject(stored) ? stored.layout : null;
  if (!isPlainObject(layout) || !Array.isArray(layout.left) || !Array.isArray(layout.right)) {
    return { left: [...DEFAULT_DASHBOARD_LAYOUT.left], right: [...DEFAULT_DASHBOARD_LAYOUT.right] };
  }
  const seen = new Set<DashboardBlockId>();
  // Známé id projde jen poprvé (seen.add si ho zapamatuje)
  const keep = (ids: unknown[]) => ids.filter((id): id is DashboardBlockId => isBlockId(id) && !seen.has(id) && !!seen.add(id));
  const result: DashboardLayout = { left: keep(layout.left), right: keep(layout.right) };
  for (const side of ["left", "right"] as const) {
    DEFAULT_DASHBOARD_LAYOUT[side].forEach((id, index) => {
      if (!seen.has(id)) result[side].splice(index, 0, id);
    });
  }
  return result;
}
