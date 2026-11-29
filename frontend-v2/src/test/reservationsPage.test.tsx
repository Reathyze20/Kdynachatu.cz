import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Reservation } from '@/api/reservations'
import { ReservationsPage } from '@/features/reservations/ReservationsPage'

// Stránka rezervací v dvousloupcovém rámu (#209): kalendář v hlavním sloupci,
// seznam a detail v bočním panelu „Rezervace".

// Fixed "today" so the stay is in the shown month and in the future (past days are locked).
const ym = '2030-06'
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2030, 5, 1))
})
afterEach(() => vi.useRealTimers())

const stay: Reservation = {
  id: 'r-1', userId: 'u-petr', username: 'Petr', from: `${ym}-10`, to: `${ym}-12`, purpose: 'Víkend', status: 'primary',
}

const { api } = vi.hoisted(() => ({
  api: { get: vi.fn((_url: string) => Promise.resolve({ data: null as unknown })) },
}))

vi.mock('@/api/client', () => ({ default: api }))
vi.mock('@/lib/toast', () => ({ showToast: vi.fn() }))
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ user: { userId: 'u-me', role: 'member' } }) }))

function renderPage(initialEntry = '/reservations', reservations: Reservation[] = [stay]) {
  api.get.mockImplementation((url: string) => {
    if (url === '/reservations') return Promise.resolve({ data: { reservations, availabilities: [] } })
    if (url.endsWith('/watch')) return Promise.resolve({ data: { watching: false } })
    if (url === '/cabin') return Promise.resolve({ data: { checkoutTasks: [] } })
    return Promise.resolve({ data: null })
  })
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <ReservationsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return userEvent.setup()
}

// The loading skeleton has the same panel, so wait for the loaded list first.
async function findPanel() {
  await screen.findByTestId('reservations-sidebar')
  return screen.getByRole('complementary', { name: 'Rezervace' })
}

const calendarHeading = () => screen.getByRole('heading', { level: 2, name: 'Červen 2030' })
const barsOf = (r: Reservation) => screen.getAllByTitle(`${r.username} (${r.purpose})`)

describe('reservations page: two-column frame', () => {
  it('renders the calendar in the main column and the list in the "Rezervace" panel', async () => {
    renderPage()
    const panel = await findPanel()

    expect(within(panel).getByText('Víkend')).toBeInTheDocument()
    expect(panel).not.toContainElement(calendarHeading())
    expect(screen.getByTestId('two-column-layout')).toContainElement(calendarHeading())
  })

  it('opens an empty booking form from the "Nová rezervace" button in the calendar header', async () => {
    const user = renderPage()
    const panel = await findPanel()

    const button = screen.getByRole('button', { name: 'Nová rezervace' })
    expect(panel).not.toContainElement(button)
    await user.click(button)

    const dialog = await screen.findByRole('dialog', { name: 'Nová rezervace' })
    expect(within(dialog).getByLabelText('Účel návštěvy')).toHaveValue('')
  })

  it('still opens a prefilled form from the dashboard link ?from=&to=', async () => {
    renderPage(`/reservations?from=${ym}-20&to=${ym}-22`)

    const dialog = await screen.findByRole('dialog', { name: 'Nová rezervace' })
    expect(within(dialog).getByLabelText('Příjezd')).toHaveValue(`${ym}-20`)
  })
})

describe('reservations page: detail in the side panel', () => {
  // #274: výzva k odjezdu na Přehledu vede na formulář odjezdu v detailu pobytu, dokud není obrazovka Předávky (#220)
  it('the dashboard link ?pobyt=<id> opens the detail of that stay in the panel', async () => {
    renderPage('/reservations?pobyt=r-1')
    const panel = await findPanel()

    const detail = await within(panel).findByTestId('reservation-detail-card')
    expect(within(detail).getByText('Petr')).toBeInTheDocument()
  })

  it('a list card opens the detail in the panel, keeps the calendar and marks the stay in the grid; "Zpět" returns the list', async () => {
    const user = renderPage()
    const panel = await findPanel()

    await user.click(within(panel).getByTestId('reservation-list-item'))

    const detail = within(panel).getByTestId('reservation-detail-card')
    expect(within(detail).getByText('Petr')).toBeInTheDocument()
    expect(calendarHeading()).toBeInTheDocument()
    for (const bar of barsOf(stay)) expect(bar).toHaveAttribute('aria-current', 'true')
    expect(screen.getAllByText('Vybraná rezervace')).toHaveLength(barsOf(stay).length)

    await user.click(within(panel).getByTestId('reservation-back-button'))

    expect(within(panel).queryByTestId('reservation-detail-card')).toBeNull()
    expect(within(panel).getByTestId('reservation-list-item')).toBeInTheDocument()
    for (const bar of barsOf(stay)) expect(bar).not.toHaveAttribute('aria-current')
  })

  it('a bar in the grid opens the detail in the panel', async () => {
    const user = renderPage()
    const panel = await findPanel()

    await user.click(barsOf(stay)[0])

    await waitFor(() => expect(within(panel).getByTestId('reservation-detail-card')).toBeInTheDocument())
    expect(calendarHeading()).toBeInTheDocument()
  })
})

