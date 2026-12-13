import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { PinnedNote } from '@/features/dashboard/PinnedNote'
import { AttentionCard } from '@/features/dashboard/AttentionCard'
import { buildAttention } from '@/features/dashboard/attention'
import { CabinScene } from '@/features/dashboard/CabinScene'
import type { AttentionItem, DashboardReservationsData } from '@/api/dashboard'

// Omezená výška karet Přehledu (#791, spec #787): dlouhý obsah se zkrátí a zbytek otevře panel. Fiktivní data.
vi.mock('@/api/client', () => ({
  default: { get: vi.fn(() => new Promise<never>(() => {})), patch: vi.fn(() => new Promise<never>(() => {})) },
}))
vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u-eva', cabinId: 'c-1', username: 'Eva', role: 'member' }, isAdmin: false, isGuest: false }),
}))

function renderCard(card: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>{card}</MemoryRouter>
    </QueryClientProvider>,
  )
}

/** Panel se zavře Esc, klepnutím mimo i tlačítkem Zavřít a fokus se pokaždé vrátí na odkaz, který ho otevřel. */
async function expectPanelClosesBackTo(trigger: HTMLElement, title: string) {
  const closers = [
    () => userEvent.keyboard('{Escape}'),
    async () => userEvent.click(await screen.findByTestId('modal-overlay')),
    async () => userEvent.click(within(await screen.findByRole('dialog', { name: title })).getByRole('button', { name: 'Zavřít' })),
  ]
  for (const close of closers) {
    await userEvent.click(trigger)
    await screen.findByRole('dialog', { name: title })
    await close()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(trigger).toHaveFocus()
  }
}

const LONG_NOTE =
  'Klíč je u sousedů v modré schránce. Prosím zalijte rajčata ve skleníku, vyneste koš a zkontrolujte, ' +
  'jestli je zavřený hlavní ventil vody. V lednici zůstala polévka, kdo přijede první, ať ji sní.'

describe('Nástěnka: dlouhý vzkaz se zkrátí na ~4 řádky (#791)', () => {
  const renderNote = (note: string) =>
    renderCard(<PinnedNote note={note} author="Jana" updatedAt="2026-12-09T08:00:00.000Z" onNoteUpdate={vi.fn()} />)

  it('krátký vzkaz je celý a odkaz „Zobrazit celé“ nemá', () => {
    renderNote('Klíč je u sousedů.')
    expect(screen.getByText('Klíč je u sousedů.')).not.toHaveClass('line-clamp-4')
    expect(screen.queryByRole('button', { name: 'Zobrazit celé' })).not.toBeInTheDocument()
  })

  it.each([
    ['dlouhý text', LONG_NOTE],
    ['víc než 4 řádky', 'Klíč u sousedů\nZalít rajčata\nVynést koš\nZavřít vodu\nSníst polévku'],
  ])('%s se zkrátí na 4 řádky s odkazem „Zobrazit celé“', (_case, note) => {
    renderNote(note)
    expect(screen.getByText((_, el) => el?.tagName === 'P' && el.textContent === note)).toHaveClass('line-clamp-4')
    expect(screen.getByRole('button', { name: 'Zobrazit celé' })).toBeInTheDocument()
  })

  it('„Zobrazit celé“ otevře panel s celým vzkazem a autorem', async () => {
    renderNote(LONG_NOTE)
    const link = screen.getByRole('button', { name: 'Zobrazit celé' })

    await userEvent.click(link)
    const panel = await screen.findByRole('dialog', { name: 'Vzkaz' })
    expect(panel).toHaveTextContent(LONG_NOTE)
    expect(panel).toHaveTextContent('Jana, 9. prosince')
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    await expectPanelClosesBackTo(link, 'Vzkaz')
  })
})

describe('Důležité: 3 řádky a „a další N“ (#791)', () => {
  const supply = (name: string): AttentionItem => ({ name, isEmpty: true, isEssential: true, inventoryId: `inv-${name}`, shoppingItemId: null })
  const renderImportant = (...names: string[]) =>
    renderCard(<AttentionCard attention={buildAttention({ supplies: names.map(supply) })} onOpenNote={vi.fn()} />)
  const rowNames = (el: HTMLElement) => within(el).getAllByRole('listitem').map((row) => row.textContent?.replace(/^Došlo|Koupím já$/g, ''))

  it('se 3 řádky je karta celá a odkaz nemá', () => {
    renderImportant('Toaleťák', 'Sirky', 'Sůl')
    expect(rowNames(screen.getByRole('region', { name: 'Důležité' }))).toEqual(['Toaleťák', 'Sirky', 'Sůl'])
    expect(screen.queryByRole('button', { name: /^a další/ })).not.toBeInTheDocument()
  })

  it('s 5 řádky ukáže první 3 a „a další 2“, který otevře panel se všemi', async () => {
    renderImportant('Toaleťák', 'Sirky', 'Sůl', 'Káva', 'Olej')
    const card = screen.getByRole('region', { name: 'Důležité' })
    expect(rowNames(card)).toEqual(['Toaleťák', 'Sirky', 'Sůl'])
    const link = within(card).getByRole('button', { name: 'a další 2' })

    await userEvent.click(link)
    const panel = await screen.findByRole('dialog', { name: 'Důležité' })
    expect(rowNames(panel)).toEqual(['Toaleťák', 'Sirky', 'Sůl', 'Káva', 'Olej'])
    expect(within(panel).getByRole('button', { name: 'Koupím já: Olej' })).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    await expectPanelClosesBackTo(link, 'Důležité')
  })

  it('od pěti dalších skloňuje „a dalších N“', () => {
    renderImportant('Toaleťák', 'Sirky', 'Sůl', 'Káva', 'Olej', 'Mouka', 'Rýže', 'Čaj')
    expect(screen.getByRole('button', { name: 'a dalších 5' })).toBeInTheDocument()
  })

  it('vzkaz z panelu se otevře místo panelu, ne přes něj', async () => {
    const onOpenNote = vi.fn()
    const note = { text: 'Klíč je u sousedů.', author: 'Jana', updatedAt: new Date().toISOString() }
    renderCard(<AttentionCard attention={buildAttention({ supplies: ['Toaleťák', 'Sirky', 'Sůl'].map(supply), note })} onOpenNote={onOpenNote} />)

    await userEvent.click(screen.getByRole('button', { name: 'a další 1' }))
    const panel = await screen.findByRole('dialog', { name: 'Důležité' })
    await userEvent.click(within(panel).getByRole('button', { name: /Klíč je u sousedů/ }))
    expect(onOpenNote).toHaveBeenCalledOnce()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })
})

describe('Scéna chaty: pevná výška (#791)', () => {
  const EMPTY_CABIN: DashboardReservationsData = {
    activeReservation: null, upcomingReservations: [], myNextReservation: null, departingToday: false,
    departingReservationId: null, nextFreeWeekend: null, lastStay: null, stats: { myNightsThisYear: 0, totalStaysThisMonth: 0 },
  }

  it('animovaná i statická scéna má stejnou pevnou výšku', () => {
    const heightOf = (mode: 'animated' | 'static') => {
      const { unmount } = render(<CabinScene data={EMPTY_CABIN} winterized={false} mode={mode} />)
      const height = screen.getByRole('img').getAttribute('class')?.match(/\bh-\[\d+px\]/)?.[0]
      unmount()
      return height
    }
    expect(heightOf('animated')).toMatch(/^h-\[\d+px\]$/)
    expect(heightOf('animated')).toBe(heightOf('static'))
  })
})
