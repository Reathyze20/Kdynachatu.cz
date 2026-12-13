/**
 * overviewBlocks.ts — jediné místo, které rozhoduje, které bloky Přehledu jsou vidět (#685, spec #677).
 * Vždy: hlavička, Kdo jede, Důležité a Visí na tobě (prázdné se nevykreslí samy). Banner zazimování,
 * souhrnná chyba, aktivační checklist správce a instalační karta jdou podle situace, bez přepínače.
 * Volitelné bloky podle efektivních preferencí uživatele (`GET /users/me`) a dat; host personalizaci nemá.
 * Pořadí priorit přesouvatelných bloků dává `effectiveOrder` (#789), do sloupců je rozdělí `overviewColumns.ts`.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { authApi, PROFILE_KEY, type DashboardBlockId, type DashboardLayout, type DashboardPrefs, type UserProfile } from "@/api/auth";
import { handleMutationError } from "@/lib/mutationError";
import { isQueuedOffline } from "@/lib/offlineQueue";
import { showToast } from "@/lib/toast";

/** Přepínatelné bloky v pevném pořadí Přehledu. */
export const OVERVIEW_TOGGLES = ["weather", "cabinScene", "sinceLast", "laterAndFree", "stayForecast", "regionEvents", "noticeboard"] as const;
export type OverviewToggle = (typeof OVERVIEW_TOGGLES)[number];
export type OverviewBlocks = Record<OverviewToggle, boolean>;

/** České názvy přepínačů v „Upravit Přehled“ a v Můj profil (#686). */
export const OVERVIEW_TOGGLE_LABELS: Record<OverviewToggle, string> = {
  weather: "Počasí",
  cabinScene: "Scéna chaty",
  sinceLast: "Od minule",
  laterAndFree: "Potom a volno",
  stayForecast: "Počasí na pobyt",
  regionEvents: "Akce v kraji",
  noticeboard: "Nástěnka",
};

/** Bez uložené hodnoty je zapnuté jen Počasí (zrcadlí `effectiveDashboardPrefs` v src/utils/dashboardPrefs.ts). */
export function effectiveToggles(stored: DashboardPrefs | null | undefined): OverviewBlocks {
  const result = Object.fromEntries(OVERVIEW_TOGGLES.map((key) => [key, key === "weather"])) as OverviewBlocks;
  for (const key of OVERVIEW_TOGGLES) {
    const value = stored?.[key];
    if (typeof value === "boolean") result[key] = value;
  }
  return result;
}

/** Výchozí rozložení přesouvatelných bloků = dnešní desktop (#769, zrcadlí `DEFAULT_DASHBOARD_LAYOUT` v src/utils/dashboardPrefs.ts). */
const DEFAULT_LAYOUT: Readonly<Record<keyof DashboardLayout, readonly DashboardBlockId[]>> = {
  left: ["now", "important"],
  right: ["cabinScene", "sinceLast", "laterAndFree", "stayForecast", "noticeboard"],
};
/** Výchozí pořadí priorit = dnešní mobil, tedy výchozí rozložení za sebou (#789, zrcadlí `DEFAULT_DASHBOARD_ORDER`). */
const DEFAULT_ORDER: readonly DashboardBlockId[] = [...DEFAULT_LAYOUT.left, ...DEFAULT_LAYOUT.right];
const BLOCK_IDS: readonly unknown[] = DEFAULT_ORDER;

/** Názvy přesouvatelných bloků v hlavičce režimu úprav (#770, spec #768). */
export const BLOCK_LABELS: Record<DashboardBlockId, string> = { ...OVERVIEW_TOGGLE_LABELS, now: "Na chatě teď", important: "Důležité" };

/** Na chatě teď a Důležité jdou přesunout, ale ne skrýt (spec #677); ostatní bloky mají přepínač se stejným id. */
export const isFixedBlock = (id: DashboardBlockId): id is "now" | "important" => id === "now" || id === "important";

/** Uložení pořadí (#789): s `layout: null`, ať starý formát postupně zmizí a v cache nezůstane vedle nového pořadí. */
export const orderChange = (order: DashboardBlockId[]): DashboardPrefs => ({ order, layout: null });

/** Vrácený skrytý blok se zapne a zařadí na konec pořadí (#789, dřív pravého sloupce #770). */
export function showBlockChange(order: DashboardBlockId[], id: OverviewToggle & DashboardBlockId): DashboardPrefs {
  return { [id]: true, ...orderChange([...order.filter((other) => other !== id), id]) };
}

/**
 * Uložené rozložení po normalizaci (zrcadlí `effectiveDashboardLayout`): neznámá id a duplicity zahodí,
 * chybějící blok vrátí do výchozího sloupce na výchozí pozici. Chybějící nebo neplatné = výchozí.
 */
