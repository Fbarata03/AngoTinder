import { useState, useEffect, useRef, useCallback, Fragment } from "react";
import { initialOf, nameIndex } from "../utils/initials";
import {
  Heart, User, MessageCircle, Send, ArrowLeft, Sparkles, Star,
  Phone, Video, PhoneOff, VideoOff, Mic, MicOff, PhoneCall, Trash2, ImageIcon,
  CheckCheck, Smile, X as XIcon, Play, Pause, Volume2, VolumeX, RefreshCw,
  Paperclip, FileText, Film, BadgeCheck, ChevronDown,
} from "lucide-react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { useNavigate, useLocation } from "react-router";
import { AfricanPattern } from "./AfricanPatterns";
import { ScreenHeader } from "./ScreenHeader";
import { compressImage } from "../utils/compressImage";
import { IncomingCallScreen } from "./IncomingCallScreen";
import { playRingback, playHangupTone } from "../callTones";
import { openChat, peekAutoAnswer, clearAutoAnswer } from "../callSession";
import { BottomNav } from "./BottomNav";
import { motion, AnimatePresence } from "motion/react";
import { matchesApi, messagesApi, notificationsApi, profilesApi, createChatSocket, resolveMediaUrl, Match, Message, User as UserProfile } from "../api";
import { useApp } from "../context";

const TURN_URL = (import.meta as any).env?.VITE_TURN_URL as string | undefined;
const TURN_USERNAME = (import.meta as any).env?.VITE_TURN_USERNAME as string | undefined;
const TURN_CREDENTIAL = (import.meta as any).env?.VITE_TURN_CREDENTIAL as string | undefined;

// Fallback grátis para melhorar chamadas sem servidor TURN próprio.
// Nota: pode ter limites, mas melhora bastante em redes móveis/NAT.
const PUBLIC_FALLBACK_ICE_SERVERS: RTCIceServer[] = [
  { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] },
  { urls: "turn:openrelay.metered.ca:80", username: "openrelayproject", credential: "openrelayproject" },
  { urls: "turn:openrelay.metered.ca:443", username: "openrelayproject", credential: "openrelayproject" },
  { urls: "turn:openrelay.metered.ca:443?transport=tcp", username: "openrelayproject", credential: "openrelayproject" },
];

const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  ...PUBLIC_FALLBACK_ICE_SERVERS,
  ...(TURN_URL ? [{ urls: [TURN_URL], username: TURN_USERNAME, credential: TURN_CREDENTIAL }] : []),
];

type CallState = "idle" | "incoming" | "calling" | "connected";

const LAST_SEEN_KEY = "angotinder_last_seen_messages";

function loadLastSeen(): Record<string, string> {
  try {
    const raw = localStorage.getItem(LAST_SEEN_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    if (!parsed || typeof parsed !== "object") return {};
    return parsed as Record<string, string>;
  } catch {
    return {};
  }
}

function writeLastSeen(next: Record<string, string>) {
  try {
    localStorage.setItem(LAST_SEEN_KEY, JSON.stringify(next));
  } catch {
  }
}

function maxIso(a?: string, b?: string) {
  const da = a ? Date.parse(a) : 0;
  const db = b ? Date.parse(b) : 0;
  return db > da ? (b || a || "") : (a || b || "");
}

function markLastSeen(matchId: string, iso: string) {
  const prev = loadLastSeen();
  const next = { ...prev, [matchId]: maxIso(prev[matchId], iso) };
  writeLastSeen(next);
}

const QUICK_EMOJIS = ["😍", "❤️", "🔥", "😂", "😘", "👋", "💪", "🙏", "😊", "🥰", "😉", "💯", "🎉", "✨", "💕", "😎", "🤩", "😇", "🤗", "💋", "🌹", "💖", "👍", "🏆", "😅", "🤣", "😋", "🥳", "🫶", "💃"];

function formatDateSeparator(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return "Hoje";
  if (d.toDateString() === yesterday.toDateString()) return "Ontem";
  return d.toLocaleDateString("pt-PT", { weekday: "long", day: "2-digit", month: "long" });
}

function isSameDay(a: string, b: string): boolean {
  return new Date(a).toDateString() === new Date(b).toDateString();
}

function isSameGroup(msg: Message, prev: Message): boolean {
  if (prev.sender_id !== msg.sender_id) return false;
  return Date.parse(msg.created_at) - Date.parse(prev.created_at) < 2 * 60 * 1000;
}

const WAVEFORM_HEIGHTS = [3, 5, 8, 6, 10, 7, 4, 9, 6, 8, 5, 7, 10, 6, 8, 5, 7, 9, 4, 6, 8, 5, 7, 4, 3, 5, 8, 6];

function VoiceMessage({ src, isOwn }: { src: string; isOwn: boolean }) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [errored, setErrored] = useState(false);

  const toggle = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) audio.pause();
    else audio.play().catch(() => { });
  };

  if (errored) {
    return <p className="text-xs opacity-60 italic">Áudio expirado</p>;
  }

  return (
    <div className="flex items-center gap-2 min-w-[190px] max-w-[220px]">
      <audio
        ref={audioRef}
        src={src}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => { setPlaying(false); setProgress(0); }}
        onTimeUpdate={() => {
          const a = audioRef.current;
          if (a && a.duration) setProgress(a.currentTime / a.duration);
        }}
        onLoadedMetadata={() => {
          const a = audioRef.current;
          if (a && isFinite(a.duration)) setDuration(a.duration);
        }}
        onError={() => setErrored(true)}
        className="hidden"
      />
      <button
        onClick={toggle}
        className={`w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 transition-colors ${isOwn ? "bg-white/25 hover:bg-white/35" : "bg-primary/15 hover:bg-primary/25"
          }`}
      >
        {playing
          ? <Pause className={`w-4 h-4 ${isOwn ? "text-white" : "text-primary"}`} />
          : <Play className={`w-4 h-4 ml-0.5 ${isOwn ? "text-white" : "text-primary"}`} />
        }
      </button>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-px h-6 mb-0.5">
          {WAVEFORM_HEIGHTS.map((h, i) => {
            const filled = progress > 0 && (i / WAVEFORM_HEIGHTS.length) <= progress;
            return (
              <div key={i} style={{ height: `${h * 1.9}px` }}
                className={`w-[2px] rounded-full transition-colors ${filled
                  ? isOwn ? "bg-white" : "bg-primary"
                  : isOwn ? "bg-white/30" : "bg-primary/25"
                  }`}
              />
            );
          })}
        </div>
        <p className="text-xs opacity-50 font-medium">
          {duration > 0
            ? `${Math.floor(duration / 60)}:${String(Math.round(duration % 60)).padStart(2, "0")}`
            : "áudio"}
        </p>
      </div>
    </div>
  );
}

function VideoMessage({ src, isOwn }: { src: string; isOwn: boolean }) {
  const [errored, setErrored] = useState(false);
  if (errored) return <p className="text-xs opacity-60 italic">Vídeo expirado</p>;
  return (
    <div className="max-w-[240px]">
      <video
        src={src}
        controls
        playsInline
        className="w-full max-h-[200px] rounded-xl bg-black"
        onError={() => setErrored(true)}
      />
    </div>
  );
}

function DocMessage({ url, filename, isOwn }: { url: string; filename: string; isOwn: boolean }) {
  const ext = (filename.split(".").pop() || "").toLowerCase();
  const extColor: Record<string, string> = {
    pdf: "bg-red-500", doc: "bg-blue-600", docx: "bg-blue-600",
    xls: "bg-green-600", xlsx: "bg-green-600", ppt: "bg-orange-500",
    pptx: "bg-orange-500", txt: "bg-gray-500", zip: "bg-yellow-600",
  };
  const color = extColor[ext] || "bg-gray-500";
  return (
    <a href={url} download={filename} target="_blank" rel="noopener noreferrer"
      className="flex items-center gap-3 min-w-[180px] max-w-[240px] hover:opacity-75 transition-opacity">
      <div className={`${color} w-10 h-12 rounded-lg flex items-center justify-center flex-shrink-0 shadow-sm`}>
        <span className="text-white text-xs font-bold uppercase">{ext.slice(0, 4) || "DOC"}</span>
      </div>
      <div className="flex-1 min-w-0">
        <p className={`text-sm font-bold truncate ${isOwn ? "text-white" : "text-foreground"}`}>{filename}</p>
        <p className={`text-xs mt-0.5 ${isOwn ? "text-white/60" : "text-muted-foreground"}`}>Toque para abrir</p>
      </div>
    </a>
  );
}

function Avatar({ photo, name }: { photo?: string; name: string }) {
  const colors = ["#CE1126", "#8B0000", "#D4A017", "#006400"];
  const bg = colors[nameIndex(name, colors.length)];
  const initials = name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0])
    .join("")
    .toUpperCase();

  if (photo) {
    return <img src={resolveMediaUrl(photo)} alt={name} className="w-full h-full object-cover" />;
  }

  return (
    <div className="w-full h-full flex items-center justify-center text-2xl font-bold text-white" style={{ backgroundColor: bg }}>
      {initials || "?"}
    </div>
  );
}
// âââ Chat List ââââââââââââââââââââââââââââââââââââââââââââââââââââââââââââ
function formatLastMessage(text: string): string {
  if (!text) return "";
  if (text.startsWith("img:")) return "📷 Imagem";
  if (text.startsWith("aud:")) return "🎵 Áudio";
  if (text.startsWith("vid:")) return "🎬 Vídeo";
  if (text.startsWith("doc:")) {
    const rest = text.slice(4);
    const pipeIdx = rest.indexOf("|");
    return `📄 ${pipeIdx >= 0 ? rest.slice(pipeIdx + 1) : "Documento"}`;
  }
  return text;
}

