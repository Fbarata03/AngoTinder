import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { X, CheckCircle2, Clock } from "lucide-react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Textarea } from "./ui/textarea";
import { supportApi, SupportTicket } from "../api";

function apiErrorText(err: unknown, fallback: string): string {
  const msg = err instanceof Error ? err.message : "";
  try {
    const detail = JSON.parse(msg).detail;
    // Server without the support endpoint yet (older deploy).
    if (detail === "Not Found") return "A ajuda na app ainda está a ser ativada. Tenta outra vez mais tarde.";
    if (typeof detail === "string") return detail;
    if (Array.isArray(detail) && detail[0]?.msg) return String(detail[0].msg).replace(/^Value error, /, "");
  } catch { /* not JSON */ }
  return msg.startsWith("TIMEOUT") ? "O servidor demorou a responder. Tenta outra vez." : fallback;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString("pt-PT", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

/** Bottom sheet where a user writes to the AngoTinder team and reads the replies. */
export function HelpSheet({ onClose }: { onClose: () => void }) {
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [tickets, setTickets] = useState<SupportTicket[] | null>(null);

  const load = () => supportApi.mine().then(setTickets).catch(() => setTickets([]));
  useEffect(() => { load(); }, []);

  // Live update when the team answers while the sheet is open.
  useEffect(() => {
    const onReply = () => load();
    window.addEventListener("angotinder:support_reply", onReply);
    return () => window.removeEventListener("angotinder:support_reply", onReply);
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (subject.trim().length < 3) return setError("Escreve um assunto curto (pelo menos 3 letras).");
    if (message.trim().length < 10) return setError("Conta-nos um pouco mais (pelo menos 10 caracteres).");
    setSending(true);
    try {
      await supportApi.create(subject.trim(), message.trim());
      setSubject("");
      setMessage("");
      setSent(true);
      load();
    } catch (err) {
      setError(apiErrorText(err, "Não foi possível enviar. Tenta outra vez."));
    } finally {
      setSending(false);
    }
  };

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-labelledby="help-title"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4"
    >
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <motion.div
        initial={{ y: "100%" }}
        animate={{ y: 0 }}
        exit={{ y: "100%" }}
        transition={{ type: "spring", stiffness: 380, damping: 38 }}
        className="relative w-full max-w-lg max-h-[92dvh] overflow-y-auto bg-background rounded-t-[24px] sm:rounded-2xl shadow-2xl safe-bottom"
      >
        <div className="sm:hidden flex justify-center pt-2.5" aria-hidden="true">
          <span className="w-10 h-1 rounded-full bg-foreground/15" />
        </div>
        <div className="px-5 pt-3 pb-1 flex items-center justify-between">
          <h2 id="help-title" className="font-display text-[22px] font-bold tracking-[-0.02em]">Ajuda</h2>
          <button type="button" onClick={onClose} aria-label="Fechar ajuda" className="w-10 h-10 -mr-2 flex items-center justify-center rounded-full text-foreground/70 hover:bg-muted transition-colors">
            <X className="w-6 h-6" />
          </button>
        </div>
        <p className="px-5 text-sm text-muted-foreground font-normal">
          Escreve-nos e a equipa do AngoTinder responde aqui mesmo, na app.
        </p>

        <form onSubmit={submit} className="px-5 pt-4 pb-5 space-y-3" noValidate>
          <label className="block">
            <span className="block mb-1.5 text-[15px] font-semibold">Assunto</span>
            <Input
              value={subject}
              onChange={(e) => { setSubject(e.target.value); setSent(false); }}
              maxLength={120}
              placeholder="Ex.: Não consigo mudar a foto"
              className="h-12 rounded-xl border-transparent bg-input-background text-[16px] focus-visible:ring-offset-0"
            />
          </label>
          <label className="block">
            <span className="block mb-1.5 text-[15px] font-semibold">Mensagem</span>
            <Textarea
              value={message}
              onChange={(e) => { setMessage(e.target.value); setSent(false); }}
              maxLength={2000}
              rows={4}
              placeholder="Explica o que aconteceu e, se puderes, os passos que fizeste."
              className="rounded-xl border-transparent bg-input-background text-[16px] p-4 resize-none focus-visible:ring-offset-0"
            />
          </label>
          {error && <p role="alert" className="text-sm text-destructive font-medium">{error}</p>}
          {sent && !error && (
            <p role="status" className="text-sm text-[#14A86B] font-medium flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" /> Pedido enviado. Vais ver a resposta aqui em baixo.
            </p>
          )}
          <Button type="submit" disabled={sending} className="w-full h-12 rounded-full text-[16px] font-semibold">
            {sending ? "A enviar…" : "Enviar pedido"}
          </Button>
        </form>

        <div className="px-5 pb-6">
          <h3 className="text-[15px] font-semibold mb-2">Os teus pedidos</h3>
          {tickets === null ? (
            <p className="text-sm text-muted-foreground">A carregar…</p>
          ) : tickets.length === 0 ? (
            <p className="text-sm text-muted-foreground font-normal">Ainda não enviaste nenhum pedido.</p>
          ) : (
            <ul className="space-y-2.5">
              {tickets.map((t) => (
                <li key={t.id} className="rounded-2xl border border-border p-4">
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-semibold text-[15px] min-w-0">{t.subject}</p>
                    {t.admin_reply ? (
                      <span className="flex-shrink-0 text-xs font-semibold text-[#14A86B] bg-[#14A86B]/10 px-2 py-0.5 rounded-full">Respondido</span>
                    ) : (
                      <span className="flex-shrink-0 text-xs font-semibold text-muted-foreground bg-muted px-2 py-0.5 rounded-full flex items-center gap-1">
                        <Clock className="w-3 h-3" /> À espera
                      </span>
                    )}
                  </div>
                  <p className="text-[13px] text-muted-foreground mt-0.5">{formatDate(t.created_at)}</p>
                  <p className="text-sm mt-2 whitespace-pre-line text-foreground/85">{t.message}</p>
                  {t.admin_reply && (
                    <div className="mt-3 rounded-xl bg-muted p-3">
                      <p className="text-xs font-semibold text-primary mb-1">Equipa AngoTinder{t.replied_at ? ` · ${formatDate(t.replied_at)}` : ""}</p>
                      <p className="text-sm whitespace-pre-line">{t.admin_reply}</p>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
