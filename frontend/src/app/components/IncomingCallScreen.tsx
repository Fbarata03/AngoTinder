import { useEffect } from "react";
import { initialOf } from "../utils/initials";
import { motion } from "motion/react";
import { Phone, PhoneOff, Video, MessageSquare } from "lucide-react";
import { resolveMediaUrl } from "../api";
import { playRingtone } from "../callTones";

export interface IncomingCall {
  matchId: string;
  callType: "audio" | "video";
  caller: { id: string; name: string; photos: string[] };
}

interface Props {
  call: IncomingCall;
  onAccept: () => void;
  onDecline: () => void;
  onDeclineWithMessage: () => void;
}

/** Full-screen ringing screen shown on top of any page. */
export function IncomingCallScreen({ call, onAccept, onDecline, onDeclineWithMessage }: Props) {
  useEffect(() => playRingtone(), []);
  const photo = call.caller.photos[0] ? resolveMediaUrl(call.caller.photos[0]) : "";
  const isVideo = call.callType === "video";

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label={`Chamada de ${call.caller.name}`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[300] flex flex-col items-center text-white bg-[#0e0a0a] overflow-hidden safe-top safe-bottom"
    >
      {photo && <img src={photo} alt="" aria-hidden="true" className="absolute inset-0 w-full h-full object-cover blur-2xl scale-110 opacity-40" />}
      <div className="absolute inset-0 bg-gradient-to-b from-black/40 via-black/30 to-black/80" />

      <div className="relative flex-1 flex flex-col items-center pt-[14vh] px-6 text-center">
        <p className="text-white/75 text-[15px] font-medium flex items-center gap-1.5">
          {isVideo ? <Video className="w-4 h-4" /> : <Phone className="w-4 h-4" />}
          AngoTinder · chamada de {isVideo ? "vídeo" : "voz"}
        </p>
        <h2 className="font-display text-[34px] font-bold tracking-[-0.02em] mt-3 leading-tight">{call.caller.name}</h2>
        <p className="text-white/70 mt-1">A chamar…</p>
        <div className="relative mt-10">
          <span className="absolute inset-0 rounded-full bg-white/20 animate-ping" aria-hidden="true" />
          <div className="relative w-32 h-32 rounded-full overflow-hidden ring-4 ring-white/20 bg-white/10 flex items-center justify-center text-4xl font-bold">
            {photo ? <img src={photo} alt="" className="w-full h-full object-cover" /> : initialOf(call.caller.name)}
          </div>
        </div>
      </div>

      <div className="relative w-full max-w-sm px-10 pb-12">
        <button
          type="button"
          onClick={onDeclineWithMessage}
          className="mx-auto mb-10 flex items-center gap-2 text-white/85 text-sm font-medium px-4 h-10 rounded-full bg-white/10 hover:bg-white/15"
        >
          <MessageSquare className="w-4 h-4" /> Recusar com mensagem
        </button>
        <div className="flex items-start justify-between">
          <div className="flex flex-col items-center gap-2">
            <button type="button" onClick={onDecline} aria-label="Recusar chamada"
              className="w-[72px] h-[72px] rounded-full bg-[#F0383E] flex items-center justify-center shadow-lg active:scale-95 transition-transform">
              <PhoneOff className="w-8 h-8" />
            </button>
            <span className="text-sm text-white/85">Recusar</span>
          </div>
          <div className="flex flex-col items-center gap-2">
            <motion.button type="button" onClick={onAccept} aria-label="Atender chamada"
              animate={{ y: [0, -6, 0] }} transition={{ duration: 1.2, repeat: Infinity, ease: "easeInOut" }}
              className="w-[72px] h-[72px] rounded-full bg-[#1DAA61] flex items-center justify-center shadow-lg active:scale-95">
              {isVideo ? <Video className="w-8 h-8" /> : <Phone className="w-8 h-8" />}
            </motion.button>
            <span className="text-sm text-white/85">Atender</span>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
