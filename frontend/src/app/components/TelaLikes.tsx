import { useState, useEffect, useCallback } from "react";
import { initialOf, nameIndex } from "../utils/initials";
import { Heart, X, Search, BadgeCheck, ChevronLeft } from "lucide-react";
import { ScreenHeader, HeaderIconButton } from "./ScreenHeader";
import { useNavigate } from "react-router";
import { AfricanPattern } from "./AfricanPatterns";
import { BottomNav } from "./BottomNav";
import { motion, AnimatePresence } from "motion/react";
import { profilesApi, matchesApi, resolveMediaUrl, User as UserType } from "../api";
import { useApp } from "../context";
import { ProfileModal } from "./ProfileModal";
import { Button } from "./ui/button";

export function TelaLikes() {
  const navigate = useNavigate();
  const { isLoggedIn } = useApp();
  const [likes, setLikes] = useState<UserType[]>([]);
  const [loading, setLoading] = useState(true);
  const [pendingIds, setPendingIds] = useState<Set<string>>(new Set());
  const [toast, setToast] = useState<string | null>(null);
  const [viewProfile, setViewProfile] = useState<UserType | null>(null);

  const refreshLikes = useCallback(() => {
    profilesApi.getLikes().then((l) => { setLikes(l); setLoading(false); }).catch(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!isLoggedIn) { navigate("/"); return; }
    refreshLikes();
    // Refresh when tab becomes visible (user returns from swipe)
    const onVisible = () => { if (document.visibilityState === "visible") refreshLikes(); };
    document.addEventListener("visibilitychange", onVisible);
    // Refresh when a new match happens (someone liked back)
    const onMatch = () => refreshLikes();
    window.addEventListener("angotinder:new_match", onMatch);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("angotinder:new_match", onMatch);
    };
  }, [isLoggedIn, refreshLikes]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  const handlePass = async (userId: string) => {
    if (pendingIds.has(userId)) return;
    setPendingIds((s) => new Set(s).add(userId));
    try {
      await matchesApi.swipe(userId, "left");
      setLikes((prev) => prev.filter((u) => u.id !== userId));
    } catch { /* ignore */ } finally {
      setPendingIds((s) => { const n = new Set(s); n.delete(userId); return n; });
    }
  };

  const handleLikeBack = async (likedUser: UserType) => {
    if (pendingIds.has(likedUser.id)) return;
    setPendingIds((s) => new Set(s).add(likedUser.id));
    try {
      const res = await matchesApi.swipe(likedUser.id, "right");
      // Remove from list immediately (already liked back or matched)
      setLikes((prev) => prev.filter((u) => u.id !== likedUser.id));
      if (res.is_match && res.match_id) {
        navigate("/chat", {
          state: {
            matchId: res.match_id,
            matchedProfile: {
              id: likedUser.id,
              name: likedUser.name,
              photos: likedUser.photos,
              age: likedUser.age,
              location: likedUser.location,
            },
          },
        });
      } else {
        showToast(`Like enviado a ${likedUser.name}! 💛`);
      }
    } catch {
      showToast("Erro ao enviar like. Tente novamente.");
    } finally {
      setPendingIds((s) => { const n = new Set(s); n.delete(likedUser.id); return n; });
    }
  };

  return (
    <div className="min-h-[100dvh] h-[100dvh] overflow-y-auto bg-background flex flex-col relative">

      <ScreenHeader
        title="Gostaram de ti"
        subtitle={loading ? "A carregar…" : likes.length === 0 ? "Ainda ninguém" : `${likes.length} ${likes.length === 1 ? "pessoa" : "pessoas"} à espera da tua resposta`}
        leading={<HeaderIconButton label="Voltar" onClick={() => navigate(-1)}><ChevronLeft className="w-6 h-6" /></HeaderIconButton>}
      />

      <div className="flex-1 px-4 pt-4 max-w-2xl mx-auto w-full relative pb-28">
        {loading ? (
          <div className="text-center py-16">
            <Heart className="w-16 h-16 text-primary fill-primary animate-pulse mx-auto mb-4" />
            <p className="text-muted-foreground font-medium">A carregar likes...</p>
          </div>
        ) : likes.length === 0 ? (
          <div className="text-center py-16 flex flex-col items-center">
            <motion.div
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: "spring", stiffness: 260, damping: 20 }}
              className="w-20 h-20 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-5"
            >
              <Heart className="w-9 h-9 text-primary" />
            </motion.div>
            <h3 className="font-display text-2xl font-bold tracking-[-0.02em] mb-2">Ainda sem likes</h3>
            <p className="text-muted-foreground font-medium mb-8 max-w-xs">
              Quando alguém gostar de ti, aparece aqui. Continua a descobrir pessoas.
            </p>
            <Button
              onClick={() => navigate("/discover")}
              className="h-12 rounded-full px-7 font-semibold flex items-center gap-2"
            >
              <Search className="w-5 h-5" />
              Descobrir pessoas
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4">
            <AnimatePresence>
              {likes.map((like, i) => (
                <motion.div
                  key={like.id}
                  layout
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.85, transition: { duration: 0.2 } }}
                  transition={{ delay: i * 0.05 }}
                  className="relative aspect-[3/4] rounded-2xl overflow-hidden group cursor-pointer"
                  onClick={() => setViewProfile(like)}
                >
                  {like.photos[0] ? (
                    <img src={resolveMediaUrl(like.photos[0])} alt={like.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-5xl font-bold text-white"
                      style={{ backgroundColor: ["#CE1126","#8B0000","#D4A017","#006400"][nameIndex(like.name, 4)] }}>
                      {initialOf(like.name)}
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-transparent" />
                  {like.is_verified === 1 && (
                    <BadgeCheck className="absolute top-3 right-3 w-6 h-6 text-white fill-[#1C8CF0]" aria-label="Perfil verificado" />
                  )}
                  <div className="absolute bottom-0 left-0 right-0 px-3 pb-[60px] pointer-events-none">
                    <p className="text-white font-bold text-[17px] leading-tight truncate">{[like.name, like.age].filter(Boolean).join(", ")}</p>
                    <p className="text-white/80 text-[13px] font-medium truncate">{like.location}</p>
                  </div>
                  {/* Pass button */}
                  <button
                    onClick={(e) => { e.stopPropagation(); handlePass(like.id); }}
                    disabled={pendingIds.has(like.id)}
                    aria-label={`Passar ${like.name}`}
                    className="absolute bottom-3 left-3 w-10 h-10 flex items-center justify-center bg-white rounded-full shadow-md active:scale-95 transition-transform disabled:opacity-60 disabled:cursor-wait"
                  >
                    <X className="w-5 h-5 text-[#E0243B]" strokeWidth={3} />
                  </button>
                  {/* Like back button */}
                  <button
                    onClick={(e) => { e.stopPropagation(); handleLikeBack(like); }}
                    disabled={pendingIds.has(like.id)}
                    aria-label={`Gostar de ${like.name}`}
                    className="absolute bottom-3 right-3 w-10 h-10 flex items-center justify-center bg-white rounded-full shadow-md active:scale-95 transition-transform disabled:opacity-60 disabled:cursor-wait"
                  >
                    <Heart className={`w-5 h-5 text-[#14A86B] fill-current ${pendingIds.has(like.id) ? "animate-pulse" : ""}`} />
                  </button>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )}
      </div>

      <ProfileModal
        profile={viewProfile}
        onClose={() => setViewProfile(null)}
        onLike={viewProfile ? () => { handleLikeBack(viewProfile); setViewProfile(null); } : undefined}
        onPass={viewProfile ? () => { handlePass(viewProfile.id); setViewProfile(null); } : undefined}
        likeLabel="Dar Like"
      />

      {/* Toast notification */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 40 }}
            className="fixed bottom-28 left-1/2 -translate-x-1/2 z-50 bg-black/90 text-white px-5 py-3 rounded-2xl shadow-2xl flex items-center gap-2 max-w-xs text-center"
          >
            <span className="font-bold text-sm">{toast}</span>
            <button onClick={() => setToast(null)} className="text-white/60 hover:text-white ml-1">
              <X className="w-4 h-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <BottomNav active="descobrir" />
    </div>
  );
}
