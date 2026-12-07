/**
 * EditOverview — režim úprav přímo na Přehledu (#770, spec #768, mock docs/design/12-upravit-prehled.html).
 * „Upravit“ ho zapne: pod 1024 px v hlavičce Přehledu (#765, od md ikona a text, na mobilu jen ikona s cílem 48 px),
 * od 1024 px plovoucí vpravo dole (#777).
 * Lišta nahoře, hlavička bloku s úchytem, šipkami ↑ ↓ (#771, stav v useOverviewMove) a Skrýt (nebo zámkem), skryté bloky
 * dole; každá změna se ukládá hned. Host režim nemá (rozhoduje DashboardPage).
 */
import { useEffect, useId, useLayoutEffect, useRef, type ReactNode, type Ref } from "react";
import { createPortal } from "react-dom";
import { DndContext, DragOverlay, useDroppable } from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useReducedMotion } from "framer-motion";
import { ArrowDown, ArrowUp, GripVertical, Lock, Plus, SlidersHorizontal } from "lucide-react";
import type { DashboardBlockId, DashboardLayout } from "@/api/auth";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/shared/Card";
import { cn } from "@/lib/utils";
import type { OverviewMove } from "./useOverviewMove";
import type { Column } from "./overviewMove";
import { OverviewToggles, SceneModeChoice } from "./OverviewToggles";
import { BLOCK_LABELS, isFixedBlock, showBlockChange, useResetOverview, useUpdateDashboardPrefs } from "./overviewBlocks";

export function EditOverviewButton({ onClick, ref }: { onClick: () => void; ref?: Ref<HTMLButtonElement> }) {
  return (
    // Na mobilu jako size="icon" (48 px, ikona 20 px), od md ikona s textem; Button variantu s přepnutím nemá
    <Button
      ref={ref}
      variant="ghost"
      aria-label="Upravit Přehled"
      className="min-w-(--touch-target-min) shrink-0 px-3 text-primary max-md:[&_svg]:size-5"
      onClick={onClick}
    >
      <SlidersHorizontal aria-hidden="true" />
      <span className="max-md:hidden">Upravit</span>
    </Button>
  );
}

/**
 * „Upravit“ od 1024 px (#777): plovoucí vpravo dole mimo tok stránky, s pozadím karty a stínem nad fotkou.
 * Toasty (Toast.tsx) se nad něj zvednou přes `--overview-edit-clearance`, jako dřív nad kartu „Co vyzkoušet“.
 */
export function FloatingEditOverviewButton({ onClick, ref }: { onClick: () => void; ref?: Ref<HTMLButtonElement> }) {
  const wrapper = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const root = document.documentElement;
    const top = wrapper.current?.getBoundingClientRect().top ?? window.innerHeight;
    root.style.setProperty("--overview-edit-clearance", `${Math.ceil(window.innerHeight - top + 8)}px`);
    return () => { root.style.removeProperty("--overview-edit-clearance"); };
  }, []);
  return createPortal(
    <div ref={wrapper} className="fixed right-6 bottom-6 z-(--z-header)">
      <Button ref={ref} variant="secondary" aria-label="Upravit Přehled" className="rounded-full bg-sheet shadow-lift" onClick={onClick}>
        <SlidersHorizontal aria-hidden="true" />
        Upravit
      </Button>
    </div>,
    document.body,
  );
}

/** Obnovit výchozí rozložení a viditelnost; v liště úprav i v Můj profil. */
export function ResetOverviewButton({ children, className }: { children: ReactNode; className?: string }) {
  const reset = useResetOverview();
  return <Button variant="secondary" className={className} onClick={reset}>{children}</Button>;
}

/** Sticky lišta režimu úprav. `menuLabel` říká, kde jsou Počasí a Akce v kraji vidět. */
export function EditBar({ menuLabel, onDone }: { menuLabel: string; onDone: () => void }) {
  const headingId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  // Tlačítko Upravit v režimu úprav není, fokus proto přejde na lištu
  useEffect(() => heading.current?.focus(), []);
  return (
    // Na mobilu top-16 = pod pevnou MobileHeader (56 px + 8 px)
    <Card as="section" aria-labelledby={headingId} className="sticky top-16 z-(--z-sticky) mx-2 mb-2 flex flex-wrap items-center gap-2 md:top-0 md:mx-4">
      <div className="min-w-48 flex-1">
        <h2 id={headingId} ref={heading} tabIndex={-1} className="text-card-title text-(--text-main) outline-none">Upravuješ Přehled</h2>
        <p className="text-label text-(--text-muted)">
          Přetáhni blok za <GripVertical size={16} aria-hidden="true" className="inline align-text-bottom" /><span className="sr-only">úchyt</span> nebo
          ho posuň šipkami ↑ ↓. Co nepotřebuješ, skryj a dole to zase vrátíš. Ukládá se hned.
        </p>
      </div>
      <ResetOverviewButton>Obnovit výchozí</ResetOverviewButton>
      <Button onClick={onDone}>Hotovo</Button>
      <div className="flex w-full flex-wrap items-center gap-x-4 border-t border-rule-soft pt-1">
        <span className="text-label text-(--text-muted)">{menuLabel}</span>
        <OverviewToggles only={["weather", "regionEvents"]} className="flex flex-wrap gap-x-6" />
      </div>
    </Card>
  );
}

