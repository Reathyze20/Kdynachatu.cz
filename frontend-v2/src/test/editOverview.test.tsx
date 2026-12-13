import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DashboardPage } from '@/features/dashboard/DashboardPage'
import { ProfileDrawer } from '@/components/layout/ProfileDrawer'
import { Toast } from '@/components/shared/Toast'
import apiClient from '@/api/client'
import type { DashboardReservationsData } from '@/api/dashboard'

// Režim úprav Přehledu (#770, spec #768; dřív sheet, #686) a sekce „Přehled“ v Můj profil. Fiktivní účet a chata, žádná data rodiny.
const { responses } = vi.hoisted(() => ({ responses: new Map<string, unknown>() }))
vi.mock('@/api/client', () => ({
  default: {
    get: vi.fn((url: string) => (responses.has(url) ? Promise.resolve({ data: responses.get(url) }) : new Promise<never>(() => {}))),
    put: vi.fn(() => new Promise<never>(() => {})),
    post: vi.fn(() => new Promise<never>(() => {})),
    delete: vi.fn(() => new Promise<never>(() => {})),
    patch: vi.fn(() => new Promise<never>(() => {})),
  },
}))
vi.mock('@/api/dashboard', () => ({ fetchWeather: vi.fn(() => Promise.resolve(null)) }))
const { auth } = vi.hoisted(() => ({ auth: { isGuest: false } }))
vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({
    user: { userId: 'u-eva', cabinId: 'c-1', username: 'Eva', role: auth.isGuest ? 'guest' : 'user', animalIcon: null, isSuperAdmin: false },
    isAdmin: false, isSuperAdmin: false, isGuest: auth.isGuest, token: 'token',
    logout: vi.fn(), login: vi.fn(), updateAnimalIcon: vi.fn(),
  }),
}))

const EMPTY: DashboardReservationsData = {
  activeReservation: null, upcomingReservations: [], myNextReservation: null, departingToday: false, departingReservationId: null,
  nextFreeWeekend: null, lastStay: null, stats: { myNightsThisYear: 0, totalStaysThisMonth: 0 },
}
const TOGGLE_ORDER = ['Počasí', 'Scéna chaty', 'Od minule', 'Potom a volno', 'Počasí na pobyt', 'Akce v kraji', 'Nástěnka']

function setApi(dashboardPrefs: Record<string, unknown> | null) {
  responses.set('/users/me', { id: 'u-eva', username: 'Eva', email: 'eva@example.test', color: '#5d9b62', animalIcon: null, role: 'user', isEmailVerified: true, dashboardPrefs })
  responses.set('/cabin', { id: 'c-1', name: 'Chata U Lesa', weatherLocation: null, departureChecklist: [] })
  responses.set('/dashboard/reservations', EMPTY)
  responses.set('/dashboard/shopping', { pendingShoppingItems: [], totalPendingShoppingCount: 0, totalItemsCount: 0, essentialWarning: null })
  responses.set('/dashboard/notes', { latestNotes: [], pinnedHandoverNote: null, handoverNoteAuthor: null, handoverNoteUpdatedAt: null })
}

/** PATCH /users/me uloží preference jako server: sloučí změnu s uloženými. */
function patchSucceeds() {
  vi.mocked(apiClient.patch).mockImplementation((_url: string, body?: unknown) => {
    const me = responses.get('/users/me') as { dashboardPrefs: Record<string, boolean> | null }
    const dashboardPrefs = { ...me.dashboardPrefs, ...(body as { dashboardPrefs: Record<string, boolean> }).dashboardPrefs }
    responses.set('/users/me', { ...me, dashboardPrefs })
    return Promise.resolve({ data: { message: 'ok', user: { email: null, color: '#5d9b62', animalIcon: null, dashboardPrefs } } })
  })
}

function renderOverview({ withProfile = false } = {}) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <DashboardPage />
        {withProfile && <ProfileDrawer isOpen onClose={vi.fn()} />}
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

