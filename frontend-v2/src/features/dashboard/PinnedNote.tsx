import { useState, useRef } from "react";
import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { SquarePen } from "lucide-react";
import apiClient from "@/api/client";
import { showToast } from "@/lib/toast";
import { useAuth } from "@/context/AuthContext";
import { Modal } from "@/components/shared/Modal";
import { getNetworkAwareActionMessage } from "@/lib/networkError";
import { formatLongDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

/**
 * Karta Přehledu má omezenou výšku (#791, spec #787): vzkaz delší než ~4 řádky se zkrátí a celý se otevře
 * v panelu. O délce rozhoduje text, ne změřená výška: řádky se počítají na nejužší kartu (displej 320 px,
 * ~30 znaků na řádek), takže se vzkaz nikdy neořízne bez odkazu „Zobrazit celé“.
 */
const NOTE_MAX_LINES = 4;
const NOTE_CHARS_PER_LINE = 30;
const isLongNote = (text: string) =>
  text.split("\n").reduce((lines, line) => lines + Math.max(1, Math.ceil(line.length / NOTE_CHARS_PER_LINE)), 0) > NOTE_MAX_LINES;

interface Props {
  note: string | null;
  author: string | null;
  updatedAt: string | null;
  onNoteUpdate: (note: string | null, author?: string | null, updatedAt?: string | null) => void;
}

/**
 * Vzkaz na nástěnce (AppSettings.pinnedHandoverNote). Není to předávka pobytu
 * (checkoutState) ani per-rezervační handoverNote z formuláře rezervace.
 */
export function PinnedNote({ note, author, updatedAt, onNoteUpdate }: Props) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [modalOpen, setModalOpen] = useState(false);
  const [fullOpen, setFullOpen] = useState(false);
  const [draftText, setDraftText] = useState(note?.trim() ?? "");
  const [saveError, setSaveError] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const isGuest = user?.role === "guest";

  const saveMutation = useMutation({
    mutationFn: async (newNote: string) => {
      const res = await apiClient.patch<{
        pinnedHandoverNote: string | null;
        handoverNoteAuthor: string | null;
        handoverNoteUpdatedAt: string | null;
      }>("/workspace/handover-note", {
        note: newNote,
      });
      return res.data;
    },
    onSuccess: (data) => {
      onNoteUpdate(data.pinnedHandoverNote, data.handoverNoteAuthor, data.handoverNoteUpdatedAt);
      showToast("Vzkaz uložen.", "success");
      setModalOpen(false);
      setSaveError(null);
    },
    onError: (error) => {
      setSaveError(
        getNetworkAwareActionMessage(
          error,
          "Vzkaz se nepodařilo uložit. Zkus to znovu.",
          "Spojení vypadlo dřív, než se vzkaz stihl uložit. Zkus to znovu po obnovení připojení.",
        ),
      );
    },
  });

  const openModal = () => {
    setDraftText(note?.trim() ?? "");
    setSaveError(null);
    setModalOpen(true);
    // Focus textarea after render
    setTimeout(() => textareaRef.current?.focus(), 50);
  };

  const closeModal = () => {
    setModalOpen(false);
    setSaveError(null);
  };

  const noteText = note?.trim() ?? "";
  const longNote = isLongNote(noteText);

  return (
    <>
      {noteText ? (
        <div className="glass-card dashboard-handover-card" id="dashboard-handover-note">
          <div className="card-body-full handover-card-content">
            <div className="dashboard-card-header">
              <h2 className="m-0 text-card-title text-(--text-main)">Vzkaz</h2>
              {!isGuest && (
                <button className="handover-edit-btn" id="btn-edit-handover" title="Upravit vzkaz" onClick={openModal}>
                  <SquarePen size={16} />
                </button>
              )}
            </div>
            {/* Uvnitř karty se nescrolluje (#791): dlouhý vzkaz se zkrátí, celý je v panelu */}
            <p className={cn("my-2 whitespace-pre-wrap break-words text-body italic text-(--text-main)", longNote && "line-clamp-4")}>{noteText}</p>
            {longNote && (
              <Button variant="ghost" size="sm" className="-ml-3 self-start text-primary" onClick={() => setFullOpen(true)}>
                Zobrazit celé
              </Button>
            )}
            <div className="card-footer">
              <span className="card-footer-meta">
                {author && updatedAt
                  ? `— ${author}, ${formatLongDate(updatedAt)}`
                  : "Vzkaz pro návštěvníky"}
              </span>
              <a
                href="/notes"
                className="dashboard-card-header-link"
                onClick={(e) => { e.preventDefault(); navigate("/notes"); }}
              >
                Přejít do chatu →
              </a>
            </div>
          </div>
        </div>
      ) : (
        <div className="glass-card dashboard-card-compact" id="dashboard-handover-note">
          <div className="card-body-full">
            <div className="dashboard-compact-row">
              <SquarePen size={16} className="dashboard-compact-icon" />
              <span className="dashboard-compact-text">Nástěnka — žádný vzkaz</span>
              {!isGuest && (
                <button className="dashboard-compact-cta" id="btn-edit-handover" onClick={openModal}>
                  Napsat →
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {fullOpen && (
        <Modal isOpen onClose={() => setFullOpen(false)} title="Vzkaz" maxWidth="max-w-xl">
          <p className="m-0 whitespace-pre-wrap break-words text-body text-(--text-main)">{noteText}</p>
          {author && updatedAt && <p className="mt-3 text-meta text-(--text-muted)">{author}, {formatLongDate(updatedAt)}</p>}
        </Modal>
      )}

      <Modal
        isOpen={modalOpen}
        onClose={closeModal}
        title="Vzkaz"
        footer={
          <div className="flex gap-2 justify-end w-full">
            <button className="button-secondary" onClick={closeModal}>Zrušit</button>
            <button
              className="button-primary"
              disabled={saveMutation.isPending}
              onClick={() => {
                setSaveError(null);
                saveMutation.mutate(draftText);
              }}
            >
              Uložit vzkaz
            </button>
          </div>
        }
      >
        <p style={{ color: 'var(--color-text-muted)', marginBottom: 12, fontSize: '0.9rem' }}>
          Zanech vzkaz pro ostatní návštěvníky (max 300 znaků).
        </p>
        <textarea
          ref={textareaRef}
          className="handover-textarea"
          maxLength={300}
          placeholder="Napiš vzkaz…"
          rows={5}
          value={draftText}
          onChange={(e) => {
            if (saveError) setSaveError(null);
            setDraftText(e.target.value);
          }}
        />
        <div className="handover-char-counter">
          <span>{draftText.length}</span>/300
        </div>
        {saveError ? (
          <div className="error-message show" role="alert">{saveError}</div>
        ) : null}
      </Modal>
    </>
  );
}
