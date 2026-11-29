/**
 * EditOverview — režim úprav přímo na Přehledu (#770, spec #768, mock docs/design/12-upravit-prehled.html).
 * „Upravit“ v hlavičce Přehledu (#765) ho zapne: na desktopu ikona a „Upravit“, na mobilu jen ikona s cílem 48 px.
 * Lišta nahoře, hlavička bloku se Skrýt (nebo zámkem) a skryté bloky dole; každá změna se ukládá hned.
 * Přesouvání bloků přidá #771, do té doby úchyt pro přetažení ani šipky nejsou. Host režim nemá (rozhoduje DashboardPage).
 */
import { useEffect, useId, useRef, type ReactNode, type Ref } from "react";
import { Lock, Plus, SlidersHorizontal } from "lucide-react";
import type { DashboardBlockId, DashboardLayout } from "@/api/auth";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/shared/Card";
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
    <section aria-labelledby={headingId} className="sticky top-16 z-(--z-sticky) mx-2 mb-2 flex flex-wrap items-center gap-2 rounded-2xl border border-primary bg-sheet p-2 pl-4 shadow-lift md:top-0 md:mx-4">
      <div className="min-w-48 flex-1">
        <h2 id={headingId} ref={heading} tabIndex={-1} className="text-card-title text-(--text-main) outline-none">Upravuješ Přehled</h2>
        <p className="text-label text-(--text-muted)">Skryj, co nepotřebuješ, a dole to zase vrátíš. Ukládá se hned.</p>
      </div>
      <ResetOverviewButton>Obnovit výchozí</ResetOverviewButton>
      <Button onClick={onDone}>Hotovo</Button>
      <div className="flex w-full flex-wrap items-center gap-x-4 border-t border-rule-soft pt-1">
        <span className="text-label text-(--text-muted)">{menuLabel}</span>
        <OverviewToggles only={["weather", "regionEvents"]} className="flex flex-wrap gap-x-6" />
      </div>
    </section>
  );
}

/** Blok v režimu úprav: hlavička s názvem a Skrýt nebo zámkem, obsah jen jako náhled. */
export function EditableBlock({ id, children }: { id: DashboardBlockId; children: ReactNode }) {
  const headingId = useId();
  const update = useUpdateDashboardPrefs();
  const label = BLOCK_LABELS[id];
  return (
    <Card as="section" flush aria-labelledby={headingId} className="p-2">
      <div className="flex items-center gap-2 pl-2">
        <h2 id={headingId} className="flex-1 truncate text-card-title text-(--text-main)">{label}</h2>
        {isFixedBlock(id) ? (
          <span role="img" aria-label="Vždy vidět, nejde skrýt" title="Vždy vidět, nejde skrýt" className="grid size-(--touch-target-min) place-items-center text-(--text-muted)">
            <Lock size={20} aria-hidden="true" />
          </span>
        ) : (
          <Button variant="ghost" size="sm" aria-label={`Skrýt ${label}`} onClick={() => update.mutate({ [id]: false })}>Skrýt</Button>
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
    <section aria-labelledby={headingId} className="mx-2 mt-2 rounded-2xl border-2 border-dashed border-(--text-placeholder) bg-sheet p-3 md:mx-4">
      <h2 id={headingId} className="mb-2 text-label text-(--text-muted)">Skryté bloky – klepnutím vrátíš</h2>
      {ids.length === 0 && <p className="text-meta text-(--text-muted)">Nic skrytého, všechno je na Přehledu.</p>}
      <div className="flex flex-wrap gap-2">
        {ids.map((id) => !isFixedBlock(id) && (
          <Button key={id} variant="secondary" size="sm" onClick={() => update.mutate(showBlockChange(layout, id))}>
            <Plus aria-hidden="true" />
            {BLOCK_LABELS[id]}
          </Button>
        ))}
      </div>
    </section>
  );
}
