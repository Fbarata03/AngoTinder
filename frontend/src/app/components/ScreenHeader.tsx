import type { ReactNode } from "react";

interface ScreenHeaderProps {
  title: string;
  subtitle?: ReactNode;
  /** Icon buttons or controls aligned to the right of the title. */
  actions?: ReactNode;
  /** Optional leading control (e.g. back button). */
  leading?: ReactNode;
  /** Extra content under the title row (search field, tabs). */
  children?: ReactNode;
  className?: string;
}

/**
 * The single header used by every top-level screen: white surface, display
 * title, hairline divider. Colour is reserved for actions, not chrome.
 */
export function ScreenHeader({ title, subtitle, actions, leading, children, className = "" }: ScreenHeaderProps) {
  return (
    <header className={`sticky top-0 z-20 bg-background/95 backdrop-blur-md border-b border-border safe-top flex-shrink-0 ${className}`}>
      <div className="max-w-2xl mx-auto px-4 pt-3 pb-3 flex items-center gap-3 min-h-[60px]">
        {leading}
        <div className="flex-1 min-w-0">
          <h1 className="font-display text-[26px] leading-tight font-bold tracking-[-0.02em] text-foreground truncate">
            {title}
          </h1>
          {subtitle && <p className="text-sm font-normal text-muted-foreground mt-0.5 truncate">{subtitle}</p>}
        </div>
        {actions && <div className="flex items-center gap-1 flex-shrink-0">{actions}</div>}
      </div>
      {children && <div className="max-w-2xl mx-auto px-4 pb-3">{children}</div>}
    </header>
  );
}

export function HeaderIconButton({
  label, onClick, children,
}: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="w-10 h-10 rounded-full flex items-center justify-center text-foreground/75 hover:bg-muted hover:text-foreground transition-colors"
    >
      {children}
    </button>
  );
}

/** Brand wordmark: heart mark + display lettering, no gradients. */
export function Wordmark({ size = "md", inverted = false }: { size?: "md" | "lg"; inverted?: boolean }) {
  const text = size === "lg" ? "text-[38px]" : "text-[25px]";
  const mark = size === "lg" ? "w-11 h-11" : "w-7 h-7";
  return (
    <span className="inline-flex items-center gap-1.5">
      <svg viewBox="0 0 32 32" className={mark} aria-hidden="true">
        <path
          d="M16 28.5c-.4 0-.8-.1-1.1-.4C9.2 23.4 3 18.6 3 11.9 3 7.8 6.2 4.5 10.2 4.5c2.4 0 4.5 1.2 5.8 3 1.3-1.8 3.4-3 5.8-3 4 0 7.2 3.3 7.2 7.4 0 6.7-6.2 11.5-11.9 16.2-.3.3-.7.4-1.1.4z"
          fill={inverted ? "#FFFFFF" : "#CE1126"}
        />
      </svg>
      <span className={`font-display ${text} font-extrabold tracking-[-0.035em] leading-none ${inverted ? "text-white" : "text-foreground"}`}>
        ango<span className={inverted ? "text-white" : "text-primary"}>tinder</span>
      </span>
    </span>
  );
}
