import { useNavigate } from "react-router";
import { Button } from "./ui/button";
import { Wordmark } from "./ScreenHeader";
import { useApp } from "../context";

/** Friendly 404 for unknown in-app URLs (instead of React Router's technical error screen). */
export function TelaNaoEncontrada() {
  const navigate = useNavigate();
  const { isLoggedIn } = useApp();
  return (
    <div className="min-h-[100dvh] bg-background flex flex-col items-center justify-center px-8 text-center">
      <Wordmark />
      <h1 className="font-display text-[28px] font-bold tracking-[-0.02em] mt-8">Esta página não existe</h1>
      <p className="text-muted-foreground font-normal mt-2 max-w-xs">
        O link pode estar errado ou a página foi removida.
      </p>
      <Button onClick={() => navigate(isLoggedIn ? "/discover" : "/")} className="mt-7 h-12 rounded-full px-7 font-semibold">
        {isLoggedIn ? "Voltar a descobrir" : "Ir para o início"}
      </Button>
    </div>
  );
}
