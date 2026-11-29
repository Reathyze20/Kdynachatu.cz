import { describe, expect, it } from 'vitest'
import type { DashboardBlockId, DashboardLayout } from '@/api/auth'
import { blockPosition, dropBlock, moveAnnouncement, moveBlockStep } from '@/features/dashboard/overviewMove'

// Přesouvání bloků Přehledu (#771, spec #768): šipky ↑ ↓ a přetažení. Skryté bloky se přeskakují.
const LAYOUT: DashboardLayout = { left: ['now', 'important'], right: ['cabinScene', 'sinceLast', 'laterAndFree', 'noticeboard'] }
const visible = (id: DashboardBlockId) => id !== 'sinceLast'
const desktop = { single: false, visible }
const mobile = { single: true, visible }

describe('moveBlockStep (#771)', () => {
  it('na desktopu posune blok v rámci sloupce a skrytý blok přeskočí; vstup nemění', () => {
    const layout = structuredClone(LAYOUT)
    expect(moveBlockStep(layout, 'laterAndFree', -1, desktop)).toEqual({ left: ['now', 'important'], right: ['laterAndFree', 'sinceLast', 'cabinScene', 'noticeboard'] })
    expect(moveBlockStep(layout, 'now', 1, desktop)).toEqual({ left: ['important', 'now'], right: LAYOUT.right })
    expect(layout).toEqual(LAYOUT)
  })

  it('na první pozici nejde nahoru a na poslední dolů; na desktopu to platí pro každý sloupec zvlášť', () => {
    for (const [id, step] of [['now', -1], ['important', 1], ['cabinScene', -1]] as const) expect(moveBlockStep(LAYOUT, id, step, desktop)).toBeNull()
    for (const [id, step] of [['now', -1], ['noticeboard', 1]] as const) expect(moveBlockStep(LAYOUT, id, step, mobile)).toBeNull()
  })

  it('pod 1024 px posun přes hranici sloupců vymění blok se sousedem z druhého sloupce a zpět', () => {
    const down = moveBlockStep(LAYOUT, 'important', 1, mobile)
    expect(down).toEqual({ left: ['now', 'cabinScene'], right: ['important', 'sinceLast', 'laterAndFree', 'noticeboard'] })
    expect(moveBlockStep(down!, 'important', -1, mobile)).toEqual(LAYOUT)
  })
})

describe('dropBlock (#771)', () => {
  it('v rámci sloupce přesune blok na místo bloku, nad který ho pustíš', () => {
    expect(dropBlock(LAYOUT, 'cabinScene', 'noticeboard', visible)).toEqual({ left: LAYOUT.left, right: ['sinceLast', 'laterAndFree', 'noticeboard', 'cabinScene'] })
    expect(dropBlock(LAYOUT, 'noticeboard', 'cabinScene', visible)).toEqual({ left: LAYOUT.left, right: ['noticeboard', 'cabinScene', 'sinceLast', 'laterAndFree'] })
  })

  it('do druhého sloupce vloží blok před blok, nad který ho pustíš, nad sloupcem na konec, i do prázdného', () => {
    expect(dropBlock(LAYOUT, 'noticeboard', 'important', visible)).toEqual({ left: ['now', 'noticeboard', 'important'], right: ['cabinScene', 'sinceLast', 'laterAndFree'] })
    expect(dropBlock(LAYOUT, 'cabinScene', 'left', visible)).toEqual({ left: ['now', 'important', 'cabinScene'], right: ['sinceLast', 'laterAndFree', 'noticeboard'] })
    expect(dropBlock({ left: ['now', 'important'], right: [] }, 'now', 'right', visible)).toEqual({ left: ['important'], right: ['now'] })
  })

  it('bez cíle, na sebe nebo na vlastní sloupec se nic nemění', () => {
    for (const over of [null, 'now', 'left'] as const) expect(dropBlock(LAYOUT, 'now', over, visible)).toBeNull()
  })
})

describe('oznámení pro čtečku (#771)', () => {
  it('na desktopu řekne sloupec a pozici mezi viditelnými bloky, pod 1024 px pozici v jednom seznamu', () => {
    expect(blockPosition(LAYOUT, 'laterAndFree', desktop)).toEqual({ column: 'right', index: 1, count: 3 })
    expect(moveAnnouncement('Potom a volno', blockPosition(LAYOUT, 'laterAndFree', desktop), false)).toBe('Blok Potom a volno přesunut, pravý sloupec, pozice 2 z 3.')
    expect(blockPosition(LAYOUT, 'cabinScene', mobile)).toEqual({ column: 'right', index: 2, count: 5 })
    expect(moveAnnouncement('Scéna chaty', blockPosition(LAYOUT, 'cabinScene', mobile), true)).toBe('Blok Scéna chaty přesunut, pozice 3 z 5.')
    expect(moveAnnouncement('Na chatě teď', { column: 'left', index: 0, count: 4 }, false)).toBe('Blok Na chatě teď přesunut, levý sloupec, pozice 1 ze 4.')
  })
})
