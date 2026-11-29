/**
 * Řádek řetězce turnusu „teď → další → pak“ (návrh #4 díl 3 = A, #211). Jen vykresluje uzly z `buildTurnusChain`,
 * takže ho může převzít i Přehled (#172). Uzel s pobytem je tlačítko, „Volno“ jen text. Dlouhá jména se zkracují,
 * ať se řádek vejde na 360 px; čtečka slyší u každého uzlu, kde v řetězci je, kdo a kdy přijede.
 */
import { ArrowRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { formatShortDate } from '@/lib/format'
import type { TurnusChainKind, TurnusChainNode } from '@/lib/turnusChain'
import { cn } from '@/lib/utils'

const KIND_LABEL: Record<TurnusChainKind, string> = { now: 'Teď', next: 'Další', later: 'Pak' }
const NODE_CLASS = 'h-auto min-h-(--touch-target-min) min-w-0 flex-1 flex-col gap-0 px-2 py-1'

interface TurnusChainLineProps {
  nodes: TurnusChainNode[]
  /** Klepnutí na uzel s pobytem, dostane id pobytu. */
  onSelect: (stayId: string) => void
  className?: string
}

export function TurnusChainLine({ nodes, onSelect, className }: TurnusChainLineProps) {
  if (nodes.length === 0) return null
  return (
    <ol aria-label="Kdo je na chatě teď a kdo přijede" className={cn('m-0 flex list-none items-center gap-1 p-0', className)}>
      {nodes.map(({ kind, stay }) => {
        const content = (
          <>
            <span className="sr-only">{`${KIND_LABEL[kind]}:`}</span>{' '}
            <span className="max-w-full truncate text-body font-semibold text-(--text-main)">
              {stay ? (stay.isMine ? 'Ty' : stay.username) : 'Volno'}
            </span>
            {kind === 'now' || !stay ? (
              <span className="text-meta text-(--text-muted)" aria-hidden="true">teď</span>
            ) : (
              <span className="text-meta text-(--text-muted)"><span className="sr-only">, příjezd</span>{' '}{formatShortDate(stay.from)}</span>
            )}
          </>
        )
        return (
          <li key={kind} className="flex min-w-0 flex-1 items-center gap-1">
            {kind !== 'now' && <ArrowRight className="size-4 shrink-0 text-(--text-muted)" aria-hidden="true" />}
            {stay ? (
              <Button variant="ghost" size="sm" className={NODE_CLASS} onClick={() => onSelect(stay.id)}>{content}</Button>
            ) : (
              <div className={cn('flex items-center', NODE_CLASS)}>{content}</div>
            )}
          </li>
        )
      })}
    </ol>
  )
}