// #504: a tapped bar must always lead to a visible detail.
describe('reservations page: detail is reachable from the grid', () => {
  const scrollIntoView = vi.fn()
  beforeEach(() => {
    Element.prototype.scrollIntoView = scrollIntoView
  })
  afterEach(() => {
    scrollIntoView.mockReset()
    // @ts-expect-error jsdom has no scrollIntoView; restore its absence
    delete Element.prototype.scrollIntoView
    vi.unstubAllGlobals()
  })

  it('on mobile a bar tap scrolls the page to the detail panel', async () => {
    const user = renderPage()
    const panel = await findPanel()

    await user.click(barsOf(stay)[0])

    await waitFor(() => expect(within(panel).getByTestId('reservation-detail-card')).toBeInTheDocument())
    expect(scrollIntoView).toHaveBeenCalledTimes(1)
    expect(panel).toContainElement(scrollIntoView.mock.contexts.at(-1) as HTMLElement)

    // Scrolled back up, the same stay tapped again: the page has to move again.
    await user.click(barsOf(stay)[1])
    expect(scrollIntoView).toHaveBeenCalledTimes(2)
  })

  it('on a wide desktop the detail is already beside the calendar, so the page does not jump', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(min-width: 1024px)',
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }))
    const user = renderPage()
    const panel = await findPanel()

    await user.click(barsOf(stay)[0])

    await waitFor(() => expect(within(panel).getByTestId('reservation-detail-card')).toBeInTheDocument())
    expect(scrollIntoView).not.toHaveBeenCalled()
  })

  it('a bar of a stay that already ended opens its detail; the past day itself does not start a selection', async () => {
    vi.setSystemTime(new Date(2030, 5, 20))
    const user = renderPage()
    const panel = await findPanel()

    await user.click(document.querySelector(`[data-date="${ym}-15"]`) as HTMLElement)
    expect(screen.queryByTestId('calendar-selection-chip')).toBeNull()

    await user.click(barsOf(stay)[0])

    await waitFor(() => expect(within(panel).getByTestId('reservation-detail-card')).toBeInTheDocument())
  })
})

// #506: a free day and a picked range say what was picked.
describe('reservations page: picking days', () => {
  const day = (date: string) => document.querySelector(`[data-date="${date}"]`) as HTMLElement

  it('a free day says it is free and offers booking from that day, even when the month has stays', async () => {
    const user = renderPage()
    const panel = await findPanel()

    await user.click(day(`${ym}-20`))

    expect(within(panel).getByText('20. 6. je volno.')).toBeInTheDocument()
    expect(within(panel).queryByText(/V tomto měsíci nejsou/)).toBeNull()

    await user.click(within(panel).getByRole('button', { name: 'Zarezervovat od 20. 6.' }))

    const dialog = await screen.findByRole('dialog', { name: 'Nová rezervace' })
    expect(within(dialog).getByLabelText('Příjezd')).toHaveValue(`${ym}-20`)
  })

  it('the day filter applies even when the "Nadcházející" tab was open', async () => {
    const user = renderPage()
    const panel = await findPanel()

    await user.click(within(panel).getByRole('button', { name: 'Nadcházející' }))
    await user.click(day(`${ym}-20`))

    expect(within(panel).getByText('20. 6. je volno.')).toBeInTheDocument()
    expect(within(panel).queryByTestId('reservation-list-item')).toBeNull()
  })

  it('a day with a stay still lists the stay', async () => {
    const user = renderPage()
    const panel = await findPanel()

    await user.click(day(`${ym}-11`))

    expect(within(panel).getByTestId('reservation-list-item')).toBeInTheDocument()
    expect(within(panel).queryByText(/je volno/)).toBeNull()
  })

  it('the "Vybraný termín" dialog shows the picked range and the number of nights', async () => {
    const user = renderPage()
    await findPanel()

    await user.click(day(`${ym}-20`))
    await user.click(day(`${ym}-22`))

    const dialog = await screen.findByRole('dialog', { name: 'Vybraný termín' })
    expect(within(dialog).getByText('20.–22. 6. · 2 noci')).toBeInTheDocument()
  })
})

