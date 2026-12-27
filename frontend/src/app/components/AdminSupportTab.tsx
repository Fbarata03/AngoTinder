import { useCallback, useEffect, useState } from "react";
import { initialOf } from "../utils/initials";
import { LifeBuoy, Send, RotateCcw, CheckCircle } from "lucide-react";
import { adminRequest, resolvePhoto } from "../adminApi";

interface AdminTicket {
  id: number;
  subject: string;
  message: string;
  status: "open" | "closed";
  admin_reply: string | null;
  replied_at: string | null;
  created_at: string;
  user_id: string;
  name: string;
  email: string;
  photo: string;
}

type Filter = "open" | "closed" | "all";

function when(iso: string) {
  return new Date(iso).toLocaleString("pt-PT", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

/** Admin inbox for help requests: read, answer (user is notified in the app) and close/reopen. */
export function AdminSupportTab({ onChanged }: { onChanged?: () => void }) {
  const [filter, setFilter] = useState<Filter>("open");
  const [tickets, setTickets] = useState<AdminTicket[] | null>(null);
  const [error, setError] = useState("");
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState<number | null>(null);

  const load = useCallback(() => {
    setError("");
    adminRequest<AdminTicket[]>(`/support?status=${filter}`)
      .then(setTickets)
      .catch(() => { setTickets([]); setError("Não foi possível carregar os pedidos."); });
  }, [filter]);

  useEffect(() => { setTickets(null); load(); }, [load]);

  // New tickets arrive in real time through the notification socket.
  useEffect(() => {
    const onNew = () => load();
    window.addEventListener("angotinder:support_ticket", onNew);
    return () => window.removeEventListener("angotinder:support_ticket", onNew);
  }, [load]);

  const reply = async (t: AdminTicket) => {
    const text = (drafts[t.id] || "").trim();
    if (text.length < 2) return;
    setBusy(t.id);
    try {
      await adminRequest(`/support/${t.id}/reply`, { method: "POST", body: JSON.stringify({ reply: text }) });
      setDrafts((d) => ({ ...d, [t.id]: "" }));
      load();
      onChanged?.();
    } catch {
      setError("A resposta não foi enviada. Tenta outra vez.");
    } finally {
      setBusy(null);
    }
  };

  const setStatus = async (t: AdminTicket, status: "open" | "closed") => {
    setBusy(t.id);
    try {
      await adminRequest(`/support/${t.id}/status?status=${status}`, { method: "POST" });
      load();
      onChanged?.();
    } catch {
      setError("Não foi possível atualizar o pedido.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between gap-3 mb-4 flex-wrap">
        <div>
          <h2 className="text-lg font-bold flex items-center gap-2"><LifeBuoy className="w-5 h-5 text-[#FFCD00]" /> Pedidos de ajuda</h2>
          <p className="text-white/50 text-sm">Responde aqui: a pessoa recebe a resposta na app.</p>
        </div>
        <div className="flex bg-white/5 rounded-lg p-1 text-sm" role="tablist">
          {(["open", "closed", "all"] as Filter[]).map((f) => (
            <button key={f} role="tab" aria-selected={filter === f} onClick={() => setFilter(f)}
              className={`px-3 h-8 rounded-md font-semibold transition-colors ${filter === f ? "bg-white text-black" : "text-white/60 hover:text-white"}`}>
              {f === "open" ? "Em aberto" : f === "closed" ? "Fechados" : "Todos"}
            </button>
          ))}
        </div>
      </div>

      {error && <p role="alert" className="mb-3 text-sm text-red-400">{error}</p>}

      {tickets === null ? (
        <p className="text-white/50 text-sm">A carregar…</p>
      ) : tickets.length === 0 ? (
        <div className="text-center py-16 text-white/50">
          <CheckCircle className="w-10 h-10 mx-auto mb-3 text-green-400/70" />
          <p className="font-semibold text-white/80">{filter === "open" ? "Nenhum pedido em aberto" : "Sem pedidos"}</p>
          <p className="text-sm">Quando alguém pedir ajuda na app, aparece aqui.</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {tickets.map((t) => (
            <li key={t.id} className="bg-gray-900 border border-white/10 rounded-2xl p-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-full overflow-hidden bg-white/10 flex-shrink-0 flex items-center justify-center font-bold">
                  {t.photo ? <img src={resolvePhoto(t.photo)} alt="" className="w-full h-full object-cover" /> : initialOf(t.name)}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold truncate">{t.subject}</p>
                    <span className={`flex-shrink-0 text-xs font-semibold px-2 py-0.5 rounded-full ${t.status === "open" ? "bg-[#FFCD00]/15 text-[#FFCD00]" : "bg-green-500/15 text-green-400"}`}>
                      {t.status === "open" ? "Em aberto" : "Fechado"}
                    </span>
                  </div>
                  <p className="text-xs text-white/50 truncate">{t.name} · {t.email} · {when(t.created_at)}</p>
                </div>
              </div>

              <p className="mt-3 text-sm text-white/85 whitespace-pre-line">{t.message}</p>

              {t.admin_reply && (
                <div className="mt-3 rounded-xl bg-white/5 p-3">
                  <p className="text-xs font-semibold text-[#FFCD00] mb-1">A tua resposta{t.replied_at ? ` · ${when(t.replied_at)}` : ""}</p>
                  <p className="text-sm whitespace-pre-line">{t.admin_reply}</p>
                </div>
              )}

              <div className="mt-3 flex flex-col sm:flex-row gap-2">
                <label className="flex-1">
                  <span className="sr-only">Resposta para {t.name}</span>
                  <textarea
                    value={drafts[t.id] || ""}
                    onChange={(e) => setDrafts((d) => ({ ...d, [t.id]: e.target.value }))}
                    rows={2}
                    maxLength={2000}
                    placeholder={t.admin_reply ? "Enviar outra resposta…" : `Responder a ${t.name}…`}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm placeholder:text-white/35 focus:outline-none focus:border-[#FFCD00]/60 resize-none"
                  />
                </label>
                <div className="flex sm:flex-col gap-2">
                  <button onClick={() => reply(t)} disabled={busy === t.id || (drafts[t.id] || "").trim().length < 2}
                    className="flex-1 h-10 px-4 bg-[#FFCD00] text-black rounded-xl text-sm font-bold flex items-center justify-center gap-1.5 disabled:opacity-40">
                    <Send className="w-4 h-4" /> Responder
                  </button>
                  {t.status === "open" ? (
                    <button onClick={() => setStatus(t, "closed")} disabled={busy === t.id}
                      className="flex-1 h-10 px-4 bg-white/5 hover:bg-white/10 rounded-xl text-sm font-semibold disabled:opacity-40">
                      Fechar
                    </button>
                  ) : (
                    <button onClick={() => setStatus(t, "open")} disabled={busy === t.id}
                      className="flex-1 h-10 px-4 bg-white/5 hover:bg-white/10 rounded-xl text-sm font-semibold flex items-center justify-center gap-1.5 disabled:opacity-40">
                      <RotateCcw className="w-4 h-4" /> Reabrir
                    </button>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
