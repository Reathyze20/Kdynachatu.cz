import { useEffect, useId, useRef, useState, type ComponentProps, type KeyboardEvent } from "react";
import {
  addDays, addMonths, addYears, eachDayOfInterval, endOfMonth, endOfWeek, format, isSameMonth, parseISO, startOfMonth, startOfWeek,
} from "date-fns";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { Modal } from "@/components/shared/Modal";
import { MOBILE_QUERY, useMediaQuery } from "@/hooks/useMediaQuery";
import { formatLongDate, weekdayName } from "@/lib/format";
import { cn, MONTH_NAMES } from "@/lib/utils";

/** Na dotyku by nativní pole otevřelo systémový výběr: je jen pro čtení a klepnutí otevře náš kalendář. */
const TOUCH_QUERY = "(pointer: coarse)";
const WEEK = { weekStartsOn: 1 } as const;
const toIso = (d: Date) => format(d, "yyyy-MM-dd");

interface DateFieldProps extends Omit<ComponentProps<"input">, "type" | "value" | "onChange" | "min"> {
  id: string;
  /** Popisek pole; pojmenuje i tlačítko a kalendář. Samotný `<label htmlFor={id}>` píše volající. */
  label: string;
  /** Den `YYYY-MM-DD`, prázdný řetězec = nevyplněno. */
  value: string;
  onChange: (value: string) => void;
  /** Nejdřívější den, který jde v kalendáři vybrat (odjezd nejdřív v den příjezdu). */
  min?: string;
}

/**
 * Pole pro datum ve stylu appky (#762, vzor APG „Date Picker Dialog“). Do pole jde datum dál napsat
 * (nativní `type="date"`, hodnota `YYYY-MM-DD`), kalendář prohlížeče nahrazuje náš: na desktopu
 * panel pod polem, na mobilu sheet (`Modal`). Po zavření se fokus vrátí do pole.
 */
export function DateField({ id, label, value, onChange, min, className, ...inputProps }: DateFieldProps) {
  const [open, setOpen] = useState(false);
  const mobile = useMediaQuery(MOBILE_QUERY);
  const touch = useMediaQuery(TOUCH_QUERY);
  const inputRef = useRef<HTMLInputElement>(null);
  const title = `${label} – vyber den`;

  // Fokus nejdřív do pole: Modal ho po zavření vrací tam, kde byl při otevření.
  const show = () => { inputRef.current?.focus(); setOpen(true); };
  const pick = (day: string) => { onChange(day); setOpen(false); };
  const calendar = <CalendarMonth value={value} min={min} onSelect={pick} />;

  return (
    <Popover open={open && !mobile} onOpenChange={setOpen} modal>
      <PopoverAnchor asChild>
        <div className="relative">
          <Input
            ref={inputRef}
            id={id}
            type="date"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            readOnly={touch}
            onClick={touch ? show : undefined}
            onKeyDown={(e) => { if (e.altKey && e.key === "ArrowDown") { e.preventDefault(); show(); } }}
            className={cn("pr-12! [&::-webkit-calendar-picker-indicator]:hidden", className)}
            {...inputProps}
          />
          <Button type="button" variant="ghost" size="icon" className="absolute right-0 top-0 text-(--text-muted)"
            aria-label={`${label} – otevřít kalendář`} aria-haspopup="dialog" aria-expanded={open} onClick={show}>
            <CalendarDays aria-hidden="true" />
          </Button>
        </div>
      </PopoverAnchor>
      <PopoverContent aria-label={title} aria-modal="true" onCloseAutoFocus={(e) => { e.preventDefault(); inputRef.current?.focus(); }}>
        {calendar}
      </PopoverContent>
      {mobile && (
        <Modal isOpen={open} onClose={() => setOpen(false)} title={title} maxWidth="max-w-sm">
          {calendar}
        </Modal>
      )}
    </Popover>
  );
}

