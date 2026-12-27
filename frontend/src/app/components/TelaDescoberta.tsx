import { useState, useEffect, useRef, useCallback } from "react";
import { nameIndex } from "../utils/initials";
import { Heart, X, MapPin, Briefcase, Star, RotateCcw, Sliders, UserPlus, UserCheck, BadgeCheck, ChevronUp } from "lucide-react";
import { ProfileModal } from "./ProfileModal";
import { Button } from "./ui/button";
import { useNavigate } from "react-router";
import { motion, useMotionValue, useTransform, animate, MotionValue } from "motion/react";
import { HeaderIconButton, Wordmark } from "./ScreenHeader";
import { BottomNav } from "./BottomNav";
import { MatchModal } from "./MatchModal";
import { FiltersModal, Filters } from "./FiltersModal";
import { profilesApi, matchesApi, notificationsApi, friendsApi, resolveMediaUrl, User as UserType } from "../api";
import { useApp } from "../context";

const SUPER_KEY = "angotinder_super_likes";
const SUPER_DATE_KEY = "angotinder_super_likes_date";

function getSuperLikesInitial(): number {
  try {
    const today = new Date().toDateString();
    if (localStorage.getItem(SUPER_DATE_KEY) !== today) {
      localStorage.setItem(SUPER_DATE_KEY, today);
      localStorage.setItem(SUPER_KEY, "1");
      return 1;
    }
    const n = parseInt(localStorage.getItem(SUPER_KEY) || "1", 10);
    return isNaN(n) ? 1 : Math.max(0, n);
  } catch { return 1; }
}

function saveSuperLikes(n: number) {
  try { localStorage.setItem(SUPER_KEY, String(n)); } catch { /* ignore */ }
}

function PhotoPlaceholder({ name, className = "" }: { name: string; className?: string }) {
  const gradients = [
    ["#CE1126", "#3D0000"],
    ["#8B0000", "#1a0000"],
    ["#D4A017", "#5c3a00"],
    ["#006400", "#003200"],
    ["#003E7E", "#001030"],
  ];
  const [from, to] = gradients[nameIndex(name, gradients.length)];
  const initials = name.split(" ").filter(Boolean).slice(0, 2).map((n) => n[0]).join("").toUpperCase() || "?";
  return (
    <div
      className={`relative flex flex-col items-center justify-end ${className}`}
      style={{ background: `linear-gradient(160deg, ${from}, ${to})` }}
    >
      <svg
        className="absolute inset-0 w-full h-full opacity-[0.18] fill-white pointer-events-none"
        viewBox="0 0 200 280"
        preserveAspectRatio="xMidYMid meet"
        aria-hidden="true"
      >
        <circle cx="100" cy="72" r="44" />
        <path d="M22 290 Q22 162 100 162 Q178 162 178 290 Z" />
      </svg>
      <div className="relative z-10 mb-[18%]">
        <div className="w-24 h-24 rounded-full bg-white/20 backdrop-blur-sm border-4 border-white/35 flex items-center justify-center shadow-2xl">
          <span className="text-white font-bold drop-shadow-lg" style={{ fontSize: "clamp(1.5rem, 5vw, 2.2rem)" }}>
            {initials}
          </span>
        </div>
      </div>
    </div>
  );
}

interface SwipeCardProps {
  profile: UserType;
  /** Called after the exit animation completes */
  onSwipe: (dir: "left" | "right") => void;
  /** Only the top card is interactive */
  isTop: boolean;
  /** Parent uses this to animate the card away imperatively (button swipes) */
  onXReady?: (x: MotionValue<number>) => void;
  /** Called when the "Add Friend" button is pressed */
  onAddFriend?: () => void;
  /** Whether a friend request was already sent */
  friendSent?: boolean;
  /** Opens the full profile sheet */
  onOpenProfile?: () => void;
}