function ChatList({ onSelectMatch, autoOpenMatchId, selectedMatchId, hideMobileNav }: { onSelectMatch: (m: Match) => void; autoOpenMatchId?: string; selectedMatchId?: string; hideMobileNav?: boolean }) {
  const navigate = useNavigate();
  const { isLoggedIn } = useApp();
  const [matches, setMatches] = useState<Match[]>([]);
  const [loading, setLoading] = useState(true);
  const autoOpenedRef = useRef(false);
  const [lastSeen, setLastSeen] = useState<Record<string, string>>(() => loadLastSeen());
  const [onlineCount, setOnlineCount] = useState(0);
  const [unmatching, setUnmatching] = useState<string | null>(null);
  const [viewProfileMatch, setViewProfileMatch] = useState<Match | null>(null);
  const [likers, setLikers] = useState<UserProfile[]>([]);

  const setSeen = useCallback((matchId: string, iso: string) => {
    setLastSeen((prev) => {
      const next = { ...prev, [matchId]: maxIso(prev[matchId], iso) };
      writeLastSeen(next);
      return next;
    });
  }, []);

  const isUnread = useCallback((m: Match) => {
    if (!m.last_message_at) return false;
    const last = Date.parse(m.last_message_at);
    const seen = lastSeen[m.match_id] ? Date.parse(lastSeen[m.match_id]) : 0;
    return last > seen;
  }, [lastSeen]);

  const unreadCount = matches.reduce((acc, m) => acc + (isUnread(m) ? 1 : 0), 0);

  const loadMatches = useCallback(() => {
    if (!isLoggedIn) return;
    profilesApi.getLikes().then(setLikers).catch(() => { });
    matchesApi.getMatches()
      .then((m) => {
        setMatches(m);
        setLoading(false);
        // Auto-abrir conversa se veio de um match (só uma vez)
        if (autoOpenMatchId && !autoOpenedRef.current) {
          const found = m.find((x) => x.match_id === autoOpenMatchId);
          if (found) {
            autoOpenedRef.current = true;
            if (found.last_message_at) setSeen(found.match_id, found.last_message_at);
            onSelectMatch(found);
          }
        }
      })
      .catch(() => setLoading(false));
  }, [isLoggedIn, autoOpenMatchId, onSelectMatch, setSeen]);

  useEffect(() => {
    notificationsApi.getOnlineCount().then((r) => setOnlineCount(r.count)).catch(() => { });
    const onlineInterval = setInterval(() => {
      notificationsApi.getOnlineCount().then((r) => setOnlineCount(r.count)).catch(() => { });
    }, 30000);
    return () => clearInterval(onlineInterval);
  }, []);

  useEffect(() => {
    if (!isLoggedIn) { navigate("/"); return; }
    loadMatches();
    // Safety-net poll every 30s — WebSocket handles real-time updates
    const interval = setInterval(loadMatches, 30000);
    // Also refresh when tab becomes visible again
    const onVisible = () => { if (document.visibilityState === "visible") loadMatches(); };
    document.addEventListener("visibilitychange", onVisible);
    // Listen for new_match events from NotificationProvider
    const onNewMatch = () => loadMatches();
    const onNewMessage = () => loadMatches();
    window.addEventListener("angotinder:new_match", onNewMatch);
    window.addEventListener("angotinder:new_message", onNewMessage);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("angotinder:new_match", onNewMatch);
      window.removeEventListener("angotinder:new_message", onNewMessage);
    };
  }, [isLoggedIn, loadMatches]);

  return (
    <div className="h-full bg-background flex flex-col relative overflow-hidden">

      <ScreenHeader
        title="Mensagens"
        subtitle={
          loading ? "A carregar…" :
          unreadCount > 0 ? `${unreadCount} ${unreadCount > 1 ? "conversas por ler" : "conversa por ler"}` :
          `${matches.length} ${matches.length === 1 ? "match" : "matches"}`
        }
        className="z-10"
      />

      {(likers.length > 0 || matches.some((m) => !m.last_message)) && (
        <div className="pt-4 pb-3 border-b border-border relative z-10 flex-shrink-0">
          <div className="max-w-2xl mx-auto px-4">
            <h2 className="font-semibold text-[15px] mb-3 text-foreground">Novos matches</h2>
            <div className="flex gap-4 overflow-x-auto pb-1">
              {likers.length > 0 && (
                <button type="button" onClick={() => navigate("/likes")} className="flex-shrink-0 text-center" aria-label={`${likers.length} ${likers.length === 1 ? "pessoa gostou" : "pessoas gostaram"} de ti`}>
                  <div className="relative w-[68px] h-[68px] rounded-full overflow-hidden ring-2 ring-offset-2 ring-offset-background ring-secondary">
                    {likers[0].photos[0] && <Avatar photo={likers[0].photos[0]} name={likers[0].name} />}
                    <div className={`absolute inset-0 flex items-center justify-center ${likers[0].photos[0] ? "bg-black/45" : "bg-primary"}`}>
                      <span className="text-white font-bold text-lg tabular-nums">{likers.length > 99 ? "99+" : likers.length}</span>
                    </div>
                  </div>
                  <p className="text-[13px] mt-2 max-w-[68px] truncate font-semibold text-foreground">Likes</p>
                </button>
              )}
              {matches.filter((m) => !m.last_message).map((m, i) => (
                <motion.button key={m.match_id} initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: i * 0.1 }}
                  onClick={() => { onSelectMatch(m); }}
                  className="flex-shrink-0 text-center">
                  <div className="relative">
                    <div className={`w-[68px] h-[68px] rounded-full overflow-hidden ring-2 ring-offset-2 ring-offset-background ${selectedMatchId === m.match_id ? "ring-primary" : "ring-primary/70"}`}>
                      <Avatar photo={m.photos[0]} name={m.name} />
                    </div>
                  </div>
                  <p className="text-[13px] mt-2 max-w-[68px] truncate font-semibold text-foreground">{m.name}</p>
                </motion.button>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className={`flex-1 overflow-y-auto relative z-10 ${hideMobileNav ? "pb-4" : "pb-28 md:pb-4"}`}>
        <div className="max-w-2xl mx-auto">
          {matches.some((m) => !!m.last_message) && (
            <h2 className="px-4 pt-4 pb-1 font-semibold text-[15px] text-foreground">Conversas</h2>
          )}
          {loading && (
            <div className="text-center py-16">
              <p className="text-muted-foreground font-medium">A carregar…</p>
            </div>
          )}
          {!loading && matches.length === 0 && (
            <div className="text-center py-16 px-6">
              <div className="w-20 h-20 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-5">
                <Heart className="w-9 h-9 text-primary" />
              </div>
              <h3 className="font-display text-2xl font-bold tracking-[-0.02em] text-foreground mb-2">Ainda sem matches</h3>
              <p className="text-muted-foreground font-normal max-w-xs mx-auto">Quando alguém de quem gostaste gostar de ti, a conversa aparece aqui.</p>
              <Button onClick={() => navigate("/discover")}
                className="mt-6 h-12 rounded-full px-7 font-semibold">
                Descobrir pessoas
              </Button>
            </div>
          )}
          {!loading && matches.length > 0 && !matches.some((m) => !!m.last_message) && (
            <div className="text-center py-10 px-6">
              <MessageCircle className="w-10 h-10 text-muted-foreground/40 mx-auto mb-3" />
              <p className="text-muted-foreground text-sm font-normal">Toca num match acima para começar a conversa.</p>
            </div>
          )}
          {matches.filter((m) => !!m.last_message).map((m, i) => (
            <motion.div key={m.match_id} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.05 }}
              className={`flex items-center group ${selectedMatchId === m.match_id ? "bg-muted" : ""}`}>
              <button
                onClick={() => { if (m.last_message_at) setSeen(m.match_id, m.last_message_at); onSelectMatch(m); }}
                className="flex-1 min-w-0 px-4 py-3 hover:bg-muted/60 transition-colors flex items-center gap-3.5 text-left">
                <div className="relative flex-shrink-0"
                  onClick={(e) => { e.stopPropagation(); setViewProfileMatch(m); }}>
                  <div className="w-14 h-14 rounded-full overflow-hidden cursor-pointer hover:opacity-90">
                    <Avatar photo={m.photos[0]} name={m.name} />
                  </div>
                  {m.is_verified === 1 && <BadgeCheck className="absolute -bottom-0.5 -right-0.5 w-5 h-5 text-white fill-[#1C8CF0]" aria-label="Verificado" />}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2 mb-0.5">
                    <h3 className={`truncate text-[16px] ${isUnread(m) ? "font-bold" : "font-semibold"}`}>{m.name}</h3>
                    {m.last_message_at && (
                      <span className={`text-xs flex-shrink-0 tabular-nums ${isUnread(m) ? "text-primary font-semibold" : "text-muted-foreground font-normal"}`}>
                        {new Date(m.last_message_at).toLocaleTimeString("pt-PT", { hour: "2-digit", minute: "2-digit" })}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <p className={`flex-1 min-w-0 text-[14px] truncate ${isUnread(m) ? "text-foreground font-semibold" : "text-muted-foreground font-normal"}`}>
                      {m.last_message ? formatLastMessage(m.last_message) : "Diz olá"}
                    </p>
                    {isUnread(m) && <span className="w-2.5 h-2.5 rounded-full bg-primary flex-shrink-0" aria-label="Por ler" />}
                  </div>
                </div>
              </button>
              <button
                disabled={unmatching === m.match_id}
                onClick={async () => {
                  if (!confirm(`Eliminar conversa com ${m.name}?`)) return;
                  setUnmatching(m.match_id);
                  try {
                    await matchesApi.unmatch(m.match_id);
                    setMatches((prev) => prev.filter((x) => x.match_id !== m.match_id));
                  } catch { /* ignore */ } finally { setUnmatching(null); }
                }}
                className="w-11 h-11 mr-2 flex-shrink-0 rounded-full flex items-center justify-center hover:bg-muted md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100 transition-opacity"
                title={`Eliminar conversa com ${m.name}`}
                aria-label={`Eliminar conversa com ${m.name}`}>
                <Trash2 className={`w-[18px] h-[18px] ${unmatching === m.match_id ? "text-muted-foreground animate-pulse" : "text-muted-foreground hover:text-destructive"}`} />
              </button>
            </motion.div>
          ))}
        </div>
      </div>

      {!hideMobileNav && (
        <div className="md:hidden">
          <BottomNav active="chats" />
        </div>
      )}
      {/* Desktop: the list is a sidebar, so the nav sits at its bottom instead of across the screen. */}
      <div className="hidden md:block flex-shrink-0">
        <BottomNav active="chats" inline />
      </div>
      {viewProfileMatch && (
        <ProfileModal open={true} onClose={() => setViewProfileMatch(null)} match={viewProfileMatch} />
      )}
    </div>
  );
}

// âââ Chat Conversation with Voice/Video Calls âââââââââââââââââââââââââââââ
function ChatConversation({ match, onBack }: { match: Match; onBack: () => void }) {
  const { userId } = useApp();
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const loadedOlderRef = useRef(false);
  const [connected, setConnected] = useState(false);
  const [peerTyping, setPeerTyping] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const wsPingRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const myTypingRef = useRef(false);
  const [showProfile, setShowProfile] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [readUntilId, setReadUntilId] = useState(0);
  const [replyingTo, setReplyingTo] = useState<Message | null>(null);
  const [contextMsg, setContextMsg] = useState<Message | null>(null);
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressActiveRef = useRef(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const sendErrorTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [hiddenMsgIds, setHiddenMsgIds] = useState<Set<number>>(() => new Set());
  const showSendError = (msg: string) => {
    setSendError(msg);
    if (sendErrorTimerRef.current) clearTimeout(sendErrorTimerRef.current);
    sendErrorTimerRef.current = setTimeout(() => setSendError(null), 5000);
  };
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordingStartingRef = useRef(false);
  const chunksRef = useRef<Blob[]>([]);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const recordingTimeRef = useRef(0);
  const [previewImg, setPreviewImg] = useState<string | null>(null);
  const [showEmojis, setShowEmojis] = useState(false);
  const recordingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const cancelRecordingRef = useRef(false);
  const emojiContainerRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);

  // Call state
  const [callState, setCallState] = useState<CallState>("idle");
  const [callType, setCallType] = useState<"audio" | "video">("audio");
  const [muted, setMuted] = useState(false);
  const [videoOff, setVideoOff] = useState(false);
  const [speakerOn, setSpeakerOn] = useState(true);
  const [facingFront, setFacingFront] = useState(true);
  const [callDuration, setCallDuration] = useState(0);
  const [callMinimized, setCallMinimized] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const [answered, setAnswered] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [callEnded, setCallEnded] = useState<{ label: string; duration: number } | null>(null);
  // Answer requested from the global ringing screen before this chat was open.
  const [autoAnswer, setAutoAnswer] = useState<"audio" | "video" | null>(() => peekAutoAnswer(match.match_id));
  const autoAnswerRef = useRef(autoAnswer);
  useEffect(() => { autoAnswerRef.current = autoAnswer; }, [autoAnswer]);
  // streamTick: incrementado sempre que local ou remote stream mudam â dispara re-aplicação
  const [streamTick, setStreamTick] = useState(0);
  const bumpStream = useCallback(() => setStreamTick((n) => n + 1), []);

  const callStateRef = useRef<CallState>("idle");
  const callTypeRef = useRef<"audio" | "video">("audio");
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  // Refs simples â os elementos estão sempre no DOM (hidden via CSS)
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const callTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pendingOfferRef = useRef<RTCSessionDescriptionInit | null>(null);
  const turnCacheRef = useRef<{ exp: number; server: RTCIceServer } | null>(null);
  const pendingCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  // Caller keeps its offer + ICE candidates so it can re-send them when a callee
  // who answered from another screen joins the room late ("call-ready").
  const isCallerRef = useRef(false);
  const lastOfferSdpRef = useRef<string | null>(null);
  const sentCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const stopRingbackRef = useRef<(() => void) | null>(null);
  const noAnswerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const callDurationRef = useRef(0);
  const localPipBoundsRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => { callStateRef.current = callState; }, [callState]);
  useEffect(() => { callDurationRef.current = callDuration; }, [callDuration]);
  useEffect(() => {
    openChat.matchId = match.match_id;
    return () => { if (openChat.matchId === match.match_id) openChat.matchId = null; };
  }, [match.match_id]);
  // Video calls: controls fade out after a few seconds; tapping the screen brings them back.
  useEffect(() => {
    if (callState !== "connected" || callType !== "video" || !controlsVisible) return;
    const t = setTimeout(() => setControlsVisible(false), 5000);
    return () => clearTimeout(t);
  }, [callState, callType, controlsVisible]);
  useEffect(() => { callTypeRef.current = callType; }, [callType]);
  useEffect(() => { recordingTimeRef.current = recordingTime; }, [recordingTime]);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(`angotinder_hidden_msgs_${match.match_id}`) || "[]";
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) setHiddenMsgIds(new Set(arr.filter((x) => typeof x === "number")));
      else setHiddenMsgIds(new Set());
    } catch {
      setHiddenMsgIds(new Set());
    }
  }, [match.match_id]);

  // Aplicação central de streams â dispara quando qualquer dependência muda,
  // com retries (200ms e 900ms) para cobrir timing issues em iOS/Safari/Firefox
  useEffect(() => {
    const apply = () => {
      // Vídeo local (sempre muted â evita eco)
      if (localStreamRef.current && localVideoRef.current) {
        if (localVideoRef.current.srcObject !== localStreamRef.current) {
          localVideoRef.current.srcObject = localStreamRef.current;
        }
        localVideoRef.current.play().catch(() => { });
      }
      // Stream remoto
      const remote = remoteStreamRef.current;
      if (callType === "video") {
        if (remote && remoteVideoRef.current) {
          if (remoteVideoRef.current.srcObject !== remote) {
            remoteVideoRef.current.srcObject = remote;
          }
          remoteVideoRef.current.play().catch(() => { });
        }
        // Evitar eco: limpar elemento de áudio em chamadas de vídeo
        if (remoteAudioRef.current) remoteAudioRef.current.srcObject = null;
      } else {
        if (remote && remoteAudioRef.current) {
          if (remoteAudioRef.current.srcObject !== remote) {
            remoteAudioRef.current.srcObject = remote;
          }
          remoteAudioRef.current.play().catch(() => { });
        }
      }
    };
    apply();
    const t1 = setTimeout(apply, 200);
    const t2 = setTimeout(apply, 900);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [streamTick, callState, callType]);

  useEffect(() => {
    messagesApi.getMessages(match.match_id, 120)
      .then((m) => {
        setMessages(m);
        setHasMore(m.length >= 120);
        setLoading(false);
        const last = m.length ? m[m.length - 1].created_at : null;
        if (last) markLastSeen(match.match_id, last);
      })
      .catch(() => setLoading(false));
  }, [match.match_id]);

  useEffect(() => {
    if (connected) return;
    let active = true;
    const t = setInterval(() => {
      messagesApi.getMessages(match.match_id)
        .then((m) => {
          if (!active) return;
          setMessages((prev) => {
            if (!prev.length) return m;
            const byId = new Map(prev.map((x) => [x.id, x]));
            for (const x of m) byId.set(x.id, x);
            return Array.from(byId.values()).sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
          });
          const last = m.length ? m[m.length - 1].created_at : null;
          if (last) markLastSeen(match.match_id, last);
        })
        .catch(() => { /* ignore */ });
    }, 4000);
    return () => { active = false; clearInterval(t); };
  }, [connected, match.match_id]);

  const sendSignal = useCallback((data: object) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(data));
    }
  }, []);

  const endCall = useCallback((label?: string) => {
    const wasActive = callStateRef.current !== "idle";
    stopRingbackRef.current?.();
    stopRingbackRef.current = null;
    if (noAnswerTimerRef.current) { clearTimeout(noAnswerTimerRef.current); noAnswerTimerRef.current = null; }
    if (reconnectTimerRef.current) { clearTimeout(reconnectTimerRef.current); reconnectTimerRef.current = null; }
    pendingCandidatesRef.current = [];
    sentCandidatesRef.current = [];
    lastOfferSdpRef.current = null;
    isCallerRef.current = false;
    if (wasActive || label) {
      const duration = callDurationRef.current;
      setCallEnded({ label: label || "Chamada terminada", duration });
      setTimeout(() => setCallEnded(null), 2200);
      playHangupTone();
    }
    setReconnecting(false);
    setAnswered(false);
    setCallMinimized(false);
    setControlsVisible(true);
    pcRef.current?.close();
    pcRef.current = null;
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = null;
    remoteStreamRef.current = null;
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
    if (remoteAudioRef.current) remoteAudioRef.current.srcObject = null;
    if (localVideoRef.current) localVideoRef.current.srcObject = null;
    if (callTimerRef.current) { clearInterval(callTimerRef.current); callTimerRef.current = null; }
    setCallState("idle");
    setCallDuration(0);
    setMuted(false);
    setVideoOff(false);
  }, []);

  const getTurnIceServer = useCallback(async (): Promise<RTCIceServer | null> => {
    const cached = turnCacheRef.current;
    const now = Date.now();
    if (cached && cached.exp > now + 10_000) return cached.server;
    try {
      const creds = await messagesApi.getTurnCredentials();
      const server: RTCIceServer = { urls: creds.urls, username: creds.username, credential: creds.credential };
      turnCacheRef.current = { exp: now + Math.max(60, creds.ttl) * 1000, server };
      return server;
    } catch {
      return null;
    }
  }, []);

  const createPC = useCallback(async (): Promise<RTCPeerConnection> => {
    const turn = await getTurnIceServer();
    const pc = new RTCPeerConnection({ iceServers: turn ? [...DEFAULT_ICE_SERVERS, turn] : DEFAULT_ICE_SERVERS });
    pcRef.current = pc;

    pc.onicecandidate = (e) => {
      if (!e.candidate) return;
      const candidate = e.candidate.toJSON();
      if (isCallerRef.current) sentCandidatesRef.current.push(candidate);
      sendSignal({ type: "ice-candidate", candidate });
    };

    pc.ontrack = (e) => {
      // Alguns browsers (Firefox, Safari) podem não preencher e.streams
      const stream = e.streams[0] ?? (() => {
        const s = new MediaStream();
        if (e.track) s.addTrack(e.track);
        return s;
      })();
      remoteStreamRef.current = stream;
      // Disparar re-aplicação de streams (useEffect central com retries)
      bumpStream();
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "connected") {
        setCallState("connected");
        setReconnecting(false);
        stopRingbackRef.current?.();
        stopRingbackRef.current = null;
        if (noAnswerTimerRef.current) { clearTimeout(noAnswerTimerRef.current); noAnswerTimerRef.current = null; }
        if (reconnectTimerRef.current) { clearTimeout(reconnectTimerRef.current); reconnectTimerRef.current = null; }
        // Only one timer per call — a reconnect fires "connected" again.
        if (!callTimerRef.current) {
          callTimerRef.current = setInterval(() => setCallDuration((d) => d + 1), 1000);
        }
      }
      if (pc.connectionState === "disconnected") {
        // Often transient (Wi-Fi ↔ mobile data). Give it time before giving up.
        setReconnecting(true);
        if (!reconnectTimerRef.current) {
          reconnectTimerRef.current = setTimeout(() => {
            reconnectTimerRef.current = null;
            if (pcRef.current === pc && pc.connectionState !== "connected") {
              sendSignal({ type: "call-end" });
              endCall("Ligação perdida");
            }
          }, 12000);
        }
      }
      if (pc.connectionState === "failed") {
        sendSignal({ type: "call-end" });
        endCall("Não foi possível ligar");
      }
    };
    return pc;
  }, [sendSignal, endCall, getTurnIceServer, bumpStream]);

  useEffect(() => {
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let active = true;

    const connect = () => {
      if (!active) return;
      const ws = createChatSocket(match.match_id);
      wsRef.current = ws;

      if (wsPingRef.current) { clearInterval(wsPingRef.current); wsPingRef.current = null; }
      ws.onopen = () => {
        if (!active) return;
        setConnected(true);
        if (autoAnswerRef.current) {
          try { ws.send(JSON.stringify({ type: "call-ready" })); } catch { /* ignore */ }
        }
        wsPingRef.current = setInterval(() => {
          try {
            if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: "ping" }));
          } catch { /* ignore */ }
        }, 25000);
      };
      ws.onclose = () => {
        if (!active) return;
        setConnected(false);
        if (wsPingRef.current) { clearInterval(wsPingRef.current); wsPingRef.current = null; }
        // Auto-reconnect after 3 seconds
        reconnectTimer = setTimeout(() => { if (active) connect(); }, 3000);
      };
      ws.onerror = () => { ws.close(); };

      ws.onmessage = async (event) => {
        try {
          const payload = JSON.parse(event.data) as Record<string, unknown>;
          const type = payload.type as string;

          if (type === "message") {
            const data = payload.data as Message;
            setMessages((prev) => prev.some((m) => m.id === data.id) ? prev : [...prev, data]);
            markLastSeen(match.match_id, data.created_at);
            // Keep the conversation list (preview + order) in sync, including our own messages.
            window.dispatchEvent(new Event("angotinder:new_message"));
            // The other person sent a message â they stopped typing
            setPeerTyping(false);
            return;
          }

          if (type === "message_reaction") {
            const msgId = payload.message_id as number;
            const rx = payload.reaction as string | null;
            setMessages((prev) => prev.map((m) => m.id === msgId ? { ...m, reaction: rx } : m));
            return;
          }

          if (type === "mark_read") {
            const lastId = (payload.last_id ?? payload.lastId) as number;
            if (lastId) setReadUntilId((prev) => Math.max(prev, lastId));
            return;
          }

          if (type === "message_deleted") {
            const msgId = payload.message_id as number;
            setMessages((prev) => prev.map((m) => m.id === msgId ? { ...m, deleted: true } : m));
            return;
          }

          if (type === "typing") {
            setPeerTyping(true);
            return;
          }
          if (type === "typing-stop") {
            setPeerTyping(false);
            return;
          }

          if (type === "call-offer") {
            if (callStateRef.current !== "idle") {
              sendSignal({ type: "call-busy" });
              return;
            }
            const offeredType = (payload.callType as "audio" | "video") || "audio";
            setCallType(offeredType);
            callTypeRef.current = offeredType;
            pendingOfferRef.current = { type: "offer", sdp: payload.sdp as string };
            if (autoAnswerRef.current) {
              setAutoAnswer(null);
              autoAnswerRef.current = null;
              clearAutoAnswer(match.match_id);
              acceptCallRef.current?.(offeredType);
            } else {
              setCallState("incoming");
            }
          }

          if (type === "call-ready") {
            // Callee answered from another screen and just joined: replay offer + candidates.
            if (callStateRef.current === "calling" && isCallerRef.current && lastOfferSdpRef.current) {
              sendSignal({ type: "call-offer", sdp: lastOfferSdpRef.current, callType: callTypeRef.current });
              for (const c of sentCandidatesRef.current) sendSignal({ type: "ice-candidate", candidate: c });
            }
          }

          if (type === "call-answer" && pcRef.current) {
            await pcRef.current.setRemoteDescription({ type: "answer", sdp: payload.sdp as string });
            setAnswered(true);
            stopRingbackRef.current?.();
            stopRingbackRef.current = null;
            if (noAnswerTimerRef.current) { clearTimeout(noAnswerTimerRef.current); noAnswerTimerRef.current = null; }
            // Candidates that arrived before the answer were queued — apply them now.
            for (const c of pendingCandidatesRef.current) {
              try { await pcRef.current.addIceCandidate(c); } catch { /* stale */ }
            }
            pendingCandidatesRef.current = [];
          }

          if (type === "ice-candidate") {
            const candidate = payload.candidate as RTCIceCandidateInit;
            const pc = pcRef.current;
            if (!pc || !pc.remoteDescription) {
              pendingCandidatesRef.current.push(candidate);
              return;
            }
            try {
              await pc.addIceCandidate(candidate);
            } catch {
              pendingCandidatesRef.current.push(candidate);
            }
          }

          if (type === "call-end") {
            endCall();
          }
          if (type === "call-reject") {
            endCall(callStateRef.current === "connected" ? undefined : "Chamada recusada");
          }
          if (type === "call-busy") {
            endCall("Ocupado noutra chamada");
          }
        } catch { /* ignore */ }
      };
    };

    connect();

    return () => {
      active = false;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (wsPingRef.current) { clearInterval(wsPingRef.current); wsPingRef.current = null; }
      if (typingTimeoutRef.current) { clearTimeout(typingTimeoutRef.current); typingTimeoutRef.current = null; }
      if (recordingTimerRef.current) { clearInterval(recordingTimerRef.current); recordingTimerRef.current = null; }
      // Leaving the conversation mid-call: tell the other side instead of leaving them hanging.
      if (callStateRef.current !== "idle" && wsRef.current?.readyState === WebSocket.OPEN) {
        try { wsRef.current.send(JSON.stringify({ type: "call-end" })); } catch { /* ignore */ }
      }
      wsRef.current?.close();
      endCall();
    };
  }, [match.match_id, endCall]);

  // Answered elsewhere but the offer never arrived (caller hung up meanwhile).
  useEffect(() => {
    if (!autoAnswer) return;
    const t = setTimeout(() => { setAutoAnswer(null); clearAutoAnswer(match.match_id); }, 15000);
    return () => clearTimeout(t);
  }, [autoAnswer]);

  useEffect(() => {
    if (!showEmojis) return;
    const handler = (e: PointerEvent) => {
      if (emojiContainerRef.current && !emojiContainerRef.current.contains(e.target as Node)) {
        setShowEmojis(false);
      }
    };
    document.addEventListener("pointerdown", handler);
    return () => document.removeEventListener("pointerdown", handler);
  }, [showEmojis]);


  // Emite mark_read sempre que há mensagens novas e o WS está ligado
  const lastMsgId = messages[messages.length - 1]?.id ?? 0;
  useEffect(() => {
    if (!connected || !lastMsgId) return;
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: "mark_read", last_id: lastMsgId }));
    }
  }, [connected, lastMsgId]);

  useEffect(() => {
    if (loadedOlderRef.current) { loadedOlderRef.current = false; return; }
    const container = messagesContainerRef.current;
    if (!container) return;
    const { scrollTop, scrollHeight, clientHeight } = container;
    const isNearBottom = scrollHeight - scrollTop - clientHeight < 160;
    if (isNearBottom) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages]);

  const startCall = async (type: "audio" | "video") => {
    if (callStateRef.current !== "idle") return;
    try {
      const constraints: MediaStreamConstraints = {
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: type === "video" ? { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } } : false,
      };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      localStreamRef.current = stream;
      isCallerRef.current = true;
      setCallType(type);
      callTypeRef.current = type;
      setCallState("calling");
      setCallMinimized(false);
      bumpStream(); // Aplicar stream local imediatamente
      const pc = await createPC();
      stream.getTracks().forEach((t) => pc.addTrack(t, stream));
      const offer = await pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: type === "video" });
      await pc.setLocalDescription(offer);
      lastOfferSdpRef.current = offer.sdp ?? null;
      sendSignal({ type: "call-offer", sdp: offer.sdp, callType: type });
      stopRingbackRef.current = playRingback();
      noAnswerTimerRef.current = setTimeout(() => {
        noAnswerTimerRef.current = null;
        if (callStateRef.current === "calling") {
          sendSignal({ type: "call-end" });
          endCall("Sem resposta");
        }
      }, 45000);
    } catch (err) {
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
      setCallState("idle");
      isCallerRef.current = false;
      const msg = err instanceof Error && err.name === "NotAllowedError"
        ? "Sem permissão para o microfone ou a câmara. Ativa-a nas definições do browser."
        : type === "video"
          ? "Não foi possível usar a câmara."
          : "Não foi possível usar o microfone.";
      setCallEnded({ label: msg, duration: 0 });
      setTimeout(() => setCallEnded(null), 3500);
    }
  };

  const acceptCall = async (typeOverride?: "audio" | "video") => {
    const type = typeOverride ?? callTypeRef.current;
    try {
      const constraints: MediaStreamConstraints = {
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: type === "video" ? { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } } : false,
      };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      localStreamRef.current = stream;
      setAnswered(true);
      setCallMinimized(false);
      setCallState("calling");
      bumpStream(); // Aplicar stream local imediatamente
      const pc = await createPC();
      stream.getTracks().forEach((t) => pc.addTrack(t, stream));
      if (pendingOfferRef.current) {
        await pc.setRemoteDescription(pendingOfferRef.current);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        sendSignal({ type: "call-answer", sdp: answer.sdp });
        for (const c of pendingCandidatesRef.current) {
          try { await pc.addIceCandidate(c); } catch { /* ok */ }
        }
        pendingCandidatesRef.current = [];
      }
    } catch {
      sendSignal({ type: "call-reject" });
      endCall("Sem acesso ao microfone ou à câmara");
    }
  };
  const acceptCallRef = useRef<((t?: "audio" | "video") => Promise<void>) | null>(null);
  acceptCallRef.current = acceptCall;

  const rejectCall = () => {
    sendSignal({ type: "call-reject" });
    endCall("Chamada recusada");
  };

  const rejectWithMessage = () => {
    rejectCall();
    sendViaWsOrApi("Agora não posso atender. Ligo-te mais tarde.").catch(() => { });
  };

  const hangUp = () => {
    sendSignal({ type: "call-end" });
    endCall();
  };

  const toggleMute = () => {
    localStreamRef.current?.getAudioTracks().forEach((t) => { t.enabled = muted; });
    setMuted((m) => !m);
  };

  const toggleVideo = () => {
    localStreamRef.current?.getVideoTracks().forEach((t) => { t.enabled = videoOff; });
    setVideoOff((v) => !v);
  };

  const toggleSpeaker = () => {
    const audio = remoteAudioRef.current;
    if (audio && "setSinkId" in HTMLMediaElement.prototype) {
      (audio as any).setSinkId(speakerOn ? "" : "default").catch(() => { });
    }
    setSpeakerOn((s) => !s);
  };

  const flipCamera = async () => {
    if (!localStreamRef.current || callType !== "video") return;
    const videoTrack = localStreamRef.current.getVideoTracks()[0];
    if (!videoTrack) return;
    const newFacing = facingFront ? "environment" : "user";
    videoTrack.stop();
    try {
      const newStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: newFacing }, audio: false });
      const newVideoTrack = newStream.getVideoTracks()[0];
      const sender = pcRef.current?.getSenders().find((s) => s.track?.kind === "video");
      if (sender) await sender.replaceTrack(newVideoTrack);
      const audioTracks = localStreamRef.current.getAudioTracks();
      localStreamRef.current = new MediaStream([...audioTracks, newVideoTrack]);
      setFacingFront((f) => !f);
      bumpStream();
    } catch { /* sem câmara traseira ou permissão negada */ }
  };

  const formatDuration = (s: number) =>
    `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

  const MAX = { image: 25, video: 50, audio: 15, doc: 25 };

  const startLongPress = (msg: Message) => (e: React.PointerEvent) => {
    if (e.pointerType === "touch") return;
    if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    longPressActiveRef.current = false;
    longPressTimerRef.current = setTimeout(() => {
      longPressActiveRef.current = true;
      setContextMsg(msg);
    }, 500);
  };
  const startLongPressTouch = (msg: Message) => () => {
    if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    longPressActiveRef.current = false;
    longPressTimerRef.current = setTimeout(() => {
      longPressActiveRef.current = true;
      setContextMsg(msg);
    }, 500);
  };
  const cancelLongPress = () => {
    if (longPressTimerRef.current) { clearTimeout(longPressTimerRef.current); longPressTimerRef.current = null; }
  };

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard?.writeText(text);
      return true;
    } catch {
    }
    try {
      const el = document.createElement("textarea");
      el.value = text;
      el.style.position = "fixed";
      el.style.left = "-9999px";
      el.style.top = "0";
      document.body.appendChild(el);
      el.focus();
      el.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(el);
      return ok;
    } catch {
      return false;
    }
  };

  const handleDeleteMessage = async () => {
    if (!contextMsg) return;
    const msg = contextMsg;
    setContextMsg(null);
    setMessages((prev) => prev.map((m) => m.id === msg.id ? { ...m, deleted: true } : m));
    try {
      await messagesApi.deleteMessage(match.match_id, msg.id);
    } catch {
      setMessages((prev) => prev.map((m) => m.id === msg.id ? { ...m, deleted: false } : m));
      showSendError("Não foi possível apagar a mensagem.");
    }
  };

  const handleDeleteForMe = () => {
    if (!contextMsg) return;
    const id = contextMsg.id;
    setContextMsg(null);
    setHiddenMsgIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      try {
        localStorage.setItem(`angotinder_hidden_msgs_${match.match_id}`, JSON.stringify(Array.from(next)));
      } catch {
      }
      return next;
    });
  };

  const sendViaWsOrApi = async (textStr: string) => {
    const replyId = replyingTo?.id;
    setReplyingTo(null);
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: "text", text: textStr, reply_to: replyId }));
    } else {
      const msg = await (messagesApi as any).sendMessage(match.match_id, textStr, replyId);
      setMessages((m) => [...m, msg]);
      window.dispatchEvent(new Event("angotinder:new_message"));
    }
    setTimeout(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, 50);
  };

  const handleSend = async () => {
    if (!newMessage.trim()) return;
    const text = newMessage.trim();
    setNewMessage("");
    setReplyingTo(null);
    myTypingRef.current = false;
    if (typingTimeoutRef.current) { clearTimeout(typingTimeoutRef.current); typingTimeoutRef.current = null; }
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: "typing-stop" }));
    }
    try {
      await sendViaWsOrApi(text);
    } catch (err: any) {
      setNewMessage(text);
      showSendError(uploadErrorText(err));
    }
    setTimeout(() => {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
      inputRef.current?.focus();
    }, 50);
    setTimeout(() => inputRef.current?.focus(), 50);
  };

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget; // React clears currentTarget after the first await
    const picked = input.files?.[0];
    if (!picked) return;
    setUploading(true);
    try {
      // Shrink on the phone first: a 4 MB photo becomes ~400 KB, much faster on mobile data.
      const file = picked.type === "image/gif" ? picked : await compressImage(picked, 1600, 1600, 400);
      if (file.size > MAX.image * 1024 * 1024) {
        showSendError(`Imagem demasiado grande. Máximo ${MAX.image} MB.`);
        return;
      }
      const res = await messagesApi.uploadMedia(file, "image", 24);
      setNewMessage("");
      await sendViaWsOrApi(res.text);
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
    } catch (err: any) {
      showSendError(uploadErrorText(err));
    } finally {
      setUploading(false);
      input.value = "";
    }
  };

  const handleUploadVideo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX.video * 1024 * 1024) {
      showSendError(`Vídeo demasiado grande. Máximo ${MAX.video} MB.`);
      e.target.value = "";
      return;
    }
    setUploading(true);
    try {
      const res = await messagesApi.uploadMedia(file, "video", 48);
      await sendViaWsOrApi(res.text);
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
    } catch (err: any) {
      showSendError(uploadErrorText(err));
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handleUploadDoc = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX.doc * 1024 * 1024) {
      showSendError(`Documento demasiado grande. Máximo ${MAX.doc} MB.`);
      e.target.value = "";
      return;
    }
    setUploading(true);
    try {
      const res = await messagesApi.uploadMedia(file, "doc", 168);
      await sendViaWsOrApi(res.text);
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
    } catch (err: any) {
      showSendError(uploadErrorText(err));
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handleUploadMedia = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const isVideo = file.type.startsWith("video/");
    const type = isVideo ? "video" : "image";
    const maxMB = isVideo ? MAX.video : MAX.image;
    if (file.size > maxMB * 1024 * 1024) {
      showSendError(`${isVideo ? "Vídeo" : "Imagem"} demasiado grande. Máximo ${maxMB} MB.`);
      e.target.value = "";
      return;
    }
    setUploading(true);
    try {
      const res = await messagesApi.uploadMedia(file, type, isVideo ? 48 : 24);
      await sendViaWsOrApi(res.text);
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
    } catch (err: any) {
      showSendError(uploadErrorText(err));
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handleUploadAudioFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX.audio * 1024 * 1024) {
      showSendError(`Áudio demasiado grande. Máximo ${MAX.audio} MB.`);
      e.target.value = "";
      return;
    }
    setUploading(true);
    try {
      const res = await messagesApi.uploadMedia(file, "audio", 24);
      await sendViaWsOrApi(res.text);
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
    } catch (err: any) {
      showSendError(uploadErrorText(err));
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const startRecording = async () => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") return;
    if (recordingStartingRef.current) return;
    if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      showSendError("O teu browser não suporta gravação de áudio.");
      return;
    }
    recordingStartingRef.current = true;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/aac", "audio/ogg;codecs=opus"];
      const mimeType = candidates.find((t) => MediaRecorder.isTypeSupported(t)) || "";
      const rec = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recorderRef.current = rec;
      chunksRef.current = [];
      cancelRecordingRef.current = false;
      setIsRecording(true);
      setRecordingTime(0);
      recordingTimerRef.current = setInterval(() => setRecordingTime((t) => t + 1), 1000);
      rec.ondataavailable = (ev) => { if (ev.data.size > 0) chunksRef.current.push(ev.data); };
      rec.onstop = async () => {
        setIsRecording(false);
        if (recordingTimerRef.current) { clearInterval(recordingTimerRef.current); recordingTimerRef.current = null; }
        if (cancelRecordingRef.current) {
          cancelRecordingRef.current = false;
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        if (recordingTimeRef.current < 1) {
          showSendError("Gravação demasiado curta.");
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        if (chunksRef.current.length === 0) { stream.getTracks().forEach((t) => t.stop()); return; }
        // Use what the recorder actually produced (Safari/iPhone records AAC in MP4, not WebM).
        const actualType = (rec.mimeType || mimeType || chunksRef.current[0]?.type || "audio/mp4").split(";")[0];
        const ext = actualType.includes("webm") ? "webm" : actualType.includes("ogg") ? "ogg" : actualType.includes("aac") ? "aac" : "m4a";
        const blob = new Blob(chunksRef.current, { type: actualType });
        const file = new File([blob], `voice.${ext}`, { type: actualType });
        if (file.size > MAX.audio * 1024 * 1024) {
          showSendError(`Áudio demasiado grande. Máximo ${MAX.audio} MB.`);
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        setUploading(true);
        try {
          const res = await messagesApi.uploadMedia(file, "audio", 24);
          await sendViaWsOrApi(res.text);
          setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
        } catch (err: any) {
          showSendError(uploadErrorText(err));
        } finally {
          setUploading(false);
          stream.getTracks().forEach((t) => t.stop());
        }
      };
      rec.start();
      recordingStartingRef.current = false;
    } catch (err) {
      setIsRecording(false);
      recordingStartingRef.current = false;
      const name = err instanceof Error ? err.name : "";
      showSendError(
        name === "NotAllowedError" ? "Permite o acesso ao microfone nas definições do browser para gravar áudio."
        : name === "NotFoundError" ? "Não foi encontrado nenhum microfone."
        : "Não foi possível começar a gravar. Tenta outra vez."
      );
    }
  };

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
    setIsRecording(false);
    if (recordingTimerRef.current) { clearInterval(recordingTimerRef.current); recordingTimerRef.current = null; }
  };

  const visibleMessages = messages.filter((m) => !hiddenMsgIds.has(m.id));

  return (
    <div className="h-full min-h-0 flex flex-col bg-background relative overflow-hidden">

      {/* ââ Elementos de média SEMPRE no DOM para evitar timing issues ââ */}
      {/* O srcObject é gerido pelo useEffect central com retries */}
      <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />
      {/* Vídeo local: mostrado no overlay quando em chamada de vídeo */}
      <div ref={localPipBoundsRef} className="fixed inset-3 pointer-events-none" aria-hidden="true" />
      <motion.video
        ref={localVideoRef}
        autoPlay playsInline muted
        drag={callState === "connected"}
        dragConstraints={localPipBoundsRef}
        dragMomentum={false}
        className={`
          ${facingFront ? "mirror" : ""} object-cover bg-gray-900
          ${callState !== "idle" && callState !== "incoming" && callType === "video" && !callMinimized
            ? callState === "connected"
              ? "fixed top-28 right-4 z-[203] w-28 h-40 sm:w-36 sm:h-52 rounded-2xl shadow-2xl ring-1 ring-white/20 cursor-grab active:cursor-grabbing touch-none"
              : "fixed inset-0 z-[201] w-full h-full"
            : "hidden"}
          ${videoOff ? "opacity-0" : ""}
        `}
      />
      {/* Vídeo remoto: mostrado em full quando chamada de vídeo conectada */}
      <video
        ref={remoteVideoRef}
        autoPlay playsInline
        className={`
          object-cover
          ${callState === "connected" && callType === "video" && !callMinimized
            ? "fixed inset-0 z-[201] w-full h-full bg-black"
            : "hidden"}
        `}
      />

      {callMinimized && callState !== "idle" && (
        <button
          type="button"
          onClick={() => { setCallMinimized(false); setControlsVisible(true); }}
          className="relative z-20 flex-shrink-0 w-full bg-[#1DAA61] text-white text-sm font-semibold py-2 safe-top flex items-center justify-center gap-2"
        >
          <Phone className="w-4 h-4" />
          Toca para voltar à chamada
          {callState === "connected" && <span className="tabular-nums font-normal opacity-90">· {formatDuration(callDuration)}</span>}
        </button>
      )}

      {/* Header */}
      <div className="relative bg-background/95 backdrop-blur-md border-b border-border z-10 flex-shrink-0 safe-top">
        <div className="max-w-4xl mx-auto flex items-center gap-2 px-2 h-16">
          <button type="button" onClick={onBack} aria-label="Voltar" className="w-10 h-10 rounded-full flex items-center justify-center text-foreground/80 hover:bg-muted transition-colors flex-shrink-0">
            <ArrowLeft className="w-6 h-6" />
          </button>
          <button type="button" onClick={() => setShowProfile(true)} className="flex items-center gap-3 flex-1 min-w-0 text-left rounded-full pr-2 hover:bg-muted/60 transition-colors" aria-label={`Ver perfil de ${match.name}`}>
            <span className="w-10 h-10 rounded-full overflow-hidden flex-shrink-0">
              <Avatar photo={match.photos[0]} name={match.name} />
            </span>
            <span className="min-w-0">
              <span className="block font-semibold text-[16px] truncate text-foreground">{match.name}</span>
              <span className="block text-[12px] font-normal text-muted-foreground truncate">
                {connected ? "Toca para ver o perfil" : "A reconectar…"}
              </span>
            </span>
          </button>
          <button type="button" onClick={() => startCall("audio")} disabled={callState !== "idle"}
            title="Chamada de voz" aria-label="Chamada de voz"
            className="w-10 h-10 flex items-center justify-center rounded-full text-primary hover:bg-primary/10 transition-colors disabled:opacity-40 flex-shrink-0">
            <Phone className="w-[22px] h-[22px]" />
          </button>
          <button type="button" onClick={() => startCall("video")} disabled={callState !== "idle"}
            title="Chamada de vídeo" aria-label="Chamada de vídeo"
            className="w-10 h-10 flex items-center justify-center rounded-full text-primary hover:bg-primary/10 transition-colors disabled:opacity-40 flex-shrink-0">
            <Video className="w-[22px] h-[22px]" />
          </button>
        </div>
      </div>

      {/* Messages */}
      <div ref={messagesContainerRef} className="flex-1 min-h-0 overflow-y-auto p-4 relative z-10">
        <div className="max-w-4xl mx-auto space-y-3">
          <div className="text-center pt-4 pb-2">
            <div className="w-20 h-20 rounded-full overflow-hidden mx-auto mb-3 ring-2 ring-primary ring-offset-2 ring-offset-background">
              <Avatar photo={match.photos[0]} name={match.name} />
            </div>
            <p className="text-[13px] text-muted-foreground font-normal">Fizeste match com <span className="font-semibold text-foreground">{match.name}</span></p>
          </div>

          {/* Quebra-gelos — só aparecem quando a conversa está vazia */}
          {!loading && messages.length === 0 && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="text-center py-2 px-2"
            >
              <p className="text-[13px] font-semibold text-foreground mb-3">Sem saber o que dizer? Experimenta:</p>
              <div className="flex flex-wrap gap-2 justify-center">
                {[
                  `Olá ${match.name}! O que te trouxe ao AngoTinder? 😊`,
                  `Oi! Qual é o teu lugar favorito em Angola? 🌍`,
                  `Olá! Vi que tens interesses fixe. O que fazes nos fins de semana? ☀️`,
                  `${match.name}! Se pudesses viajar agora, para onde ias? ✈️`,
                  `Oi! Já fui ao match, agora preciso saber: qual é a tua música favorita? 🎵`,
                ].map((text) => (
                  <button
                    key={text}
                    onClick={() => {
                      setNewMessage(text);
                      setTimeout(() => inputRef.current?.focus(), 50);
                    }}
                    className="px-3.5 py-2 bg-card border border-border rounded-2xl text-[13px] font-medium text-left hover:border-primary/50 hover:bg-primary/5 transition-colors max-w-xs text-foreground"
                  >
                    {text}
                  </button>
                ))}
              </div>
            </motion.div>
          )}

          {loading && <p className="text-center text-muted-foreground font-medium text-sm">A carregar mensagens...</p>}

          {hasMore && !loading && (
            <div className="text-center py-2">
              <button
                onClick={async () => {
                  if (loadingMore || !messages.length) return;
                  setLoadingMore(true);
                  try {
                    const older = await messagesApi.getMessages(match.match_id, 60, messages[0].id);
                    setHasMore(older.length >= 60);
                    loadedOlderRef.current = true;
                    setMessages((prev) => [...older, ...prev]);
                  } catch { /* ignore */ } finally { setLoadingMore(false); }
                }}
                disabled={loadingMore}
                className="text-xs text-muted-foreground hover:text-primary font-bold px-4 py-2 rounded-full hover:bg-primary/10 transition-all disabled:opacity-50"
              >
                {loadingMore ? "A carregar..." : "↑ Mensagens anteriores"}
              </button>
            </div>
          )}

          {visibleMessages.map((msg, idx) => {
            const t = msg.text || "";
            const isImg = t.startsWith("img:");
            const isAud = t.startsWith("aud:");
            const isVid = t.startsWith("vid:");
            const isDoc = t.startsWith("doc:");
            const isMedia = isImg || isAud || isVid || isDoc;
            const rawStr = isMedia ? t.slice(4) : t;
            let mediaUrl = "";
            let docFilename = "documento";
            if (isImg || isAud || isVid) {
              mediaUrl = resolveMediaUrl(rawStr);
            } else if (isDoc) {
              const pipeIdx = rawStr.indexOf("|");
              if (pipeIdx >= 0) {
                mediaUrl = resolveMediaUrl(rawStr.slice(0, pipeIdx));
                docFilename = rawStr.slice(pipeIdx + 1);
              } else {
                mediaUrl = resolveMediaUrl(rawStr);
                docFilename = rawStr.split("/").pop() || "documento";
              }
            }
            const isOwn = msg.sender_id === userId;

            const prevMsg = idx > 0 ? visibleMessages[idx - 1] : null;
            const nextMsg = idx < visibleMessages.length - 1 ? visibleMessages[idx + 1] : null;
            const showDate = !prevMsg || !isSameDay(msg.created_at, prevMsg.created_at);
            const grouped = !!prevMsg && isSameGroup(msg, prevMsg);
            const isGroupEnd = !nextMsg || !isSameGroup(nextMsg, msg);

            return (
              <Fragment key={msg.id}>
                {showDate && (
                  <div className="text-center py-3">
                    <span className="text-xs bg-black/15 dark:bg-white/10 text-muted-foreground px-3 py-1 rounded-full font-bold">
                      {formatDateSeparator(msg.created_at)}
                    </span>
                  </div>
                )}
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: Math.min(idx * 0.015, 0.25) }}
                  className={`flex ${isOwn ? "justify-end" : "justify-start"} ${grouped ? "mt-0.5" : "mt-3"}`}
                  id={`msg-${msg.id}`}
                  onPointerDown={startLongPress(msg)}
                  onPointerUp={cancelLongPress}
                  onPointerMove={cancelLongPress}
                  onPointerCancel={cancelLongPress}
                  onTouchStart={startLongPressTouch(msg)}
                  onTouchEnd={cancelLongPress}
                  onTouchMove={cancelLongPress}
                  onDoubleClick={(e) => { e.preventDefault(); if (wsRef.current?.readyState === WebSocket.OPEN) { wsRef.current.send(JSON.stringify({ type: "reaction", message_id: msg.id, reaction: (msg as any).reaction === "❤️" ? null : "❤️" })); } }}
                  onContextMenu={(e) => { e.preventDefault(); setContextMsg(msg); }}
                >
                  <motion.div
                    drag="x" dragConstraints={{ left: 0, right: 0 }} dragElastic={0.15} dragDirectionLock
                    onDragEnd={(e, info) => { if (Math.abs(info.offset.x) > 50) { setReplyingTo(msg); setTimeout(() => inputRef.current?.focus(), 50); } }}
                    className={`relative max-w-[78%] rounded-[20px] px-3.5 py-2 select-none ${isOwn
                        ? `bg-primary text-white ${isGroupEnd ? "rounded-br-[4px]" : ""}`
                        : `bg-muted text-foreground ${isGroupEnd ? "rounded-bl-[4px]" : ""}`
                      }`}>
                    {(msg as any).reply_to && (
                      <div
                        className="mb-1.5 bg-black/20 dark:bg-white/10 rounded-lg p-2 border-l-2 border-current/40 text-xs opacity-90 cursor-pointer"
                        onClick={() => document.getElementById(`msg-${(msg as any).reply_to}`)?.scrollIntoView({ behavior: "smooth", block: "center" })}
                      >
                        {(() => {
                          const replied = messages.find(m => m.id === (msg as any).reply_to);
                          return replied ? (
                            <>
                              <span className="font-bold block mb-0.5">{replied.sender_id === userId ? "Tu" : match.name}</span>
                              <p className="truncate max-w-[200px]">{formatLastMessage(replied.text)}</p>
                            </>
                          ) : <span className="italic">Mensagem original</span>;
                        })()}
                      </div>
                    )}
                    {msg.deleted ? (
                      <p className={`text-xs italic ${isOwn ? "text-white/50" : "text-muted-foreground/60"}`}>🚫 Mensagem apagada</p>
                    ) : isImg ? (
                      <img
                        src={mediaUrl}
                        alt="imagem"
                        className="max-w-full rounded-xl cursor-pointer hover:opacity-90 active:opacity-80 transition-opacity"
                        onClick={() => setPreviewImg(mediaUrl)}
                        onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
                      />
                    ) : isAud ? (
                      <VoiceMessage src={mediaUrl} isOwn={isOwn} />
                    ) : isVid ? (
                      <VideoMessage src={mediaUrl} isOwn={isOwn} />
                    ) : isDoc ? (
                      <DocMessage url={mediaUrl} filename={docFilename} isOwn={isOwn} />
                    ) : (
                      <p className="font-medium leading-relaxed text-sm break-words">{msg.text}</p>
                    )}
                    {isGroupEnd && (
                      <div className={`flex items-center gap-1 mt-0.5 ${isOwn ? "justify-end" : "justify-start"}`}>
                        <span className={`text-[10px] font-bold ${isOwn ? "text-white/55" : "text-muted-foreground"}`}>
                          {new Date(msg.created_at).toLocaleTimeString("pt-PT", { hour: "2-digit", minute: "2-digit" })}
                        </span>
                        {isOwn && (() => {
                          const read = Boolean((msg as any).read_at) || (readUntilId > 0 && msg.id <= readUntilId);
                          return (
                            <CheckCheck
                              aria-label={read ? "Lida" : "Entregue"}
                              className={`w-4 h-4 transition-colors ${read ? "text-[#9fe0ff]" : "text-white/50"}`}
                            />
                          );
                        })()}
                      </div>
                    )}
                    {(msg as any).reaction && (
                      <div className={`absolute -bottom-3 ${isOwn ? "right-2" : "left-2"} bg-card border border-border rounded-full px-1.5 py-0.5 text-[10px] shadow-sm z-10 animate-in zoom-in`}>
                        {(msg as any).reaction}
                      </div>
                    )}
                  </motion.div>
                </motion.div>
              </Fragment>
            );
          })}
          {/* Typing indicator */}
          <AnimatePresence>
            {peerTyping && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 8 }}
                className="flex justify-start"
              >
                <div className="bg-muted rounded-[20px] rounded-bl-[4px] px-4 py-3 flex items-center gap-1.5">
                  {[0, 1, 2].map((i) => (
                    <motion.div
                      key={i}
                      className="w-2 h-2 bg-muted-foreground rounded-full"
                      animate={{ y: [0, -5, 0] }}
                      transition={{ duration: 0.6, repeat: Infinity, delay: i * 0.15 }}
                    />
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <div ref={bottomRef} />
        </div>
      </div>

      {/* Message Input */}
      <div className="relative border-t border-border bg-background/95 backdrop-blur-md z-10 flex-shrink-0 safe-bottom">
        {/* Reply Preview Banner */}
        <AnimatePresence>
          {replyingTo && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="bg-background border-b border-border px-4 py-2 flex items-center justify-between"
            >
              <div className="flex flex-col border-l-2 border-primary pl-3 min-w-0">
                <span className="text-xs font-bold text-secondary">
                  A responder a {replyingTo.sender_id === userId ? "ti mesmo" : match.name}
                </span>
                <span className="text-sm text-foreground/70 truncate max-w-[250px]">
                  {formatLastMessage(replyingTo.text)}
                </span>
              </div>
              <button onClick={() => setReplyingTo(null)} className="w-8 h-8 flex items-center justify-center text-muted-foreground hover:text-foreground rounded-full hover:bg-muted">
                <XIcon className="w-4 h-4" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Recording banner */}
        <AnimatePresence>
          {isRecording && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 6 }}
              className="flex items-center gap-3 px-4 py-2 bg-red-500/95 border-b border-red-400/30"
            >
              <div className="w-2.5 h-2.5 bg-white rounded-full animate-pulse flex-shrink-0" />
              <span className="text-white font-bold text-sm flex-1">
                A gravar... {Math.floor(recordingTime / 60)}:{String(recordingTime % 60).padStart(2, "0")}
              </span>
              <span className="text-white/70 text-xs">Solte para enviar</span>
              <button
                onPointerDown={(e) => { e.stopPropagation(); cancelRecordingRef.current = true; stopRecording(); }}
                className="w-7 h-7 flex items-center justify-center text-white/80 hover:text-white transition-colors"
              >
                <XIcon className="w-4 h-4" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="max-w-4xl mx-auto flex items-center gap-1.5 p-2.5">
          {/* Emoji button */}
          <div className="relative" ref={emojiContainerRef}>
            <button
              onClick={() => setShowEmojis((v) => !v)}
              className="w-10 h-10 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors rounded-full hover:bg-muted"
            >
              <Smile className="w-5 h-5" />
            </button>
            <AnimatePresence>
              {showEmojis && (
                <motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.93 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.93 }}
                  className="absolute bottom-12 left-0 bg-card rounded-2xl shadow-2xl border-2 border-primary/15 p-3 grid grid-cols-6 gap-1 z-30 w-60"
                >
                  {QUICK_EMOJIS.map((em) => (
                    <button
                      key={em}
                      onClick={() => { setNewMessage((m) => m + em); setShowEmojis(false); setTimeout(() => inputRef.current?.focus(), 30); }}
                      className="text-xl p-1.5 hover:bg-muted rounded-xl transition-colors text-center"
                    >
                      {em}
                    </button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Gallery/Vídeo — label direto, sem popup (funciona em iOS/Android) */}
          <label
            htmlFor="chatMediaInput"
            className={`w-10 h-10 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors rounded-full hover:bg-muted cursor-pointer flex-shrink-0 ${uploading ? "opacity-40 pointer-events-none" : ""}`}
            title="Foto ou Vídeo"
          >
            <ImageIcon className="w-5 h-5" />
          </label>
          <input id="chatMediaInput" type="file" accept="image/*,video/*" onChange={handleUploadMedia} className="hidden" />

          <label
            htmlFor="chatAudioInput"
            className={`w-10 h-10 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors rounded-full hover:bg-muted cursor-pointer flex-shrink-0 ${uploading ? "opacity-40 pointer-events-none" : ""}`}
            title="Áudio"
          >
            <Volume2 className="w-5 h-5" />
          </label>
          <input id="chatAudioInput" type="file" accept="audio/*" onChange={handleUploadAudioFile} className="hidden" />

          {/* Documento — label direto */}
          <label
            htmlFor="chatDocInputDirect"
            className={`w-10 h-10 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors rounded-full hover:bg-muted cursor-pointer flex-shrink-0 ${uploading ? "opacity-40 pointer-events-none" : ""}`}
            title="Documento"
          >
            <Paperclip className="w-5 h-5" />
          </label>
          <input id="chatDocInputDirect" type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.odt,.ods,.odp,.rtf,.txt,.csv,.epub,.zip,.rar,.7z" onChange={handleUploadDoc} className="hidden" />

          {/* Text input */}
          <Input
            ref={inputRef}
            value={newMessage}
            onChange={(e) => {
              setNewMessage(e.target.value);
              if (showEmojis) setShowEmojis(false);
              if (wsRef.current?.readyState === WebSocket.OPEN) {
                if (!myTypingRef.current) {
                  myTypingRef.current = true;
                  wsRef.current.send(JSON.stringify({ type: "typing" }));
                }
                if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
                typingTimeoutRef.current = setTimeout(() => {
                  myTypingRef.current = false;
                  if (wsRef.current?.readyState === WebSocket.OPEN) {
                    wsRef.current.send(JSON.stringify({ type: "typing-stop" }));
                  }
                }, 2000);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                myTypingRef.current = false;
                if (typingTimeoutRef.current) { clearTimeout(typingTimeoutRef.current); typingTimeoutRef.current = null; }
                handleSend();
              }
            }}
            placeholder={uploading ? "A enviar..." : "Mensagem"}
            disabled={uploading}
            className="flex-1 bg-input-background border-transparent rounded-full h-11 px-4 font-normal text-[16px] disabled:opacity-60 focus-visible:ring-offset-0"
          />

          {/* Send or Mic (dynamic) */}
          <AnimatePresence mode="wait">
            {newMessage.trim() ? (
              <motion.button
                key="send"
                initial={{ scale: 0.7, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.7, opacity: 0 }}
                onClick={handleSend}
                disabled={uploading}
                className="w-11 h-11 rounded-full bg-primary flex items-center justify-center shadow-lg flex-shrink-0 disabled:opacity-60"
              >
                <Send className="w-5 h-5 text-white" />
              </motion.button>
            ) : (
              <motion.button
                key="mic"
                initial={{ scale: 0.7, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.7, opacity: 0 }}
                onTouchStart={(e) => { e.preventDefault(); if (!uploading) startRecording(); }}
                onTouchEnd={(e) => { e.preventDefault(); stopRecording(); }}
                onTouchCancel={(e) => { e.preventDefault(); stopRecording(); }}
                onPointerDown={() => { if (!uploading) startRecording(); }}
                onPointerUp={stopRecording}
                onPointerCancel={stopRecording}
                onPointerLeave={stopRecording}
                disabled={uploading}
                className={`w-11 h-11 rounded-full flex items-center justify-center shadow-lg flex-shrink-0 transition-colors ${isRecording ? "bg-red-500 animate-pulse" : "bg-primary"
                  } disabled:opacity-60`}
              >
                <Mic className="w-5 h-5 text-white" />
              </motion.button>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Toast de erro de envio */}
      <AnimatePresence>
        {sendError && (
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 30 }}
            className="absolute bottom-20 left-1/2 -translate-x-1/2 z-50 bg-red-600 text-white px-4 py-2.5 rounded-2xl shadow-2xl flex items-center gap-2 text-sm font-bold max-w-xs text-center"
          >
            <span>{sendError}</span>
            <button onClick={() => setSendError(null)} className="ml-1 opacity-70 hover:opacity-100"><XIcon className="w-4 h-4" /></button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Menu de contexto (apagar mensagem) */}
      <AnimatePresence>
        {contextMsg && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[200] bg-black/40 flex items-end"
            onClick={() => setContextMsg(null)}
          >
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 28, stiffness: 320 }}
              className="w-full bg-card rounded-t-3xl shadow-2xl safe-bottom"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-12 h-1.5 bg-muted-foreground/20 rounded-full mx-auto mt-3 mb-1" />
              <div className="p-3">
                <div className="flex justify-between px-4 py-2 mb-3 bg-muted rounded-2xl">
                  {["❤️", "😂", "😮", "😢", "😡", "👍"].map(rx => (
                    <button key={rx} onClick={() => {
                      if (wsRef.current?.readyState === WebSocket.OPEN) {
                        wsRef.current.send(JSON.stringify({ type: "reaction", message_id: contextMsg.id, reaction: (contextMsg as any).reaction === rx ? null : rx }));
                      }
                      setContextMsg(null);
                    }}
                      className={`text-2xl hover:scale-125 transition-transform ${(contextMsg as any).reaction === rx ? "scale-125 drop-shadow-md" : ""}`}
                    >{rx}</button>
                  ))}
                </div>
                <button
                  onClick={() => {
                    setReplyingTo(contextMsg);
                    setContextMsg(null);
                    setTimeout(() => inputRef.current?.focus(), 50);
                  }}
                  className="w-full flex items-center gap-3 py-3.5 px-5 text-foreground hover:bg-muted rounded-2xl transition-colors font-bold text-left"
                >
                  <span className="text-lg">↩️</span>
                  <span>Responder</span>
                </button>
                <button
                  onClick={handleDeleteForMe}
                  className="w-full flex items-center gap-3 py-3.5 px-5 text-foreground hover:bg-muted rounded-2xl transition-colors font-bold text-left"
                >
                  <Trash2 className="w-5 h-5 flex-shrink-0" />
                  <span>Apagar para mim</span>
                </button>
                {contextMsg.sender_id === userId && !contextMsg.deleted && (
                  <button
                    onClick={handleDeleteMessage}
                    className="w-full flex items-center gap-3 py-3.5 px-5 text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 rounded-2xl transition-colors font-bold text-left"
                  >
                    <Trash2 className="w-5 h-5 flex-shrink-0" />
                    <span>Apagar para todos</span>
                  </button>
                )}
                {!contextMsg.deleted && contextMsg.text && !contextMsg.text.startsWith("aud:") && !contextMsg.text.startsWith("vid:") && !contextMsg.text.startsWith("doc:") && (
                  <button
                    onClick={() => {
                      const t = contextMsg.text.startsWith("img:") ? contextMsg.text.slice(4) : contextMsg.text;
                      copyText(t).then((ok) => {
                        if (!ok) showSendError("Não foi possível copiar.");
                        setContextMsg(null);
                      });
                    }}
                    className="w-full flex items-center gap-3 py-3.5 px-5 text-foreground hover:bg-muted rounded-2xl transition-colors font-bold text-left"
                  >
                    <span className="text-lg">📋</span>
                    <span>Copiar texto</span>
                  </button>
                )}
                <button
                  onClick={() => setContextMsg(null)}
                  className="w-full py-3.5 px-5 text-muted-foreground hover:bg-muted rounded-2xl transition-colors font-bold text-sm mt-1"
                >
                  Cancelar
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <ProfileModal open={showProfile} onClose={() => setShowProfile(false)} match={match} />

      {/* Image fullscreen preview */}
      <AnimatePresence>
        {previewImg && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] bg-black/96 flex items-center justify-center p-4"
            onClick={() => setPreviewImg(null)}
          >
            <button
              className="absolute top-4 right-4 w-10 h-10 bg-white/15 hover:bg-white/25 rounded-full flex items-center justify-center transition-colors"
              onClick={() => setPreviewImg(null)}
            >
              <XIcon className="w-5 h-5 text-white" />
            </button>
            <motion.img
              initial={{ scale: 0.9 }}
              animate={{ scale: 1 }}
              src={previewImg}
              alt="preview"
              className="max-w-full max-h-[88dvh] object-contain rounded-xl shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Chamada recebida com a conversa aberta */}
      <AnimatePresence>
        {callState === "incoming" && (
          <IncomingCallScreen
            call={{ matchId: match.match_id, callType, caller: { id: match.id, name: match.name, photos: match.photos } }}
            onAccept={() => acceptCall()}
            onDecline={rejectCall}
            onDeclineWithMessage={rejectWithMessage}
          />
        )}
      </AnimatePresence>

      {/* Ecrã de chamada (a chamar / a ligar / ligada / terminada) */}
      <AnimatePresence>
        {((callState === "calling" || callState === "connected") && !callMinimized) || callEnded ? (
          <CallScreen
            name={match.name}
            photo={match.photos[0] ? resolveMediaUrl(match.photos[0]) : ""}
            callType={callType}
            status={
              callEnded
                ? `${callEnded.label}${callEnded.duration ? ` · ${formatDuration(callEnded.duration)}` : ""}`
                : reconnecting ? "A religar…"
                : callState === "connected" ? formatDuration(callDuration)
                : answered ? "A ligar…"
                : "A chamar…"
            }
            ended={!!callEnded}
            showVideo={callType === "video" && !callEnded && (callState === "connected" || callState === "calling") && !videoOff}
            controlsVisible={controlsVisible || callType !== "video" || callState !== "connected"}
            onToggleControls={() => setControlsVisible((v) => !v)}
            muted={muted}
            speakerOn={speakerOn}
            videoOff={videoOff}
            onMinimize={() => setCallMinimized(true)}
            onToggleMute={toggleMute}
            onToggleSpeaker={toggleSpeaker}
            onToggleVideo={toggleVideo}
            onFlipCamera={flipCamera}
            onHangUp={hangUp}
          />
        ) : null}
      </AnimatePresence>
    </div>
  );
}

function ProfileModal({ open, onClose, match }: { open: boolean; onClose: () => void; match: Match }) {
  const [photoIdx, setPhotoIdx] = useState(0);
  if (!open) return null;
  const photos = match.photos || [];
  return (
    <div className="fixed inset-0 z-40 bg-black/80 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-card rounded-2xl max-w-sm w-full overflow-hidden shadow-2xl max-h-[90vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
        {/* Photos carousel */}
        <div className="relative h-80 flex-shrink-0 bg-black">
          {photos.length > 0 ? (
            <img src={resolveMediaUrl(photos[photoIdx])} alt={match.name} className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-6xl font-bold text-white bg-primary">
              {initialOf(match.name)}
            </div>
          )}
          {/* Photo nav dots */}
          {photos.length > 1 && (
            <div className="absolute bottom-3 left-0 right-0 flex justify-center gap-1.5">
              {photos.map((_, i) => (
                <button key={i} onClick={() => setPhotoIdx(i)}
                  className={`w-2 h-2 rounded-full transition-all ${i === photoIdx ? "bg-secondary w-4" : "bg-white/50"}`} />
              ))}
            </div>
          )}
          {/* Left/right tap */}
          {photos.length > 1 && (
            <>
              <button onClick={() => setPhotoIdx((i) => (i - 1 + photos.length) % photos.length)}
                className="absolute left-0 top-0 h-full w-1/3" />
              <button onClick={() => setPhotoIdx((i) => (i + 1) % photos.length)}
                className="absolute right-0 top-0 h-full w-1/3" />
            </>
          )}
          {/* Close */}
          <button onClick={onClose} className="absolute top-3 right-3 w-8 h-8 bg-black/60 rounded-full flex items-center justify-center text-white font-bold text-lg">×</button>
          {match.is_verified === 1 && (
            <div className="absolute top-3 left-3 bg-secondary px-2 py-0.5 rounded-full flex items-center gap-1">
              <Star className="w-3 h-3 text-black fill-black" />
              <span className="text-xs font-bold text-black">VIP</span>
            </div>
          )}
          <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 to-transparent p-4">
            <h3 className="font-bold text-2xl text-white">{match.name}{match.age ? `, ${match.age}` : ""}</h3>
            {match.location && <p className="text-white/70 text-sm flex items-center gap-1">📍 {match.location}</p>}
          </div>
        </div>
        {/* Info */}
        <div className="overflow-y-auto flex-1 p-5 space-y-3">
          {match.work && (
            <div className="flex items-center gap-2 text-sm">
              <span className="text-base">💼</span>
              <span className="font-bold">{match.work}</span>
            </div>
          )}
          {match.education && (
            <div className="flex items-center gap-2 text-sm">
              <span className="text-base">🎓</span>
              <span className="font-bold">{match.education}</span>
            </div>
          )}
          {match.hometown && (
            <div className="flex items-center gap-2 text-sm">
              <span className="text-base">🏠</span>
              <span className="font-bold">De {match.hometown}</span>
            </div>
          )}
          {match.bio && (
            <p className="text-sm text-foreground leading-relaxed border-t border-border pt-3">{match.bio}</p>
          )}
          {match.interests && match.interests.length > 0 && (
            <div className="flex flex-wrap gap-2 border-t border-border pt-3">
              {match.interests.map((interest) => (
                <span key={interest} className="px-3 py-1 bg-card text-foreground rounded-full text-xs font-medium border border-border">
                  {interest}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
function CallControl({ label, onClick, active = false, children }: {
  label: string; onClick: () => void; active?: boolean; children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-1.5 w-16">
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); onClick(); }}
        aria-label={label}
        aria-pressed={active}
        className={`w-14 h-14 rounded-full flex items-center justify-center transition-colors active:scale-95 ${
          active ? "bg-white text-[#111]" : "bg-white/15 text-white hover:bg-white/25"
        }`}
      >
        {children}
      </button>
      <span className="text-[11px] text-white/80 text-center leading-tight">{label}</span>
    </div>
  );
}

interface CallScreenProps {
  name: string;
  photo: string;
  callType: "audio" | "video";
  status: string;
  ended: boolean;
  showVideo: boolean;
  controlsVisible: boolean;
  onToggleControls: () => void;
  muted: boolean;
  speakerOn: boolean;
  videoOff: boolean;
  onMinimize: () => void;
  onToggleMute: () => void;
  onToggleSpeaker: () => void;
  onToggleVideo: () => void;
  onFlipCamera: () => void;
  onHangUp: () => void;
}

/** WhatsApp-style call screen. Video elements live outside (always mounted) and sit underneath. */
function CallScreen(p: CallScreenProps) {
  const isVideo = p.callType === "video";
  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label={`Chamada com ${p.name}`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={p.showVideo ? p.onToggleControls : undefined}
      className={`fixed inset-0 z-[202] flex flex-col text-white safe-top safe-bottom ${p.showVideo ? "" : "bg-[#0e0a0a]"}`}
    >
      {!p.showVideo && (
        <>
          {p.photo && <img src={p.photo} alt="" aria-hidden="true" className="absolute inset-0 w-full h-full object-cover blur-2xl scale-110 opacity-35" />}
          <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-black/30 to-black/85" />
        </>
      )}
      {p.showVideo && (
        <div className={`absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-black/60 to-transparent pointer-events-none transition-opacity ${p.controlsVisible ? "opacity-100" : "opacity-0"}`} />
      )}

      {/* Topo */}
      <div className={`relative flex items-center justify-between px-3 pt-3 transition-opacity ${p.controlsVisible ? "opacity-100" : "opacity-0 pointer-events-none"}`}>
        <button type="button" onClick={(e) => { e.stopPropagation(); p.onMinimize(); }} disabled={p.ended}
          aria-label="Minimizar chamada e voltar à conversa"
          className="w-11 h-11 rounded-full flex items-center justify-center hover:bg-white/10 disabled:opacity-0">
          <ChevronDown className="w-7 h-7" />
        </button>
        <span className="text-[13px] text-white/75 flex items-center gap-1.5">
          {isVideo ? <Video className="w-3.5 h-3.5" /> : <Phone className="w-3.5 h-3.5" />}
          Chamada de {isVideo ? "vídeo" : "voz"} AngoTinder
        </span>
        <span className="w-11" aria-hidden="true" />
      </div>

      {/* Nome e estado */}
      <div className={`relative flex flex-col items-center text-center px-6 transition-opacity ${p.showVideo ? "mt-2" : "mt-[10vh]"} ${p.controlsVisible ? "opacity-100" : "opacity-0"}`}>
        <h2 className={`font-display font-bold tracking-[-0.02em] leading-tight drop-shadow ${p.showVideo ? "text-[24px]" : "text-[32px]"}`}>{p.name}</h2>
        <p className={`mt-1 tabular-nums drop-shadow ${p.ended ? "text-white" : "text-white/80"}`} role="status" aria-live="polite">{p.status}</p>
        {!p.showVideo && (
          <div className="w-36 h-36 mt-10 rounded-full overflow-hidden ring-4 ring-white/15 bg-white/10 flex items-center justify-center text-5xl font-bold">
            {p.photo ? <img src={p.photo} alt="" className="w-full h-full object-cover" /> : initialOf(p.name)}
          </div>
        )}
        {isVideo && p.videoOff && !p.ended && (
          <p className="mt-4 text-sm text-white/75 flex items-center gap-1.5"><VideoOff className="w-4 h-4" /> A tua câmara está desligada</p>
        )}
      </div>

      <div className="flex-1" />

      {/* Controlos */}
      {!p.ended && (
        <div
          onClick={(e) => e.stopPropagation()}
          className={`relative mx-3 mb-4 rounded-[28px] bg-[#1f1b1b]/85 backdrop-blur-md px-3 pt-4 pb-3 transition-all duration-300 ${
            p.controlsVisible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-6 pointer-events-none"
          }`}
        >
          <div className="flex items-start justify-around">
            {isVideo ? (
              <CallControl label="Inverter" onClick={p.onFlipCamera}><RefreshCw className="w-6 h-6" /></CallControl>
            ) : (
              <CallControl label="Altifalante" onClick={p.onToggleSpeaker} active={p.speakerOn}><Volume2 className="w-6 h-6" /></CallControl>
            )}
            {isVideo ? (
              <CallControl label={p.videoOff ? "Ligar câmara" : "Câmara"} onClick={p.onToggleVideo} active={p.videoOff}>
                {p.videoOff ? <VideoOff className="w-6 h-6" /> : <Video className="w-6 h-6" />}
              </CallControl>
            ) : (
              <CallControl label="Conversa" onClick={p.onMinimize}><MessageCircle className="w-6 h-6" /></CallControl>
            )}
            <CallControl label={p.muted ? "Sem som" : "Silenciar"} onClick={p.onToggleMute} active={p.muted}>
              {p.muted ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
            </CallControl>
            <div className="flex flex-col items-center gap-1.5 w-16">
              <button type="button" onClick={(e) => { e.stopPropagation(); p.onHangUp(); }} aria-label="Desligar"
                className="w-14 h-14 rounded-full bg-[#F0383E] hover:bg-[#d92f35] flex items-center justify-center active:scale-95 transition-colors">
                <PhoneOff className="w-6 h-6" />
              </button>
              <span className="text-[11px] text-white/80">Desligar</span>
            </div>
          </div>
        </div>
      )}
    </motion.div>
  );
}

function DesktopPlaceholder() {
  const navigate = useNavigate();
  return (
    <div className="flex-1 flex flex-col items-center justify-center bg-background relative overflow-hidden">
      <div className="text-center px-8 relative z-10">
        <div className="w-20 h-20 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-5">
          <MessageCircle className="w-9 h-9 text-primary" />
        </div>
        <h2 className="font-display text-2xl font-bold tracking-[-0.02em] text-foreground mb-2">As tuas conversas</h2>
        <p className="text-muted-foreground font-normal mb-7">Escolhe um match à esquerda para continuar a conversa.</p>
        <button
          type="button"
          onClick={() => navigate("/discover")}
          className="h-11 px-6 bg-primary text-white font-semibold rounded-full hover:bg-primary/90 transition-colors"
        >
          Descobrir pessoas
        </button>
      </div>
    </div>
  );
}

function NavBtn({ icon, label, onClick, active }: { icon: React.ReactNode; label: string; onClick: () => void; active: boolean }) {
  return (
    <button onClick={onClick} className={`flex flex-col items-center gap-1.5 transition-colors ${active ? "text-primary" : "text-muted-foreground hover:text-primary"}`}>
      <div className={`p-3 rounded-2xl transition-colors ${active ? "bg-primary/10" : "hover:bg-muted"}`}>{icon}</div>
      <span className="text-xs font-bold">{label}</span>
    </button>
  );
}

/** Upload error text users can act on. Safari reports network failures as "Load failed". */
function uploadErrorText(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err ?? "");
  if (/load failed|failed to fetch|networkerror|network request failed/i.test(msg)) {
    return "Não foi possível enviar. Verifica a ligação à internet e tenta outra vez.";
  }
  if (msg.startsWith("TIMEOUT")) return "O envio demorou demasiado. Tenta outra vez.";
  try {
    const detail = JSON.parse(msg).detail;
    if (typeof detail === "string") return detail;
  } catch { /* not JSON */ }
  return "Não foi possível enviar o ficheiro. Tenta outra vez.";
}

function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => typeof window !== "undefined" && window.matchMedia(query).matches);
  useEffect(() => {
    const mql = window.matchMedia(query);
    const onChange = () => setMatches(mql.matches);
    onChange();
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, [query]);
  return matches;
}

export function TelaChat() {
  const location = useLocation();
  const navState = location.state as {
    matchId?: string;
    matchedProfile?: { id: string; name: string; photos: string[]; age?: number; location?: string };
  } | null;

  const initialMatch: Match | null = navState?.matchId && navState?.matchedProfile
    ? {
      match_id: navState.matchId,
      matched_at: new Date().toISOString(),
      id: navState.matchedProfile.id,
      name: navState.matchedProfile.name,
      age: navState.matchedProfile.age || 0,
      location: navState.matchedProfile.location || "",
      photos: navState.matchedProfile.photos || [],
    }
    : null;

  const [selectedMatch, setSelectedMatch] = useState<Match | null>(initialMatch);
  const isDesktop = useMediaQuery("(min-width: 768px)");

  // Desktop: layout 2 colunas (lista esquerda + conversa direita)
  return (
    <div className="flex h-[100dvh] overflow-hidden">
      {/* Coluna esquerda â lista de matches
          Mobile sem match: ocupa tudo | Mobile com match: esconde
          Desktop: sempre sidebar fixa (w-80 / w-96) */}
      <div className={`
        flex flex-col flex-shrink-0 min-h-0
        border-r border-border
        ${selectedMatch
          ? "hidden md:flex md:w-80 lg:w-96"
          : "w-full md:w-80 lg:w-96"}
      `}>
        <ChatList
          onSelectMatch={setSelectedMatch}
          autoOpenMatchId={navState?.matchId}
          selectedMatchId={selectedMatch?.match_id}
          hideMobileNav={!!selectedMatch}
        />
      </div>

      {/* Coluna direita: conversa activa (mobile: ecrã inteiro) ou placeholder no desktop.
          A conversa é montada UMA só vez — montá-la duas vezes (mobile + desktop escondido)
          abria dois WebSockets e duplicava mensagens e chamadas. */}
      {selectedMatch ? (
        <div className="flex flex-1 flex-col min-w-0 min-h-0">
          <ChatConversation key={selectedMatch.match_id} match={selectedMatch} onBack={() => setSelectedMatch(null)} />
        </div>
      ) : isDesktop ? (
        <div className="flex flex-1 flex-col min-w-0 min-h-0">
          <DesktopPlaceholder />
        </div>
      ) : null}
    </div>
  );
}
