import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { useSendDraft } from "./SendContext";
import { fetchOrderByToken } from "../../lib/api";
import { track } from "../../lib/analytics";
import { normalizeNoPhone } from "../../lib/phone";

export default function StepHvem() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { draft, setDraft } = useSendDraft();

  const refToken = params.get("ref");
  const [recipientName, setRecipientName] = useState(draft.recipientName);
  const [senderName, setSenderName] = useState(draft.senderName);
  const [senderPhone, setSenderPhone] = useState(draft.senderPhone);
  const [notifyOnOpen, setNotifyOnOpen] = useState(draft.notifyOnOpen);
  const [err, setErr] = useState<string | null>(null);
  const [shareBackTo, setShareBackTo] = useState<string | null>(null);
  /** Når ?ref= er satt: ikke redirect til relasjon før vi har prøvd å hente originalordre. */
  const [refFetchDone, setRefFetchDone] = useState(!refToken);

  useEffect(() => {
    track("send_step_viewed", { step: "hvem" });

    if (!refToken) return;

    track("share_back_entered", { ref: refToken });
    fetchOrderByToken(refToken)
      .then((orig) => {
        if (!orig) return;
        const senderFirst = (orig.sender_name ?? "").split(" ")[0];
        setShareBackTo(senderFirst || null);
        setDraft({
          variant: "takk",
          relation: "En venn",
          occasionLabel: "",
          intent: "",
          descriptors: ["", "", ""],
          recipientName: senderFirst || orig.sender_name || "",
        });
        setRecipientName(senderFirst || orig.sender_name || "");
      })
      .finally(() => setRefFetchDone(true));

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!refFetchDone) return;
    if (!draft.relation?.trim()) {
      navigate("/send/relasjon", { replace: true });
      return;
    }
    if (!draft.variant) {
      navigate("/send/anledning", { replace: true });
    }
  }, [draft.relation, draft.variant, navigate, refFetchDone]);

  function handleContinue() {
    if (!recipientName.trim()) return setErr("Fyll inn mottakerens fornavn.");
    if (notifyOnOpen) {
      const s = normalizeNoPhone(senderPhone);
      if (!s) {
        return setErr("Skriv ditt norske mobilnummer (8 siffer), eller slå av «Varsle meg».");
      }
    }
    setErr(null);
    setDraft({
      recipientName: recipientName.trim(),
      senderName: senderName.trim(),
      senderPhone: senderPhone.trim(),
      notifyOnOpen,
    });
    track("send_step_completed", { step: "hvem" });
    navigate("/send/intensjon");
  }

  return (
    <section className="grid gap-7 pb-6 animate-[sendFade_380ms_ease_both]">
      {shareBackTo && (
        <div className="rounded-2xl bg-blush-50 border border-blush-200 px-4 py-3 flex items-center gap-3">
          <span aria-hidden className="text-2xl">
            💌
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-ink-900">Send et ekort tilbake til {shareBackTo}</p>
          </div>
        </div>
      )}

      <div>
        <h1 className="font-display text-3xl sm:text-4xl font-normal text-ink-900 tracking-[-0.025em]">
          Til <span className="text-blush-600">hvem</span> — og fra hvem?
        </h1>
      </div>

      <div className="grid gap-5">
        <div>
          <label htmlFor="recipient" className="mb-2 block text-sm font-semibold text-ink-700">
            Mottakers fornavn
          </label>
          <input
            id="recipient"
            type="text"
            value={recipientName}
            onChange={(e) => {
              setRecipientName(e.target.value);
              setErr(null);
            }}
            placeholder="F.eks. Ingrid"
            autoFocus={!shareBackTo}
            autoComplete="given-name"
            className="w-full rounded-xl border border-ink-500/15 bg-white/85 px-4 py-3 text-ink-900 placeholder:text-ink-500/70 focus:outline-none focus:ring-2 focus:ring-blush-400"
          />
        </div>

        <div>
          <label htmlFor="sender" className="mb-2 block text-sm font-semibold text-ink-700">
            Ditt navn <span className="font-normal text-ink-500">(valgfritt)</span>
          </label>
          <input
            id="sender"
            type="text"
            value={senderName}
            onChange={(e) => setSenderName(e.target.value)}
            placeholder="F.eks. Ole"
            autoComplete="given-name"
            className="w-full rounded-xl border border-ink-500/15 bg-white/85 px-4 py-3 text-ink-900 placeholder:text-ink-500/70 focus:outline-none focus:ring-2 focus:ring-blush-400"
          />
        </div>

        <label className="flex items-start gap-3 rounded-xl border border-ink-500/15 bg-white/70 px-4 py-3 text-sm text-ink-700 cursor-pointer hover:border-blush-400/50 transition">
          <input
            type="checkbox"
            checked={notifyOnOpen}
            onChange={(e) => {
              setNotifyOnOpen(e.target.checked);
              setErr(null);
            }}
            className="mt-0.5 h-4 w-4 rounded border-ink-500/40 text-blush-600 focus:ring-blush-400"
          />
          <span className="leading-relaxed">
            Send meg én SMS når <strong className="font-semibold">{recipientName.trim() || "mottakeren"}</strong> åpner kortet.
            Ingen spam — bare den ene beskjeden.
          </span>
        </label>

        {notifyOnOpen && (
          <div>
            <label htmlFor="sender-phone" className="mb-2 block text-sm font-semibold text-ink-700">
              Ditt mobilnummer
            </label>
            <input
              id="sender-phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              value={senderPhone}
              onChange={(e) => {
                setSenderPhone(e.target.value);
                setErr(null);
              }}
              placeholder="+47 900 00 000"
              className="w-full rounded-xl border border-ink-500/15 bg-white/85 px-4 py-3 text-ink-900 placeholder:text-ink-500/70 focus:outline-none focus:ring-2 focus:ring-blush-400"
            />
          </div>
        )}
      </div>

      {err && (
        <div className="rounded-xl bg-blush-100/80 px-4 py-3 text-sm text-blush-600" role="alert">
          {err}
        </div>
      )}

      <button
        type="button"
        onClick={handleContinue}
        className="w-full rounded-xl bg-ink-900 px-5 py-4 text-base font-semibold text-cream-50 shadow-lg shadow-ink-900/10 transition hover:bg-blush-600 active:translate-y-px"
      >
        Fortsett
      </button>

      <style>{`@keyframes sendFade { 0% { opacity: 0; transform: translateY(8px); } 100% { opacity: 1; transform: none; } }`}</style>
    </section>
  );
}