/** Měsíc Po–Ne jako mřížka kalendáře rezervací: dnešek obtažený, vybraný den v Jedli, rozsah od `min` podbarvený. */
function CalendarMonth({ value, min, onSelect }: { value: string; min?: string; onSelect: (day: string) => void }) {
  const today = toIso(new Date());
  const [focused, setFocused] = useState(() => value || (min && min > today ? min : today));
  // Šipky a otevření přesouvají fokus na den, přepnutí měsíce tlačítkem ho nechá na tlačítku.
  const moveFocus = useRef(true);
  const grid = useRef<HTMLTableElement>(null);
  const titleId = useId();

  useEffect(() => {
    if (moveFocus.current) grid.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus();
  }, [focused]);

  const date = parseISO(focused);
  const days = eachDayOfInterval({ start: startOfWeek(startOfMonth(date), WEEK), end: endOfWeek(endOfMonth(date), WEEK) });
  const weeks = Array.from({ length: days.length / 7 }, (_, i) => days.slice(i * 7, i * 7 + 7));
  const go = (d: Date, focus = true) => { moveFocus.current = focus; setFocused(toIso(d)); };

  const handleKeyDown = (e: KeyboardEvent) => {
    const moves: Record<string, () => Date> = {
      ArrowLeft: () => addDays(date, -1),
      ArrowRight: () => addDays(date, 1),
      ArrowUp: () => addDays(date, -7),
      ArrowDown: () => addDays(date, 7),
      Home: () => startOfWeek(date, WEEK),
      End: () => endOfWeek(date, WEEK),
      PageUp: () => (e.shiftKey ? addYears(date, -1) : addMonths(date, -1)),
      PageDown: () => (e.shiftKey ? addYears(date, 1) : addMonths(date, 1)),
    };
    const move = moves[e.key];
    if (!move) return;
    e.preventDefault();
    go(move());
  };

  return (
    <div className="w-full md:w-80">
      <div className="mb-1 flex items-center justify-between">
        <Button type="button" variant="ghost" size="icon" aria-label="Předchozí měsíc" onClick={() => go(addMonths(date, -1), false)}>
          <ChevronLeft aria-hidden="true" />
        </Button>
        <div id={titleId} aria-live="polite" className="text-card-title text-(--text-main)">
          {MONTH_NAMES[date.getMonth()]} {date.getFullYear()}
        </div>
        <Button type="button" variant="ghost" size="icon" aria-label="Další měsíc" onClick={() => go(addMonths(date, 1), false)}>
          <ChevronRight aria-hidden="true" />
        </Button>
      </div>
      <table ref={grid} role="grid" aria-labelledby={titleId} className="w-full border-collapse" onKeyDown={handleKeyDown}>
        <thead>
          <tr>
            {weeks[0].map((d) => (
              <th key={toIso(d)} scope="col" abbr={weekdayName(toIso(d), "long")} className="pb-1 text-meta uppercase text-(--text-muted)">
                {weekdayName(toIso(d))}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week) => (
            <tr key={toIso(week[0])}>
              {week.map((d) => {
                const day = toIso(d);
                const selected = day === value;
                const disabled = !!min && day < min;
                const inRange = !!min && !!value && min < value && day >= min && day <= value;
                return (
                  <td key={day} role="gridcell" aria-selected={selected}
                    className={cn("p-0", inRange && "bg-accent", day === min && "rounded-l-full", day === value && "rounded-r-full")}>
                    <button
                      type="button"
                      tabIndex={day === focused ? 0 : -1}
                      aria-label={formatLongDate(day, { weekday: true, year: true })}
                      aria-disabled={disabled || undefined}
                      aria-current={day === today ? "date" : undefined}
                      onClick={() => { if (!disabled) onSelect(day); }}
                      className={cn(
                        "mx-auto flex h-11 w-full max-w-11 items-center justify-center rounded-full text-base transition-colors hover:bg-(--bg-hover) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                        isSameMonth(d, date) ? "text-(--text-main)" : "text-(--text-muted)",
                        day === today && "font-bold text-primary ring-1 ring-inset ring-primary",
                        disabled && "cursor-not-allowed text-(--text-disabled) hover:bg-transparent",
                        selected && "bg-primary font-semibold text-(--text-on-primary) hover:bg-(--brand-primary-hover)",
                      )}
                    >
                      {d.getDate()}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
