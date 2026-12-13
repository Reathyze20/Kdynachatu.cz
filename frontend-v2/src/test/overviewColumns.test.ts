import { describe, expect, it } from 'vitest'
import { splitColumns } from '@/features/dashboard/overviewColumns'

// Rozdělení karet Přehledu do dvou sloupců (#789, spec #787, pravidlo upravené při review #796): karty jdou podle
// priority shora do levého (širšího) sloupce, dokud nemá aspoň polovinu součtu velikostí, zbytek vpravo.
const SIZES: Record<string, number> = { a: 1, b: 2, c: 2, d: 3, e: 1, f: 2 }
const split = (cards: string[]) => splitColumns(cards, (card) => SIZES[card])

describe('splitColumns (#789)', () => {
  it('karty jdou podle priority vlevo, dokud levý sloupec nemá aspoň polovinu, zbytek vpravo ve stejném pořadí', () => {
    // součet 8 · b L=2 · c L=4 = polovina, dál vpravo
    expect(split(['b', 'c', 'a', 'f', 'e'])).toEqual({ left: ['b', 'c'], right: ['a', 'f', 'e'] })
  })

  it('karta, přes kterou levý sloupec překročí polovinu, zůstane vlevo (hlavní sloupec je širší)', () => {
    // součet 6 · a L=1 · d L=4 > 3, b jde vpravo
    expect(split(['a', 'd', 'b'])).toEqual({ left: ['a', 'd'], right: ['b'] })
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
