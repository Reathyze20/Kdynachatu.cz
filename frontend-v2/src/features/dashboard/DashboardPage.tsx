import { useState, useEffect, useRef, Fragment, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useAuth } from "@/context/AuthContext";
import { useQuery } from "@tanstack/react-query";
import { ErrorBoundary } from "react-error-boundary";
import apiClient from "@/api/client";
import type { CabinSettings, DashboardActivationData, DashboardReservationsData, DashboardShoppingData, DashboardNotesData } from "@/api/dashboard";
import { DashboardActivationSchema, DashboardReservationsSchema, DashboardShoppingSchema, DashboardNotesSchema } from "@/api/schemas";
import { ActiveReservation, SinceLastCard } from "./ActiveReservation";
import { CabinScene } from "./CabinScene";
import { effectiveOrder, effectiveToggles, isFixedBlock, overviewBlocks, useDashboardPrefs } from "./overviewBlocks";
import { CARD_SIZES, splitColumns, type OverviewCard, type SplitCard } from "./overviewColumns";
import type { DashboardBlockId } from "@/api/auth";
import { useSceneMode } from "./sceneMode";
import { AdminActivationChecklist } from "./AdminActivationChecklist";
import { PinnedNote } from "./PinnedNote";
import { NudgeTray } from "./NudgeTray";
import { useTrayNudges } from "./useTrayNudges";
import { AttentionCard } from "./AttentionCard";
import { LaterAndFreeCard } from "./LaterAndFreeCard";
import { buildAttention } from "./attention";
import { NoteSheet } from "./NoteSheet";
import { EditableBlock, EditBar, EditList, EditOverviewButton, FloatingEditOverviewButton, HiddenBlocks, OverviewDnd } from "./EditOverview";
import { useOverviewMove } from "./useOverviewMove";
import { SituationStrip, type Situation } from "./SituationStrip";
import { arrivalSituation } from "./situations";
import { useArrival } from "./useArrival";
import { useMediaQuery, WIDE_DESKTOP_QUERY } from "@/hooks/useMediaQuery";
import { CabinToday } from "./CabinToday";
import { pickOverviewStay, overviewStayTitle, someoneAtCabin } from "./overviewStay";
import { StayWeatherCard } from "@/features/weather/StayWeatherCard";
import { useTodayWeather } from "@/features/weather/hooks/useTodayWeather";
import { InstallCard } from "@/components/shared/InstallCard";
import { DASHBOARD_RESERVATIONS_KEY } from "@/features/reservations/hooks/useReservations";
import { DASHBOARD_SHOPPING_KEY } from "@/features/shopping/hooks/useShoppingLists";
import { FeatureErrorFallback } from "@/components/shared/FeatureErrorFallback";
import { reportError } from "@/lib/errorReporting";
import { extractSupportErrorDetails } from "@/lib/errorDetails";
import { TwoColumnLayout } from "@/components/layout/TwoColumnLayout";
import { Card } from "@/components/shared/Card";
import { getLocalTodayIso } from "@/lib/dateUtils";
import { motion } from "framer-motion";
import { Snowflake, TriangleAlert } from "lucide-react";

// ─── Skeletons ────────────────────────────────────────────────────────

export function StatusCardSkeleton() {
  return (
    <Card flush className="flex flex-col status-card" id="dashboard-active-reservation">
      <div className="card-body-full status-content">
        <div className="status-split-row">
          <div className="skeleton skeleton-avatar-lg" />
          <div style={{ display: "flex", flexDirection: "column", gap: 8, flex: 1, justifyContent: "center" }}>
            <div className="skeleton skeleton-text short" style={{ width: 50, height: 11 }} />
            <div className="skeleton skeleton-text" style={{ width: "52%", height: 18 }} />
            <div className="skeleton skeleton-text" style={{ width: "72%", height: 13 }} />
          </div>
        </div>
        <div className="status-cta-row" style={{ marginTop: 14, gap: 8 }}>
          <div className="skeleton skeleton-btn" style={{ width: 160 }} />
          <div className="skeleton skeleton-btn" style={{ width: 130 }} />
        </div>
      </div>
    </Card>
  );
}

