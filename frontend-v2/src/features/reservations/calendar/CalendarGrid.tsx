import { useEffect, useMemo, useState } from "react";
import { getDaysInMonth, getDay, format } from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { CalendarCell } from "./CalendarCell";
import type { Reservation, UserAvailability } from "@/api/reservations";
import { formatLongDate } from "@/lib/format";
import { MONTH_NAMES } from "@/lib/utils";
import { toMemberColor } from "@/lib/memberPalette";
import styles from "../Reservations.module.css";
import { RESERVATION_BAR_CLASS } from "../reservationType";

const WEEKDAY_LABELS = ["Po", "Út", "St", "Čt", "Pá", "So", "Ne"];
const TOTAL_CELLS = 42;
// Vzorek „ty“ nese barvu přihlášeného člena (own), ostatní jsou neutrální: barva = kdo, tvar = typ (#758).
const LEGEND = [
  { label: "pevná", className: RESERVATION_BAR_CLASS.primary, own: false },
  { label: "ty", className: `${RESERVATION_BAR_CLASS.primary} ${styles.calBarOwn}`, own: true },
  { label: "předběžná", className: RESERVATION_BAR_CLASS.soft, own: false },
];

function toDateStr(d: Date): string {
  return format(d, "yyyy-MM-dd");
}

interface CalendarGridProps {
  month: number;
  year: number;
  reservations: Reservation[];
  availabilities: UserAvailability[];
  currentUserId: string;
  selectedDay?: string | null;
  /** Reservation whose detail is open in the side panel — marked in the grid. */
  selectedReservationId?: string | null;
  rangeStart: string | null;
  onGoToPrev: () => void;
  onGoToNext: () => void;
  onRangeStartSet: (date: string) => void;
  onRangeClear: () => void;
  onRangeComplete: (from: string, to: string) => void;
  onShowDetail: (r: Reservation) => void;
  onShowMonthList: () => void;
  onDaySelect: (dateStr: string) => void;
  onDayClear?: () => void;
  /** Řádek nahoře v kartě nad hlavičkou měsíce (řetězec turnusu na mobilu, #759). */
  topRow?: React.ReactNode;
}

