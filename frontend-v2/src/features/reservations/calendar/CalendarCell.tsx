
import type { Reservation, UserAvailability } from "@/api/reservations";
import styles from "../Reservations.module.css";
import { isIsoDateInRange } from "@/lib/dateUtils";
import { formatLongDate } from "@/lib/format";
import { memberInitial, toMemberColor } from "@/lib/memberPalette";
import { getAvatarById } from "@/lib/avatars";
import { RESERVATION_TYPE_LABEL } from "../reservationType";

/** Vzhled pruhu podle typu (#213); pevná rezervace přihlášeného člena je plná („ty“ v legendě). */
const BAR_TYPE_CLASS = { primary: styles.calBarFirm, soft: styles.calBarSoft, backup: styles.calBarBackup } as const;

// function isMobile() {
//   return typeof window !== "undefined" && window.innerWidth <= 768;
// }

// ─── Props ────────────────────────────────────────────────────────────

interface CalendarCellProps {
  date: Date;
  dateStr: string;
  isOtherMonth: boolean;
  todayMidnight: Date;
  reservations: Reservation[];
  availabilities: UserAvailability[];
  currentUserId: string;
  selectedDay?: string | null;
  selectedReservationId: string | null;
  rangeStart: string | null;
  rangeHoverDate: string | null;
  onCellClick: (dateStr: string, isOtherMonth: boolean) => void;
  onHover: (dateStr: string) => void;
  onDragStart: (e: React.PointerEvent<HTMLElement>, dateStr: string, isOtherMonth: boolean) => void;
  onDragEnd: (dateStr: string) => void;
  onShowDetail: (r: Reservation) => void;
  onShowMonthList: () => void;
  onDaySelect: (dateStr: string) => void;
}

