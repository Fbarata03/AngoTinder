import { Flame, MessageCircle, Users, Phone, Settings } from "lucide-react";
import { useNavigate } from "react-router";

type ActivePage = "descobrir" | "chats" | "contacts" | "calls" | "settings";

interface BottomNavProps {
  active: ActivePage;
  chatBadge?: string;
  className?: string;
  /** Render in the flow (e.g. at the bottom of the desktop chat sidebar) instead of fixed to the viewport. */
  inline?: boolean;
}

export function BottomNav({ active, chatBadge, className = "", inline = false }: BottomNavProps) {
  const navigate = useNavigate();

  return (
    <nav
      aria-label="Navegação principal"
      className={`${inline ? "relative" : "fixed bottom-0 left-0 right-0 z-30"} bg-background/95 backdrop-blur-md border-t border-border safe-bottom ${className}`}
    >
      <div className="max-w-md mx-auto px-2 h-[60px] flex items-stretch justify-around">
        <NavBtn
          icon={<Flame className="w-[24px] h-[24px]" strokeWidth={2.1} />}
          label="Descobrir"
          onClick={() => navigate("/discover")}
          active={active === "descobrir"}
        />
        <NavBtn
          icon={<MessageCircle className="w-[24px] h-[24px]" strokeWidth={2.1} />}
          label="Chats"
          onClick={() => navigate("/chat")}
          active={active === "chats"}
          badge={chatBadge}
        />
        <NavBtn
          icon={<Users className="w-[24px] h-[24px]" strokeWidth={2.1} />}
          label="Contactos"
          onClick={() => navigate("/contacts")}
          active={active === "contacts"}
        />
        <NavBtn
          icon={<Phone className="w-[24px] h-[24px]" strokeWidth={2.1} />}
          label="Chamadas"
          onClick={() => navigate("/calls")}
          active={active === "calls"}
        />
        <NavBtn
          icon={<Settings className="w-[24px] h-[24px]" strokeWidth={2.1} />}
          label="Definições"
          onClick={() => navigate("/settings")}
          active={active === "settings"}
        />
      </div>
    </nav>
  );
}

function NavBtn({
  icon, label, onClick, active, badge,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  active: boolean;
  badge?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={`flex-1 flex flex-col items-center justify-center gap-1 transition-colors ${
        active ? "text-primary" : "text-[#A59C90] hover:text-foreground"
      }`}
    >
      <div className="relative">
        {icon}
        {badge && (
          <div className="absolute -top-1.5 -right-2.5 min-w-[18px] h-[18px] px-1 bg-primary rounded-full ring-2 ring-background flex items-center justify-center">
            <span className="text-[10px] font-bold text-white leading-none tabular-nums">{badge}</span>
          </div>
        )}
      </div>
      <span className="text-[11px] font-semibold leading-none">{label}</span>
    </button>
  );
}
