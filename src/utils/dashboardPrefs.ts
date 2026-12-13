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
  // Starší klient pošle jen layout (#788): uložené order by ho přebilo a jeho změna by se ztratila
  if (isPlainObject(change.layout) && change.order === undefined) delete merged.order;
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

/** Nechá jen známá id, každé poprvé; `seen` si je pamatuje (u rozložení přes oba sloupce). */
const keepFirstKnown = (ids: unknown[], seen: Set<DashboardBlockId>): DashboardBlockId[] =>
  ids.filter((id): id is DashboardBlockId => isBlockId(id) && !seen.has(id) && !!seen.add(id));

/** Chybějící výchozí blok vloží na jeho výchozí pozici, nebo na konec, když je seznam kratší. */
function insertMissing(ids: DashboardBlockId[], defaults: readonly DashboardBlockId[], seen: Set<DashboardBlockId>): DashboardBlockId[] {
  defaults.forEach((id, index) => {
    if (!seen.has(id)) ids.splice(index, 0, id);
  });
  return ids;
}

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
  const left = keepFirstKnown(layout.left, seen);
  const right = keepFirstKnown(layout.right, seen);
  return { left: insertMissing(left, DEFAULT_DASHBOARD_LAYOUT.left, seen), right: insertMissing(right, DEFAULT_DASHBOARD_LAYOUT.right, seen) };
}

/** Výchozí pořadí priorit = dnešní mobilní pořadí (#788, spec #787). */
const DEFAULT_DASHBOARD_ORDER: readonly DashboardBlockId[] = DASHBOARD_BLOCK_IDS;

/**
 * Uložené pořadí priorit po normalizaci (#788): neznámá id a duplicity zahodí (platí první výskyt), chybějící blok
 * vloží na jeho výchozí pozici (nebo na konec, když je seznam kratší). Bez uloženého `order` se převede starý `layout`
 * tak, jak ho Přehled dnes ukazuje na mobilu (levý sloupec, pak pravý); bez obou = výchozí pořadí.
 */
export function effectiveDashboardOrder(stored: DashboardPrefs | null | undefined): DashboardBlockId[] {
  const order: unknown = isPlainObject(stored) ? stored.order : null;
  if (!Array.isArray(order)) {
    // Výchozí rozložení za sebou je výchozí pořadí, takže bez platného layout vyjde výchozí pořadí
    const { left, right } = effectiveDashboardLayout(stored);
    return [...left, ...right];
  }
  const seen = new Set<DashboardBlockId>();
  return insertMissing(keepFirstKnown(order, seen), DEFAULT_DASHBOARD_ORDER, seen);
}

/**
 * Preference, jak je vrací `GET`/`PATCH /users/me` (#788): kdo si pořadí někdy nastavil (`order` nebo starý `layout`),
 * dostane navíc `order` normalizované. Ostatní preference zůstanou, jak jsou uložené (null = nic nenastavil, #681),
 * takže dnešní klient funguje beze změny; chybějící `order` znamená výchozí pořadí.
 */
export function presentDashboardPrefs(stored: unknown): DashboardPrefs | null {
  if (!isPlainObject(stored)) return null;
  const prefs = stored as DashboardPrefs;
  if (!("order" in prefs) && !("layout" in prefs)) return prefs;
  return { ...prefs, order: effectiveDashboardOrder(prefs) };
}