export function PinnedNoteSkeleton() {
  return (
    <Card flush className="flex flex-col dashboard-handover-card" id="dashboard-handover-note">
      <div className="card-body-full handover-card-content">
        <div className="dashboard-card-header">
          <div className="skeleton skeleton-text" style={{ width: 60, height: 14 }} />
          <div className="skeleton" style={{ width: 28, height: 28, borderRadius: "50%" }} />
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 10 }}>
          <div className="skeleton skeleton-text long" style={{ height: 13 }} />
          <div className="skeleton skeleton-text" style={{ width: "78%", height: 13 }} />
          <div className="skeleton skeleton-text medium" style={{ height: 13 }} />
        </div>
      </div>
    </Card>
  );
}

export function ActivationChecklistSkeleton() {
  return (
    <Card flush className="flex flex-col dashboard-activation-inline-card">
      <div className="card-body-full dashboard-activation-inline-content">
        <div className="dashboard-activation-inline-main">
          <div style={{ display: "flex", flexDirection: "column", gap: 10, flex: 1 }}>
            <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
              <div style={{ display: "flex", flexDirection: "column", gap: 8, flex: 1 }}>
                <div className="skeleton skeleton-text" style={{ width: 120, height: 14 }} />
                <div className="skeleton skeleton-text" style={{ width: "56%", height: 18 }} />
              </div>
              <div className="skeleton" style={{ width: 76, height: 56, borderRadius: 14, flexShrink: 0 }} />
            </div>
            <div className="skeleton skeleton-text long" style={{ height: 13 }} />
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {[0, 1, 2].map((index) => (
                <div key={index} className="skeleton" style={{ width: 108, height: 30, borderRadius: 999 }} />
              ))}
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", flexShrink: 0 }}>
            <div className="skeleton skeleton-btn" style={{ width: 154 }} />
          </div>
        </div>
      </div>
    </Card>
  );
}

// ─── Animation variants ───────────────────────────────────────────────

const stackVariants = {
  hidden: {},
  visible: {
    transition: { staggerChildren: 0.07 },
  },
};

const cardVariants = {
  hidden: { opacity: 0, y: 16 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.35, ease: "easeOut" as const },
  },
};

// ─── DashboardPage ────────────────────────────────────────────────────

