import { beforeEach, afterEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { CalendarGrid } from '@/features/reservations/calendar/CalendarGrid'
import type { Reservation, UserAvailability } from '@/api/reservations'

function createProps(overrides: Partial<React.ComponentProps<typeof CalendarGrid>> = {}) {
  return {
    month: 4,
    year: 2026,
    reservations: [] as Reservation[],
    availabilities: [] as UserAvailability[],
    currentUserId: 'user-1',
    selectedDay: null,
    rangeStart: null,
    onGoToPrev: vi.fn(),
    onGoToNext: vi.fn(),
    onRangeStartSet: vi.fn(),
    onRangeClear: vi.fn(),
    onRangeComplete: vi.fn(),
    onShowDetail: vi.fn(),
    onShowMonthList: vi.fn(),
    onDaySelect: vi.fn(),
    ...overrides,
  }
}

function clickDay(container: HTMLElement, dateStr: string) {
  const cell = container.querySelector(`[data-date="${dateStr}"]`) as HTMLDivElement | null
  expect(cell).not.toBeNull()
  cell?.click()
}

describe('CalendarGrid', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-04-01T09:00:00'))
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  // #210 (návrh #4, díl 4 = A): jedno klepnutí nastaví příjezd, mezikrok „vybraný den" zmizel.
  it('the first tap on a future day sets the arrival and shows that day in the panel', () => {
    const props = createProps()
    const { container } = render(<CalendarGrid {...props} />)

    clickDay(container, '2026-05-12')

    expect(props.onRangeStartSet).toHaveBeenCalledWith('2026-05-12')
    expect(props.onDaySelect).toHaveBeenCalledWith('2026-05-12')
  })

  it('tapping the arrival day again cancels the selection', () => {
    const props = createProps({ rangeStart: '2026-05-12', selectedDay: '2026-05-12' })
    const { container } = render(<CalendarGrid {...props} />)

    clickDay(container, '2026-05-12')

    expect(props.onRangeClear).toHaveBeenCalledTimes(1)
    expect(props.onRangeStartSet).not.toHaveBeenCalled()
    expect(props.onRangeComplete).not.toHaveBeenCalled()
  })

  it('completes the range when a later day is tapped', () => {
    const props = createProps({ rangeStart: '2026-05-12', selectedDay: '2026-05-12' })
    const { container } = render(<CalendarGrid {...props} />)

    clickDay(container, '2026-05-15')

    expect(props.onRangeClear).toHaveBeenCalledTimes(1)
    expect(props.onRangeComplete).toHaveBeenCalledWith('2026-05-12', '2026-05-15')
    expect(props.onRangeStartSet).not.toHaveBeenCalled()
  })

  it('moves the range start when an earlier day is tapped', () => {
    const props = createProps({ rangeStart: '2026-05-12', selectedDay: '2026-05-12' })
    const { container } = render(<CalendarGrid {...props} />)

    clickDay(container, '2026-05-10')

    expect(props.onRangeClear).toHaveBeenCalledTimes(1)
    expect(props.onRangeStartSet).toHaveBeenCalledWith('2026-05-10')
    expect(props.onRangeComplete).not.toHaveBeenCalled()
  })

  it('month navigation icon buttons have accessible names', () => {
    const props = createProps()
    const { getByRole } = render(<CalendarGrid {...props} />)

    getByRole('button', { name: 'Předchozí měsíc' }).click()
    getByRole('button', { name: 'Další měsíc' }).click()

    expect(props.onGoToPrev).toHaveBeenCalledTimes(1)
    expect(props.onGoToNext).toHaveBeenCalledTimes(1)
  })
})

