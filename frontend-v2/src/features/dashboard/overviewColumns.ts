/**
 * overviewColumns.ts — rozdělení karet Přehledu do dvou sloupců od 1024 px (#789, spec #787). Čistá funkce bez Reactu.
 * Uživatel určuje jen pořadí priorit, sloupce skládá aplikace podle pevné velikosti karet, ne podle dat.
 */
import type { DashboardBlockId } from "@/api/auth";

/** Karta Přehledu ve sloupcích: přesouvatelné bloky, Visí na tobě (vždy první) a aktivační checklist správce (vždy poslední). */
export type OverviewCard = DashboardBlockId | "nudges" | "activation";

const SMALL = 1;
const MEDIUM = 2;
const LARGE = 3;

/** Relativní velikost karet. Odhad, doladí se při ruční kontrole na cílových obrazovkách (spec #787). */
export const CARD_SIZES: Readonly<Record<OverviewCard, number>> = {
  nudges: SMALL,
  now: MEDIUM,
  important: MEDIUM,
  cabinScene: LARGE,
  sinceLast: SMALL,
  laterAndFree: MEDIUM,
  stayForecast: MEDIUM,
  noticeboard: MEDIUM,
  activation: LARGE,
};

/** Karty jdou podle priority shora do levého (širšího) sloupce, dokud nemá aspoň polovinu součtu velikostí; zbytek vpravo ve stejném pořadí. */
export function splitColumns<T>(cards: readonly T[], sizeOf: (card: T) => number): { left: T[]; right: T[] } {
  const total = cards.reduce((sum, card) => sum + sizeOf(card), 0);
  let leftSize = 0;
  let cut = 0;
  while (cut < cards.length && leftSize * 2 < total) leftSize += sizeOf(cards[cut++]);
  return { left: cards.slice(0, cut), right: cards.slice(cut) };
}
