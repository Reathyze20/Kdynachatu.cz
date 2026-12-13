/**
 * Proužek situací nad Přehledem (#790, spec #787): zazimování, příjezd, výpadek načítání a výzva k instalaci
 * v jednom řádku s pevnou výškou (ikona, věta, akce), aby nevytlačily karty. Víc situací najednou se přepíná
 * počitadlem (1/3), pořadí podle závažnosti určuje volající. Detail situace otevře panel (`Modal`), ten se zavře
 * Esc, klepnutím mimo i tlačítkem Zavřít a fokus vrátí na akci v proužku.
 */
import { useState, type ReactNode } from "react";
import { ChevronRight, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/shared/Card";
import { Modal } from "@/components/shared/Modal";
import { cn } from "@/lib/utils";

export interface Situation {
  id: string;
  icon: LucideIcon;
  /** Tón ikony (DESIGN.md §2): chyba, informace, hlavní akce, nebo tichý. */
  tone: "error" | "info" | "primary" | "muted";
  text: string;
  /** Akce rovnou v proužku, např. „Zkusit znovu“. */
  action?: { label: string; onClick: () => void };
  /** Akce, která otevře detail situace v panelu. */
  detail?: { label: string; title: string; content: ReactNode };
}

export function SituationStrip({ situations, className }: { situations: Situation[]; className?: string }) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  if (situations.length === 0) return null;

  // Když zvolená situace zmizí (např. potvrzený příjezd), proužek ukáže nejzávažnější
  const index = Math.max(0, situations.findIndex((s) => s.id === activeId));
  const current = situations[index];
  const open = situations.find((s) => s.id === openId);
  const Icon = current.icon;
  const showNext = () => setActiveId(situations[(index + 1) % situations.length].id);

  return (
    <Card as="section" flush aria-label="Situace" className={cn("flex h-16 shrink-0 items-center gap-3 px-3 md:px-4", className)}>
      {/* Stavová barva jen na dekorativní ikoně (#661) */}
      <Icon size={20} aria-hidden="true" className={cn("shrink-0", { error: "text-(--status-error)", info: "text-(--status-info)", primary: "text-primary", muted: "text-(--text-muted)" }[current.tone])} />
      <p role={current.tone === "error" ? "alert" : undefined} aria-live="polite" className="m-0 line-clamp-2 min-w-0 flex-1 text-label text-(--text-main) md:text-body">
        {current.text}
      </p>
      {current.action && (
        <Button size="sm" variant="secondary" className="shrink-0" onClick={current.action.onClick}>{current.action.label}</Button>
      )}
      {current.detail && (
        <Button size="sm" variant="secondary" className="shrink-0" onClick={() => setOpenId(current.id)}>{current.detail.label}</Button>
      )}
      {situations.length > 1 && (
        <Button size="sm" variant="ghost" className="shrink-0 px-2" aria-label={`Další situace (${index + 1}/${situations.length})`} onClick={showNext}>
          {index + 1}/{situations.length}
          <ChevronRight aria-hidden="true" />
        </Button>
      )}
      {open?.detail && (
        <Modal isOpen onClose={() => setOpenId(null)} title={open.detail.title} maxWidth="max-w-xl">
          {open.detail.content}
        </Modal>
      )}
    </Card>
  );
}
