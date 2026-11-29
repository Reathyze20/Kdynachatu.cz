/**
 * overviewMove.ts — přesouvání bloků Přehledu v režimu úprav (#771, spec #768). Čisté funkce bez Reactu.
 * Pracuje jen s bloky, které jsou v režimu úprav vidět (`visible`); skryté zůstávají na svém místě v rozložení.
 */
import type { DashboardBlockId, DashboardLayout } from "@/api/auth";

export type Column = keyof DashboardLayout;
const COLUMNS: readonly Column[] = ["left", "right"];
export const isColumn = (id: unknown): id is Column => id === "left" || id === "right";

interface MoveOptions {
  /** Pod 1024 px je jeden seznam: nejdřív levý sloupec, pak pravý. */
  single: boolean;
  visible: (id: DashboardBlockId) => boolean;
}

export const columnOf = (layout: DashboardLayout, id: DashboardBlockId): Column => (layout.left.includes(id) ? "left" : "right");

/** Viditelné bloky v pořadí, ve kterém je uživatel vidí, i s místem v rozložení. */
function sequence(layout: DashboardLayout, id: DashboardBlockId, { single, visible }: MoveOptions) {
  return (single ? COLUMNS : [columnOf(layout, id)]).flatMap((column) =>
    layout[column].flatMap((block, index) => (visible(block) ? [{ block, column, index }] : [])),
  );
}

/**
 * Šipka ↑ (−1) nebo ↓ (+1): blok si vymění místo s viditelným sousedem. Na desktopu jen v rámci sloupce,
 * pod 1024 px i přes hranici sloupců (blok tak přejde do druhého sloupce). Na kraji vrátí `null`.
 */
export function moveBlockStep(layout: DashboardLayout, id: DashboardBlockId, step: -1 | 1, options: MoveOptions): DashboardLayout | null {
  const seq = sequence(layout, id, options);
  const from = seq.findIndex((slot) => slot.block === id);
  const to = seq[from + step];
  if (from < 0 || !to) return null;
  const next = { left: [...layout.left], right: [...layout.right] };
  next[seq[from].column][seq[from].index] = to.block;
  next[to.column][to.index] = id;
  return next;
}

/**
 * Puštění přetaženého bloku nad blok `over` nebo nad sloupec. V rámci sloupce zaujme místo bloku `over`
 * (jako `arrayMove`), v druhém sloupci se vloží před něj, nad druhým sloupcem na jeho konec.
 * Bez cíle, nad sebou samým nebo nad vlastním sloupcem vrátí `null`.
 */
export function dropBlock(layout: DashboardLayout, id: DashboardBlockId, over: DashboardBlockId | Column | null, visible: MoveOptions["visible"]): DashboardLayout | null {
  const from = columnOf(layout, id);
  if (over === null || over === id || over === from) return null;
  const to = isColumn(over) ? over : columnOf(layout, over);
  const shown = layout[to].filter((block) => visible(block) && block !== id);
  // Ve vlastním sloupci index bloku `over` počítaný i s přesouvaným blokem = výsledek arrayMove
  const index = isColumn(over) ? shown.length : (to === from ? layout[to].filter(visible) : shown).indexOf(over);
  const next = { left: layout.left.filter((block) => block !== id), right: layout.right.filter((block) => block !== id) };
  const anchor = shown[index];
  next[to].splice(anchor ? next[to].indexOf(anchor) : next[to].length, 0, id);
  return next;
}

/** Kde blok je mezi viditelnými bloky: na desktopu ve svém sloupci, pod 1024 px v jednom seznamu. */
export function blockPosition(layout: DashboardLayout, id: DashboardBlockId, options: MoveOptions) {
  const seq = sequence(layout, id, options);
  return { column: columnOf(layout, id), index: seq.findIndex((slot) => slot.block === id), count: seq.length };
}

/** „z“ / „ze“ podle výslovnosti počtu (ze dvou, ze čtyř, ze šesti, ze sedmi); bloků je nejvýš sedm. */
const preposition = (count: number) => ([2, 4, 6, 7].includes(count) ? "ze" : "z");

/** Oznámení pro čtečku po přesunu, např. „Blok Počasí na pobyt přesunut, pravý sloupec, pozice 2 ze 4.“ */
export function moveAnnouncement(label: string, { column, index, count }: ReturnType<typeof blockPosition>, single: boolean): string {
  const where = single ? "" : `${column === "left" ? "levý" : "pravý"} sloupec, `;
  return `Blok ${label} přesunut, ${where}pozice ${index + 1} ${preposition(count)} ${count}.`;
}
