import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AppShell } from '@/components/layout/AppShell'
import { DEMO_ACCOUNTS_KEY } from '@/features/auth/hooks/useDemoAccounts'

// Karta „Co vyzkoušet“ je zatím skrytá (#777): AppShell ji nepřipojuje ani na stagingu. Fiktivní účet.
vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ user: { userId: 'u-mamka', username: 'demo-mamka', animalIcon: null }, isGuest: false }),
}))
vi.mock('@/hooks/useRealtimeSync', () => ({ useRealtimeSync: () => undefined }))
vi.mock('@/features/dashboard/sceneMode', () => ({ useMigrateDeviceSceneMode: () => undefined }))
vi.mock('@/components/layout/DesktopSidebar', () => ({ DesktopSidebar: () => null }))
vi.mock('@/components/layout/MobileHeader', () => ({ MobileHeader: () => null }))
vi.mock('@/components/layout/MobileNav', () => ({ MobileNav: () => null }))
vi.mock('@/components/layout/ProfileDrawer', () => ({ ProfileDrawer: () => null }))
vi.mock('@/components/layout/AppBackdrop', () => ({ AppBackdrop: () => null }))
vi.mock('@/components/shared/OfflineBanner', () => ({ OfflineBanner: () => null }))

describe('AppShell na stagingu (#777)', () => {
  it('nepřipojuje kartu „Co vyzkoušet“ ani její sbalené tlačítko', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    // Testovací účty už načtené = staging, karta by se ukázala hned
    queryClient.setQueryData(DEMO_ACCOUNTS_KEY, [{ username: 'demo-mamka', label: 'Mamka', role: 'user', password: 'Clen-heslo-4567' }])
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/dashboard']}>
          <Routes>
            <Route element={<AppShell />}>
              <Route path="/dashboard" element={<p>Obsah Přehledu</p>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    )

    expect(await screen.findByText('Obsah Přehledu')).toBeInTheDocument()
    expect(screen.queryByTestId('testing-checklist')).not.toBeInTheDocument()
    expect(screen.queryByTestId('testing-checklist-toggle')).not.toBeInTheDocument()
  })
})