// #210: tah myší nebo perem, klávesnice a pruh / „+N" bez výběru.
describe('CalendarGrid: drag, keyboard, bars', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-04-01T09:00:00'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  const setup = () => userEvent.setup()
  const cell = (date: string) => document.querySelector(`[data-date="${date}"]`) as HTMLElement
  const drag = (key: 'MouseLeft' | 'TouchA', from: string, ...over: string[]) => [
    { keys: `[${key}>]`, target: cell(from) },
    ...over.map((date) => ({ pointerName: key === 'TouchA' ? key : undefined, target: cell(date) })),
  ]

  it('a mouse drag from A to a later day B completes A–B and previews the range while dragging', async () => {
    const props = createProps()
    render(<CalendarGrid {...props} />)
    const user = setup()

    await user.pointer(drag('MouseLeft', '2026-05-12', '2026-05-13', '2026-05-15'))

    expect(cell('2026-05-12')).toHaveAttribute('data-range', 'start')
    expect(cell('2026-05-14')).toHaveAttribute('data-range', 'in')
    expect(cell('2026-05-15')).toHaveAttribute('data-range', 'end')
    expect(props.onRangeComplete).not.toHaveBeenCalled()

    await user.pointer({ keys: '[/MouseLeft]', target: cell('2026-05-15') })

    expect(props.onRangeComplete).toHaveBeenCalledWith('2026-05-12', '2026-05-15')
    expect(props.onRangeStartSet).not.toHaveBeenCalled()
    expect(cell('2026-05-14')).not.toHaveAttribute('data-range')
  })

  it('a mouse release on the pressed day acts as a tap', async () => {
    const props = createProps()
    render(<CalendarGrid {...props} />)

    await setup().pointer([...drag('MouseLeft', '2026-05-12'), { keys: '[/MouseLeft]' }])

    expect(props.onRangeStartSet).toHaveBeenCalledWith('2026-05-12')
    expect(props.onRangeComplete).not.toHaveBeenCalled()
  })

  it('a touch drag completes nothing', async () => {
    const props = createProps()
    render(<CalendarGrid {...props} />)

    const user = setup()

    await user.pointer(drag('TouchA', '2026-05-12', '2026-05-15'))
    expect(cell('2026-05-12')).not.toHaveAttribute('data-range')
    await user.pointer({ keys: '[/TouchA]', target: cell('2026-05-15') })

    expect(props.onRangeComplete).not.toHaveBeenCalled()
  })

  it('a day has an accessible name with the date and occupancy and works with Enter and Space', async () => {
    const stay = { id: 'r-1', userId: 'u-2', username: 'Petr', from: '2026-05-14', to: '2026-05-16', purpose: 'Víkend' } as Reservation
    const props = createProps({ reservations: [stay] })
    render(<CalendarGrid {...props} />)
    const user = setup()

    expect(screen.getByRole('button', { name: 'čtvrtek 14. května, obsazeno: Petr' })).toBeInTheDocument()
    screen.getByRole('button', { name: 'úterý 12. května, volno' }).focus()
    await user.keyboard('{Enter}')
    expect(props.onRangeStartSet).toHaveBeenCalledWith('2026-05-12')

    screen.getByRole('button', { name: 'pátek 22. května, volno' }).focus()
    await user.keyboard(' ')
    expect(props.onRangeStartSet).toHaveBeenLastCalledWith('2026-05-22')
  })

  it('a bar opens the detail and "+N" filters the day; neither starts a selection', async () => {
    const stays = [
      { id: 'r-1', userId: 'u-2', username: 'Petr', from: '2026-05-14', to: '2026-05-14', purpose: 'Víkend' },
      { id: 'r-2', userId: 'u-3', username: 'Eva', from: '2026-05-14', to: '2026-05-14', purpose: 'Ryby' },
    ] as Reservation[]
    const props = createProps({ reservations: stays })
    render(<CalendarGrid {...props} />)
    const user = setup()

    await user.click(screen.getByTitle('Petr (Víkend)'))
    await user.click(screen.getByRole('button', { name: '+1' }))

    expect(props.onShowDetail).toHaveBeenCalledWith(stays[0])
    expect(props.onDaySelect).toHaveBeenCalledWith('2026-05-14')
    expect(props.onRangeStartSet).not.toHaveBeenCalled()
    expect(props.onRangeComplete).not.toHaveBeenCalled()
  })
})