export function effectiveLayout(stored: DashboardPrefs | null | undefined): DashboardLayout {
  const layout = stored?.layout;
  if (!layout || !Array.isArray(layout.left) || !Array.isArray(layout.right)) {
    return { left: [...DEFAULT_LAYOUT.left], right: [...DEFAULT_LAYOUT.right] };
  }
  const seen = new Set<unknown>();
  // Známé id projde jen poprvé (seen.add si ho zapamatuje)
  const keep = (ids: unknown[]) => ids.filter((id): id is DashboardBlockId => BLOCK_IDS.includes(id) && !seen.has(id) && !!seen.add(id));
  const result: DashboardLayout = { left: keep(layout.left), right: keep(layout.right) };
  for (const side of ["left", "right"] as const) {
    DEFAULT_LAYOUT[side].forEach((id, index) => {
      if (!seen.has(id)) result[side].splice(index, 0, id);
    });
  }
  return result;
}

/**
 * Uložené pořadí priorit po normalizaci (zrcadlí `effectiveDashboardOrder`): neznámá id a duplicity zahodí, chybějící blok
 * vloží na výchozí pozici. Bez pořadí převede starý `layout` (levý sloupec, pak pravý); bez obou = výchozí pořadí.
 */
export function effectiveOrder(stored: DashboardPrefs | null | undefined): DashboardBlockId[] {
  const order: unknown = stored?.order;
  if (!Array.isArray(order)) {
    const { left, right } = effectiveLayout(stored);
    return [...left, ...right];
  }
  const seen = new Set<unknown>();
  const result = order.filter((id): id is DashboardBlockId => BLOCK_IDS.includes(id) && !seen.has(id) && !!seen.add(id));
  DEFAULT_ORDER.forEach((id, index) => {
    if (!seen.has(id)) result.splice(index, 0, id);
  });
  return result;
}

interface OverviewInput {
  isGuest: boolean;
  prefs: DashboardPrefs | null | undefined;
  /** Je nejbližší pobyt v okně předpovědi (7 dní před příjezdem)? */
  hasStayForecast: boolean;
  /** Je co říct „Od minule“: poslední pobyt existuje a na chatě teď nikdo není. */
  hasSinceLast: boolean;
}

/** Host má výchozí stav bez personalizace (z volitelných bloků jen Počasí); ostatní podle preferencí a dat. */
export function overviewBlocks({ isGuest, prefs, hasStayForecast, hasSinceLast }: OverviewInput): OverviewBlocks {
  const toggles = effectiveToggles(isGuest ? null : prefs);
  return { ...toggles, stayForecast: toggles.stayForecast && hasStayForecast, sinceLast: toggles.sinceLast && hasSinceLast };
}

/** Uložené preference Přehledu přihlášeného uživatele; sdílí dotaz s profilem. Host je nenačítá. */
export function useDashboardPrefs(enabled: boolean): DashboardPrefs | null | undefined {
  const { data } = useQuery({
    queryKey: PROFILE_KEY,
    queryFn: authApi.getMe,
    enabled,
    staleTime: 60_000,
  });
  return data?.dashboardPrefs;
}

const PREFS_MUTATION_KEY = ["dashboardPrefs"] as const;

/**
 * Uloží změnu preferencí Přehledu (#686). Optimisticky: Přehled, režim úprav i profil čtou stejný dotaz,
 * takže se změna projeví všude hned. Při chybě serveru se vrátí původní stav a ukáže se toast;
 * změna uložená do offline fronty zůstane (odešle se po připojení).
 */
export function useUpdateDashboardPrefs({ quiet = false } = {}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: PREFS_MUTATION_KEY,
    mutationFn: authApi.updateDashboardPrefs,
    // null = výchozí stav všeho (Obnovit výchozí, #770)
    onMutate: async (change: DashboardPrefs | null) => {
      await queryClient.cancelQueries({ queryKey: PROFILE_KEY });
      const previous = queryClient.getQueryData<UserProfile>(PROFILE_KEY);
      queryClient.setQueryData<UserProfile>(PROFILE_KEY, (old) => old && { ...old, dashboardPrefs: change && { ...old.dashboardPrefs, ...change } });
      return { previous };
    },
    onError: (error: Error, _change, context) => {
      if (!isQueuedOffline(error)) queryClient.setQueryData(PROFILE_KEY, context?.previous);
      // `quiet`: změna na pozadí (přenos volby ze zařízení, #687), o které uživatel neví
      if (!quiet) handleMutationError("Nastavení Přehledu se nepodařilo uložit")(error);
    },
    // Až doběhne poslední z rychle po sobě odeslaných změn, srovná se stav se serverem
    onSettled: () => {
      if (queryClient.isMutating({ mutationKey: PREFS_MUTATION_KEY }) <= 1) void queryClient.invalidateQueries({ queryKey: PROFILE_KEY });
    },
  });
}

/** Obnovit výchozí (#770): rozložení i viditelnost na výchozí, bez dialogu; toast nabídne Vrátit předchozí preference. */
export function useResetOverview() {
  const prefs = useDashboardPrefs(/* enabled */ true);
  const { mutate } = useUpdateDashboardPrefs();
  return () => {
    const previous = prefs ?? null;
    mutate(null);
    showToast({ title: "Rozložení obnoveno.", action: { label: "Vrátit", onClick: () => mutate(previous) } }, "success");
  };
}
