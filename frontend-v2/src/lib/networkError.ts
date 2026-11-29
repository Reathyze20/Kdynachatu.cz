/**
 * lib/networkError.ts
 *
 * Detekuje síťovou chybu (žádné připojení) vs serverovou chybu (backend vrátil 4xx/5xx).
 *
 * Toto rozlišení umožňuje mutation handlers:
 *   - ✅ Při síťové chybě → ponechat optimistické UI, zobrazit soft toast
 *   - ❌ Při serverové chybě → rollback optimistického UI, zobrazit chybové hlášení
 */
import axios from 'axios'

/**
 * Vrátí `true` pokud je chyba způsobena výpadkem sítě (žádná odpověď od serveru),
 * `false` pokud server vrátil HTTP chybový kód (4xx / 5xx).
 */
export function isNetworkError(err: unknown): boolean {
  if (axios.isAxiosError(err)) {
    // err.response je undefined = request nikdy nedorazil na server
    return !err.response
  }
  // TypeError: Failed to fetch, NetworkError, etc.
  if (err instanceof TypeError) {
    return err.message.toLowerCase().includes('network') ||
           err.message.toLowerCase().includes('fetch')
  }
  return false
}

/**
 * Spojení vypadlo (`ERR_NETWORK`). Jen takový request se api/client.ts pokusí uložit do offline fronty;
 * timeout nebo zrušení (`ECONNABORTED`, `ERR_CANCELED`) je síťová chyba, ale do fronty nejde (#735).
 */
export function isConnectionLost(err: unknown): boolean {
  const error = err as { response?: unknown; code?: string; message?: string } | null
  return typeof error === 'object' && error !== null && !error.response
    && (error.code === 'ERR_NETWORK' || !!error.message?.includes('Network Error'))
}

export function getNetworkAwareLoadMessage(
  err: unknown,
  fallback = 'Data se teď nepodařilo načíst. Zkus to prosím znovu.',
): string {
  if (isNetworkError(err)) {
    return 'Vypadá to na problém s připojením. Obnov spojení a zkus načtení zopakovat.'
  }

  return fallback
}

export function getNetworkAwareActionMessage(
  err: unknown,
  fallback: string,
  offlineFallback = 'Spojení vypadlo dřív, než se změna stihla uložit. Zkus to znovu po obnovení připojení.',
): string {
  return isNetworkError(err) ? offlineFallback : fallback
}

/** Server akci odmítl kvůli oprávnění (403). */
export function isForbiddenError(err: unknown): boolean {
  return axios.isAxiosError(err) && err.response?.status === 403
}

/** Zpráva zobrazená při výpadku připojení místo červeného erroru */
export const OFFLINE_TOAST_MSG = 'Není připojení k internetu. Změnu po obnovení spojení zkontroluj a případně ji zopakuj.'
