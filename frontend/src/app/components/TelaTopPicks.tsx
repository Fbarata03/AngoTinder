import { useState, useEffect } from "react";
import { initialOf, nameIndex } from "../utils/initials";
import { Heart, Star, BadgeCheck, ChevronLeft } from "lucide-react";
import { ScreenHeader, HeaderIconButton } from "./ScreenHeader";
import { useNavigate } from "react-router";
import { AfricanPattern } from "./AfricanPatterns";
import { BottomNav } from "./BottomNav";
import { motion } from "motion/react";
import { profilesApi, matchesApi, resolveMediaUrl, User as UserType } from "../api";
import { useApp } from "../context";
import { ProfileModal } from "./ProfileModal";
type TopPick = UserType & { reason: string };

export function TelaTopPicks() {
  const navigate = useNavigate();
  const { isLoggedIn } = useApp();
  const [picks, setPicks] = useState<TopPick[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewProfile, setViewProfile] = useState<TopPick | null>(null);

  useEffect(() => {
    if (!isLoggedIn) { navigate("/"); return; }
    profilesApi.getTopPicks()
      .then((p) => { setPicks(p); setLoading(false); })
      .catch(() => setLoading(false));
  }, [isLoggedIn]);

  const handleLike = async (userId: string) => {
    try {
      await matchesApi.swipe(userId, "right");
      setPicks((prev) => prev.filter((p) => p.id !== userId));
    } catch { /* ignore */ }
  };

  return (
    <div className="min-h-[100dvh] h-[100dvh] overflow-y-auto bg-background flex flex-col relative">

      <ScreenHeader
        title="Top Picks"
        subtitle="Escolhas de hoje, renovadas todos os dias"
        leading={<HeaderIconButton label="Voltar" onClick={() => navigate(-1)}><ChevronLeft className="w-6 h-6" /></HeaderIconButton>}
      />

      <div className="flex-1 px-4 pt-4 max-w-2xl mx-auto w-full relative pb-28">
        {loading ? (
          <div className="text-center py-16">
            <Star className="w-16 h-16 text-secondary fill-secondary animate-pulse mx-auto mb-4" />
            <p className="text-muted-foreground font-medium">A carregar…</p>
          </div>
        ) : picks.length === 0 ? (
          <div className="text-center py-16">
            <div className="w-20 h-20 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-4">
              <Star className="w-12 h-12 text-secondary" />
            </div>
            <h3 className="text-xl font-bold mb-2">Sem picks hoje</h3>
            <p className="text-muted-foreground font-medium">Volta amanhã: escolhemos pessoas novas todos os dias.</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4">
            {picks.map((pick, i) => (
              <motion.div key={pick.id} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: i * 0.08 }}
                className="relative aspect-[3/4] rounded-2xl overflow-hidden group cursor-pointer"
                onClick={() => setViewProfile(pick)}>
                {pick.photos[0] ? (
                  <img
                    src={resolveMediaUrl(pick.photos[0])}
                    alt={pick.name}
                    className="w-full h-full object-cover transition-transform group-hover:scale-105"
                  />
                ) : (
                  <div
                    className="w-full h-full flex items-center justify-center text-5xl font-bold text-white"
                    style={{ backgroundColor: ["#CE1126", "#8B0000", "#D4A017", "#006400"][nameIndex(pick.name, 4)] }}
                  >
                    {initialOf(pick.name)}
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-transparent" />
                {pick.is_verified === 1 && (
                  <BadgeCheck className="absolute top-3 right-3 w-6 h-6 text-white fill-[#1C8CF0]" aria-label="Perfil verificado" />
                )}
                <div className="absolute top-3 left-3 right-11">
                  <span className="inline-block max-w-full truncate bg-white/90 text-[#1c1712] backdrop-blur-sm px-2.5 py-1 rounded-full text-xs font-semibold">
                    {pick.reason}
                  </span>
                </div>
                <div className="absolute bottom-0 left-0 right-0 p-3">
                  <div className="flex items-end justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-white font-bold text-[17px] leading-tight truncate">{[pick.name, pick.age].filter(Boolean).join(", ")}</h3>
                      <p className="text-white/80 text-[13px] font-medium truncate">{pick.location}</p>
                    </div>
                    <button
                      onClick={(e) => { e.stopPropagation(); handleLike(pick.id); }}
                      aria-label={`Gostar de ${pick.name}`}
                      className="flex-shrink-0 w-10 h-10 flex items-center justify-center bg-white rounded-full shadow-md active:scale-95 transition-transform"
                    >
                      <Heart className="w-5 h-5 text-[#14A86B] fill-current" />
                    </button>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </div>

      <ProfileModal
        profile={viewProfile}
        onClose={() => setViewProfile(null)}
        onLike={viewProfile ? () => { handleLike(viewProfile.id); setViewProfile(null); } : undefined}
        likeLabel="Dar Like"
      />

      <BottomNav active="descobrir" />
    </div>
  );
}