// #210: rozsah jedním výběrem – klepnutí na příjezd, klepnutí na odjezd, volba, předvyplněný formulář.
describe('reservations page: picking a stay range', () => {
  const day = (date: string) => document.querySelector(`[data-date="${date}"]`) as HTMLElement

  it('one tap sets the arrival and shows the day; a later day opens the choice and prefills the booking form', async () => {
    const user = renderPage()
    const panel = await findPanel()

    await user.click(day(`${ym}-11`))

    expect(screen.getByTestId('calendar-selection-chip')).toHaveTextContent('Příjezd: 11. června')
    expect(within(panel).getByTestId('reservation-list-item')).toBeInTheDocument()

    await user.click(day(`${ym}-14`))
    const choice = await screen.findByRole('dialog', { name: 'Vybraný termín' })
    await user.click(within(choice).getByRole('button', { name: /Rezervovat chatu/ }))

    const form = await screen.findByRole('dialog', { name: 'Nová rezervace' })
    expect(within(form).getByLabelText('Příjezd')).toHaveValue(`${ym}-11`)
    expect(within(form).getByLabelText('Odjezd')).toHaveValue(`${ym}-14`)
  })

  it('Escape and the chip cross cancel the picked arrival', async () => {
    const user = renderPage()
    await findPanel()

    await user.click(day(`${ym}-20`))
    await user.keyboard('{Escape}')
    expect(screen.queryByTestId('calendar-selection-chip')).toBeNull()

    await user.click(day(`${ym}-20`))
    await user.click(screen.getByRole('button', { name: 'Zrušit výběr' }))
    expect(screen.queryByTestId('calendar-selection-chip')).toBeNull()
  })
})

// #211: řetězec turnusu „teď → další → pak“ nad kalendářem, jen pevné pobyty, vlastní pobyt = „Ty“.
describe('reservations page: turnus chain above the calendar', () => {
  const res = (id: string, username: string, from: string, to: string, extra: Partial<Reservation> = {}): Reservation =>
    ({ id, userId: `u-${id}`, username, from: `${ym}-${from}`, to: `${ym}-${to}`, purpose: `Pobyt ${username}`, status: 'primary', ...extra })
  const petr = res('petr', 'Petr', '10', '12')
  const mine = res('mine', 'Já', '14', '16', { userId: 'u-me' })
  const jana = res('jana', 'Jana', '20', '22')
  const eva = res('eva', 'Eva', '25', '27')

  const chain = () => screen.queryByRole('list', { name: 'Kdo je na chatě teď a kdo přijede' })
  // Uzly s pobytem jsou tlačítka; jejich přístupné jméno říká pozici v řetězci, kdo a kdy přijede.
  const expectNodes = (names: string[]) => {
    const buttons = within(chain() as HTMLElement).getAllByRole('button')
    expect(buttons).toHaveLength(names.length)
    buttons.forEach((button, i) => expect(button).toHaveAccessibleName(names[i]))
  }

  it('a firm stay over today and two more show three nodes in order with arrival dates; my stay is "Ty"', async () => {
    vi.setSystemTime(new Date(2030, 5, 11))
    renderPage('/reservations', [eva, jana, mine, petr])
    await findPanel()

    expectNodes(['Teď: Petr', 'Další: Ty, příjezd 14. 6.', 'Pak: Jana, příjezd 20. 6.'])
    expect(within(chain() as HTMLElement).getAllByRole('listitem')).toHaveLength(3)
  })

  it('without a stay over today the first node is "Volno"; tentative and backup stays are left out', async () => {
    renderPage('/reservations', [res('soft', 'Soňa', '01', '03', { status: 'soft' }), res('backup', 'Bára', '05', '07', { status: 'backup' }), jana])
    await findPanel()

    const line = chain() as HTMLElement
    expect(within(line).getByText('Volno')).toBeInTheDocument()
    expectNodes(['Další: Jana, příjezd 20. 6.'])
    expect(within(line).queryByText(/Soňa|Bára/)).toBeNull()
  })

  it('is not rendered when nobody is at the cabin and nothing is planned', async () => {
    renderPage('/reservations', [res('soft', 'Soňa', '05', '07', { status: 'soft' })])
    await findPanel()

    expect(chain()).toBeNull()
  })

  it('tapping a node opens the detail of that stay in the side panel', async () => {
    const user = renderPage('/reservations', [petr, jana])
    const panel = await findPanel()

    await user.click(within(chain() as HTMLElement).getByRole('button', { name: /Jana/ }))

    const detail = await within(panel).findByTestId('reservation-detail-card')
    expect(within(detail).getByText('Jana')).toBeInTheDocument()
  })

  // 1:30 v Praze 10. 6. je v UTC ještě 9. 6. – „dnes“ je lokální kalendářní den.
  it.each([
    ['a stay ending today is still "teď"', res('end', 'Petr', '07', '10'), 'Teď: Petr'],
    ['a stay starting today is "teď", not "další"', res('start', 'Jana', '10', '12'), 'Teď: Jana'],
  ])('day boundary: %s', async (_, today, expected) => {
    vi.setSystemTime(new Date('2030-06-09T23:30:00Z'))
    renderPage('/reservations', [eva, today])
    await findPanel()

    expectNodes([expected, 'Další: Eva, příjezd 25. 6.'])
  })

  // #754: ve střídací den pokrývají dnešek dva pevné pobyty; „teď“ je odjíždějící, přijíždějící je „další“.
  it('on a changeover day the departing stay is "teď" and the arriving one is "další"', async () => {
    vi.setSystemTime(new Date(2030, 5, 10))
    renderPage('/reservations', [eva, res('arriving', 'Jana', '10', '12'), res('departing', 'Petr', '07', '10')])
    await findPanel()

    expectNodes(['Teď: Petr', 'Další: Jana, příjezd 10. 6.', 'Pak: Eva, příjezd 25. 6.'])
  })
})

