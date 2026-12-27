import { motion } from "motion/react";
import { nameIndex } from "../utils/initials";
import { Heart, MessageCircle, X } from "lucide-react";
import { Button } from "./ui/button";

interface MatchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSendMessage: () => void;
  matchedProfile: { name: string; photo: string };
  userPhoto: string;
}

function Avatar({ photo, name }: { photo: string; name: string }) {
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
    return <img src={photo} alt={name} className="w-full h-full object-cover" />;
  }

  return (
    <div className="w-full h-full flex items-center justify-center text-3xl font-bold text-white" style={{ backgroundColor: bg }}>
      {initials || "?"}
    </div>
  );
}

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

export function MatchModal({ isOpen, onClose, onSendMessage, matchedProfile, userPhoto }: MatchModalProps) {
  if (!isOpen) return null;
  const firstName = matchedProfile.name.split(" ")[0] || matchedProfile.name;

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-labelledby="match-title"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3 }}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center px-6 safe-top safe-bottom overflow-hidden"
    >
      {/* Fundo: a foto do match desfocada, escurecida */}
      <div className="absolute inset-0 bg-[#140a0b]" onClick={onClose} />
      {matchedProfile.photo && (
        <motion.img
          src={matchedProfile.photo}
          alt=""
          aria-hidden="true"
          initial={{ scale: 1.2, opacity: 0 }}
          animate={{ scale: 1.05, opacity: 0.45 }}
          transition={{ duration: 1.2, ease: EASE_OUT }}
          className="absolute inset-0 w-full h-full object-cover blur-2xl pointer-events-none"
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-b from-black/30 via-black/50 to-black/85 pointer-events-none" />

      <button
        type="button"
        onClick={onClose}
        aria-label="Fechar"
        className="absolute top-4 right-4 z-10 w-11 h-11 rounded-full flex items-center justify-center text-white/80 hover:text-white hover:bg-white/10 transition-colors"
        style={{ marginTop: "env(safe-area-inset-top)" }}
      >
        <X className="w-6 h-6" />
      </button>

      <div className="relative w-full max-w-sm text-center">
        <motion.h1
          id="match-title"
          initial={{ opacity: 0, y: 24, filter: "blur(8px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          transition={{ duration: 0.7, delay: 0.15, ease: EASE_OUT }}
          className="font-display text-[52px] leading-[0.95] font-extrabold tracking-[-0.035em] text-white"
        >
          É um <span className="text-secondary">match!</span>
        </motion.h1>
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.45, duration: 0.5 }}
          className="text-white/80 mt-3 text-[16px] font-normal"
        >
          Tu e {firstName} gostaram um do outro.
        </motion.p>

        <div className="relative flex items-center justify-center my-10 h-40">
          <motion.div
            initial={{ x: -60, opacity: 0, rotate: -12 }}
            animate={{ x: 18, opacity: 1, rotate: -6 }}
            transition={{ delay: 0.3, duration: 0.8, ease: EASE_OUT }}
            className="w-36 h-36 rounded-full overflow-hidden ring-4 ring-white shadow-[0_20px_40px_-12px_rgba(0,0,0,0.6)]"
          >
            <Avatar photo={userPhoto} name="Eu" />
          </motion.div>
          <motion.div
            initial={{ x: 60, opacity: 0, rotate: 12 }}
            animate={{ x: -18, opacity: 1, rotate: 6 }}
            transition={{ delay: 0.3, duration: 0.8, ease: EASE_OUT }}
            className="w-36 h-36 rounded-full overflow-hidden ring-4 ring-white shadow-[0_20px_40px_-12px_rgba(0,0,0,0.6)]"
          >
            <Avatar photo={matchedProfile.photo} name={matchedProfile.name} />
          </motion.div>
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ delay: 0.75, type: "spring", stiffness: 420, damping: 16 }}
            className="absolute bottom-0 left-1/2 -translate-x-1/2 w-12 h-12 rounded-full bg-primary ring-4 ring-[#140a0b] flex items-center justify-center"
          >
            <Heart className="w-6 h-6 text-white fill-white" />
          </motion.div>
        </div>

        <motion.div
          initial={{ y: 24, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.6, duration: 0.6, ease: EASE_OUT }}
          className="space-y-2.5"
        >
          <Button
            onClick={onSendMessage}
            className="w-full h-12 rounded-full text-[16px] font-semibold flex items-center justify-center gap-2"
          >
            <MessageCircle className="w-5 h-5" />
            Enviar mensagem a {firstName}
          </Button>
          <Button
            onClick={onClose}
            variant="ghost"
            className="w-full h-12 rounded-full text-white hover:bg-white/10 hover:text-white text-[16px] font-semibold"
          >
            Continuar a descobrir
          </Button>
        </motion.div>
      </div>
    </motion.div>
  );
}