/** Blok v režimu úprav: hlavička s úchytem, názvem, šipkami a Skrýt nebo zámkem, obsah jen jako náhled. */
export function EditableBlock({ id, move, children }: { id: DashboardBlockId; move: OverviewMove; children: ReactNode }) {
  const headingId = useId();
  const update = useUpdateDashboardPrefs();
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id });
  const reduceMotion = useReducedMotion();
  const label = BLOCK_LABELS[id];
  const arrow = (by: -1 | 1) => (
    <Button variant="ghost" size="icon" aria-label={`Posunout blok ${label} ${by < 0 ? "nahoru" : "dolů"}`} data-move={by < 0 ? "up" : "down"} disabled={!move.canStep(id, by)} onClick={() => move.step(id, by)}>
      {by < 0 ? <ArrowUp aria-hidden="true" /> : <ArrowDown aria-hidden="true" />}
    </Button>
  );
  return (
    // Posun od @dnd-kit jde jen inline stylem; tažený blok zůstane vybledlý na místě dopadu s čárou nad sebou
    <Card as="section" flush ref={setNodeRef} data-block={id} aria-labelledby={headingId} style={{ transform: CSS.Translate.toString(transform), transition: reduceMotion ? undefined : transition }}
      className={cn("relative p-2", isDragging && "before:absolute before:inset-x-3 before:-top-2 before:h-1 before:rounded-full before:bg-primary [&>*]:opacity-40")}>
      <div className="flex select-none items-center gap-1">
        {/* Podržet a táhnout; touch-manipulation nechá prohlížeč stránku posouvat, dokud se blok nezvedne */}
        <Button ref={setActivatorNodeRef} variant="ghost" size="icon" data-handle className="cursor-grab touch-manipulation" {...attributes} {...listeners} aria-roledescription="přesouvatelný blok" aria-label={`Přesunout blok ${label}`}>
          <GripVertical aria-hidden="true" />
        </Button>
        <h2 id={headingId} className="min-w-0 flex-1 truncate text-card-title text-(--text-main)">{label}</h2>
        {arrow(-1)}{arrow(1)}
        {isFixedBlock(id) ? (
          <span role="img" aria-label="Vždy vidět, nejde skrýt" title="Vždy vidět, nejde skrýt" className="grid size-(--touch-target-min) place-items-center text-(--text-muted)">
            <Lock size={20} aria-hidden="true" />
          </span>
        ) : (
          <Button variant="ghost" size="sm" aria-label={`Skrýt blok ${label}`} onClick={() => update.mutate({ [id]: false })}>Skrýt</Button>
        )}
      </div>
      {id === "cabinScene" && <SceneModeChoice className="px-2 pb-2" />}
      {/* Odkazy a tlačítka uvnitř nereagují, nadpis bloku je už v hlavičce */}
      <div inert className="empty:hidden [&_h2]:hidden [&_h3]:hidden">{children}</div>
    </Card>
  );
}

/** Vypnuté bloky dole; klepnutí blok zapne a zařadí na konec pravého sloupce. */
export function HiddenBlocks({ ids, layout }: { ids: DashboardBlockId[]; layout: DashboardLayout }) {
  const headingId = useId();
  const update = useUpdateDashboardPrefs();
  return (
    <Card as="section" aria-labelledby={headingId} className="mx-2 mt-2 border-2 border-dashed md:mx-4">
      <h2 id={headingId} className="mb-2 text-card-title text-(--text-main)">Skryté bloky – klepnutím vrátíš</h2>
      {ids.length === 0 && <p className="text-meta text-(--text-muted)">Zatím tu nejsou žádné skryté bloky.</p>}
      <div className="flex flex-wrap gap-2">
        {ids.map((id) => !isFixedBlock(id) && (
          <Button key={id} variant="secondary" size="sm" onClick={() => update.mutate(showBlockChange(layout, id))}>
            <Plus aria-hidden="true" />
            {BLOCK_LABELS[id]}
          </Button>
        ))}
      </div>
    </Card>
  );
}

/** Kontext přetahování kolem obou sloupců; náhled taženého bloku je jeho hlavička. */
export function OverviewDnd({ move, children }: { move: OverviewMove; children: ReactNode }) {
  const reduceMotion = useReducedMotion();
  return (
    <DndContext {...move.dnd}>
      {children}
      <p role="status" className="sr-only">{move.message}</p>
      {/* Do body, aby pevnou polohu náhledu nerozbil transform předka (přechod mezi routami) */}
      {createPortal(
        <DragOverlay dropAnimation={reduceMotion ? null : undefined}>
          {move.dragging && (
            <Card flush className="flex cursor-grabbing items-center gap-1 p-2 ring-2 ring-primary">
              <span className="grid size-(--touch-target-min) place-items-center"><GripVertical size={20} aria-hidden="true" /></span>
              <span className="truncate text-card-title">{BLOCK_LABELS[move.dragging]}</span>
            </Card>
          )}
        </DragOverlay>,
        document.body,
      )}
    </DndContext>
  );
}

/** Sloupec v režimu úprav: cíl pro přetažení, i prázdný. Zvýrazní se, když do něj tažený blok dopadne. */
export function EditColumn({ column, ids, move, children }: { column: Column; ids: DashboardBlockId[]; move: OverviewMove; children: ReactNode }) {
  const { setNodeRef } = useDroppable({ id: column });
  const active = !!move.dragging && ids.includes(move.dragging);
  return (
    <SortableContext id={column} items={ids} strategy={verticalListSortingStrategy}>
      <div ref={setNodeRef} className={cn("flex min-h-30 flex-col gap-3 rounded-3xl outline-2 outline-offset-4 outline-transparent outline-dashed", active && "bg-accent outline-primary")}>
        {children}
        {ids.length === 0 && <p className="grid min-h-30 place-items-center rounded-2xl border-2 border-dashed border-rule-soft text-meta text-(--text-muted)">Přetáhni sem blok</p>}
      </div>
    </SortableContext>
  );
}
