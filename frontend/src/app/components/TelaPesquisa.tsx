import { useState, useEffect, useCallback, useRef } from "react";
import { initialOf, nameIndex } from "../utils/initials";
import { Search, X, Star, UserCheck } from "lucide-react";
import { useNavigate } from "react-router";
import { motion, AnimatePresence } from "motion/react";
import { AfricanPattern } from "./AfricanPatterns";
import { BottomNav } from "./BottomNav";
import { ScreenHeader } from "./ScreenHeader";
import { ProfileModal } from "./ProfileModal";
import { socialApi, resolveMediaUrl, User as UserType } from "../api";
import { useApp } from "../context";

export function TelaPesquisa() {
  const navigate = useNavigate();
  const { isLoggedIn } = useApp();
  const [query, setQuery] = useState("");
  const [users, setUsers] = useState<UserType[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewProfile, setViewProfile] = useState<UserType | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fetchUsers = useCallback((q: string) => {
    setLoading(true);
    socialApi.search(q)
      .then((list) => { setUsers(list); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!isLoggedIn) { navigate("/"); return; }
    fetchUsers("");
  }, [isLoggedIn, fetchUsers]);

  const handleQueryChange = (val: string) => {
    setQuery(val);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => fetchUsers(val), 300);
  };

  const handleFollowToggle = useCallback((_targetId: string, nowFollowing: boolean) => {
    if (nowFollowing) return;
    // Refresh list after unfollow so counts stay accurate
    fetchUsers(query);
  }, [fetchUsers, query]);

  if (!isLoggedIn) return null;

  return (
    <div className="min-h-[100dvh] h-[100dvh] flex flex-col bg-background relative overflow-hidden">
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
      </div>

      {/* Header */}
      <ScreenHeader title="Explorar">
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" aria-hidden="true" />
            <input
              type="search"
              aria-label="Pesquisar pessoas"
              value={query}
              onChange={(e) => handleQueryChange(e.target.value)}
              placeholder="Nome, cidade ou bio"
              className="w-full h-10 bg-input-background rounded-full pl-10 pr-10 text-foreground placeholder:text-muted-foreground text-[15px] outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            {query && (
              <button
                onClick={() => { setQuery(""); fetchUsers(""); }}
                aria-label="Limpar pesquisa"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
      </ScreenHeader>

      {/* Grid */}
      <div className="flex-1 overflow-y-auto pb-24 relative z-10">
        <div className="max-w-4xl mx-auto px-1 py-2">
          {loading ? (
            <div className="grid grid-cols-3 gap-0.5">
              {Array.from({ length: 12 }).map((_, i) => (
                <div
                  key={i}
                  className="aspect-square bg-muted animate-pulse"
                />
              ))}
            </div>
          ) : users.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-24 px-6 text-center">
              <div className="w-20 h-20 bg-primary/10 rounded-full flex items-center justify-center mb-4">
                <Search className="w-10 h-10 text-secondary" />
              </div>
              <p className="font-bold text-lg text-foreground">Nenhum resultado</p>
              <p className="text-muted-foreground text-sm mt-1">
                {query ? `Sem resultados para "${query}"` : "Não há utilizadores disponíveis"}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-0.5">
              <AnimatePresence>
                {users.map((user, i) => (
                  <motion.button
                    key={user.id}
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: Math.min(i * 0.03, 0.3) }}
                    onClick={() => setViewProfile(user)}
                    className="aspect-square relative overflow-hidden group focus:outline-none"
                  >
                    {user.photos[0] ? (
                      <img
                        src={resolveMediaUrl(user.photos[0])}
                        alt={user.name}
                        className="w-full h-full object-cover transition-transform duration-200 group-active:scale-95"
                        loading="lazy"
                      />
                    ) : (
                      <UserPlaceholder name={user.name} />
                    )}

                    {/* Overlay on hover/active */}
                    <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 group-active:bg-black/40 transition-colors" />

                    {/* Name overlay at bottom */}
                    <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/70 to-transparent p-2">
                      <p className="text-white text-[11px] font-bold truncate leading-tight">{user.name}</p>
                      {user.is_verified === 1 && (
                        <Star className="w-2.5 h-2.5 text-secondary fill-secondary absolute bottom-2 right-2" />
                      )}
                    </div>
                  </motion.button>
                ))}
              </AnimatePresence>
            </div>
          )}
        </div>
      </div>

      <BottomNav active="contacts" />

      <ProfileModal
        profile={viewProfile}
        onClose={() => setViewProfile(null)}
        showFollow
        onFollowChanged={handleFollowToggle}
      />
    </div>
  );
}

function UserPlaceholder({ name }: { name: string }) {
  const gradients: [string, string][] = [
    ["#CE1126", "#3D0000"],
    ["#8B0000", "#1a0000"],
    ["#D4A017", "#5c3a00"],
    ["#006400", "#003200"],
  ];
  const [from, to] = gradients[nameIndex(name, gradients.length)];
  return (
    <div
      className="w-full h-full flex items-center justify-center text-2xl font-bold text-white"
      style={{ background: `linear-gradient(160deg, ${from}, ${to})` }}
    >
      {initialOf(name)}
    </div>
  );
}

export function UserCheck2({ className }: { className?: string }) {
  return <UserCheck className={className} />;
}
