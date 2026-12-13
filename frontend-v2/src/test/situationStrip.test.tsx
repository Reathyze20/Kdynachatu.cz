import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DashboardPage } from '@/features/dashboard/DashboardPage'
import type { HandoverOverview } from '@/api/handover'
import { reportError } from '@/lib/errorReporting'

// Proužek situací nad Přehledem (#790, spec #787). Fiktivní API, žádná reálná data chaty.
const { responses } = vi.hoisted(() => ({ responses: new Map<string, unknown>() }))
vi.mock('@/api/client', () => ({
  default: {
    get: vi.fn((url: string) => {
      if (!responses.has(url)) return new Promise<never>(() => {})
      const value = responses.get(url)
      return value instanceof Error ? Promise.reject(value) : Promise.resolve({ data: value })
    }),
    put: vi.fn(() => new Promise<never>(() => {})),
    post: vi.fn(() => new Promise<never>(() => {})),
    delete: vi.fn(() => new Promise<never>(() => {})),
    patch: vi.fn(() => new Promise<never>(() => {})),
  },
}))
vi.mock('@/api/dashboard', () => ({ fetchWeather: vi.fn(() => Promise.resolve(null)) }))
vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u-eva', cabinId: 'c-1', username: 'Eva' }, isAdmin: false, isGuest: false }),
}))
vi.mock('@/lib/errorReporting', () => ({ reportError: vi.fn() }))

const TODAY = '2026-12-10'
const RESERVATIONS = {
  activeReservation: null, upcomingReservations: [], myNextReservation: null, departingToday: false,
  departingReservationId: null, nextFreeWeekend: null, lastStay: null, stats: { myNightsThisYear: 0, totalStaysThisMonth: 0 },
}
const NOTES = { latestNotes: [], pinnedHandoverNote: null, handoverNoteAuthor: null, handoverNoteUpdatedAt: null }
const SUPPLIES = [
  { name: 'Káva', isEmpty: false, isEssential: true, inventoryId: 'inv-k', shoppingItemId: null },
  { name: 'Toaleťák', isEmpty: true, isEssential: false, inventoryId: 'inv-t', shoppingItemId: null },
]
const ARRIVAL: HandoverOverview = {
  myStay: { reservationId: 'r-eva', from: TODAY, to: '2026-12-14', phase: 'ongoing', isCheckoutCompleted: false },
  lastHandover: null,
}
const apiDown = () => Object.assign(new Error('Request failed'), { status: 503 })

interface Setup { winterized?: boolean; arrival?: boolean; failing?: boolean }

function renderOverview({ winterized = false, arrival = false, failing = false }: Setup = {}) {
  responses.set('/users/me', { dashboardPrefs: {} })
  responses.set('/cabin', { id: 'c-1', name: 'Chata U Lesa', weatherLocation: null, departureChecklist: [], isWinterized: winterized })
  // Dvě spadlé sekce = souhrnná chyba (#512)
  responses.set('/dashboard/reservations', failing ? apiDown() : RESERVATIONS)
  responses.set('/dashboard/notes', failing ? apiDown() : NOTES)
  responses.set('/dashboard/shopping', { pendingShoppingItems: [], totalPendingShoppingCount: 0, totalItemsCount: 0, essentialWarning: null, attention: SUPPLIES })
  responses.set('/handover', arrival ? ARRIVAL : { myStay: null, lastHandover: null })
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const strip = () => screen.findByRole('region', { name: 'Situace' })
const next = () => screen.getByRole('button', { name: /^Další situace/ })

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(`${TODAY}T10:00:00`))
  localStorage.clear()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  responses.clear()
})

describe('proužek situací (#790)', () => {
  it('víc situací najednou: jedna v proužku s počitadlem, přepínání v pořadí chyba → zazimování → příjezd', async () => {
    renderOverview({ failing: true, winterized: true, arrival: true })

    const region = await strip()
    await waitFor(() => expect(next()).toHaveTextContent('1/3'))
    expect(region).toHaveTextContent('Část přehledu se nepodařilo načíst')
    expect(within(region).getByRole('button', { name: 'Zkusit znovu' })).toBeInTheDocument()
    // Výpadek se dál hlásí do logu jako dřív z karty chyby
    expect(reportError).toHaveBeenCalledWith(expect.objectContaining({ message: 'Request failed', component: 'Část přehledu se nepodařilo načíst' }))

    await userEvent.click(next())
    expect(next()).toHaveTextContent('2/3')
    expect(region).toHaveTextContent('Chata je zazimovaná')

    await userEvent.click(next())
    expect(region).toHaveTextContent('Vítej na chatě, tvůj pobyt 10.–14. 12.')
    expect(within(region).getByRole('button', { name: 'Co přivézt (2)' })).toBeInTheDocument()

    await userEvent.click(next())
    expect(next()).toHaveTextContent('1/3')
    expect(region).toHaveTextContent('Část přehledu se nepodařilo načíst')
  })

  it('žádná situace už není samostatnou kartou', async () => {
    renderOverview({ winterized: true, arrival: true })

    await strip()
    expect(screen.queryByTestId('dashboard-winter-banner')).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Vítej na chatě' })).not.toBeInTheDocument()
  })

  it('detail situace se otevře v panelu; Esc, klepnutí mimo i Zavřít ho zavřou a fokus se vrátí do proužku', async () => {
    renderOverview({ arrival: true })
    const action = await within(await strip()).findByRole('button', { name: 'Co přivézt (2)' })

    await userEvent.click(action)
    const panel = await screen.findByRole('dialog', { name: 'Vítej na chatě' })
    expect(panel).toHaveTextContent('Káva, Toaleťák')
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(action).toHaveFocus()

    await userEvent.click(action)
    await userEvent.click(await screen.findByTestId('modal-overlay'))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(action).toHaveFocus()

    await userEvent.click(action)
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Zavřít' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(action).toHaveFocus()
  })

  it('jedna situace je bez počitadla, bez situací se proužek nevykreslí', async () => {
    renderOverview({ winterized: true })
    expect(await strip()).toHaveTextContent('Chata je zazimovaná')
    expect(screen.queryByRole('button', { name: /^Další situace/ })).not.toBeInTheDocument()

    cleanup()
    renderOverview()
    await screen.findByRole('region', { name: 'Chata zatím čeká' })
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(screen.queryByRole('region', { name: 'Situace' })).not.toBeInTheDocument()
  })
})
