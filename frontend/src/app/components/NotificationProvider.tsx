import { useEffect, useRef, useState, useCallback } from "react";
import { initialOf } from "../utils/initials";
import { useNavigate } from "react-router";
import { motion, AnimatePresence } from "motion/react";
import { Heart, MessageCircle, X, Megaphone, UserPlus, UserCheck } from "lucide-react";
import { createNotificationSocket, resolveMediaUrl, getToken, messagesApi } from "../api";
import { IncomingCallScreen, IncomingCall } from "./IncomingCallScreen";
import { openChat, requestAutoAnswer } from "../callSession";
import { useApp } from "../context";

interface MatchNotif {
  id: string;
  match_id: string;
  user: { id: string; name: string; photos: string[] };
}

interface BroadcastNotif {
  id: string;
  title: string;
  message: string;
}

interface FollowerNotif {
  id: string;
  userId: string;
  name: string;
}

interface FriendNotif {
  id: string;
  type: "friend_request" | "friend_accepted";
  name: string;
  photo?: string;
  request_id?: number;
  match_id?: string;
}

export function NotificationProvider({ children }: { children: React.ReactNode }) {
  const { isLoggedIn, userId } = useApp();
  const navigate = useNavigate();
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pingRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [matchNotifs, setMatchNotifs] = useState<MatchNotif[]>([]);
  const [broadcastNotif, setBroadcastNotif] = useState<BroadcastNotif | null>(null);
  const [incomingCall, setIncomingCall] = useState<IncomingCall | null>(null);

  const acceptIncoming = () => {
    if (!incomingCall) return;
    const { matchId, callType, caller } = incomingCall;
    setIncomingCall(null);
    requestAutoAnswer(matchId, callType);
    navigate("/chat", { state: { matchId, matchedProfile: { id: caller.id, name: caller.name, photos: caller.photos } } });
  };

  const declineIncoming = (withMessage: boolean) => {
    if (!incomingCall) return;
    const { matchId } = incomingCall;
    setIncomingCall(null);
    messagesApi.callSignal(matchId, "call-reject").catch(() => {});
    if (withMessage) {
      messagesApi.sendMessage(matchId, "Agora não posso atender. Ligo-te mais tarde.").catch(() => {});
    }
  };
  const [followerNotif, setFollowerNotif] = useState<FollowerNotif | null>(null);
  const [friendNotif, setFriendNotif] = useState<FriendNotif | null>(null);

  const dismiss = useCallback((id: string) => {
    setMatchNotifs((n) => n.filter((x) => x.id !== id));
  }, []);

  useEffect(() => {
    if (!isLoggedIn || !userId) return;

    let active = true;

    const connect = () => {
      // Without a token the server rejects the socket (403); don't loop reconnecting.
      if (!active || !getToken()) return;
      try {
        const ws = createNotificationSocket();
        wsRef.current = ws;

        if (pingRef.current) { clearInterval(pingRef.current); pingRef.current = null; }
        ws.onopen = () => {
          if (!active) return;
          pingRef.current = setInterval(() => {
            try {
              if (ws.readyState === WebSocket.OPEN) ws.send("ping");
            } catch { /* ignore */ }
          }, 25000);
        };

        ws.onmessage = (event) => {
          try {
            const payload = JSON.parse(event.data);
            if (payload.type === "new_match") {
              const notif: MatchNotif = {
                id: `${payload.match_id}-${Date.now()}`,
                match_id: payload.match_id,
                user: payload.user,
              };
              // The swipe screen shows its own full-screen match moment; only toast
              // when that moment is not already on screen (e.g. the other person swiped).
              setTimeout(() => {
                if (document.getElementById("match-title")) return;
                setMatchNotifs((n) => [notif, ...n].slice(0, 3));
                setTimeout(() => dismiss(notif.id), 8000);
              }, 700);
              // Dispatch event so ChatList can refresh instantly
              window.dispatchEvent(new Event("angotinder:new_match"));
            }
            if (payload.type === "new_message") {
              window.dispatchEvent(new Event("angotinder:new_message"));
            }
            if (payload.type === "unmatch") {
              window.dispatchEvent(new CustomEvent("angotinder:unmatch", { detail: { matchId: payload.match_id } }));
              window.dispatchEvent(new Event("angotinder:new_message"));
            }
            if (payload.type === "new_user") {
              window.dispatchEvent(new CustomEvent("angotinder:new_user", { detail: { userId: payload.user_id } }));
            }
            if (payload.type === "user_online") {
              window.dispatchEvent(new CustomEvent("angotinder:user_online", { detail: { userId: payload.user_id } }));
            }
            if (payload.type === "user_offline") {
              window.dispatchEvent(new CustomEvent("angotinder:user_offline", { detail: { userId: payload.user_id } }));
            }
            if (payload.type === "friend_request") {
              const notif: FriendNotif = {
                id: `fr-${Date.now()}`,
                type: "friend_request",
                name: payload.name || "Alguém",
                photo: payload.photos?.[0],
                request_id: payload.request_id,
              };
              setFriendNotif(notif);
              setTimeout(() => setFriendNotif(null), 8000);
              window.dispatchEvent(new Event("angotinder:friend_request"));
            }
            if (payload.type === "friend_accepted") {
              const notif: FriendNotif = {
                id: `fa-${Date.now()}`,
                type: "friend_accepted",
                name: payload.user?.name || "Alguém",
                photo: payload.user?.photos?.[0],
                match_id: payload.match_id,
              };
              setFriendNotif(notif);
              setTimeout(() => setFriendNotif(null), 8000);
              window.dispatchEvent(new Event("angotinder:friend_accepted"));
              window.dispatchEvent(new Event("angotinder:new_match"));
            }
            if (payload.type === "new_follower") {
              const notif: FollowerNotif = {
                id: `fl-${Date.now()}`,
                userId: payload.user_id,
                name: payload.name || "Alguém",
              };
              setFollowerNotif(notif);
              setTimeout(() => setFollowerNotif(null), 6000);
            }
            if (payload.type === "incoming_call") {
              // The open conversation already shows its own ringing screen for this match.
              if (openChat.matchId === payload.match_id) return;
              setIncomingCall({
                matchId: payload.match_id,
                callType: payload.call_type === "video" ? "video" : "audio",
                caller: { id: payload.caller?.id, name: payload.caller?.name || "Match", photos: payload.caller?.photos || [] },
              });
              return;
            }
            if (payload.type === "call_cancelled") {
              setIncomingCall((c) => (c && c.matchId === payload.match_id ? null : c));
              return;
            }
            if (payload.type === "support_reply" || payload.type === "support_ticket") {
              const isReply = payload.type === "support_reply";
              setBroadcastNotif({
                id: `sup-${Date.now()}`,
                title: isReply ? (payload.title || "Resposta da equipa AngoTinder") : "Novo pedido de ajuda",
                message: isReply ? (payload.message || "") : `${payload.name || "Alguém"}: ${payload.subject || ""}`,
              });
              setTimeout(() => setBroadcastNotif(null), 10000);
              window.dispatchEvent(new CustomEvent(`angotinder:${payload.type}`, { detail: payload }));
            }
            if (payload.type === "admin_broadcast") {
              const notif: BroadcastNotif = {
                id: `bc-${Date.now()}`,
                title: payload.title || "AngoTinder",
                message: payload.message || "",
              };
              setBroadcastNotif(notif);
              setTimeout(() => setBroadcastNotif(null), 10000);
            }
          } catch { /* ignore */ }
        };

        ws.onclose = () => {
          if (!active) return;
          if (pingRef.current) { clearInterval(pingRef.current); pingRef.current = null; }
          reconnectRef.current = setTimeout(() => { if (active) connect(); }, 4000);
        };
        ws.onerror = () => ws.close();
      } catch { /* ignore */ }
    };

    connect();

    return () => {
      active = false;
      if (reconnectRef.current) clearTimeout(reconnectRef.current);
      if (pingRef.current) { clearInterval(pingRef.current); pingRef.current = null; }
      wsRef.current?.close();
    };
  }, [isLoggedIn, userId, dismiss]);

  return (
    <>
      {children}

      <AnimatePresence>
        {incomingCall && (
          <IncomingCallScreen
            call={incomingCall}
            onAccept={acceptIncoming}
            onDecline={() => declineIncoming(false)}
            onDeclineWithMessage={() => declineIncoming(true)}
          />
        )}
      </AnimatePresence>

      {/* Admin broadcast banner */}
      <AnimatePresence>
        {broadcastNotif && (
          <motion.div
            key={broadcastNotif.id}
            initial={{ opacity: 0, y: -80 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -80 }}
            transition={{ type: "spring", stiffness: 350, damping: 28 }}
            className="fixed top-4 left-0 right-0 z-[201] flex justify-center px-4 pointer-events-auto"
          >
            <div className="w-full max-w-sm bg-card text-foreground rounded-2xl shadow-[0_12px_32px_-12px_rgba(28,23,18,0.35)] border border-border px-4 py-3 flex items-center gap-3">
              <div className="w-9 h-9 bg-primary/10 rounded-full flex items-center justify-center flex-shrink-0">
                <Megaphone className="w-4 h-4 text-primary" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-foreground font-semibold text-sm">{broadcastNotif.title}</p>
                <p className="text-muted-foreground text-[13px] mt-0.5 leading-snug">{broadcastNotif.message}</p>
              </div>
              <button
                onClick={() => setBroadcastNotif(null)}
                aria-label="Fechar" className="w-8 h-8 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted flex-shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Follower notification */}
      <AnimatePresence>
        {followerNotif && (
          <motion.div
            key={followerNotif.id}
            initial={{ opacity: 0, y: -80 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -80 }}
            transition={{ type: "spring", stiffness: 350, damping: 28 }}
            className="fixed top-4 left-0 right-0 z-[202] flex justify-center px-4 pointer-events-auto"
          >
            <div className="w-full max-w-sm bg-card text-foreground rounded-2xl shadow-[0_12px_32px_-12px_rgba(28,23,18,0.35)] border border-border px-4 py-3 flex items-center gap-3">
              <div className="w-9 h-9 bg-primary/10 rounded-full flex items-center justify-center flex-shrink-0">
                <UserPlus className="w-4 h-4 text-primary" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-foreground font-semibold text-sm">Novo seguidor!</p>
                <p className="text-muted-foreground text-[13px] mt-0.5">{followerNotif.name} começou a seguir-te</p>
              </div>
              <button
                onClick={() => setFollowerNotif(null)}
                aria-label="Fechar" className="w-8 h-8 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted flex-shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Friend request / accepted notifications */}
      <AnimatePresence>
        {friendNotif && (
          <motion.div
            key={friendNotif.id}
            initial={{ opacity: 0, y: -80 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -80 }}
            transition={{ type: "spring", stiffness: 350, damping: 28 }}
            className="fixed top-4 left-0 right-0 z-[203] flex justify-center px-4 pointer-events-auto"
          >
            <div className="w-full max-w-sm bg-card text-foreground rounded-2xl shadow-[0_12px_32px_-12px_rgba(28,23,18,0.35)] border border-border px-4 py-3 flex items-center gap-3">
              <div className="w-10 h-10 rounded-full overflow-hidden flex-shrink-0">
                {friendNotif.photo ? (
                  <img src={resolveMediaUrl(friendNotif.photo)} alt={friendNotif.name} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full bg-primary/10 flex items-center justify-center">
                    {friendNotif.type === "friend_accepted"
                      ? <UserCheck className="w-5 h-5 text-primary" />
                      : <UserPlus className="w-5 h-5 text-primary" />
                    }
                  </div>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-foreground font-semibold text-sm">
                  {friendNotif.type === "friend_accepted" ? "Pedido aceite!" : "Novo pedido de amizade!"}
                </p>
                <p className="text-muted-foreground text-[13px] mt-0.5 truncate">
                  {friendNotif.type === "friend_accepted"
                    ? `${friendNotif.name} aceitou o teu pedido`
                    : `${friendNotif.name} quer ser teu amigo`}
                </p>
              </div>
              <div className="flex gap-1.5 flex-shrink-0">
                <button
                  onClick={() => { setFriendNotif(null); navigate("/friends"); }}
                  className="h-9 px-3.5 bg-primary text-white rounded-full text-sm font-semibold hover:bg-primary/90 transition-colors"
                  title="Ver"
                >
                  Ver
                </button>
                <button
                  onClick={() => setFriendNotif(null)}
                  aria-label="Fechar"
                  className="w-9 h-9 rounded-full flex items-center justify-center text-muted-foreground hover:bg-muted transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Match notifications — visible on any screen */}
      <div className="fixed top-4 left-0 right-0 z-[200] flex flex-col items-center gap-2 px-4 pointer-events-none">
        <AnimatePresence>
          {matchNotifs.map((notif) => (
            <motion.div
              key={notif.id}
              initial={{ opacity: 0, y: -60, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -40, scale: 0.9 }}
              transition={{ type: "spring", stiffness: 400, damping: 30 }}
              className="w-full max-w-sm pointer-events-auto"
            >
              <div>
                <div className="bg-card text-foreground border border-border rounded-2xl shadow-[0_12px_32px_-12px_rgba(28,23,18,0.35)] px-3 py-3 flex items-center gap-3">
                  {/* Avatar */}
                  <div className="w-12 h-12 rounded-full overflow-hidden ring-2 ring-primary ring-offset-2 ring-offset-card flex-shrink-0">
                    {notif.user.photos[0] ? (
                      <img src={resolveMediaUrl(notif.user.photos[0])} alt={notif.user.name} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full bg-[#CE1126] flex items-center justify-center text-white font-bold text-lg">
                        {initialOf(notif.user.name)}
                      </div>
                    )}
                  </div>

                  {/* Text */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1 mb-0.5">
                      <Heart className="w-3.5 h-3.5 text-primary fill-primary flex-shrink-0" />
                      <p className="text-primary font-semibold text-xs">Novo match</p>
                    </div>
                    <p className="text-foreground font-semibold text-sm truncate">Tu e {notif.user.name} gostaram um do outro</p>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    <button
                      onClick={() => {
                        dismiss(notif.id);
                        navigate("/chat", {
                          state: {
                            matchId: notif.match_id,
                            matchedProfile: { id: notif.user.id, name: notif.user.name, photos: notif.user.photos },
                          },
                        });
                      }}
                      className="w-9 h-9 bg-primary rounded-full flex items-center justify-center hover:bg-primary/90 transition-colors"
                      title="Ver conversa"
                      aria-label="Ver conversa"
                    >
                      <MessageCircle className="w-4 h-4 text-white" />
                    </button>
                    <button
                      onClick={() => dismiss(notif.id)}
                      className="w-9 h-9 rounded-full flex items-center justify-center text-muted-foreground hover:bg-muted transition-colors"
                      title="Fechar"
                      aria-label="Fechar"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </>
  );
}