// Review #751: pero, zrušený tah, pruh jako začátek tahu a stav příjezdu pro čtečku.
describe('CalendarGrid: drag edge cases', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-04-01T09:00:00'))
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  const cell = (date: string) => document.querySelector(`[data-date="${date}"]`) as HTMLElement
  const stay = { id: 'r-1', userId: 'u-2', username: 'Petr', from: '2026-05-14', to: '2026-05-16', purpose: 'Víkend' } as Reservation

  it('a pen drag releases the implicit capture of the pressed element and completes the range', () => {
    // jsdom implicitní capture pera nemá: stisknutý prvek ji tu drží, dokud ji kód neuvolní.
    const captured = new Set<Element>()
    const released: Element[] = []
    const original = { has: Element.prototype.hasPointerCapture, release: Element.prototype.releasePointerCapture }
    Element.prototype.hasPointerCapture = function (this: Element) { return captured.has(this) }
    Element.prototype.releasePointerCapture = function (this: Element) { captured.delete(this); released.push(this) }
    onTestFinished(() => {
      Element.prototype.hasPointerCapture = original.has
      Element.prototype.releasePointerCapture = original.release
    })
    const props = createProps()
    render(<CalendarGrid {...props} />)
    const pressed = within(cell('2026-05-12')).getByRole('button')
    captured.add(pressed)
    // user-event pero nezná, proto přímo pointer eventy.
    fireEvent.pointerDown(pressed, { pointerType: 'pen', pointerId: 2, button: 0 })
    fireEvent.pointerUp(cell('2026-05-15'), { pointerType: 'pen', pointerId: 2, button: 0 })

    expect(released).toEqual([pressed])
    expect(props.onRangeComplete).toHaveBeenCalledWith('2026-05-12', '2026-05-15')
  })

  it('a cancelled pointer gesture clears the drag preview', async () => {
    const props = createProps()
    render(<CalendarGrid {...props} />)
    const user = userEvent.setup()

    await user.pointer([{ keys: '[MouseLeft>]', target: cell('2026-05-12') }, { target: cell('2026-05-15') }])
    expect(cell('2026-05-12')).toHaveAttribute('data-range', 'start')
    fireEvent.pointerCancel(window)

    expect(cell('2026-05-12')).not.toHaveAttribute('data-range')
    expect(cell('2026-05-14')).not.toHaveAttribute('data-range')
    await user.pointer({ keys: '[/MouseLeft]', target: cell('2026-05-15') })
    expect(props.onRangeComplete).not.toHaveBeenCalled()
  })

  it('a mouse press or drag starting on a bar does not start or complete a range', async () => {
    const props = createProps({ reservations: [stay] })
    render(<CalendarGrid {...props} />)
    const user = userEvent.setup()
    const bar = within(cell('2026-05-14')).getByTitle('Petr (Víkend)')

    await user.pointer([{ keys: '[MouseLeft>]', target: bar }, { target: cell('2026-05-18') }])
    expect(cell('2026-05-14')).not.toHaveAttribute('data-range')
    await user.pointer({ keys: '[/MouseLeft]', target: cell('2026-05-18') })

    expect(props.onRangeComplete).not.toHaveBeenCalled()
    expect(props.onRangeStartSet).not.toHaveBeenCalled()
  })

  it('the screen reader hears which day is the picked arrival', () => {
    render(<CalendarGrid {...createProps({ rangeStart: '2026-05-12', selectedDay: '2026-05-12' })} />)

    expect(screen.getByRole('button', { name: 'úterý 12. května, volno, vybraný příjezd' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'středa 13. května, volno' })).toBeInTheDocument()
  })
})
