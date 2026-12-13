import { describe, expect, it } from 'vitest'
import { splitColumns } from '@/features/dashboard/overviewColumns'

// Rozdělení karet Přehledu do dvou sloupců (#789, spec #787): 1. karta vlevo, 2. vpravo, každá další
// do sloupce s menším součtem velikostí, při shodě vlevo.
const SIZES: Record<string, number> = { a: 1, b: 2, c: 2, d: 3, e: 1, f: 2 }
const split = (cards: string[]) => splitColumns(cards, (card) => SIZES[card])

describe('splitColumns (#789)', () => {
  it('první karta jde vlevo, druhá vpravo, další do kratšího sloupce', () => {
    // a(1) L=1 · b(2) R=2 · c(2) L=3 · d(3) R=5 · e(1) L=4 · f(2) L=6
    expect(split(['a', 'b', 'c', 'd', 'e', 'f'])).toEqual({ left: ['a', 'c', 'e', 'f'], right: ['b', 'd'] })
  })

  it('při shodě součtů jde karta vlevo', () => {
    // b(2) L=2 · c(2) R=2 · a(1) L=3
    expect(split(['b', 'c', 'a'])).toEqual({ left: ['b', 'a'], right: ['c'] })
  })

  it('jedna karta je vlevo a pravý sloupec zůstane prázdný; žádná karta = dva prázdné sloupce', () => {
    expect(split(['d'])).toEqual({ left: ['d'], right: [] })
    expect(split([])).toEqual({ left: [], right: [] })
  })

  it('výsledek závisí jen na pořadí a velikostech: stejný vstup dá vždy stejné sloupce, vstup se nemění', () => {
    const cards = ['f', 'e', 'd', 'c']
    const first = split(cards)
    expect(split([...cards])).toEqual(first)
    expect(cards).toEqual(['f', 'e', 'd', 'c'])
    // Jiné pořadí = jiné rozdělení
    expect(split(['c', 'd', 'e', 'f'])).not.toEqual(first)
  })
})
