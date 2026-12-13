/**
 * Situace pro proužek nad Přehledem (#790), které mají obsah panelu: příjezd (#174).
 * Chyby a zazimování skládá přímo `DashboardPage`.
 */
import { DoorOpen } from "lucide-react";
import type { AttentionItem } from "@/api/dashboard";
import { formatDateRange } from "@/lib/format";
import { ArrivalDetail } from "./ArrivalCard";
import type { Situation } from "./SituationStrip";
import type { Arrival } from "./useArrival";

/** Titulek panelu i začátek věty v proužku. */
const arrivalTitle = (arrival: Arrival) => (arrival.arrivesToday ? "Vítej na chatě" : "Zítra přijíždíš");

export function arrivalSituation(arrival: Arrival, supplies: AttentionItem[] = []): Situation {
  return {
    id: "arrival",
    icon: DoorOpen,
    tone: "primary",
    text: `${arrivalTitle(arrival)}, tvůj pobyt ${formatDateRange(arrival.stay.from, arrival.stay.to)}`,
    detail: {
      label: supplies.length > 0 ? `Co přivézt (${supplies.length})` : "Podrobnosti",
      title: arrivalTitle(arrival),
      content: <ArrivalDetail arrival={arrival} supplies={supplies} />,
    },
  };
}