async function openEditMode() {
  fireEvent.click(await screen.findByRole('button', { name: 'Upravit Přehled' }))
  const bar = await screen.findByRole('region', { name: 'Upravuješ Přehled' })
  // Přepnout jde, až dorazí uložené preference
  await waitFor(() => expect(within(bar).getByRole('switch', { name: 'Počasí' })).toBeEnabled())
  return bar
}
const hiddenTray = () => screen.getByRole('region', { name: 'Skryté bloky – klepnutím vrátíš' })
const sceneShown = () => screen.queryByRole('img', { name: /^Scéna chaty/ })

beforeEach(() => {
  localStorage.clear()
  vi.mocked(apiClient.patch).mockReset().mockImplementation(() => new Promise<never>(() => {}))
})
afterEach(() => {
  responses.clear()
  auth.isGuest = false
})

describe('režim úprav Přehledu (#770, dřív sheet #686)', () => {
  it('Upravit zapne režim úprav s lištou a hlavičkami bloků, Skrýt blok schová, Hotovo vrátí fokus', async () => {
    setApi({ noticeboard: true })
    renderOverview()

    const bar = await openEditMode()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(within(bar).getAllByRole('switch').map((t) => t.closest('label')?.textContent)).toEqual(['Počasí', 'Akce v kraji'])
    // Na chatě teď a Důležité jsou vidět vždy, i prázdné; místo Skrýt mají zámek
    for (const name of ['Na chatě teď', 'Důležité']) {
      const block = screen.getByRole('region', { name })
      expect(within(block).getByRole('img', { name: 'Vždy vidět, nejde skrýt' })).toBeInTheDocument()
      expect(within(block).queryByRole('button', { name: /^Skrýt/ })).not.toBeInTheDocument()
    }
    // Obsah bloku je jen náhled
    expect(screen.getByTestId('dashboard-handover-widget').closest('[inert]')).not.toBeNull()
    expect(within(hiddenTray()).getAllByRole('button').map((b) => b.textContent)).toEqual(['Scéna chaty', 'Od minule', 'Potom a volno', 'Počasí na pobyt'])
    // Skrýt blok schová, přesune mezi skryté bloky a uloží
    fireEvent.click(within(screen.getByRole('region', { name: 'Nástěnka' })).getByRole('button', { name: 'Skrýt blok Nástěnka' }))
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Nástěnka' })).not.toBeInTheDocument())
    expect(within(hiddenTray()).getAllByRole('button').at(-1)).toHaveTextContent('Nástěnka')
    expect(apiClient.patch).toHaveBeenCalledWith('/users/me', { dashboardPrefs: { noticeboard: false } })

    fireEvent.click(within(bar).getByRole('button', { name: 'Hotovo' }))
    expect(screen.queryByRole('region', { name: 'Upravuješ Přehled' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Upravit Přehled' })).toHaveFocus()
  })

  // #789 (spec #787): vrácený blok jde na konec pořadí priorit, uloží se `order` místo `layout: { left, right }`
  it('klepnutí na skrytý blok ho ukáže hned, ještě než server odpoví, a uloží ho na konec pořadí', async () => {
    setApi(null)
    renderOverview()
    await screen.findByRole('region', { name: 'Chata zatím čeká' })
    expect(sceneShown()).not.toBeInTheDocument()

    await openEditMode()
    fireEvent.click(within(hiddenTray()).getByRole('button', { name: 'Scéna chaty' }))

    // PATCH v tomhle testu nikdy neodpoví: změna se ukáže bez čekání na server
    expect(await screen.findByRole('img', { name: /^Scéna chaty/ })).toBeInTheDocument()
    expect(within(hiddenTray()).queryByRole('button', { name: 'Scéna chaty' })).not.toBeInTheDocument()
    const order = ['now', 'important', 'sinceLast', 'laterAndFree', 'stayForecast', 'noticeboard', 'cabinScene']
    expect(apiClient.patch).toHaveBeenCalledWith('/users/me', { dashboardPrefs: { cabinScene: true, order, layout: null } })
  })

  it('vypnuté Počasí z Přehledu zmizí a po uložení zůstane vypnuté', async () => {
    setApi(null)
    patchSucceeds()
    renderOverview()
    const bar = await openEditMode()
    fireEvent.click(within(bar).getByRole('switch', { name: 'Počasí' }))

    await waitFor(() => expect(apiClient.patch).toHaveBeenCalledWith('/users/me', { dashboardPrefs: { weather: false } }))
    // Po uložení se stav srovná se serverem a přepínač zůstane vypnutý
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(within(bar).getByRole('switch', { name: 'Počasí' })).not.toBeChecked()
  })

  it('když server změnu odmítne, Přehled se vrátí a ukáže se toast', async () => {
    setApi(null)
    let reject: (err: Error) => void = () => {}
    vi.mocked(apiClient.patch).mockImplementation(() => new Promise((_resolve, rej) => { reject = rej }))
    render(<Toast />)
    renderOverview()
    await openEditMode()
    fireEvent.click(within(hiddenTray()).getByRole('button', { name: 'Scéna chaty' }))
    expect(await screen.findByRole('img', { name: /^Scéna chaty/ })).toBeInTheDocument()

    reject(Object.assign(new Error('Request failed with status code 500'), { response: { status: 500, data: { message: 'Chyba serveru' } } }))

    expect(await screen.findByTestId('toast')).toHaveTextContent('Nastavení Přehledu se nepodařilo uložit')
    await waitFor(() => expect(within(hiddenTray()).getByRole('button', { name: 'Scéna chaty' })).toBeInTheDocument())
    expect(sceneShown()).not.toBeInTheDocument()
  })

  it('Obnovit výchozí pošle dashboardPrefs: null bez dialogu a Vrátit v toastu obnoví předchozí preference', async () => {
    const saved = { noticeboard: true, layout: { left: ['important', 'now'], right: ['noticeboard'] } }
    setApi(saved)
    render(<Toast />)
    renderOverview()
    const bar = await openEditMode()
    fireEvent.click(within(bar).getByRole('button', { name: 'Obnovit výchozí' }))

    await waitFor(() => expect(apiClient.patch).toHaveBeenCalledWith('/users/me', { dashboardPrefs: null }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(await within(hiddenTray()).findByRole('button', { name: 'Nástěnka' })).toBeInTheDocument()
    const toast = await screen.findByTestId('toast')
    expect(toast).toHaveTextContent('Rozložení obnoveno.')
    fireEvent.click(within(toast).getByRole('button', { name: 'Vrátit' }))
    await waitFor(() => expect(apiClient.patch).toHaveBeenLastCalledWith('/users/me', { dashboardPrefs: saved }))
  })
})

describe('Upravit Přehled v hlavičce stránky (#765)', () => {
  afterEach(() => vi.unstubAllGlobals())
  const onDesktop = () => vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(min-width: 1024px)', addEventListener: vi.fn(), removeEventListener: vi.fn() }))

  it('na mobilu je tlačítko v hlavičce s názvem chaty, ne dole pod bloky, a zapne režim úprav', async () => {
    setApi(null)
    renderOverview()

    const header = await screen.findByTestId('cabin-today')
    expect(within(header).getByRole('heading', { level: 1 })).toBeInTheDocument()
    const button = within(header).getByRole('button', { name: 'Upravit Přehled' })
    // Na Přehledu je jediné místo s tímto tlačítkem, dole pod bloky už odkaz není
    expect(screen.getAllByRole('button', { name: 'Upravit Přehled' })).toHaveLength(1)
    expect(button.compareDocumentPosition(screen.getByTestId('dashboard-stack')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

    fireEvent.click(button)
    expect(await screen.findByRole('region', { name: 'Upravuješ Přehled' })).toHaveTextContent('V hlavičce Přehledu:')
  })

  it('na desktopu je „Upravit“ plovoucí vpravo dole mimo bloky, v režimu úprav zmizí a po Hotovo dostane fokus (#777)', async () => {
    onDesktop()
    setApi(null)
    renderOverview()
    const clearance = () => document.documentElement.style.getPropertyValue('--overview-edit-clearance')

    const button = await screen.findByRole('button', { name: 'Upravit Přehled' })
    expect(button).toHaveTextContent('Upravit')
    expect(screen.getAllByRole('button', { name: 'Upravit Přehled' })).toHaveLength(1)
    expect(button.parentElement).toHaveClass('fixed')
    // Nad bloky už není řádek hlavičky, titulek zůstává jen pro čtečky
    const page = screen.getByTestId('dashboard-page')
    expect(page).not.toContainElement(button)
    expect(page.querySelector('header')).toBeNull()
    expect(await screen.findByRole('heading', { level: 1, name: 'Chata U Lesa' })).toHaveClass('sr-only')
    // Toasty se zvednou nad tlačítko
    expect(clearance()).toMatch(/^\d+px$/)

    fireEvent.click(button)
    const bar = await screen.findByRole('region', { name: 'Upravuješ Přehled' })
    expect(bar).toHaveTextContent('V levém menu:')
    expect(screen.queryByRole('button', { name: 'Upravit Přehled' })).not.toBeInTheDocument()
    expect(clearance()).toBe('')
    // #789: do příchodu panelu Pořadí karet je režim úprav i na desktopu jeden sloupec
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument()

    fireEvent.click(within(bar).getByRole('button', { name: 'Hotovo' }))
    expect(screen.getByRole('button', { name: 'Upravit Přehled' })).toHaveFocus()
    expect(clearance()).toMatch(/^\d+px$/)
  })

  it('host tlačítko v hlavičce nevidí ani na desktopu', async () => {
    onDesktop()
    auth.isGuest = true
    setApi(null)
    renderOverview()

    await screen.findByRole('region', { name: 'Chata zatím čeká' })
    expect(screen.queryByRole('button', { name: 'Upravit Přehled' })).not.toBeInTheDocument()
  })
})

describe('Přehled v Můj profil (#686)', () => {
  it('profil má stejné přepínače a s režimem úprav na Přehledu ukazuje stejný stav', async () => {
    setApi(null)
    renderOverview({ withProfile: true })

    const section = await screen.findByRole('group', { name: 'Přehled' })
    const toggles = within(section).getAllByRole('switch')
    expect(toggles.map((t) => t.closest('label')?.textContent)).toEqual(TOGGLE_ORDER)
    await waitFor(() => expect(within(section).getByRole('switch', { name: 'Počasí' })).toBeEnabled())
    fireEvent.click(within(section).getByRole('switch', { name: 'Nástěnka' }))

    expect(await screen.findByTestId('dashboard-handover-widget')).toBeInTheDocument()
    await openEditMode()
    fireEvent.click(screen.getByRole('button', { name: 'Skrýt blok Nástěnka' }))
    await waitFor(() => expect(within(section).getByRole('switch', { name: 'Nástěnka' })).not.toBeChecked())
  })

  it('v profilu je Obnovit výchozí rozložení (#770)', async () => {
    setApi({ noticeboard: true })
    renderOverview({ withProfile: true })
    fireEvent.click(within(await screen.findByRole('group', { name: 'Přehled' })).getByRole('button', { name: 'Obnovit výchozí rozložení' }))
    await waitFor(() => expect(apiClient.patch).toHaveBeenCalledWith('/users/me', { dashboardPrefs: null }))
  })
})

describe('host (#686)', () => {
  it('nevidí odkaz Upravit Přehled ani sekci Přehled v profilu', async () => {
    auth.isGuest = true
    setApi(null)
    renderOverview({ withProfile: true })

    await screen.findByRole('region', { name: 'Chata zatím čeká' })
    await screen.findByText('Můj profil')
    expect(screen.queryByRole('button', { name: 'Upravit Přehled' })).not.toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Přehled' })).not.toBeInTheDocument()
    expect(screen.queryByRole('switch', { name: 'Počasí' })).not.toBeInTheDocument()
  })
})

// Přesouvání bloků šipkami a přetažením (#771) v jednom seznamu priorit (#789, spec #787 zrušil sloupce).
describe('přesouvání bloků v režimu úprav (#771)', () => {
  const order = () => screen.getAllByRole('button', { name: /^Přesunout blok / }).map((handle) => handle.getAttribute('aria-label')?.replace('Přesunout blok ', ''))
  const button = (name: string) => screen.getByRole('button', { name })

  // #789 (spec #787): dřív „i přes hranici sloupců“ s uložením `layout`; teď jeden seznam a `order`
  it('šipka posune blok, uloží pořadí hned, oznámí přesun a drží fokus', async () => {
    setApi({ noticeboard: true })
    renderOverview()
    await openEditMode()
    expect(order()).toEqual(['Na chatě teď', 'Důležité', 'Nástěnka'])
    expect(button('Posunout blok Na chatě teď nahoru')).toBeDisabled()
    expect(button('Posunout blok Nástěnka dolů')).toBeDisabled()
    fireEvent.click(button('Posunout blok Důležité dolů'))
    // PATCH v tomhle testu nikdy neodpoví: nové pořadí se ukáže bez čekání na server
    await waitFor(() => expect(order()).toEqual(['Na chatě teď', 'Nástěnka', 'Důležité']))
    const saved = ['now', 'noticeboard', 'cabinScene', 'sinceLast', 'laterAndFree', 'stayForecast', 'important']
    expect(apiClient.patch).toHaveBeenCalledWith('/users/me', { dashboardPrefs: { order: saved, layout: null } })
    expect(screen.getByText('Blok Důležité přesunut, pozice 3 z 3.')).toBeInTheDocument()
    // Na poslední pozici je ↓ zakázaná, fokus proto přejde na úchyt
    await waitFor(() => expect(button('Přesunout blok Důležité')).toHaveFocus())
    fireEvent.click(button('Posunout blok Na chatě teď dolů'))
    await waitFor(() => expect(order()[0]).toBe('Nástěnka'))
    await waitFor(() => expect(button('Posunout blok Na chatě teď dolů')).toHaveFocus())
  })

  it('když server přesun odmítne, pořadí se vrátí a ukáže se toast', async () => {
    setApi({ noticeboard: true })
    let reject: (err: Error) => void = () => {}
    vi.mocked(apiClient.patch).mockImplementation(() => new Promise((_resolve, rej) => { reject = rej }))
    render(<Toast />)
    renderOverview()
    await openEditMode()
    fireEvent.click(button('Posunout blok Na chatě teď dolů'))
    await waitFor(() => expect(order()[0]).toBe('Důležité'))
    reject(Object.assign(new Error('Request failed with status code 500'), { response: { status: 500, data: { message: 'Chyba serveru' } } }))
    expect(await screen.findByTestId('toast')).toHaveTextContent('Nastavení Přehledu se nepodařilo uložit')
    await waitFor(() => expect(order()[0]).toBe('Na chatě teď'))
  })

  // #789 (spec #787): prázdný sloupec s „Přetáhni sem blok“ zmizel se sloupci v režimu úprav
  it('úchyt jde ovládat klávesnicí s českými pokyny a oznámeními', async () => {
    setApi(null)
    renderOverview()
    await openEditMode()
    const handle = button('Přesunout blok Důležité')
    expect(document.getElementById(handle.getAttribute('aria-describedby') ?? '')).toHaveTextContent(/mezerníkem.*Esc/)
    fireEvent.keyDown(handle, { code: 'Space' })
    // Po zvednutí hlásí, nad čím blok je (jsdom nemá rozměry, cíl proto může být kterýkoli blok)
    expect(await screen.findByText(/^Blok Důležité (zvednut|je nad blokem)/)).toBeInTheDocument()
    fireEvent.keyDown(handle, { code: 'Escape' })
    expect(await screen.findByText('Přesun bloku Důležité zrušen.')).toBeInTheDocument()
    expect(apiClient.patch).not.toHaveBeenCalled()
  })
})
