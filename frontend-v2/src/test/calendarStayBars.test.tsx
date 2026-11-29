import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { CalendarGrid } from '@/features/reservations/calendar/CalendarGrid'
import type { Reservation } from '@/api/reservations'

// #758: souvislý pruh pobytu, minulost bez zešednutí typu a legenda „ty“ v barvě člena.
const noop = () => {}

function renderGrid(reservations: Reservation[]) {
  return render(
    <CalendarGrid month={4} year={2026} reservations={reservations} availabilities={[]} currentUserId="u-me"
      selectedDay={null} rangeStart={null} onGoToPrev={noop} onGoToNext={noop} onRangeStartSet={noop} onRangeClear={noop}
      onRangeComplete={noop} onShowDetail={noop} onShowMonthList={noop} onDaySelect={noop} />,
  )
}

const stay = (id: string, userId: string, username: string, from: string, to: string, status?: Reservation['status']) =>
  ({ id, userId, username, userColor: '#1D5FA8', from, to, purpose: 'Víkend', status }) as Reservation

const cell = (date: string) => document.querySelector(`[data-date="${date}"]`) as HTMLElement
const bar = (date: string) => within(cell(date)).getByRole('group')
// jsdom u zkratky s var() nedopočítá padding-left/right, proto [vlevo, vpravo] ze zkratky `padding`.
const inlinePadding = (style: CSSStyleDeclaration) => {
  const [, right = style.padding, , left = right] = style.padding.split(' ')
  return [left, right]
}

describe('CalendarGrid: continuous stay bars (#758)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-05-10T09:00:00'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('names the stay only on its first day and on the Monday it continues into', () => {
    // Čt 14. – Út 19. května: přes neděli 17. do dalšího týdne.
    renderGrid([stay('r-1', 'u-petr', 'Petr', '2026-05-14', '2026-05-19')])

    const named = ['2026-05-14', '2026-05-15', '2026-05-16', '2026-05-17', '2026-05-18', '2026-05-19']
      .filter((date) => bar(date).textContent?.includes('Petr'))
    expect(named).toEqual(['2026-05-14', '2026-05-18'])
    expect(bar('2026-05-16')).toHaveAccessibleName('Petr, pevná rezervace')
  })

  it('draws the days of a stay without gaps: inner days touch both cell edges, only the stay ends are inset', () => {
    renderGrid([stay('r-1', 'u-petr', 'Petr', '2026-05-14', '2026-05-19')])

    const middle = getComputedStyle(cell('2026-05-15'))
    expect(inlinePadding(middle).map(parseFloat)).toEqual([0, 0])
    expect(middle.borderRightStyle).not.toBe('solid')
    expect([getComputedStyle(bar('2026-05-15')).marginLeft, getComputedStyle(bar('2026-05-15')).marginRight]).toEqual(['0px', '0px'])
    // Neděle pokračuje do dalšího týdne, takže končí rovně u okraje mřížky.
    expect(getComputedStyle(bar('2026-05-17')).marginRight).toBe('0px')
    expect(getComputedStyle(bar('2026-05-14')).marginLeft).not.toBe('0px')
    expect(getComputedStyle(bar('2026-05-19')).marginRight).not.toBe('0px')
  })

  it('keeps a past firm stay looking firm: the past day is not faded and the bar matches a future firm bar', () => {
    renderGrid([
      stay('r-1', 'u-jana', 'Jana', '2026-05-04', '2026-05-05'),
      stay('r-2', 'u-eva', 'Eva', '2026-05-06', '2026-05-06', 'soft'),
      stay('r-3', 'u-jan', 'Jan', '2026-05-20', '2026-05-20'),
    ])

    expect(['', '1']).toContain(getComputedStyle(cell('2026-05-04')).opacity)
    const pastFirm = getComputedStyle(bar('2026-05-04')).backgroundColor
    expect(pastFirm).toBe(getComputedStyle(bar('2026-05-20')).backgroundColor)
    expect(getComputedStyle(bar('2026-05-06')).backgroundColor).not.toBe(pastFirm)
  })

  it('shows the "ty" legend swatch in the signed-in member\'s own colour', () => {
    renderGrid([{ ...stay('r-1', 'u-me', 'Jana', '2026-05-12', '2026-05-12'), userColor: '#7A3FA0' }])

    const legend = screen.getByRole('list', { name: 'Legenda kalendáře' })
    const own = within(legend).getByText('ty').querySelector('span') as HTMLElement
    expect(own.style.getPropertyValue('--bar-color')).toBe('#7A3FA0')
  })
})