export function DashboardPage() {
  useDocumentTitle('Přehled');
  const { isAdmin, isGuest, user } = useAuth();
  const prefs = useDashboardPrefs(!isGuest);
  const { mode: sceneMode } = useSceneMode(!isGuest);
  const [pinnedNote, setPinnedNote] = useState<string | null>(null);
  const [pinnedNoteAuthor, setPinnedNoteAuthor] = useState<string | null>(null);
  const [pinnedNoteUpdatedAt, setPinnedNoteUpdatedAt] = useState<string | null>(null);
  const [noteSheetOpen, setNoteSheetOpen] = useState(false);
  // Režim úprav Přehledu (#770)
  const [editing, setEditing] = useState(false);
  const editButton = useRef<HTMLButtonElement>(null);
  const updateNote = (newNote: string | null, author?: string | null, updatedAt?: string | null) => {
    setPinnedNote(newNote);
    setPinnedNoteAuthor(author ?? null);
    setPinnedNoteUpdatedAt(updatedAt ?? null);
  };

  // Cabin info
  const cabinQuery = useQuery<CabinSettings>({
    queryKey: ["cabin"],
    queryFn: () => apiClient.get<CabinSettings>("/cabin").then((r) => r.data),
    staleTime: 60_000,
  });
  // Dnešní počasí pro scénu chaty (#564): stejný dotaz jako karta dneška a menu, nic dalšího se nestahuje
  const { data: todayWeather } = useTodayWeather(cabinQuery.data ?? undefined);

  // Independent queries for each domain
  const reservationsQuery = useQuery<DashboardReservationsData>({
    queryKey: DASHBOARD_RESERVATIONS_KEY,
    queryFn: async () => {
      const { data } = await apiClient.get<DashboardReservationsData>("/dashboard/reservations");
      return DashboardReservationsSchema.parse(data) as DashboardReservationsData;
    },
    refetchInterval: 5 * 60 * 1000,
    staleTime: 30_000,
  });

  const activationQuery = useQuery<DashboardActivationData>({
    queryKey: ["dashboard", "activation"],
    queryFn: async () => {
      const { data } = await apiClient.get<DashboardActivationData>("/dashboard/activation");
      return DashboardActivationSchema.parse(data) as DashboardActivationData;
    },
    enabled: isAdmin,
    staleTime: 5_000,
    refetchOnMount: "always",
  });

  const shoppingQuery = useQuery<DashboardShoppingData>({
    queryKey: DASHBOARD_SHOPPING_KEY,
    queryFn: async () => {
      const { data } = await apiClient.get<DashboardShoppingData>("/dashboard/shopping");
      return DashboardShoppingSchema.parse(data) as DashboardShoppingData;
    },
    enabled: !isGuest, // host nevidí zásoby ani vzkazy chaty (#484)
    refetchInterval: 5 * 60 * 1000,
    staleTime: 30_000,
  });

  const notesQuery = useQuery<DashboardNotesData>({
    queryKey: ["dashboard", "notes"],
    queryFn: async () => {
      const { data } = await apiClient.get<DashboardNotesData>("/dashboard/notes");
      return DashboardNotesSchema.parse(data) as DashboardNotesData;
    },
    enabled: !isGuest,
    refetchInterval: 5 * 60 * 1000,
    staleTime: 30_000,
  });

  // Sync the pinned board note initially
  useEffect(() => {
    if (notesQuery.data) {
      setPinnedNote(prev => prev === null ? notesQuery.data.pinnedHandoverNote : prev);
      setPinnedNoteAuthor(prev => prev === null ? notesQuery.data.handoverNoteAuthor : prev);
      setPinnedNoteUpdatedAt(prev => prev === null ? notesQuery.data.handoverNoteUpdatedAt : prev);
    }
  }, [notesQuery.data]);

  // Výpadek víc sekcí najednou (slabý signál na chatě) = jedna souhrnná hláška místo řady chybových karet (#512)
  const failedQueries = [cabinQuery, reservationsQuery, shoppingQuery, notesQuery].filter((query) => query.isError);
  const manyFailed = failedQueries.length > 1;
  const retryFailed = () => failedQueries.forEach((query) => void query.refetch());
  const cabinError = cabinQuery.isError && !manyFailed;
  const isWinterized = !!cabinQuery.data?.isWinterized;
  const departureChecklist = cabinQuery.data?.departureChecklist ?? [];
  // Počasí na pobyt (#326): nejbližší pobyt v okně 7 dní před příjezdem, vlastní má přednost
  const stayPick = reservationsQuery.data
    ? pickOverviewStay(reservationsQuery.data.activeReservation, reservationsQuery.data.upcomingReservations, user, getLocalTodayIso())
    : null;
  // Které bloky jsou vidět, rozhoduje jen `overviewBlocks` (#685): role, preference a data
  const reservationsData = reservationsQuery.data;
  // Příjezdová karta (#174) přebírá „Od minule“, dokud je vidět
  const arrival = useArrival(!isGuest);
  const lastStay = reservationsData?.lastStay;
  const blocks = overviewBlocks({
    isGuest: !!isGuest,
    prefs,
    hasStayForecast: !!stayPick,
    hasSinceLast: !!reservationsData && !!lastStay && !someoneAtCabin(reservationsData, user?.username, getLocalTodayIso()) && !arrival,
  });
  // Na desktopu je dnešek chaty v levém menu a hlavička jen pro čtečky (#338)
  const isDesktop = useMediaQuery(WIDE_DESKTOP_QUERY);
  // Proužek situací (#790): pořadí podle závažnosti chyba → zazimování → příjezd
  const situations = ([
    manyFailed && { id: "error", icon: TriangleAlert, tone: "error", text: "Část přehledu se nepodařilo načíst", action: { label: "Zkusit znovu", onClick: retryFailed } },
    cabinError && { id: "cabin-error", icon: TriangleAlert, tone: "error", text: "Nepodařilo se načíst nastavení chaty, některé karty nemusí fungovat", action: { label: "Zkusit znovu", onClick: () => void cabinQuery.refetch() } },
    isWinterized && { id: "winter", icon: Snowflake, tone: "info", text: "Chata je zazimovaná, mrazové výstrahy a speciální režim jsou aktivní" },
    arrival && arrivalSituation(arrival, shoppingQuery.data?.attention),
  ] satisfies (Situation | false | null)[]).filter((s) => !!s);
  // Souhrnná chyba v proužku se hlásí stejně jako dřív z FeatureErrorFallback
  const summaryError = manyFailed ? (failedQueries[0].error as Error | null) : null;
  useEffect(() => {
    if (!summaryError) return;
    const { requestId, errorId } = extractSupportErrorDetails(summaryError);
    reportError({ message: summaryError.message ?? "Unknown error", stack: summaryError.stack, component: "Část přehledu se nepodařilo načíst", requestId, errorId, path: window.location.pathname });
  }, [summaryError]);
  const tray = useTrayNudges(reservationsQuery.data, shoppingQuery.data);
  const nudges = <NudgeTray nudges={tray.nudges} onDismiss={tray.dismiss} />;
  // Důležité (#682): plyn a Došlo ★ jen tomu, komu je nenese „Visí na tobě“ (#274); bouřka z počasí, i když karta počasí není vidět
  const inTray = (prefix: string) => tray.nudges.some((n) => n.id.startsWith(prefix));
  const gasInTray = inTray("gas-");
  const important = buildAttention({
    storm: todayWeather && typeof todayWeather === "object" ? todayWeather.stormAlert : null,
    gas: gasInTray ? null : reservationsQuery.data?.lastStay?.checkoutState?.gas,
    fault: reservationsQuery.data?.lastFault,
    supplies: inTray("starred-") ? [] : shoppingQuery.data?.attention,
    claimed: shoppingQuery.data?.claimed,
    myUsername: user?.username,
    note: { text: pinnedNote, author: pinnedNoteAuthor, updatedAt: pinnedNoteUpdatedAt },
    isGuest,
  });
  // Co nese „Visí na tobě“ a „Důležité“, „Od minule“ zopakuje jen tlumeně (#425)
  const shownElsewhere = {
    gas: gasInTray || important.all.some((r) => r.kind === "gas"),
    faultText: important.all.find((r) => r.kind === "fault")?.text ?? null,
    departure: inTray("departure-"),
  };
  const attention = (
    <>
      {shoppingQuery.isError && !manyFailed && (
        <FeatureErrorFallback title="Zásoby se nepodařilo načíst" error={shoppingQuery.error as Error} resetErrorBoundary={() => shoppingQuery.refetch()} />
      )}
      {(isGuest || !shoppingQuery.isPending) && <AttentionCard attention={important} onOpenNote={() => setNoteSheetOpen(true)} />}
    </>
  );

  // Přesouvatelné bloky v pořadí priorit uživatele (#789, spec #787); host má výchozí
  const sceneBlock = blocks.cabinScene && reservationsData && (
    <motion.div variants={cardVariants} className="empty:hidden" data-testid="dashboard-scene-widget">
      <CabinScene data={reservationsData} winterized={isWinterized} weather={todayWeather} mode={sceneMode} />
    </motion.div>
  );
  const savedOrder = effectiveOrder(isGuest ? null : prefs);
  const blockNodes: Record<DashboardBlockId, ReactNode> = {
    now: (
      <motion.div variants={cardVariants} data-testid="dashboard-reservation-widget">
        {reservationsQuery.isLoading ? (
          <StatusCardSkeleton />
        ) : reservationsQuery.isError ? (
          manyFailed ? null : <ErrorBoundary FallbackComponent={(props) => <FeatureErrorFallback {...props} title="Rezervace se nepodařilo načíst" />}>
            <FeatureErrorFallback title="Rezervace se nepodařilo načíst" error={reservationsQuery.error as Error} resetErrorBoundary={() => reservationsQuery.refetch()} />
          </ErrorBoundary>
        ) : reservationsQuery.data ? (
          <ActiveReservation data={reservationsQuery.data} cabinDepartureChecklist={departureChecklist} shownElsewhere={shownElsewhere} />
        ) : null}
      </motion.div>
    ),
    important: attention,
    cabinScene: sceneBlock,
    sinceLast: blocks.sinceLast && lastStay && (
      <motion.div variants={cardVariants} className="empty:hidden" data-testid="dashboard-since-last-widget">
        <SinceLastCard lastStay={lastStay} shownElsewhere={shownElsewhere} />
      </motion.div>
    ),
    laterAndFree: blocks.laterAndFree && (
      <motion.div variants={cardVariants} className="empty:hidden" data-testid="dashboard-later-free-widget">
        <LaterAndFreeCard />
      </motion.div>
    ),
    stayForecast: stayPick && blocks.stayForecast && (
      <motion.div variants={cardVariants} className="empty:hidden" data-testid="dashboard-stay-weather-widget">
        <StayWeatherCard
          from={stayPick.stay.from}
          to={stayPick.stay.to}
          title={overviewStayTitle(stayPick)}
          frame="rounded-2xl border border-rule-soft bg-sheet shadow-lift"
          collapsibleChart
        />
      </motion.div>
    ),
    noticeboard: blocks.noticeboard && (
      <div data-testid="dashboard-handover-widget">
        {notesQuery.isLoading ? (
          <PinnedNoteSkeleton />
        ) : notesQuery.isError ? (
          manyFailed ? null : <FeatureErrorFallback title="Nástěnku se nepodařilo načíst" error={notesQuery.error as Error} resetErrorBoundary={() => notesQuery.refetch()} />
        ) : notesQuery.data ? (
          <PinnedNote
            note={pinnedNote}
            author={pinnedNoteAuthor}
            updatedAt={pinnedNoteUpdatedAt}
            onNoteUpdate={updateNote}
          />
        ) : null}
      </div>
    ),
  };
  // Zapnuté bloky: v režimu úprav jsou vidět i prázdné (jen náhled), vypnuté leží dole mezi skrytými (#770)
  const toggles = effectiveToggles(isGuest ? null : prefs);
  const enabled = (id: DashboardBlockId) => isFixedBlock(id) || toggles[id];
  // Přesouvání (#771) v jednom seznamu (#789), během tažení platí rozpracované pořadí
  const move = useOverviewMove(savedOrder, enabled);
  const order = editing ? move.order : savedOrder;

  const activation = isAdmin && (activationQuery.isLoading ? (
    <motion.div variants={cardVariants} data-testid="dashboard-activation-widget">
      <ActivationChecklistSkeleton />
    </motion.div>
  ) : activationQuery.isSuccess && activationQuery.data?.shouldShow ? (
    <motion.div variants={cardVariants} data-testid="dashboard-activation-widget">
      <ErrorBoundary fallbackRender={() => null}>
        <AdminActivationChecklist data={activationQuery.data} />
      </ErrorBoundary>
    </motion.div>
  ) : null);
  // Karty v pořadí priorit (#789): Visí na tobě vždy první, aktivační checklist správce poslední, oba mimo uložené pořadí.
  // Začátek pořadí jde do hlavního sloupce, zbytek do bočního; dělí se podle zapnutých bloků, ne podle dat, ať karty nepřeskakují.
  // Checklist se načítá zvlášť, proto do dělení nevstupuje a je vždy poslední v bočním sloupci.
  const cardNodes: Record<OverviewCard, ReactNode> = { ...blockNodes, nudges, activation };
  const cards: SplitCard[] = ["nudges", ...savedOrder.filter(enabled)];
  const lastCards: OverviewCard[] = activation ? ["activation"] : [];
  const { left, right } = isDesktop ? splitColumns(cards, (card) => CARD_SIZES[card]) : { left: cards, right: [] };
  const split = isDesktop ? { left, right: [...right, ...lastCards] } : { left: [...left, ...lastCards], right };
  const renderCards = (ids: OverviewCard[]) => ids.map((id) => <Fragment key={id}>{cardNodes[id]}</Fragment>);
  const editIds = order.filter(enabled);
  // Režim úprav je jeden seznam na všech šířkách, na desktopu dočasně jeden sloupec (#789)
  const editList = (
    <>
      {nudges}
      <EditList ids={editIds}>
        {editIds.map((id) => <EditableBlock key={id} id={id} move={move}>{blockNodes[id]}</EditableBlock>)}
      </EditList>
      {activation}
    </>
  );

  // Upravit (#770) zapne režim úprav; host personalizaci nemá. Pod 1024 px v kartě CabinToday (#765),
  // od 1024 px plovoucí vpravo dole (#777). V režimu úprav ho nahradí Hotovo v liště.
  const showEditButton = !isGuest && !editing;
  const openEdit = () => setEditing(true);
  const pageHeader: ReactNode = isDesktop
    ? <h1 className="sr-only">{cabinQuery.data?.name ?? "Přehled"}</h1>
    : <CabinToday variant="card" weather={blocks.weather} events={blocks.regionEvents} action={showEditButton && <EditOverviewButton ref={editButton} onClick={openEdit} />} />;

  const mainColumn = (
    <div className="dashboard nordic-dashboard" data-testid="dashboard-page">
      {/* Dnešek chaty (#338): na desktopu v hlavičce levého menu a titulek jen pro čtečky, jinak kompaktní
          karta nahoře s „Upravit Přehled“ vpravo (#765). */}
      {pageHeader}

      {!isDesktop && <SituationStrip situations={situations} />}

      {/* Levý sloupec (na mobilu všechny karty), karty se nenatahují do výšky sousedů (#172) */}
      <motion.div
        className="dashboard-stack"
        variants={stackVariants}
        initial="hidden"
        animate="visible"
        data-testid="dashboard-stack"
      >
        {editing ? editList : renderCards(split.left)}
      </motion.div>
    </div>
  );

  // Pravý sloupec jen od 1024 px mimo režim úprav (#789); bez viditelné karty se nevykreslí
  const aside = !editing && split.right.some((id) => !!cardNodes[id]) && (
    <div className="dashboard-aside" data-testid="dashboard-aside">
      {renderCards(split.right)}
    </div>
  );
  const columns = <TwoColumnLayout aside={aside} asideLabel="Kontext chaty">{mainColumn}</TwoColumnLayout>;

  return (
    <div className="dashboard-frame">
      {/* Hotovo jen ukončí režim úprav, fokus se vrátí na Upravit */}
      {editing && <EditBar menuLabel={isDesktop ? "V levém menu:" : "V hlavičce Přehledu:"} onDone={() => { flushSync(() => setEditing(false)); editButton.current?.focus(); }} />}
      {/* Na desktopu je proužek situací nad oběma sloupci (#790), na mobilu pod kartou dneška */}
      {isDesktop && <SituationStrip situations={situations} className="mx-5 mt-2" />}
      {editing ? <OverviewDnd move={move}>{columns}</OverviewDnd> : columns}
      {editing && <HiddenBlocks ids={order.filter((id) => !enabled(id))} order={order} />}
      {isDesktop && showEditButton && <FloatingEditOverviewButton ref={editButton} onClick={openEdit} />}
      {/* Výzva k instalaci jednou po 3. návštěvě, na konci stránky (#277) */}
      <InstallCard />
      {noteSheetOpen && <NoteSheet note={{ pinnedHandoverNote: pinnedNote, handoverNoteAuthor: pinnedNoteAuthor, handoverNoteUpdatedAt: pinnedNoteUpdatedAt }} onClose={() => setNoteSheetOpen(false)} onSaved={updateNote} />}
    </div>
  );
}
