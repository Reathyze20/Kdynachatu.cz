import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { InternalAxiosRequestConfig } from 'axios'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Reservation } from '@/api/reservations'
import { HandoverPage } from '@/features/handover/HandoverPage'
import { CheckoutSection } from '@/features/reservations/ui/CheckoutSection'
import { RESERVATIONS_KEY } from '@/features/reservations/hooks/useReservations'
import { clearRejection, enqueueMutation, flushQueue, getRejection } from '@/lib/offlineQueue'
import skeletonCssRaw from '@/styles/skeleton.css?raw'

// Pravidlo E4 (#276): předávka odeslaná bez signálu má štítek „Čeká na odeslání“,
// po odeslání fronty štítek zmizí. Fiktivní data, žádná reálná chata.
const { api } = vi.hoisted(() => ({ api: { get: vi.fn(), patch: vi.fn(), post: vi.fn(), request: vi.fn() } }))
vi.mock('@/api/client', () => ({ default: api }))
vi.mock('@/lib/toast', () => ({ showToast: vi.fn() }))

/** Napodobí interceptor v api/client.ts bez signálu: request jde do fronty a odmítne se. */
function failOfflineIntoQueue(method: string) {
  return async (url: string, data?: unknown) => {
    enqueueMutation({ method, url, data, headers: {} } as InternalAxiosRequestConfig)
    throw Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK', queuedOffline: true })
  }
}

async function reconnectAndFlush() {
  api.request.mockResolvedValue({ data: {} })
  await act(() => flushQueue())
}

const TODAY = '2026-12-10'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(`${TODAY}T10:00:00`))
  localStorage.clear()
  sessionStorage.clear()
  api.get.mockReset().mockResolvedValue({ data: {} })
  api.patch.mockReset().mockImplementation(failOfflineIntoQueue('patch'))
  api.post.mockReset().mockImplementation(failOfflineIntoQueue('post'))
  api.request.mockReset()
})
afterEach(() => vi.useRealTimers())

function renderWithClient(ui: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  qc.setQueryData(RESERVATIONS_KEY, { reservations: [], availabilities: [] })
  render(<QueryClientProvider client={qc}><MemoryRouter>{ui}</MemoryRouter></QueryClientProvider>)
}

describe('Předávka bez signálu: štítek „Čeká na odeslání“', () => {
  it('v detailu pobytu: potvrzení bez signálu ukáže štítek místo chyby a po odeslání zmizí', async () => {
    const reservation: Reservation = {
      id: 'r-2', userId: 'u-eva', username: 'Eva', from: '2026-12-08', to: TODAY,
      purpose: 'Víkend', status: 'primary', isCheckoutCompleted: false,
    }
    renderWithClient(<CheckoutSection reservation={reservation} />)

    fireEvent.click(await screen.findByRole('button', { name: 'Potvrdit odjezd' }))

    expect(await screen.findByText('Čeká na odeslání')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()

    await reconnectAndFlush()

    await waitFor(() => expect(screen.queryByText('Čeká na odeslání')).toBeNull())
  })

  it('štítek bere barvy z tokenů s ověřeným kontrastem ve světlém i tmavém režimu', () => {
    const rule = skeletonCssRaw.match(/\.pending-sync-badge\s*\{([^}]*)\}/)?.[1] ?? ''
    expect(rule).toContain('background: var(--low-bg)')
    expect(rule).toContain('color: rgb(var(--low))')
  })
})