function SwipeCard({ profile, onSwipe, isTop, onXReady, onAddFriend, friendSent, onOpenProfile }: SwipeCardProps) {
  const [currentPhoto, setCurrentPhoto] = useState(0);
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-220, 220], [-28, 28]);
  const opacity = useTransform(x, [-220, -120, 0, 120, 220], [0, 1, 1, 1, 0]);
  const likeOpacity = useTransform(x, [0, 80], [0, 1]);
  const nopeOpacity = useTransform(x, [-80, 0], [1, 0]);

  const hasPhotos = profile.photos.length > 0;
  const safeIndex = hasPhotos ? Math.max(0, Math.min(currentPhoto, profile.photos.length - 1)) : 0;

  // Expose x to parent so buttons can animate this card away
  useEffect(() => {
    if (isTop && onXReady) onXReady(x);
  }, [isTop, onXReady, x]);

  const handleDragEnd = (_: unknown, info: { offset: { x: number }; velocity: { x: number } }) => {
    if (!isTop) return;
    const offset = info.offset.x;
    const velocity = info.velocity.x;
    // Swipe if dragged far enough OR flicked fast enough
    if (offset > 100 || (offset > 40 && velocity > 400)) {
      // Wait for exit animation to finish before removing card from DOM
      animate(x, 700, { duration: 0.22 }).then(() => onSwipe("right"));
    } else if (offset < -100 || (offset < -40 && velocity < -400)) {
      animate(x, -700, { duration: 0.22 }).then(() => onSwipe("left"));
    } else {
      // Not far enough — snap back with spring
      animate(x, 0, { type: "spring", stiffness: 400, damping: 30 });
    }
  };

  return (
    <motion.div
      drag={isTop ? "x" : false}
      onDragEnd={handleDragEnd}
      style={{ x, rotate, opacity, scale: isTop ? 1 : 0.94, y: isTop ? 0 : 16 }}
      whileDrag={{ scale: 1.02 }}
      className={`absolute inset-0 ${isTop ? "cursor-grab active:cursor-grabbing z-10" : "pointer-events-none z-0"}`}
    >
      <div className="relative w-full h-full rounded-2xl overflow-hidden bg-muted shadow-[0_10px_30px_-12px_rgba(28,23,18,0.45)]">
        {/* Full-size photo background */}
        {hasPhotos ? (
          <img
            src={resolveMediaUrl(profile.photos[safeIndex])}
            alt={profile.name}
            className="absolute inset-0 w-full h-full object-cover select-none"
            draggable={false}
          />
        ) : (
          <PhotoPlaceholder name={profile.name} className="absolute inset-0 w-full h-full" />
        )}

        {/* Photo tap navigation zones — only on top card */}
        {isTop && hasPhotos && profile.photos.length > 1 && (
          <div className="absolute inset-0 flex z-10">
            <button className="flex-1" onClick={() => setCurrentPhoto(Math.max(0, safeIndex - 1))} />
            <button className="flex-1" onClick={() => setCurrentPhoto(Math.min(profile.photos.length - 1, safeIndex + 1))} />
          </div>
        )}

        {/* Photo progress indicators — only on top card */}
        {isTop && hasPhotos && profile.photos.length > 1 && (
          <div className="absolute top-3 left-0 right-0 flex gap-1 px-3 z-20 pointer-events-none">
            {profile.photos.map((_, i) => (
              <div
                key={i}
                className={`flex-1 h-1 rounded-full transition-all ${i === safeIndex ? "bg-white" : "bg-white/40"}`}
              />
            ))}
          </div>
        )}

        {/* Online badge */}
        {isTop && profile.is_online && (
          <div className="absolute top-5 left-4 z-20 pointer-events-none">
            <div className="bg-black/45 backdrop-blur-md pl-2 pr-2.5 py-1 rounded-full flex items-center gap-1.5">
              <span className="w-2 h-2 bg-[#2BD67B] rounded-full" />
              <span className="text-xs font-semibold text-white">Online agora</span>
            </div>
          </div>
        )}

        {/* Bottom gradient — only on top card */}
        {isTop && (
          <div className="absolute bottom-0 left-0 right-0 h-1/2 bg-gradient-to-t from-black/85 via-black/40 to-transparent pointer-events-none z-10" />
        )}

        {/* Interests tags — only on top card */}
        {isTop && profile.interests && profile.interests.length > 0 && (
          <div className="absolute bottom-32 left-0 right-0 px-4 flex flex-wrap gap-1.5 pointer-events-none z-20">
            {profile.interests.slice(0, 3).map((interest) => (
              <span
                key={interest}
                className="bg-white/18 backdrop-blur-md text-white text-xs font-semibold px-2.5 py-1 rounded-full"
              >
                {interest}
              </span>
            ))}
          </div>
        )}

        {/* Info overlay — only on top card */}
        {isTop && (
        <div className="absolute bottom-0 left-0 right-0 px-5 pb-5 z-20">
          <div className="flex items-end justify-between gap-2">
            <div className="pointer-events-none flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1.5">
                <h2 className="font-display text-[30px] font-bold tracking-[-0.02em] text-white leading-tight truncate">
                  {profile.name} <span className="font-normal">{profile.age}</span>
                </h2>
                {profile.is_verified === 1 && (
                  <BadgeCheck className="w-6 h-6 flex-shrink-0 text-white fill-[#1C8CF0]" aria-label="Perfil verificado" />
                )}
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-white/90">
                  <MapPin className="w-4 h-4 flex-shrink-0" />
                  <span className="font-medium text-[15px]">{profile.location}</span>
                </div>
                {profile.work && (
                  <div className="flex items-center gap-2 text-white/80">
                    <Briefcase className="w-4 h-4 flex-shrink-0" />
                    <span className="font-medium text-[15px] truncate">{profile.work}</span>
                  </div>
                )}
              </div>
              {profile.bio && (
                <p className="text-white/85 text-[15px] font-normal mt-2 line-clamp-2 leading-snug">{profile.bio}</p>
              )}
            </div>
            <div className="flex flex-col gap-2 flex-shrink-0">
            {onOpenProfile && (
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); onOpenProfile(); }}
                onPointerDown={(e) => e.stopPropagation()}
                aria-label={`Ver perfil completo de ${profile.name}`}
                title="Ver perfil completo"
                className="w-11 h-11 rounded-full bg-white text-[#1c1712] flex items-center justify-center shadow-lg active:scale-95 transition-transform"
              >
                <ChevronUp className="w-6 h-6" strokeWidth={2.5} />
              </button>
            )}
            {onAddFriend && (
              <button
                onClick={(e) => { e.stopPropagation(); onAddFriend(); }}
                title={friendSent ? "Pedido de amizade enviado" : "Adicionar como amigo"}
                aria-label={friendSent ? "Pedido de amizade enviado" : "Adicionar como amigo"}
                className={`flex-shrink-0 w-11 h-11 rounded-full backdrop-blur-sm border flex items-center justify-center transition-all shadow-lg ${
                  friendSent
                    ? "bg-[#14A86B] border-transparent"
                    : "bg-white/15 border-white/30 hover:bg-white/25 active:scale-95"
                }`}
              >
                {friendSent
                  ? <UserCheck className="w-5 h-5 text-white" />
                  : <UserPlus className="w-5 h-5 text-white" />
                }
              </button>
            )}
            </div>
          </div>
        </div>
        )}

        {/* Carimbos ao arrastar */}
        <motion.div style={{ opacity: likeOpacity }}
          className="absolute top-12 left-6 z-30 -rotate-[14deg] border-[5px] border-[#2BD67B] rounded-xl px-3 py-0.5 pointer-events-none">
          <span className="font-display text-[40px] font-extrabold tracking-[0.02em] text-[#2BD67B] leading-none">GOSTO</span>
        </motion.div>
        <motion.div style={{ opacity: nopeOpacity }}
          className="absolute top-12 right-6 z-30 rotate-[14deg] border-[5px] border-[#FF4458] rounded-xl px-3 py-0.5 pointer-events-none">
          <span className="font-display text-[40px] font-extrabold tracking-[0.02em] text-[#FF4458] leading-none">NÃO</span>
        </motion.div>
      </div>
    </motion.div>
  );
}

