import { describe, expect, it } from 'vitest'
import type { DashboardPrefs } from '@/api/auth'
import { effectiveLayout } from '@/features/dashboard/overviewBlocks'

// Rozložení Přehledu (#769, spec #768): zrcadlo `effectiveDashboardLayout` v src/utils/dashboardPrefs.ts
describe('effectiveLayout (#769)', () => {
  const DEFAULT = {
    left: ['now', 'important'],
    right: ['cabinScene', 'sinceLast', 'laterAndFree', 'stayForecast', 'noticeboard'],
  }

  it('bez uloženého rozložení vrátí výchozí, tedy dnešní desktop', () => {
    expect(effectiveLayout(null)).toEqual(DEFAULT)
    expect(effectiveLayout(undefined)).toEqual(DEFAULT)
    expect(effectiveLayout({ noticeboard: true })).toEqual(DEFAULT)
    expect(effectiveLayout({ layout: null })).toEqual(DEFAULT)
  })

  it('úplné uložené rozložení vrátí beze změny', () => {
    const layout = { left: ['noticeboard', 'now', 'cabinScene', 'important'], right: ['stayForecast', 'sinceLast', 'laterAndFree'] } as DashboardPrefs['layout']
    expect(effectiveLayout({ layout })).toEqual(layout)
  })

  it('chybějící blok vrátí do výchozího sloupce na výchozí pozici, u kratšího sloupce na konec', () => {
    expect(effectiveLayout({ layout: { left: ['noticeboard'], right: ['now'] } })).toEqual({
      left: ['noticeboard', 'important'],
      right: ['cabinScene', 'sinceLast', 'laterAndFree', 'stayForecast', 'now'],
    })
  })

  it('neznámá id a duplicity zahodí, platí první výskyt', () => {
    const layout = { left: ['now', 'quickLinks', 'now'], right: ['important', 'now', 7] } as unknown as DashboardPrefs['layout']
    expect(effectiveLayout({ layout })).toEqual({
      left: ['now'],
      right: ['cabinScene', 'sinceLast', 'laterAndFree', 'stayForecast', 'noticeboard', 'important'],
    })
  })

  it('poškozené uložené rozložení nahradí výchozím', () => {
    expect(effectiveLayout({ layout: 'now' } as unknown as DashboardPrefs)).toEqual(DEFAULT)
    expect(effectiveLayout({ layout: { left: 'now', right: null } } as unknown as DashboardPrefs)).toEqual(DEFAULT)
  })
})
