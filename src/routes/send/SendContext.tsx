import { createContext, useContext, useState, type ReactNode } from "react";
import type { Variant } from "../../lib/api";

export type SendDraft = {
  variant: Variant | null;
  relation: string;
  /** Fritekst-anledning ved siden av variant (f.eks. "ny jobb"). */
  occasionLabel: string;
  recipientName: string;
  senderName: string;
  /** Ditt mobilnummer — brukes kun hvis notifyOnOpen er true. */
  senderPhone: string;
  /** Varsle avsender når mottaker åpner kortet (SMS). */
  notifyOnOpen: boolean;
  /** Hva avsenderen vil formidle med kortet. */
  intent: string;
  /** Tre beskrivende trekk / små setninger om mottakeren (se `trekkLimits.ts`). */
  descriptors: [string, string, string];
};

type SendContextValue = {
  draft: SendDraft;
  setDraft: (patch: Partial<SendDraft>) => void;
  resetDraft: () => void;
};

const EMPTY: SendDraft = {
  variant: null,
  relation: "",
  occasionLabel: "",
  recipientName: "",
  senderName: "",
  senderPhone: "",
  notifyOnOpen: false,
  intent: "",
  descriptors: ["", "", ""],
};

const SendContext = createContext<SendContextValue | null>(null);

export function SendProvider({ children }: { children: ReactNode }) {
  const [draft, setDraftState] = useState<SendDraft>(EMPTY);

  function setDraft(patch: Partial<SendDraft>) {
    setDraftState((prev) => ({ ...prev, ...patch }));
  }

  function resetDraft() {
    setDraftState(EMPTY);
  }

  return (
    <SendContext.Provider value={{ draft, setDraft, resetDraft }}>
      {children}
    </SendContext.Provider>
  );
}

export function useSendDraft(): SendContextValue {
  const ctx = useContext(SendContext);
  if (!ctx) throw new Error("useSendDraft must be used within SendProvider");
  return ctx;
}