/** Round action button under the card: white disc, coloured glyph, soft drop shadow. */
function ActionButton({
  label, onClick, disabled, size, tone, children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  size: "sm" | "lg";
  tone: string;
  children: React.ReactNode;
}) {
  const dim = size === "lg" ? "w-[64px] h-[64px]" : "w-[48px] h-[48px]";
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.88 }}
      transition={{ type: "spring", stiffness: 500, damping: 25 }}
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      style={{ color: tone }}
      className={`${dim} rounded-full bg-card flex items-center justify-center border border-border shadow-[0_4px_14px_-4px_rgba(28,23,18,0.25)] hover:shadow-[0_6px_18px_-4px_rgba(28,23,18,0.32)] transition-shadow disabled:opacity-35 disabled:cursor-not-allowed`}
    >
      {children}
    </motion.button>
  );
}

export function TelaDescoberta() {
  const navigate = useNavigate();
  const { currentUser, isLoggedIn } = useApp();
  const [profiles, setProfiles] = useState<UserType[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [history, setHistory] = useState<UserType[]>([]);
  const [showMatch, setShowMatch] = useState(false);
  const [matchedProfile, setMatchedProfile] = useState<UserType | null>(null);
  const [matchId, setMatchId] = useState<string | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState<Filters>({ ageRange: [18, 99], distance: 150, showVerifiedOnly: false, gender: "all", useGps: false });
  const [gpsCoords, setGpsCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [superLikesLeft, setSuperLikesLeft] = useState(() => getSuperLikesInitial());
  const [loading, setLoading] = useState(true);
  const [resetting, setResetting] = useState(false);
  const [, setOnlineCount] = useState(0);
  const [sentFriendIds, setSentFriendIds] = useState<Set<string>>(new Set());
  const [viewProfile, setViewProfile] = useState<UserType | null>(null);

  // Swipe locking to prevent double-swipes
  const swipingRef = useRef(false);
  // x MotionValue of the top card — used to animate it away from buttons
  const topCardXRef = useRef<MotionValue<number> | null>(null);
  // Debounce timer for user_online discover fetch
  const onlineDiscoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Auto-refresh timer and last-load timestamp
  const autoRefreshTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const lastLoadRef = useRef<number>(0);
  // Ref for currentIndex to use inside closures without stale values
  const currentIndexRef = useRef(currentIndex);

  // Keep currentIndexRef in sync so closures always see the latest index
  useEffect(() => { currentIndexRef.current = currentIndex; }, [currentIndex]);

  useEffect(() => {
    notificationsApi.getOnlineCount().then((r) => setOnlineCount(r.count)).catch(() => {});
    const onOnline = () => setOnlineCount((n) => n + 1);
    const onOffline = () => setOnlineCount((n) => Math.max(0, n - 1));
    window.addEventListener("angotinder:user_online", onOnline);
    window.addEventListener("angotinder:user_offline", onOffline);
    return () => {
      window.removeEventListener("angotinder:user_online", onOnline);
      window.removeEventListener("angotinder:user_offline", onOffline);
    };
  }, []);

  const resolveGender = (f: Filters) => ((f as any)?.passportProvince ? "all" : f.gender);

  const loadProfiles = (f: Filters, coords?: { lat: number; lon: number } | null) => {
    setLoading(true);
    topCardXRef.current = null;
    const activeCoords = coords !== undefined ? coords : gpsCoords;
    profilesApi.discover({
      min_age: f.ageRange[0],
      max_age: f.ageRange[1],
      gender: resolveGender(f),
      verified_only: f.showVerifiedOnly,
      ...(f.useGps && activeCoords ? { lat: activeCoords.lat, lon: activeCoords.lon, max_distance_km: f.distance } : {}),
    })
      .then((p) => { lastLoadRef.current = Date.now(); setProfiles(p); setCurrentIndex(0); setHistory([]); setLoading(false); })
      .catch(() => setLoading(false));
  };

  // Silent top-up: busca novos perfis e insere IMEDIATAMENTE APÓS a posição actual
  const silentTopUp = useCallback((f: Filters, coords: { lat: number; lon: number } | null) => {
    profilesApi.discover({
      min_age: f.ageRange[0],
      max_age: f.ageRange[1],
      gender: resolveGender(f),
      verified_only: f.showVerifiedOnly,
      ...(f.useGps && coords ? { lat: coords.lat, lon: coords.lon, max_distance_km: f.distance } : {}),
    }).then((fresh) => {
      lastLoadRef.current = Date.now();
      setProfiles((prev) => {
        const existingIds = new Set(prev.map((p) => p.id));
        const newOnes = fresh.filter((p) => !existingIds.has(p.id));
        if (newOnes.length === 0) return prev;
        const insertAt = currentIndexRef.current + 1;
        return [...prev.slice(0, insertAt), ...newOnes, ...prev.slice(insertAt)];
      });
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (!isLoggedIn) { navigate("/"); return; }
    loadProfiles(filters);
  }, [isLoggedIn]);

  // Auto-refresh a cada 3 minutos: silently adiciona novos perfis online ao deck
  useEffect(() => {
    if (autoRefreshTimerRef.current) clearInterval(autoRefreshTimerRef.current);
    autoRefreshTimerRef.current = setInterval(() => {
      if (document.visibilityState === "visible") {
        silentTopUp(filters, gpsCoords);
      }
    }, 3 * 60 * 1000);
    return () => {
      if (autoRefreshTimerRef.current) clearInterval(autoRefreshTimerRef.current);
    };
  }, [filters, gpsCoords, silentTopUp]);

  // Refresh quando o utilizador volta ao tab após >3 min ausente
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible" && Date.now() - lastLoadRef.current > 3 * 60 * 1000) {
        silentTopUp(filters, gpsCoords);
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [filters, gpsCoords, silentTopUp]);

  // Real-time: when a new user registers, silently fetch updated profiles and append new ones
  useEffect(() => {
    const handler = (ev: Event) => {
      const userId = (ev as CustomEvent<{ userId?: string }>).detail?.userId;
      profilesApi.discover({
        min_age: filters.ageRange[0],
        max_age: filters.ageRange[1],
        gender: resolveGender(filters),
        verified_only: filters.showVerifiedOnly,
        ...(filters.useGps && gpsCoords ? { lat: gpsCoords.lat, lon: gpsCoords.lon, max_distance_km: filters.distance } : {}),
        ...(userId ? { prioritize_user_id: userId } : {}),
      }).then((fresh) => {
        setProfiles((prev) => {
          const existingIds = new Set(prev.map((p) => p.id));
          const newOnes = fresh.filter((p) => !existingIds.has(p.id));
          if (newOnes.length === 0) return prev;
          return [...prev, ...newOnes];
        });
      }).catch((err) => {
        console.error("[discover:new_user]", err);
      });
    };
    window.addEventListener("angotinder:new_user", handler);
    return () => window.removeEventListener("angotinder:new_user", handler);
  }, [filters, gpsCoords]);

  useEffect(() => {
    const handler = (ev: Event) => {
      const userId = (ev as CustomEvent<{ userId?: string }>).detail?.userId;
      if (!userId) return;
      // Debounce: aguarda 2s após o último evento antes de fazer fetch
      if (onlineDiscoverTimerRef.current) clearTimeout(onlineDiscoverTimerRef.current);
      onlineDiscoverTimerRef.current = setTimeout(() => {
        onlineDiscoverTimerRef.current = null;
        profilesApi.discover({
          min_age: filters.ageRange[0],
          max_age: filters.ageRange[1],
          gender: resolveGender(filters),
          verified_only: filters.showVerifiedOnly,
          ...(filters.useGps && gpsCoords ? { lat: gpsCoords.lat, lon: gpsCoords.lon, max_distance_km: filters.distance } : {}),
          prioritize_user_id: userId,
        }).then((fresh) => {
          setProfiles((prev) => {
            const existingIds = new Set(prev.map((p) => p.id));
            const newOnes = fresh.filter((p) => !existingIds.has(p.id));
            if (newOnes.length === 0) return prev;
            // Inserir imediatamente após a posição actual
            const insertAt = currentIndexRef.current + 1;
            return [...prev.slice(0, insertAt), ...newOnes, ...prev.slice(insertAt)];
          });
        }).catch((err) => {
          console.error("[discover:user_online]", err);
        });
      }, 2000);
    };
    window.addEventListener("angotinder:user_online", handler);
    return () => {
      window.removeEventListener("angotinder:user_online", handler);
      if (onlineDiscoverTimerRef.current) clearTimeout(onlineDiscoverTimerRef.current);
    };
  }, [filters, gpsCoords]);

  /** Core swipe logic — called AFTER the card has already animated off-screen */
  const processSwipe = useCallback(async (profile: UserType, dir: "left" | "right" | "super") => {
    setHistory((h) => [...h, profile]);
    setCurrentIndex((i) => i + 1);
    try {
      const res = await matchesApi.swipe(profile.id, dir);
      if (res.is_match && res.match_id) {
        setMatchedProfile(profile);
        setMatchId(res.match_id);
        setShowMatch(true);
        window.dispatchEvent(new Event("angotinder:new_match"));
      }
    } catch { /* offline — swipe still recorded locally */ }
  }, []);

  /** Called by the card after its drag animation completes (card is already off-screen) */
  const onCardSwiped = useCallback((dir: "left" | "right") => {
    if (swipingRef.current) return;
    const profile = profiles[currentIndex];
    if (!profile) return;
    swipingRef.current = true;
    processSwipe(profile, dir).finally(() => { swipingRef.current = false; });
  }, [profiles, currentIndex, processSwipe]);

  /** Called by action buttons — animates card away first, then processes swipe */
  const handleButtonSwipe = useCallback(async (dir: "left" | "right" | "super") => {
    if (swipingRef.current) return;
    const profile = profiles[currentIndex];
    if (!profile) return;
    swipingRef.current = true;

    const xVal = topCardXRef.current;
    if (xVal) {
      const target = (dir === "right" || dir === "super") ? 700 : -700;
      await animate(xVal, target, { duration: 0.25 });
    }

    await processSwipe(profile, dir === "super" ? "super" : dir);
    swipingRef.current = false;
  }, [profiles, currentIndex, processSwipe]);

  const handleRewind = () => {
    if (swipingRef.current || history.length === 0 || currentIndex === 0) return;
    topCardXRef.current = null;
    setHistory((h) => h.slice(0, -1));
    setCurrentIndex((i) => i - 1);
  };

  const registerTopCardX = useCallback((x: MotionValue<number>) => {
    topCardXRef.current = x;
  }, []);

  const handleAddFriend = useCallback(async (profileId: string) => {
    if (sentFriendIds.has(profileId)) return;
    setSentFriendIds((prev) => new Set(prev).add(profileId));
    try {
      await friendsApi.sendRequest(profileId);
    } catch {
      setSentFriendIds((prev) => { const next = new Set(prev); next.delete(profileId); return next; });
    }
  }, [sentFriendIds]);

  const applyFilters = (f: Filters, coords?: { lat: number; lon: number } | null) => {
    setFilters(f);
    if (coords) setGpsCoords(coords);
    loadProfiles(f, coords);
  };

  if (!isLoggedIn) return null;

  const header = (
    <header className="safe-top flex-shrink-0 relative z-10">
      <div className="max-w-md mx-auto w-full px-3 h-14 flex items-center justify-between">
        <HeaderIconButton label="Top Picks de hoje" onClick={() => navigate("/top-picks")}>
          <Star className="w-[22px] h-[22px]" />
        </HeaderIconButton>
        <Wordmark />
        <HeaderIconButton label="Filtros" onClick={() => setShowFilters(true)}>
          <Sliders className="w-[22px] h-[22px]" />
        </HeaderIconButton>
      </div>
    </header>
  );

  if (loading) {
    return (
      <div className="h-[100dvh] bg-background flex flex-col pb-[76px]">
        {header}
        <div className="flex-1 min-h-0 px-3 max-w-md mx-auto w-full flex flex-col">
          <div className="relative flex-1 rounded-2xl bg-muted overflow-hidden" aria-busy="true" aria-label="A carregar perfis">
            <div className="absolute inset-0 animate-pulse bg-gradient-to-b from-transparent to-black/5" />
            <div className="absolute bottom-6 left-5 space-y-2">
              <div className="h-7 w-40 rounded-md bg-black/10" />
              <div className="h-4 w-24 rounded-md bg-black/10" />
            </div>
          </div>
          <div className="h-[88px]" />
        </div>
        <BottomNav active="descobrir" />
      </div>
    );
  }

  if (currentIndex >= profiles.length && !loading) {
    return (
      <div className="h-[100dvh] bg-background flex flex-col pb-[76px]">
        {header}
        <div className="flex-1 flex items-center justify-center px-8">
          <div className="text-center max-w-xs">
            <div className="mx-auto mb-6 w-20 h-20 rounded-full bg-primary/10 flex items-center justify-center">
              <MapPin className="w-9 h-9 text-primary" />
            </div>
            <h2 className="font-display text-2xl font-bold tracking-[-0.02em] text-foreground">Já viste toda a gente por perto</h2>
            <p className="text-muted-foreground font-normal mt-2 mb-7">
              Alarga a distância ou a idade nos filtros, ou volta mais tarde: entram pessoas novas todos os dias.
            </p>
            <div className="flex flex-col gap-2.5">
              <Button onClick={() => setShowFilters(true)} className="h-12 rounded-full text-[15px] font-semibold">
                Ajustar filtros
              </Button>
              <Button
                variant="ghost"
                disabled={resetting}
                onClick={async () => {
                  setResetting(true);
                  try {
                    await profilesApi.resetSwipes();
                    loadProfiles(filters);
                  } catch { /* ignore */ } finally {
                    setResetting(false);
                  }
                }}
                className="h-12 rounded-full text-[15px] font-semibold text-foreground hover:bg-muted hover:text-foreground"
              >
                <RotateCcw className="w-4 h-4" />
                {resetting ? "A recomeçar…" : "Rever perfis que passei"}
              </Button>
            </div>
          </div>
        </div>
        <BottomNav active="descobrir" />
        <FiltersModal isOpen={showFilters} onClose={() => setShowFilters(false)} onApply={applyFilters} initial={filters} />
      </div>
    );
  }

  // Render the next 2 cards; reversed so the current card is on top (higher z)
  const visibleProfiles = [...profiles.slice(currentIndex, currentIndex + 2)].reverse();

  return (
    <div className="h-[100dvh] bg-background flex flex-col relative overflow-hidden pb-[76px]">
      {header}

      <div className="flex-1 min-h-0 px-3 max-w-md mx-auto w-full relative z-10 flex flex-col">
        <div className="card-stack relative flex-1 min-h-0">
          {visibleProfiles.map((profile, revIdx) => {
            const isTop = revIdx === visibleProfiles.length - 1;
            return (
              <SwipeCard
                key={profile.id}
                profile={profile}
                onSwipe={onCardSwiped}
                isTop={isTop}
                onXReady={isTop ? registerTopCardX : undefined}
                onAddFriend={isTop ? () => handleAddFriend(profile.id) : undefined}
                friendSent={isTop ? sentFriendIds.has(profile.id) : undefined}
                onOpenProfile={isTop ? () => setViewProfile(profile) : undefined}
              />
            );
          })}
        </div>

        <div className="shrink-0 h-[88px] flex items-center justify-center gap-4 z-20">
          <ActionButton
            label="Voltar ao perfil anterior"
            onClick={handleRewind}
            disabled={history.length === 0}
            size="sm"
            tone="#C7961A"
          >
            <RotateCcw className="w-5 h-5" strokeWidth={2.5} />
          </ActionButton>

          <ActionButton label="Passar" onClick={() => handleButtonSwipe("left")} size="lg" tone="#E0243B">
            <X className="w-8 h-8" strokeWidth={3} />
          </ActionButton>

          <ActionButton
            label={superLikesLeft > 0 ? `Super Like (${superLikesLeft} hoje)` : "Já usaste o Super Like de hoje"}
            onClick={() => {
              if (superLikesLeft > 0) {
                setSuperLikesLeft((n) => { saveSuperLikes(n - 1); return n - 1; });
                handleButtonSwipe("super");
              }
            }}
            disabled={superLikesLeft === 0}
            size="sm"
            tone="#1C8CF0"
          >
            <Star className="w-5 h-5 fill-current" strokeWidth={2} />
          </ActionButton>

          <ActionButton label="Gostar" onClick={() => handleButtonSwipe("right")} size="lg" tone="#14A86B">
            <Heart className="w-8 h-8 fill-current" strokeWidth={2} />
          </ActionButton>
        </div>
      </div>
      <BottomNav active="descobrir" />

      <MatchModal
        isOpen={showMatch}
        onClose={() => setShowMatch(false)}
        onSendMessage={() => {
          setShowMatch(false);
          navigate("/chat", {
            state: {
              matchId,
              matchedProfile: matchedProfile ? {
                id: matchedProfile.id,
                name: matchedProfile.name,
                photos: matchedProfile.photos,
                age: matchedProfile.age,
                location: matchedProfile.location,
              } : null,
            },
          });
        }}
        matchedProfile={{ name: matchedProfile?.name || "", photo: resolveMediaUrl(matchedProfile?.photos[0] || "") }}
        userPhoto={resolveMediaUrl(currentUser?.photos[0] || "")}
      />
      <FiltersModal isOpen={showFilters} onClose={() => setShowFilters(false)} onApply={applyFilters} initial={filters} />
      <ProfileModal
        profile={viewProfile}
        onClose={() => setViewProfile(null)}
        onLike={() => { setViewProfile(null); handleButtonSwipe("right"); }}
        onPass={() => { setViewProfile(null); handleButtonSwipe("left"); }}
        likeLabel="Gostar"
        onBlocked={() => { setViewProfile(null); setCurrentIndex((i) => i + 1); }}
      />
    </div>
  );
}