// #759: jedna navigace měsíce nad mřížkou, bez čipů statistik, řetězec na desktopu v panelu a na mobilu v kartě kalendáře.
describe('reservations page: one month navigation, chain line placement', () => {
  const desktop = () => vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query === '(min-width: 1024px)', media: query, addEventListener: () => {}, removeEventListener: () => {},
  }))
  afterEach(() => vi.unstubAllGlobals())
  const chain = () => screen.getByRole('list', { name: 'Kdo je na chatě teď a kdo přijede' })
  const precedes = (a: Node, b: Node) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)

  it('has a single month navigation above the grid; the "Měsíc" tab follows the month picked in the grid', async () => {
    const july = { ...stay, id: 'r-7', purpose: 'Prázdniny', from: '2030-07-05', to: '2030-07-08' }
    const user = renderPage('/reservations', [stay, july])
    const panel = await findPanel()

    expect(screen.getAllByRole('button', { name: 'Předchozí měsíc' })).toHaveLength(1)
    expect(screen.getAllByRole('button', { name: 'Další měsíc' })).toHaveLength(1)
    expect(panel).not.toContainElement(screen.getByRole('button', { name: 'Další měsíc' }))
    expect(within(panel).getByRole('button', { name: 'Měsíc' })).toBeInTheDocument()
    expect(within(panel).queryByText('Červen 2030')).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Další měsíc' }))

    expect(screen.getByRole('heading', { level: 2, name: 'Červenec 2030' })).toBeInTheDocument()
    expect(within(panel).getByText('Prázdniny')).toBeInTheDocument()
    expect(within(panel).queryByText('Víkend')).toBeNull()
  })

  it('shows no stat chips in the calendar header', async () => {
    renderPage()
    await findPanel()

    expect(screen.queryByText(/Obsazeno|Volné víkendy/)).toBeNull()
  })

  it('on a wide desktop the chain is a line at the top of the side panel, above the list', async () => {
    desktop()
    renderPage()
    const panel = await findPanel()

    expect(panel).toContainElement(chain())
    expect(precedes(chain(), within(panel).getByTestId('reservation-list-item'))).toBe(true)
  })

  it('on mobile the chain is a line inside the calendar card above the grid, not in the panel', async () => {
    renderPage()
    const panel = await findPanel()

    expect(panel).not.toContainElement(chain())
    expect(chain().closest('[data-testid="calendar-card"]')).toContainElement(calendarHeading())
    expect(precedes(chain(), calendarHeading())).toBe(true)
  })
})
