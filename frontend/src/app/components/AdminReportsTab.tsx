import { useCallback, useEffect, useState } from "react";
import { initialOf } from "../utils/initials";
import { Flag, CheckCircle, Eye } from "lucide-react";
import { adminRequest, resolvePhoto } from "../adminApi";

interface AdminReport {
  id: number;
  reason: string;
  details: string;
  status: "open" | "resolved";
  created_at: string;
  resolved_at: string | null;
  reporter_id: string;
  reporter_name: string;
  reported_id: string;
  reported_name: string;
  reported_email: string;
  reported_photo: string;
  total_reports: number;
}

const REASON_LABELS: Record<string, string> = {
  fake: "Perfil falso",
  spam: "Spam ou publicidade",
  inappropriate: "Conteúdo inapropriado",
  harassment: "Assédio",
  underage: "Menor de idade",
  scam: "Burla",
  other: "Outro",
};

type Filter = "open" | "resolved" | "all";

/** Queue of user reports. Opening the profile reuses the panel's user detail (verify / delete). */
export function AdminReportsTab({ onOpenUser, onChanged }: { onOpenUser: (userId: string) => void; onChanged?: () => void }) {
  const [filter, setFilter] = useState<Filter>("open");
  const [reports, setReports] = useState<AdminReport[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<number | null>(null);

  const load = useCallback(() => {
    setError("");
    adminRequest<AdminReport[]>(`/reports?status=${filter}`)
      .then(setReports)
      .catch(() => { setReports([]); setError("Não foi possível carregar as denúncias."); });
  }, [filter]);

  useEffect(() => { setReports(null); load(); }, [load]);

  const resolve = async (r: AdminReport) => {
    setBusy(r.id);
    try {
      await adminRequest(`/reports/${r.id}/resolve`, { method: "POST" });
      load();
      onChanged?.();
    } catch {
      setError("Não foi possível marcar como resolvida.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between gap-3 mb-4 flex-wrap">
        <div>
          <h2 className="text-lg font-bold flex items-center gap-2"><Flag className="w-5 h-5 text-red-400" /> Denúncias</h2>
          <p className="text-white/50 text-sm">Abre o perfil para verificar, retirar a verificação ou apagar a conta.</p>
        </div>
        <div className="flex bg-white/5 rounded-lg p-1 text-sm" role="tablist">
          {(["open", "resolved", "all"] as Filter[]).map((f) => (
            <button key={f} role="tab" aria-selected={filter === f} onClick={() => setFilter(f)}
              className={`px-3 h-8 rounded-md font-semibold transition-colors ${filter === f ? "bg-white text-black" : "text-white/60 hover:text-white"}`}>
              {f === "open" ? "Por rever" : f === "resolved" ? "Resolvidas" : "Todas"}
            </button>
          ))}
        </div>
      </div>

      {error && <p role="alert" className="mb-3 text-sm text-red-400">{error}</p>}

      {reports === null ? (
        <p className="text-white/50 text-sm">A carregar…</p>
      ) : reports.length === 0 ? (
        <div className="text-center py-16 text-white/50">
          <CheckCircle className="w-10 h-10 mx-auto mb-3 text-green-400/70" />
          <p className="font-semibold text-white/80">{filter === "open" ? "Nenhuma denúncia por rever" : "Sem denúncias"}</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {reports.map((r) => (
            <li key={r.id} className="bg-gray-900 border border-white/10 rounded-2xl p-4">
              <div className="flex items-start gap-3">
                <div className="w-12 h-12 rounded-xl overflow-hidden bg-white/10 flex-shrink-0 flex items-center justify-center font-bold">
                  {r.reported_photo ? <img src={resolvePhoto(r.reported_photo)} alt="" className="w-full h-full object-cover" /> : initialOf(r.reported_name)}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold truncate">{r.reported_name}</p>
                    <span className="flex-shrink-0 text-xs font-semibold px-2 py-0.5 rounded-full bg-red-500/15 text-red-300">
                      {REASON_LABELS[r.reason] || r.reason}
                    </span>
                  </div>
                  <p className="text-xs text-white/50 truncate">{r.reported_email}</p>
                  <p className="text-xs text-white/50">
                    Denunciado por {r.reporter_name} · {new Date(r.created_at).toLocaleString("pt-PT", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}
                    {r.total_reports > 1 && <span className="text-red-300 font-semibold"> · {r.total_reports} denúncias no total</span>}
                  </p>
                </div>
              </div>
              {r.details && <p className="mt-3 text-sm text-white/85 whitespace-pre-line">{r.details}</p>}
              <div className="mt-3 flex gap-2">
                <button onClick={() => onOpenUser(r.reported_id)}
                  className="flex-1 h-10 px-4 bg-white/5 hover:bg-white/10 rounded-xl text-sm font-semibold flex items-center justify-center gap-1.5">
                  <Eye className="w-4 h-4" /> Ver perfil
                </button>
                {r.status === "open" && (
                  <button onClick={() => resolve(r)} disabled={busy === r.id}
                    className="flex-1 h-10 px-4 bg-[#FFCD00] text-black rounded-xl text-sm font-bold disabled:opacity-40">
                    Marcar como resolvida
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
