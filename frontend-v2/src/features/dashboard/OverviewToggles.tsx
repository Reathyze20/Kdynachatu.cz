/**
 * OverviewToggles — přepínače bloků Přehledu v pevném pořadí (#686, spec #677).
 * Seznam je v sekci „Přehled“ v Můj profil, Počasí a Akce v kraji i v liště úprav Přehledu (#770); obě místa čtou
 * i ukládají stejný dotaz `GET /users/me`, takže ukazují stejný stav. Host přepínače nemá.
 * Pod zapnutou Scénou chaty je volba Animovaná / Statická (#687).
 */
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import type { DashboardSceneMode } from "@/api/auth";
import { cn } from "@/lib/utils";
import { effectiveToggles, OVERVIEW_TOGGLE_LABELS, OVERVIEW_TOGGLES, useDashboardPrefs, useUpdateDashboardPrefs, type OverviewToggle } from "./overviewBlocks";
import { SCENE_MODE_LABELS, useSceneMode } from "./sceneMode";

/** `only`: jen tyto přepínače (lišta úprav Přehledu), jinak všechny. */
export function OverviewToggles({ only = OVERVIEW_TOGGLES, className = "divide-y divide-rule-soft" }: { only?: readonly OverviewToggle[]; className?: string }) {
  const prefs = useDashboardPrefs(/* enabled */ true);
  const update = useUpdateDashboardPrefs();
  const toggles = effectiveToggles(prefs);
  // Dokud preference nedorazí, není co přepnout (optimistická změna potřebuje načtený stav)
  const loading = prefs === undefined;

  return (
    <ul className={className}>
      {only.map((key) => (
        <li key={key}>
          {/* Přepínač jako v HandoverForm: checkbox s rolí switch, vizuálně dráha s jezdcem */}
          <label className="flex min-h-(--touch-target-min) cursor-pointer items-center gap-3 text-body text-(--text-main)">
            <span className="flex-1">{OVERVIEW_TOGGLE_LABELS[key]}</span>
            <Checkbox role="switch" className="peer sr-only" checked={toggles[key]} disabled={loading} onChange={(e) => update.mutate({ [key]: e.target.checked })} />
            <span aria-hidden="true" className="relative h-7 w-12 shrink-0 rounded-full bg-(--text-muted) transition-colors peer-checked:bg-primary peer-disabled:opacity-50 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring after:absolute after:top-1 after:left-1 after:size-5 after:rounded-full after:bg-sheet after:transition-transform peer-checked:after:translate-x-5 motion-reduce:after:transition-none" />
          </label>
          {key === "cabinScene" && toggles.cabinScene && <SceneModeChoice className="pb-3" />}
        </li>
      ))}
    </ul>
  );
}

/** Volba Animovaná / Statická pod přepínačem Scéna chaty, v režimu úprav v bloku scény (#770). */
export function SceneModeChoice({ className }: { className?: string }) {
  const update = useUpdateDashboardPrefs();
  const { mode } = useSceneMode(/* enabled */ true);
  return (
    <div role="group" aria-label="Režim scény" className={cn("flex gap-2", className)}>
      {(Object.keys(SCENE_MODE_LABELS) as DashboardSceneMode[]).map((value) => (
        <Button key={value} size="sm" variant={mode === value ? "primary" : "secondary"} aria-pressed={mode === value} onClick={() => update.mutate({ sceneMode: value })}>
          {SCENE_MODE_LABELS[value]}
        </Button>
      ))}
    </div>
  );
}
