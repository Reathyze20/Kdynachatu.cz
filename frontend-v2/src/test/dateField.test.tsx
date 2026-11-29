import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState } from 'react'
import { apiClient } from '@/api/client'
import { DateField } from '@/components/shared/DateField'
import { BookingForm } from '@/features/reservations/ui/BookingForm'

vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ user: { userId: 'u-me' } }) }))

/** Výběr data ve stylu appky místo nativního kalendáře prohlížeče (#762, vzor APG „Date Picker Dialog“). */
function Field({ initial = '2027-08-12', min, onChange = vi.fn() }: { initial?: string; min?: string; onChange?: (v: string) => void }) {
  const [value, setValue] = useState(initial)
  return (
    <>
      <label htmlFor="d">Příjezd</label>
      <DateField id="d" label="Příjezd" value={value} min={min} onChange={(v) => { onChange(v); setValue(v) }} />
    </>
  )
}

const day = (name: string) => screen.getByRole('button', { name })
const openPicker = (user: ReturnType<typeof userEvent.setup>, label = 'Příjezd') =>
  user.click(screen.getByRole('button', { name: `${label} – otevřít kalendář` }))
/** matchMedia jen pro vyjmenované dotazy; jsdom ho sám nemá (useMediaQuery pak vrací false = desktop). */
const stubMedia = (...matching: string[]) => vi.stubGlobal('matchMedia', (query: string) => ({ matches: matching.includes(query), addEventListener: vi.fn(), removeEventListener: vi.fn() }))

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

describe('výběr data (#762)', () => {
  it('tlačítko u pole otevře kalendář s českými dny, výběr dne zapíše datum a vrátí fokus do pole', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<Field onChange={onChange} />)

    await openPicker(user)
    const dialog = await screen.findByRole('dialog', { name: 'Příjezd – vyber den' })
    expect(within(dialog).getByText('Srpen 2027')).toBeInTheDocument()
    expect(within(dialog).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['po', 'út', 'st', 'čt', 'pá', 'so', 'ne'])
    expect(day('čtvrtek 12. srpna 2027').closest('[role="gridcell"]')).toHaveAttribute('aria-selected', 'true')

    await user.click(day('pátek 20. srpna 2027'))
    expect(onChange).toHaveBeenCalledWith('2027-08-20')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(screen.getByLabelText('Příjezd')).toHaveFocus()
    expect(screen.getByLabelText('Příjezd')).toHaveValue('2027-08-20')
  })

  it('klávesnice: šipky po dnech a týdnech, Home/End, PageUp/PageDown po měsících, Enter vybere', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<Field onChange={onChange} />)
    await openPicker(user)

    await waitFor(() => expect(day('čtvrtek 12. srpna 2027')).toHaveFocus())
    const steps = [
      ['{ArrowRight}', 'pátek 13. srpna 2027'], ['{ArrowDown}', 'pátek 20. srpna 2027'], ['{ArrowLeft}', 'čtvrtek 19. srpna 2027'],
      ['{ArrowUp}', 'čtvrtek 12. srpna 2027'], ['{Home}', 'pondělí 9. srpna 2027'], ['{End}', 'neděle 15. srpna 2027'],
      ['{PageDown}', 'středa 15. září 2027'], ['{PageUp}', 'neděle 15. srpna 2027'],
    ]
    for (const [key, name] of steps) {
      await user.keyboard(key)
      expect(day(name)).toHaveFocus()
    }
    await user.keyboard('{Enter}')
    expect(onChange).toHaveBeenCalledWith('2027-08-15')
    await waitFor(() => expect(screen.getByLabelText('Příjezd')).toHaveFocus())
  })

  it('Esc zavře kalendář bez změny a fokus se vrátí do pole; Alt+šipka dolů ho z pole otevře', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<Field onChange={onChange} />)
    screen.getByLabelText('Příjezd').focus()

    await user.keyboard('{Alt>}{ArrowDown}{/Alt}')
    await waitFor(() => expect(day('čtvrtek 12. srpna 2027')).toHaveFocus())
    await user.keyboard('{ArrowRight}{Escape}')

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(onChange).not.toHaveBeenCalled()
    expect(screen.getByLabelText('Příjezd')).toHaveFocus()
  })

  it('den před `min` nejde vybrat myší ani klávesnicí; prázdné pole otevře měsíc `min`', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<Field initial="" min="2027-08-12" onChange={onChange} />)
    await openPicker(user)

    expect(day('středa 11. srpna 2027')).toHaveAttribute('aria-disabled', 'true')
    await user.click(day('středa 11. srpna 2027'))
    await user.keyboard('{ArrowLeft}{Enter}')
    expect(onChange).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('ruční zápis do pole funguje dál', () => {
    const onChange = vi.fn()
    render(<Field onChange={onChange} />)
    fireEvent.change(screen.getByLabelText('Příjezd'), { target: { value: '2027-09-01' } })
    expect(onChange).toHaveBeenCalledWith('2027-09-01')
  })

  it('na mobilu se kalendář otevře jako sheet (Modal), na dotyku i klepnutím do pole bez nativního výběru', async () => {
    stubMedia('(max-width: 767px)', '(pointer: coarse)')
    const user = userEvent.setup()
    render(<Field />)
    const input = screen.getByLabelText('Příjezd')
    expect(input).toHaveAttribute('readonly')

    await user.click(input)
    const sheet = await screen.findByRole('dialog', { name: 'Příjezd – vyber den' })
    expect(within(sheet).getByTestId('modal-card')).toBeInTheDocument()
    await waitFor(() => expect(day('čtvrtek 12. srpna 2027')).toHaveFocus())
    // Modal přesouvá fokus na první pole až po 50 ms; den ho musí udržet i potom.
    await new Promise((r) => setTimeout(r, 120))
    expect(day('čtvrtek 12. srpna 2027')).toHaveFocus()

    await user.click(day('sobota 14. srpna 2027'))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(input).toHaveValue('2027-08-14')
    expect(input).toHaveFocus()
  })
})

describe('formulář rezervace s výběrem data (#762)', () => {
  it('v kalendáři odjezdu nejde vybrat den před příjezdem, vybraný den se zapíše do pole', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValue({ data: [] })
    const user = userEvent.setup()
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <BookingForm open onClose={vi.fn()} fromDate="2027-08-02" toDate="2027-08-04" existing={null} allReservations={[]} />
      </QueryClientProvider>,
    )
    await waitFor(() => expect(screen.getByLabelText('Příjezd')).toHaveFocus())

    await openPicker(user, 'Odjezd')
    expect(day('neděle 1. srpna 2027')).toHaveAttribute('aria-disabled', 'true')
    await user.click(day('pátek 6. srpna 2027'))

    await waitFor(() => expect(screen.getByLabelText('Odjezd')).toHaveValue('2027-08-06'))
    expect(screen.getByLabelText('Příjezd')).toHaveValue('2027-08-02')
  })
})
