import { renderHook, waitFor } from '@testing-library/react'
import { AxiosError, type InternalAxiosRequestConfig } from 'axios'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { PropsWithChildren } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import apiClient from '@/api/client'
import type { InventoryItem } from '@/api/shopping'
import { INVENTORY_KEY, useBulkAddToCart } from '@/features/shopping/hooks/useInventory'
import { enqueueMutation, getQueueLength } from '@/lib/offlineQueue'
import { showToast } from '@/lib/toast'

// #735: „Vše do nákupu“ bez připojení jde přes skutečný interceptor a frontu, síť je odpojená.
// Fiktivní data, žádná reálná chata.
vi.mock('@/lib/toast', () => ({ showToast: vi.fn() }))

const stock = (id: string, name: string): InventoryItem =>
  ({ id, name, category: 'Potraviny', status: 'EMPTY', isEssential: false, inCart: false }) as InventoryItem
const pantry = [stock('s-kava', 'Káva'), stock('s-cukr', 'Cukr')]
const list = { id: 'list-1', name: 'Víkend' }

const offline = async (config: InternalAxiosRequestConfig) => {
  throw new AxiosError('Network Error', 'ERR_NETWORK', config)
}
const originalAdapter = apiClient.defaults.adapter

function renderBulkAdd() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  qc.setQueryData(INVENTORY_KEY, pantry)
  const wrapper = ({ children }: PropsWithChildren) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  const { result } = renderHook(() => useBulkAddToCart(), { wrapper })
  return { qc, result }
}

const inCart = (qc: QueryClient) => Object.fromEntries((qc.getQueryData<InventoryItem[]>(INVENTORY_KEY) ?? []).map(i => [i.name, i.inCart]))

beforeEach(() => {
  localStorage.clear()
  vi.mocked(showToast).mockClear()
  apiClient.defaults.adapter = offline
})
afterEach(() => {
  apiClient.defaults.adapter = originalAdapter
})

describe('Vše do nákupu offline (#735)', () => {
  it('zařadí všechny zásoby do fronty a ohlásí to jedním souhrnným toastem', async () => {
    const { qc, result } = renderBulkAdd()
    const invalidate = vi.spyOn(qc, 'invalidateQueries')

    result.current.mutate({ items: pantry, target: { list } })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    // Načítání bez připojení by přidalo druhý toast „Chyba připojení“; data obnoví odeslání fronty
    expect(invalidate).not.toHaveBeenCalled()
    expect(getQueueLength()).toBe(2)
    expect(vi.mocked(showToast).mock.calls).toEqual([
      [{ title: 'Uloženo do fronty', detail: 'Jsi offline. 2 zásoby se přidají do seznamu „Víkend“ po obnovení připojení.' }, 'info'],
    ])
    expect(inCart(qc)).toEqual({ Káva: true, Cukr: true })
  })

  it('zásobu, která se do plné fronty nevešla, nehlásí jako přidanou a řekne její jméno', async () => {
    // Fronta má limit 100 změn: po 99 čekajících se vejde jen první zásoba
    for (let i = 0; i < 99; i += 1) {
      enqueueMutation({ method: 'post', url: `/notes/n-${i}`, data: {}, headers: {} } as InternalAxiosRequestConfig)
    }
    const { qc, result } = renderBulkAdd()

    result.current.mutate({ items: pantry, target: { list } })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(getQueueLength()).toBe(100)
    expect(vi.mocked(showToast).mock.calls).toEqual([
      [{
        title: 'Některé zásoby se nepodařilo přidat do nákupu',
        detail: 'Cukr. Offline fronta je plná, zkus to znovu po obnovení připojení. 1 zásoba čeká ve frontě na připojení.',
      }, 'error'],
    ])
    expect(inCart(qc)).toEqual({ Káva: true, Cukr: false })
  })

  it('jiná chyba bez odpovědi (timeout) nehlásí plnou frontu a souhrn řekne, kolik zásob čeká ve frontě', async () => {
    const items = [...pantry, stock('s-sul', 'Sůl')]
    apiClient.defaults.adapter = async (config) => {
      if (config.url?.includes('s-cukr')) throw new AxiosError('timeout of 0ms exceeded', 'ECONNABORTED', config)
      return offline(config)
    }
    const { qc, result } = renderBulkAdd()
    qc.setQueryData(INVENTORY_KEY, items)

    result.current.mutate({ items, target: { list } })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(vi.mocked(showToast).mock.calls).toEqual([
      [{ title: 'Některé zásoby se nepodařilo přidat do nákupu', detail: 'Cukr. Zkus to znovu. 2 zásoby čekají ve frontě na připojení.' }, 'error'],
    ])
    expect(inCart(qc)).toEqual({ Káva: true, Cukr: false, Sůl: true })
  })

  it('jednotlivá změna offline dál ukáže toast „Uloženo do fronty“', async () => {
    await expect(apiClient.post('/inventory/s-kava/add-to-cart', { listId: 'list-1' })).rejects.toMatchObject({ queuedOffline: true })

    expect(showToast).toHaveBeenCalledWith(
      { title: 'Uloženo do fronty', detail: 'Jsi offline — změna se odešle automaticky po obnovení připojení.' },
      'info',
    )
  })
})