// #736: server přehrání předávky z fronty odmítne → tab Předávka přestane čekat a nabídne vyplnit znovu.
describe('Předávka na tabu: odmítnuté přehrání z fronty', () => {
  const PATH = '/reservations/r-mine/checkout'
  const STAY = { reservationId: 'r-mine', from: '2026-12-08', to: TODAY, phase: 'departure', isCheckoutCompleted: false }
  const SAVED = { isCheckoutCompleted: true, checkoutCompletedByUsername: 'Eva', checkoutCompletedAt: `${TODAY}T09:00:00Z`, checkoutState: { note: 'Klíč je u souseda' } }
  const rejected = Object.assign(new Error('Request failed with status code 404'), {
    isAxiosError: true, response: { status: 404, data: { message: 'Rezervace nenalezena' } },
  })
  const routes = (myStay: unknown, saved: unknown = SAVED) => {
    const data: Record<string, unknown> = { '/handover': { myStay, lastHandover: null }, '/cabin': { departureChecklist: null }, [PATH]: saved }
    api.get.mockImplementation((url: string) => Promise.resolve({ data: data[url] }))
  }
  const noteField = () => screen.getByRole('textbox', { name: /Vzkaz pro dalšího/ })

  /** Předá chatu bez signálu (do fronty) a server přehrání odmítne. */
  async function handOverOfflineThenReject() {
    renderWithClient(<HandoverPage />)
    fireEvent.change(await screen.findByRole('textbox', { name: /Vzkaz pro dalšího/ }), { target: { value: 'Klíč je u souseda' } })
    fireEvent.click(screen.getByRole('button', { name: 'Předat chatu' }))
    expect(await screen.findByText('Čeká na připojení')).toBeTruthy()
    api.request.mockRejectedValue(rejected)
    await act(() => flushQueue())
  }

  afterEach(() => clearRejection('patch', PATH))

  it('zruší „Čeká na připojení“, ukáže chybu s vyplněnými údaji a jde předat znovu', async () => {
    routes(STAY)
    await handOverOfflineThenReject()

    expect(screen.queryByText('Čeká na připojení')).toBeNull()
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Předávka se neuložila, server ji po obnovení signálu odmítl: Rezervace nenalezena. Zkontroluj údaje a předej chatu znovu.')
    expect(noteField()).toHaveProperty('value', 'Klíč je u souseda')

    let resolve!: (v: unknown) => void
    api.patch.mockReturnValue(new Promise((r) => { resolve = r }))
    fireEvent.click(screen.getByRole('button', { name: 'Předat chatu' }))
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
    expect(api.patch).toHaveBeenLastCalledWith(PATH, { checkoutState: { heatingOff: false, waterOff: false, note: 'Klíč je u souseda' } })
    await act(async () => resolve({ data: SAVED }))
    expect(await screen.findByRole('region', { name: 'Chata předána' })).toBeTruthy()
    expect(getRejection('patch', PATH)).toBeUndefined()
  })

  it('„Zrušit“ po odmítnutí nevrátí „Čeká na připojení“, ale prázdný formulář', async () => {
    routes(STAY)
    await handOverOfflineThenReject()

    fireEvent.click(await screen.findByRole('button', { name: 'Zrušit' }))

    expect(screen.queryByText('Čeká na připojení')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(noteField()).toHaveProperty('value', '')
    expect(getRejection('patch', PATH)).toBeUndefined()
  })

  it('dokončená předávka má přednost před starším odmítnutím', async () => {
    enqueueMutation({ method: 'patch', url: PATH, data: { checkoutState: { note: 'Stará' } }, headers: {} } as InternalAxiosRequestConfig)
    api.request.mockRejectedValue(rejected)
    await flushQueue()
    expect(getRejection('patch', PATH)).toBeDefined()
    routes({ ...STAY, isCheckoutCompleted: true })

    renderWithClient(<HandoverPage />)

    expect(await screen.findByRole('region', { name: 'Chata předána' })).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('odmítnutá úprava dokončené předávky (dokončení starší než úprava) ukáže formulář s úpravou', async () => {
    routes({ ...STAY, isCheckoutCompleted: true }, { ...SAVED, checkoutCompletedAt: `${TODAY}T07:00:00Z` })
    renderWithClient(<HandoverPage />)
    fireEvent.click(within(await screen.findByRole('region', { name: 'Chata předána' })).getByRole('button', { name: 'Upravit předávku' }))
    fireEvent.change(noteField(), { target: { value: 'Nový vzkaz' } })
    fireEvent.click(screen.getByRole('button', { name: 'Předat chatu' }))
    expect(await screen.findByText('Čeká na připojení')).toBeTruthy()

    api.request.mockRejectedValue({ ...rejected, response: { status: 404, data: { message: 'Rezervace nenalezena.' } } })
    await act(() => flushQueue())

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Předávka se neuložila, server ji po obnovení signálu odmítl: Rezervace nenalezena. Zkontroluj údaje a předej chatu znovu.')
    expect(noteField()).toHaveProperty('value', 'Nový vzkaz')
    expect(screen.queryByRole('region', { name: 'Chata předána' })).toBeNull()
  })

  it('úspěšné předání v detailu pobytu zapomene starší odmítnutí', async () => {
    const path = '/reservations/r-2/checkout'
    enqueueMutation({ method: 'patch', url: path, data: {}, headers: {} } as InternalAxiosRequestConfig)
    api.request.mockRejectedValue(rejected)
    await flushQueue()
    expect(getRejection('patch', path)).toBeDefined()
    api.patch.mockResolvedValue({ data: SAVED })
    const reservation: Reservation = {
      id: 'r-2', userId: 'u-eva', username: 'Eva', from: '2026-12-08', to: TODAY, purpose: 'Víkend', status: 'primary', isCheckoutCompleted: false,
    }
    renderWithClient(<CheckoutSection reservation={reservation} />)

    fireEvent.click(await screen.findByRole('button', { name: 'Potvrdit odjezd' }))

    await waitFor(() => expect(getRejection('patch', path)).toBeUndefined())
  })
})
