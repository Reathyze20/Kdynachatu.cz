/**
 * Detail příjezdu (#174, od #790 v panelu z proužku situací) den před mým příjezdem a v den příjezdu, pak se
 * stáhne: po „Potvrdit příjezd“ nebo po dni příjezdu. Ukazuje vzkaz od minule jako citaci, stav chaty jako
 * read-only zrcadlo předávky (`HandoverMirror`) a co dochází s odkazem do Zásob. Kdy se ukáže, rozhoduje `useArrival`.
 */
import { useId } from "react";
import { Link } from "react-router-dom";
import type { AttentionItem } from "@/api/dashboard";
import { Button } from "@/components/ui/button";
import { HandoverMirror, HandoverNote } from "@/features/handover/HandoverMirror";
import { formatDateRange } from "@/lib/format";
import type { Arrival } from "./useArrival";

export function ArrivalDetail({ arrival, supplies = [] }: { arrival: Arrival; supplies?: AttentionItem[] }) {
  const suppliesId = useId();
  const { stay, lastHandover, arrivesToday, confirm } = arrival;
  const note = lastHandover?.checkoutState.note;
  const author = lastHandover ? lastHandover.completedByUsername ?? lastHandover.organizer.username : null;

  return (
    <div className="flex flex-col gap-4" data-testid="dashboard-arrival-detail">
      <p className="text-meta text-(--text-muted)">Tvůj pobyt {formatDateRange(stay.from, stay.to)}</p>

      {note && <HandoverNote note={note} author={author} />}
      {lastHandover ? (
        // Vzkaz už je nahoře jako citace, zrcadlo ho neopakuje
        <HandoverMirror handover={{ ...lastHandover, checkoutState: { ...lastHandover.checkoutState, note: undefined } }} nested />
      ) : (
        <p className="text-body text-(--text-muted)">Od minule tu žádná předávka není.</p>
      )}

      {supplies.length > 0 && (
        <section aria-labelledby={suppliesId} className="flex flex-col items-start gap-2 rounded-xl bg-inset p-4">
          <h3 id={suppliesId} className="text-card-title text-(--text-main)">Co dochází</h3>
          <p className="text-body text-(--text-main)">{supplies.map((s) => s.name).join(", ")}</p>
          <Button asChild variant="secondary" size="sm">
            <Link to="/shopping?view=pantry">Otevřít Zásoby</Link>
          </Button>
        </section>
      )}

      {arrivesToday && (
        <div className="flex flex-col gap-2">
          <Button size="lg" onClick={confirm}>Potvrdit příjezd</Button>
          <p className="text-meta text-(--text-muted)">Až dorazíš, potvrď příjezd a výzva v proužku se schová.</p>
        </div>
      )}
    </div>
  );
}