export function CalendarCell({
  date,
  dateStr,
  isOtherMonth,
  todayMidnight,
  reservations,
  availabilities,
  currentUserId,
  selectedDay,
  selectedReservationId,
  rangeStart,
  rangeHoverDate,
  onCellClick,
  onHover,
  onDragStart,
  onDragEnd,
  onShowDetail,
  onShowMonthList: _onShowMonthList,
  onDaySelect,
}: CalendarCellProps) {
  const dow = date.getDay();
  const isPast = date < todayMidnight;
  const isToday = date.getTime() === todayMidnight.getTime();

  // ── Range classes ─────────────────────────────────────────────────
  const isRangeStart = rangeStart === dateStr;
  const isInRange =
    !!rangeStart &&
    !!rangeHoverDate &&
    dateStr > rangeStart &&
    dateStr < rangeHoverDate;
  const isRangeEnd =
    !!rangeStart &&
    !!rangeHoverDate &&
    dateStr === rangeHoverDate &&
    dateStr > rangeStart;
  const isSelectedDay = selectedDay === dateStr;

  // ── Build className ───────────────────────────────────────────────
  const cls = [
    styles.calDay,
    isOtherMonth ? styles.otherMonth : "",
    isToday ? styles.today : "",
    isPast ? styles.pastDate : "",
    isSelectedDay ? styles.selectedDay : "",
    isRangeStart ? styles.rangeStart : "",
    isInRange ? styles.inRange : "",
    isRangeEnd ? styles.rangeEnd : "",
  ]
    .filter(Boolean)
    .join(" ");

  // ── Reservation bars for this date ────────────────────────────────
  const forDay = reservations.filter((r) => isIsoDateInRange(dateStr, r.from, r.to));

  const maxVisible = 1;
  const visible = forDay.slice(0, maxVisible);
  const hiddenCount = forDay.length - visible.length;

  // ── Availability dots ─────────────────────────────────────────────
  const availForDay = availabilities.filter((a) => isIsoDateInRange(dateStr, a.startDate, a.endDate));

  // Přístupný název dne pro čtečku: datum a obsazenost (#210).
  const occupancy = forDay.length > 0 ? `obsazeno: ${forDay.map((r) => r.username).join(", ")}` : "volno";

  return (
    <div
      className={cls}
      data-date={dateStr}
      data-range={isRangeStart ? "start" : isInRange ? "in" : isRangeEnd ? "end" : undefined}
      onClick={() => { onCellClick(dateStr, isOtherMonth); }}
      onMouseEnter={() => { if (!isPast && rangeStart) onHover(dateStr); }}
      onPointerDown={(e) => onDragStart(e, dateStr, isOtherMonth)}
      onPointerUp={() => onDragEnd(dateStr)}
    >
      {/* Tlačítko nese fokus, Enter a mezerník; jeho click probublá do buňky jako klepnutí. */}
      <button
        type="button"
        className={`${styles.dayNum} ${styles.dayButton} ${isOtherMonth ? styles.otherMonthDayNum : ""} ${isPast ? styles.pastDateDayNum : ""}`}
        aria-label={`${formatLongDate(dateStr, { weekday: true })}, ${occupancy}${isRangeStart ? ", vybraný příjezd" : ""}`}
        aria-disabled={isPast || undefined}
        aria-current={isToday ? "date" : undefined}
      >
        {date.getDate()}
      </button>

      <div className={styles.calDayBody}>
        {/* Reservation bars */}
        <div className={styles.calBars}>
          {forDay.length > 0 && (
            <>
              {visible.map((r, index) => {
                const memberColor = toMemberColor(r.userColor);
                const isStart = dateStr === r.from;
                const isEnd = dateStr === r.to;
                const isSingleDay = isStart && isEnd;
                const isMiddle = !isStart && !isEnd;
                const hasOverflowBadge = hiddenCount > 0 && index === visible.length - 1;
                const isSelected = r.id === selectedReservationId;

                const status = r.status ?? "primary";
                const isOwn = r.userId === currentUserId;
                const who = isOwn ? "Ty" : r.username;

                const barCls = [
                  styles.calBar,
                  BAR_TYPE_CLASS[status],
                  isOwn && status === "primary" ? styles.calBarOwn : "",
                  hasOverflowBadge ? styles.calBarWithOverflow : "",
                  isSingleDay ? styles.calBarSingle : "",
                  !isSingleDay && isStart ? styles.calBarStart : "",
                  isMiddle ? styles.calBarMiddle : "",
                  !isSingleDay && isEnd ? styles.calBarEnd : "",
                  isOtherMonth ? styles.otherMonthBar : "",
                  isSelected ? styles.calBarSelected : "",
                ]
                  .filter(Boolean)
                  .join(" ");

                // G4: name (initial on mobile) on the first segment and on every week row the bar continues into
                const showLabel = isStart || dow === 1;

                return (
                  <div
                    key={r.id}
                    className={barCls}
                    style={{ "--bar-color": memberColor } as React.CSSProperties}
                    role="group"
                    aria-label={`${who}, ${RESERVATION_TYPE_LABEL[status].toLowerCase()} rezervace`}
                    aria-current={isSelected ? "true" : undefined}
                    title={`${r.username} (${r.purpose})${r.participants && r.participants.length > 0 ? ` +${r.participants.length}: ${r.participants.map((p) => p.username).join(", ")}` : ""}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onShowDetail(r);
                    }}
                  >
                    {isSelected ? <span className="sr-only">Vybraná rezervace</span> : null}
                    <span className={styles.calBarLabel}>{showLabel ? who : "\u00A0"}</span>
                    {showLabel ? <span className={styles.calBarInitial} aria-hidden="true">{memberInitial(r.username)}</span> : null}
                    {hasOverflowBadge ? (
                      <button
                        type="button"
                        className={styles.calBarOverflowBadge}
                        title={forDay.slice(maxVisible).map((item) => `${item.username} (${item.purpose})`).join(", ")}
                        onClick={(e) => {
                          e.stopPropagation();
                          onDaySelect(dateStr);
                        }}
                      >
                        +{hiddenCount}
                      </button>
                    ) : null}
                  </div>
                );
              })}
            </>
          )}
        </div>

        <div
          className={styles.calAvailDots}
          title={availForDay.length > 0 ? `Mají dovolenou: ${availForDay.map((a) => a.username).join(", ")}` : undefined}
        >
          {availForDay.map((a) => {
            // Dovolená nese zvířátko z profilu; bez něj (nebo se starým emoji) iniciálu (#213).
            const animal = getAvatarById(a.userAnimalIcon);
            return (
              <div
                key={a.id}
                className={styles.calAvailBadge}
                style={{ backgroundColor: toMemberColor(a.userColor) }}
              >
                {animal ? (
                  <img src={animal.src} alt="" className={styles.calAvailAnimal} />
                ) : (
                  <span className={styles.calAvailCount}>{memberInitial(a.username)}</span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