export function CalendarGrid({
  month,
  year,
  reservations,
  availabilities,
  currentUserId,
  selectedDay,
  selectedReservationId = null,
  rangeStart,
  onGoToPrev,
  onGoToNext,
  onRangeStartSet,
  onRangeClear,
  onRangeComplete,
  onShowDetail,
  onShowMonthList,
  onDaySelect,
  onDayClear,
  topRow,
}: CalendarGridProps) {
  const [rangeHoverDate, setRangeHoverDate] = useState<string | null>(null);
  // Den, na kterém je stisknutá myš nebo pero (tah rozsahu, #210). Dotyk tah nezačíná.
  const [dragFrom, setDragFrom] = useState<string | null>(null);
  const previewStart = dragFrom ?? rangeStart;

  const cells = useMemo(() => {
    const firstOfMonth = new Date(year, month, 1);
    const totalDays = getDaysInMonth(firstOfMonth);
    let startOffset = getDay(firstOfMonth) - 1;
    if (startOffset === -1) startOffset = 6;

    const items: { date: Date; isOtherMonth: boolean }[] = [];

    for (let i = 0; i < startOffset; i++) {
      const dayNum = new Date(year, month, 0).getDate() - startOffset + i + 1;
      items.push({ date: new Date(year, month - 1, dayNum), isOtherMonth: true });
    }

    for (let d = 1; d <= totalDays; d++) {
      items.push({ date: new Date(year, month, d), isOtherMonth: false });
    }

    const trailing = TOTAL_CELLS - items.length;
    for (let d = 1; d <= trailing; d++) {
      items.push({ date: new Date(year, month + 1, d), isOtherMonth: true });
    }

    return items;
  }, [month, year]);

  const ownColor = useMemo(() => {
    // Barva z vlastní rezervace nebo dovolené; bez nich zůstane vzorek neutrální.
    const color = reservations.find((r) => r.userId === currentUserId)?.userColor
      ?? availabilities.find((a) => a.userId === currentUserId)?.userColor;
    return color ? toMemberColor(color) : null;
  }, [reservations, availabilities, currentUserId]);

  const todayMidnight = useMemo(() => {
    const t = new Date();
    t.setHours(0, 0, 0, 0);
    return t;
  }, []);

  const handleCellClick = (dateStr: string, isOtherMonth: boolean) => {
    const date = new Date(dateStr + "T00:00:00");
    if (date < todayMidnight) return;

    if (!rangeStart) {
      if (isOtherMonth) return;
      onRangeStartSet(dateStr);
      onDaySelect(dateStr);
    } else {
      if (dateStr === rangeStart) {
        onRangeClear();
        setRangeHoverDate(null);
      } else if (dateStr < rangeStart) {
        if (isOtherMonth) return;
        onRangeClear();
        setRangeHoverDate(null);
        onRangeStartSet(dateStr);
        onDaySelect(dateStr);
      } else {
        const start = rangeStart;
        onRangeClear();
        setRangeHoverDate(null);
        onRangeComplete(start, dateStr);
      }
    }
  };

  const chipDay = rangeStart ?? selectedDay;

  const handleHover = (dateStr: string) => {
    if (previewStart && dateStr > previewStart) {
      setRangeHoverDate(dateStr);
    }
  };

  const handleGridMouseLeave = () => {
    setRangeHoverDate(null);
  };

  // Tah: stisk na dni příjezdu, puštění na pozdějším dni odjezdu. Puštění na stejném dni
  // dokončí běžný click, takže se chová jako klepnutí.
  const handleDragStart = (e: React.PointerEvent<HTMLElement>, dateStr: string, isOtherMonth: boolean) => {
    if (e.pointerType === "touch" || e.button !== 0 || isOtherMonth) return;
    if (new Date(dateStr + "T00:00:00") < todayMidnight) return;
    // Pruh otevírá detail a „+N“ filtr dne, tah z nich nezačíná.
    const pressed = e.target as Element;
    if (pressed.closest(`.${styles.calBar}`)) return;
    // Pero má implicitní capture na stisknutém prvku – bez uvolnění by pointerup dostal jen on.
    if (pressed.hasPointerCapture?.(e.pointerId)) pressed.releasePointerCapture(e.pointerId);
    setDragFrom(dateStr);
  };

  // Tah končí puštěním nebo zrušením kdekoli, i mimo kalendář; buňka pod kurzorem
  // ho při puštění stihne dokončit dřív (React běží před posluchačem na window).
  useEffect(() => {
    if (!dragFrom) return;
    const end = () => setDragFrom(null);
    const cancel = () => { setDragFrom(null); setRangeHoverDate(null); };
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", cancel);
    return () => {
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", cancel);
    };
  }, [dragFrom]);

  const handleDragEnd = (dateStr: string) => {
    if (!dragFrom || dateStr <= dragFrom) return;
    onRangeClear();
    setRangeHoverDate(null);
    onRangeComplete(dragFrom, dateStr);
  };

  return (
    <div className={styles.calendarCard} data-testid="calendar-card">
      {topRow && <div className="mb-3 border-b border-rule-soft pb-2">{topRow}</div>}
      {/* Header */}
      <div className={styles.calendarHeaderBar}>
        <div className={styles.calendarNav}>
          <button className={styles.iconButton} onClick={onGoToPrev} aria-label="Předchozí měsíc" title="Předchozí měsíc">
            <ChevronLeft className="w-5 h-5" aria-hidden="true" />
          </button>
          <h2 className={styles.calendarTitle}>
            {MONTH_NAMES[month]} {year}
          </h2>
          <button className={styles.iconButton} onClick={onGoToNext} aria-label="Další měsíc" title="Další měsíc">
            <ChevronRight className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
        <div className={styles.calendarStats}>
          {chipDay ? (
            <div className={styles.selectionChip} data-testid="calendar-selection-chip">
              <span className={styles.selectionChipText}>
                {rangeStart ? `Příjezd: ${formatLongDate(rangeStart)} — vyber odjezd` : `Vybraný den: ${formatLongDate(chipDay)}`}
              </span>
              <button
                type="button"
                className={styles.selectionChipClear}
                aria-label="Zrušit výběr"
                title="Zrušit výběr"
                onClick={() => {
                  if (rangeStart) {
                    onRangeClear();
                    setRangeHoverDate(null);
                  } else {
                    onDayClear?.();
                  }
                }}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>
          ) : null}
        </div>
      </div>

      {/* Calendar grid */}
      <div className={styles.calendarGridScroller}>
        <div className={styles.calendarGrid}>
          <div className={styles.calWeekdays}>
            {WEEKDAY_LABELS.map((d) => (
              <div key={d} className={styles.calWeekday}>{d}</div>
            ))}
          </div>
          <div
            className={previewStart ? styles.calDaysSelecting : styles.calDays}
            onMouseLeave={handleGridMouseLeave}
          >
            {cells.map(({ date, isOtherMonth }) => {
              const dateStr = toDateStr(date);
              return (
                <CalendarCell
                  key={dateStr + (isOtherMonth ? "-o" : "")}
                  date={date}
                  dateStr={dateStr}
                  isOtherMonth={isOtherMonth}
                  todayMidnight={todayMidnight}
                  reservations={reservations}
                  availabilities={availabilities}
                  currentUserId={currentUserId}
                  rangeStart={previewStart}
                  rangeHoverDate={rangeHoverDate}
                  onCellClick={handleCellClick}
                  onHover={handleHover}
                  onDragStart={handleDragStart}
                  onDragEnd={handleDragEnd}
                  onShowDetail={onShowDetail}
                  onShowMonthList={onShowMonthList}
                  onDaySelect={onDaySelect}
                  selectedDay={selectedDay}
                  selectedReservationId={selectedReservationId}
                />
              );
            })}
          </div>
        </div>
      </div>

      {/* Legenda pruhů (#213): vzorky nesou stejné třídy jako pruhy v mřížce. */}
      <ul role="list" aria-label="Legenda kalendáře" className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-meta text-(--text-muted)">
        {LEGEND.map(({ label, className, own }) => (
          <li key={label} className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className={`${styles.legendSwatch} ${className}`}
              style={own && ownColor ? ({ "--bar-color": ownColor } as React.CSSProperties) : undefined}
            />
            {label}
          </li>
        ))}
      </ul>

      {/* Range hint + action buttons */}
      <div className={styles.panelActions}>
        <div className={styles.rangeHint}>
          <div className={styles.rangeHintIcon}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="20 6 9 17 4 12" />
            </svg>
          </div>
          {/* Výběr a jeho zrušení nese chip v hlavičce, tady je jen postup (#210). */}
          <div className={styles.rangeHintBody}>
            <span>Klepni na den příjezdu a pak na den odjezdu, myší můžeš termín i přetáhnout.</span>
          </div>
        </div>

        <div className={styles.panelActionsButtons}>
          
        </div>
      </div>
    </div>
  );
}
