/**
 * overviewColumns.ts — rozdělení karet Přehledu do dvou sloupců od 1024 px (#789, spec #787). Čistá funkce bez Reactu.
 * Uživatel určuje jen pořadí priorit, sloupce skládá aplikace podle pevné velikosti karet, ne podle dat.
 */
import type { DashboardBlockId } from "@/api/auth";

/** Karta Přehledu ve sloupcích: přesouvatelné bloky, Visí na tobě (vždy první) a aktivační checklist správce (vždy poslední). */
export type OverviewCard = DashboardBlockId | "hanging" | "activation";

const SMALL = 1;
const MEDIUM = 2;
const LARGE = 3;

/** Relativní velikost karet. Odhad, doladí se při ruční kontrole na cílových obrazovkách (spec #787). */
export const CARD_SIZES: Readonly<Record<OverviewCard, number>> = {
  hanging: SMALL,
  now: MEDIUM,
  important: MEDIUM,
  cabinScene: LARGE,
  sinceLast: SMALL,
  laterAndFree: MEDIUM,
  stayForecast: MEDIUM,
  noticeboard: MEDIUM,
  activation: LARGE,
};

/** Každá karta jde do sloupce s menším součtem velikostí, při shodě vlevo (1. karta tedy vlevo, 2. vpravo). */
export function splitColumns<T>(cards: readonly T[], sizeOf: (card: T) => number): { left: T[]; right: T[] } {
  const left: T[] = [];
  const right: T[] = [];
  let leftSize = 0;
  let rightSize = 0;
  for (const card of cards) {
    if (leftSize <= rightSize) {
      left.push(card);
      leftSize += sizeOf(card);
    } else {
      right.push(card);
      rightSize += sizeOf(card);
    }
  }
  return { left, right };
}
