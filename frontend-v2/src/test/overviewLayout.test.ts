import { describe, expect, it } from 'vitest'
import type { DashboardPrefs } from '@/api/auth'
import { effectiveLayout, effectiveOrder } from '@/features/dashboard/overviewBlocks'

// Rozložení Přehledu (#769, spec #768): zrcadlo `effectiveDashboardLayout` v src/utils/dashboardPrefs.ts
describe('effectiveLayout (#769)', () => {
  const DEFAULT = { left: ['now', 'important'], right: ['cabinScene', 'sinceLast', 'laterAndFree', 'stayForecast', 'noticeboard'] }
  const effective = (layout: unknown) => effectiveLayout({ layout } as DashboardPrefs)

  it('bez platného uloženého rozložení vrátí výchozí, tedy dnešní desktop', () => {
    for (const prefs of [null, undefined, { noticeboard: true }]) expect(effectiveLayout(prefs)).toEqual(DEFAULT)
    for (const layout of [null, 'now', { left: 'now', right: null }]) expect(effective(layout)).toEqual(DEFAULT)
  })

  it('úplné uložené rozložení vrátí beze změny', () => {
    const layout = { left: ['noticeboard', 'now', 'cabinScene', 'important'], right: ['stayForecast', 'sinceLast', 'laterAndFree'] }
    expect(effective(structuredClone(layout))).toEqual(layout)
  })

  it('chybějící blok vrátí do výchozího sloupce na výchozí pozici, u kratšího sloupce na konec', () => {
    expect(effective({ left: ['noticeboard'], right: ['now'] })).toEqual({
      left: ['noticeboard', 'important'],
      right: ['cabinScene', 'sinceLast', 'laterAndFree', 'stayForecast', 'now'],
    })
  })

  it('neznámá id a duplicity zahodí, platí první výskyt', () => {
    expect(effective({ left: ['now', 'quickLinks', 'now'], right: ['important', 'now', 7] })).toEqual({
      left: ['now'],
      right: ['cabinScene', 'sinceLast', 'laterAndFree', 'stayForecast', 'noticeboard', 'important'],
    })
  })
})

// Pořadí priorit (#789, spec #787): zrcadlo `effectiveDashboardOrder` v src/utils/dashboardPrefs.ts
describe('effectiveOrder (#789)', () => {
  const DEFAULT = ['now', 'important', 'cabinScene', 'sinceLast', 'laterAndFree', 'stayForecast', 'noticeboard']
  const effective = (prefs: unknown) => effectiveOrder(prefs as DashboardPrefs)

  it('bez uloženého pořadí ani rozložení vrátí výchozí pořadí, tedy dnešní mobil', () => {
    for (const prefs of [null, undefined, { weather: false }, { order: null }, { order: 'now' }, { layout: null }, { order: [] }]) expect(effective(prefs)).toEqual(DEFAULT)
  })

  it('úplné uložené pořadí vrátí beze změny a má přednost před rozložením', () => {
    const order = ['noticeboard', 'stayForecast', 'now', 'cabinScene', 'important', 'laterAndFree', 'sinceLast']
    expect(effective({ order: [...order], layout: { left: ['now'], right: ['important'] } })).toEqual(order)
  })

  it('neznámá id a duplicity zahodí, chybějící blok vloží na jeho výchozí pozici, u kratšího seznamu na konec', () => {
    expect(effective({ order: ['noticeboard', 'quickLinks', 'now', 'noticeboard', 7] })).toEqual(['noticeboard', 'important', 'cabinScene', 'sinceLast', 'laterAndFree', 'stayForecast', 'now'])
  })

  it('bez pořadí převede dvousloupcové rozložení: levý sloupec, pak pravý, chybějící bloky ve výchozím sloupci', () => {
    expect(effective({ layout: { left: ['noticeboard', 'now'], right: ['important'] } })).toEqual(['noticeboard', 'now', 'cabinScene', 'sinceLast', 'laterAndFree', 'stayForecast', 'important'])
  })
})
