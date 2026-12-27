// Shared call bookkeeping between the global incoming-call screen (NotificationProvider)
// and the open conversation (TelaChat). Module state is enough: one tab, one call.

/** match_id of the conversation currently mounted, so the global screen doesn't ring twice. */
export const openChat: { matchId: string | null } = { matchId: null };

/** Set when the user answers from the global screen; the conversation reads it on mount. */
let pendingAnswer: { matchId: string; callType: "audio" | "video"; at: number } | null = null;
const PENDING_ANSWER_TTL_MS = 20000;

export function requestAutoAnswer(matchId: string, callType: "audio" | "video") {
  pendingAnswer = { matchId, callType, at: Date.now() };
}

/** Read without consuming: React StrictMode runs state initializers twice in dev. */
export function peekAutoAnswer(matchId: string): "audio" | "video" | null {
  if (!pendingAnswer || pendingAnswer.matchId !== matchId) return null;
  if (Date.now() - pendingAnswer.at > PENDING_ANSWER_TTL_MS) { pendingAnswer = null; return null; }
  return pendingAnswer.callType;
}

export function clearAutoAnswer(matchId: string) {
  if (pendingAnswer?.matchId === matchId) pendingAnswer = null;
}
