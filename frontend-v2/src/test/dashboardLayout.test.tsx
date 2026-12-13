import { render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DashboardPage } from '@/features/dashboard/DashboardPage'

// Fiktivní API: odpovědi nikdy nedorazí, Přehled zůstane ve stavu načítání (skeletony). Dorazí jen
// preference se zapnutou Nástěnkou, ta je od #685 volitelný blok (spec #677).
const { pending } = vi.hoisted(() => ({ pending: () => new Promise<never>(() => {}) }))
vi.mock('@/api/client', () => ({
  default: { get: vi.fn((url: string) => (url === '/users/me' ? Promise.resolve({ data: { dashboardPrefs: { noticeboard: true } } }) : pending())) },
}))
vi.mock('@/api/dashboard', () => ({ fetchWeather: vi.fn(pending) }))
vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u-1', cabinId: 'c-1', username: 'Eva' }, isAdmin: false }),
}))

describe('Přehled ve dvousloupcovém rozložení (#171, #172)', () => {
  afterEach(() => vi.unstubAllGlobals())

  // #789 (spec #787): pod 1024 px je jeden sloupec, dva jsou jen od 1024 px; Nástěnka tu vychází do pravého
  it('karty jsou v hlavním sloupci a vzkaz v bočním panelu', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(min-width: 1024px)', addEventListener: vi.fn(), removeEventListener: vi.fn() }))
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <DashboardPage />
        </MemoryRouter>
      </QueryClientProvider>,
    )

    const layout = screen.getByTestId('two-column-layout')
    expect(within(layout).getByTestId('dashboard-page')).toContainElement(screen.getByTestId('dashboard-stack'))
    // #685: Nástěnka se ukáže až s preferencemi; od #789 jde do bočního panelu jako karta za polovinou pořadí
    const handover = await screen.findByTestId('dashboard-handover-widget')
    expect(screen.getByRole('complementary', { name: 'Kontext chaty' })).toContainElement(handover)
  })

  // #789: začátek pořadí jde do hlavního sloupce; prázdné Visí na tobě se nevykreslí, takže první je Na chatě teď
  it('Na chatě teď je ve výchozím pořadí první karta hlavního sloupce', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(min-width: 1024px)', addEventListener: vi.fn(), removeEventListener: vi.fn() }))
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <DashboardPage />
        </MemoryRouter>
      </QueryClientProvider>,
    )

    await screen.findByTestId('dashboard-handover-widget')
    const stack = screen.getByTestId('dashboard-stack')
    expect(stack.firstElementChild).toBe(screen.getByTestId('dashboard-reservation-widget'))
  })
})
