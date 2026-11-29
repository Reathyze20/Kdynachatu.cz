import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { CalendarGrid } from '@/features/reservations/calendar/CalendarGrid'
import type { Reservation, UserAvailability } from '@/api/reservations'

// #213: legenda pod mřížkou a typ rezervace v přístupném názvu pruhu.
const noop = () => {}

function renderGrid(reservations: Reservation[], availabilities: UserAvailability[] = []) {
  return render(
    <CalendarGrid month={4} year={2026} reservations={reservations} availabilities={availabilities} currentUserId="u-me"
      selectedDay={null} rangeStart={null} onGoToPrev={noop} onGoToNext={noop} onRangeStartSet={noop} onRangeClear={noop}
      onRangeComplete={noop} onShowDetail={noop} onShowMonthList={noop} onDaySelect={noop} />,
  )
}

const stay = (id: string, userId: string, username: string, from: string, status?: Reservation['status']) =>
  ({ id, userId, username, userColor: '#1D5FA8', from, to: from, purpose: 'Víkend', status }) as Reservation

const cell = (date: string) => document.querySelector(`[data-date="${date}"]`) as HTMLElement

describe('CalendarGrid: legend and bar types (#213)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-05-10T09:00:00'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('shows the legend "pevná · ty · předběžná" under the grid', () => {
    renderGrid([])

    const legend = screen.getByRole('list', { name: 'Legenda kalendáře' })
    expect(within(legend).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['pevná', 'ty', 'předběžná'])
  })

  it('names each bar by who and by reservation type', () => {
    renderGrid([
      stay('r-1', 'u-petr', 'Petr', '2026-05-12'),
      stay('r-2', 'u-eva', 'Eva', '2026-05-13', 'soft'),
      stay('r-3', 'u-ida', 'Ida', '2026-05-14', 'backup'),
      stay('r-4', 'u-jan', 'Jan', '2026-05-15', 'primary'),
    ])

    expect(within(cell('2026-05-12')).getByRole('group', { name: 'Petr, pevná rezervace' })).toBeInTheDocument()
    expect(within(cell('2026-05-13')).getByRole('group', { name: 'Eva, předběžná rezervace' })).toBeInTheDocument()
    expect(within(cell('2026-05-14')).getByRole('group', { name: 'Ida, záložní rezervace' })).toBeInTheDocument()
    expect(within(cell('2026-05-15')).getByRole('group', { name: 'Jan, pevná rezervace' })).toBeInTheDocument()
  })

  it('marks the signed-in member\'s own stay as "Ty", as the legend says', () => {
    renderGrid([stay('r-1', 'u-me', 'Jana', '2026-05-12'), stay('r-2', 'u-me', 'Jana', '2026-05-14', 'soft')])

    const own = within(cell('2026-05-12')).getByRole('group', { name: 'Ty, pevná rezervace' })
    expect(own).toHaveTextContent('Ty')
    // Na mobilu je vidět jen „iniciála“: u vlastního pruhu je to taky „Ty“, ne „J“.
    expect(within(cell('2026-05-14')).getByRole('group', { name: 'Ty, předběžná rezervace' })).toHaveTextContent(/^TyTy$/)
  })

  it('marks today for assistive technology and keeps past days locked', () => {
    renderGrid([])

    expect(within(cell('2026-05-10')).getByRole('button')).toHaveAttribute('aria-current', 'date')
    expect(within(cell('2026-05-11')).getByRole('button')).not.toHaveAttribute('aria-current')
    expect(within(cell('2026-05-09')).getByRole('button')).toHaveAttribute('aria-disabled', 'true')
  })

  it('shows a vacation dot with the animal from the profile, and the initial instead of a legacy emoji', () => {
    const vacation = (id: string, username: string, userAnimalIcon: string | null) =>
      ({ id, userId: `u-${username}`, username, userColor: '#7A3FA0', userAnimalIcon, startDate: '2026-05-20', endDate: '2026-05-20' }) as UserAvailability
    renderGrid([], [vacation('a-1', 'Eva', 'liska'), vacation('a-2', 'Ota', '🦊')])

    const dots = cell('2026-05-20').querySelector('[title="Mají dovolenou: Eva, Ota"]') as HTMLElement
    expect(within(dots).getByRole('img', { name: 'Eva' })).toHaveAttribute('src', '/avatars/liska.svg')
    expect(dots).toHaveTextContent('O')
    expect(dots.textContent).not.toContain('🦊')
  })
})
