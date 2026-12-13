/**
 * useOverviewMove — přesouvání bloků v režimu úprav Přehledu (#771, spec #768): šipky ↑ ↓ a přetažení přes @dnd-kit
 * (myš, dotyk podržením, klávesnice). Logika je v overviewMove.ts, komponenty v EditOverview.tsx. Každý přesun se hned
 * uloží optimisticky; při chybě vrátí pořadí a ukáže toast `useUpdateDashboardPrefs`.
 */
import { useEffect, useRef, useState } from "react";
import { closestCorners, KeyboardSensor, MouseSensor, TouchSensor, useSensor, useSensors, type Announcements, type DndContextProps, type UniqueIdentifier } from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import type { DashboardBlockId, DashboardLayout } from "@/api/auth";
import { TOUCH_DRAG_DELAY_MS } from "@/features/reconstruction/dndSensors";
import { BLOCK_LABELS, orderChange, useUpdateDashboardPrefs } from "./overviewBlocks";
import { blockPosition, columnOf, dropBlock, isColumn, moveAnnouncement, moveBlockStep, type Column } from "./overviewMove";

const label = (id: UniqueIdentifier) => BLOCK_LABELS[id as DashboardBlockId];
const target = (id: UniqueIdentifier | undefined) => (id === undefined ? null : (id as DashboardBlockId | Column));
const layoutKey = (layout: DashboardLayout) => `${layout.left.join()}|${layout.right.join()}`;

const screenReaderInstructions = {
  draggable: "Blok zvedneš mezerníkem nebo Enterem. Šipkami ho posuneš, mezerníkem nebo Enterem položíš, Esc přesun zruší. Na dotyku blok podrž a táhni.",
};

/**
 * Stav přesouvání pro DashboardPage: pořadí i během tažení, šipky a vlastnosti pro DndContext.
 * Od #789 jeden seznam priorit na všech šířkách; logika sloupců ho zatím vede jako levý sloupec bez pravého.
 */
export function useOverviewMove(order: DashboardBlockId[], visible: (id: DashboardBlockId) => boolean) {
  const layout: DashboardLayout = { left: order, right: [] };
  const single = true;
  const update = useUpdateDashboardPrefs();
  // `id: null` = blok je puštěný a čeká, až optimistický zápis dorazí do cache (jinak by na okamžik skočil zpět)
  const [drag, setDrag] = useState<{ id: DashboardBlockId | null; layout: DashboardLayout } | null>(null);
  const [message, setMessage] = useState("");
  const focusAfterMove = useRef<{ id: DashboardBlockId; arrow: "up" | "down" } | null>(null);
  const settled = !drag || (drag.id === null && (layoutKey(layout) === layoutKey(drag.layout) || update.isError));
  const current = settled ? layout : drag.layout;
  // Po dopadu zahodí rozpracované rozložení, ať nepřebije pozdější změny (šipky, skrytí, Obnovit výchozí)
  useEffect(() => { if (drag && settled) setDrag(null); }, [drag, settled]);
  const options = { single, visible };
  const announce = (next: DashboardLayout, id: DashboardBlockId) => moveAnnouncement(BLOCK_LABELS[id], blockPosition(next, id, options), single);
  const save = (next: DashboardLayout) => update.mutate(orderChange([...next.left, ...next.right]));
  const dropped = (id: UniqueIdentifier, over?: UniqueIdentifier) => dropBlock(current, id as DashboardBlockId, target(over), visible) ?? current;

  // Po posunu šipkou zůstane fokus na stejné šipce, u zakázané přejde na úchyt (blok se mohl v DOM přesunout)
  const key = layoutKey(current);
  useEffect(() => {
    const pending = focusAfterMove.current;
    focusAfterMove.current = null;
    const block = pending && document.querySelector(`[data-block="${pending.id}"]`);
    const arrow = block?.querySelector<HTMLButtonElement>(`[data-move="${pending?.arrow}"]`);
    (arrow && !arrow.disabled ? arrow : block?.querySelector<HTMLElement>("[data-handle]"))?.focus();
  }, [key]);

  const step = (id: DashboardBlockId, by: -1 | 1) => {
    const next = moveBlockStep(current, id, by, options);
    if (!next) return;
    focusAfterMove.current = { id, arrow: by < 0 ? "up" : "down" };
    save(next);
    setMessage(announce(next, id));
  };
  const canStep = (id: DashboardBlockId, by: -1 | 1) => moveBlockStep(current, id, by, options) !== null;

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
    // Jako Rekonstrukce (#502): tah prstem stránku posouvá, blok se zvedne až po podržení
    useSensor(TouchSensor, { activationConstraint: { delay: TOUCH_DRAG_DELAY_MS, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const announcements: Announcements = {
    onDragStart: ({ active }) => `Blok ${label(active.id)} zvednut.`,
    // Nad sebou samým (hned po zvednutí) mlčí, aby nepřebil oznámení o zvednutí
    onDragOver: ({ active, over }) => (over && over.id !== active.id
      ? `Blok ${label(active.id)} je nad ${isColumn(over.id) ? `${over.id === "left" ? "levým" : "pravým"} sloupcem` : `blokem ${label(over.id)}`}.`
      : undefined),
    onDragEnd: ({ active, over }) => (over ? announce(dropped(active.id, over.id), active.id as DashboardBlockId) : `Přesun bloku ${label(active.id)} zrušen.`),
    onDragCancel: ({ active }) => `Přesun bloku ${label(active.id)} zrušen.`,
  };
  const dnd: DndContextProps = {
    sensors,
    collisionDetection: closestCorners, // sloupcová logika z #771, úklid na jeden seznam je navazující krok #789
    accessibility: { announcements, screenReaderInstructions },
    onDragStart: ({ active }) => setDrag({ id: active.id as DashboardBlockId, layout: current }),
    // Do druhého sloupce blok přejde už během tažení, ať je vidět, kam dopadne; v rámci sloupce řadí @dnd-kit sám
    onDragOver: ({ over }) => setDrag((prev) => {
      const to = target(over?.id);
      if (!prev?.id || !to || (isColumn(to) ? to : columnOf(prev.layout, to)) === columnOf(prev.layout, prev.id)) return prev;
      return { ...prev, layout: dropBlock(prev.layout, prev.id, to, visible) ?? prev.layout };
    }),
    // Puštění mimo cíl přesun zruší
    onDragEnd: ({ active, over }) => {
      const next = dropped(active.id, over?.id);
      const changed = !!over && layoutKey(next) !== layoutKey(layout);
      if (changed) save(next);
      setDrag(changed ? { id: null, layout: next } : null);
    },
    onDragCancel: () => setDrag(null),
  };
  return { order: current.left, dragging: drag?.id ?? null, message, step, canStep, dnd };
}

export type OverviewMove = ReturnType<typeof useOverviewMove>;
