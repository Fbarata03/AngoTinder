import { Mail, Lock, Eye, EyeOff } from "lucide-react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { useNavigate } from "react-router";
import { AfricanPattern } from "./AfricanPatterns";
import { Wordmark } from "./ScreenHeader";
import { motion } from "motion/react";
import { useApp } from "../context";
import { useState, useEffect } from "react";
import { useGoogleLogin } from "@react-oauth/google";
import { authApi } from "../api";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const GOOGLE_CLIENT_ID = (import.meta as any).env?.VITE_GOOGLE_CLIENT_ID || "";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const FACEBOOK_APP_ID = (import.meta as any).env?.VITE_FACEBOOK_APP_ID || "";

declare global {
  interface Window {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    FB: any;
    fbAsyncInit: () => void;
  }
}

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

export function TelaInicial() {
  const navigate = useNavigate();
  const { login, loginWithToken } = useApp();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Carrega o Facebook JS SDK uma única vez
  useEffect(() => {
    if (!FACEBOOK_APP_ID || document.getElementById("facebook-jssdk")) return;

    window.fbAsyncInit = () => {
      window.FB.init({
        appId: FACEBOOK_APP_ID,
        cookie: true,
        xfbml: false,
        version: "v20.0",
      });
    };

    const script = document.createElement("script");
    script.id = "facebook-jssdk";
    script.src = "https://connect.facebook.net/pt_PT/sdk.js";
    script.async = true;
    script.defer = true;
    document.body.appendChild(script);
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password.trim()) return setError("Preenche o email e a senha.");
    setLoading(true);
    setError("");
    try {
      await login(email.trim(), password);
      navigate("/discover");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "";
      try { setError(JSON.parse(msg).detail || "Email ou senha incorretos."); }
      catch { setError(msg && !msg.startsWith("{") ? msg : "Email ou senha incorretos."); }
    } finally {
      setLoading(false);
    }
  };

  // useGoogleLogin chamado diretamente no componente (não dentro de um componente filho)
  // Isto evita que o hook seja destruído a cada re-render de TelaInicial
  const googleLogin = useGoogleLogin({
    onSuccess: async (tokenResponse) => {
      setLoading(true);
      setError("");
      try {
        const res = await authApi.googleAuth(tokenResponse.access_token);
        loginWithToken(res.token, res.user);
        navigate("/discover");
      } catch {
        setError("Não foi possível entrar com a Google. Tenta outra vez.");
      } finally {
        setLoading(false);
      }
    },
    onError: () => setError("Login com a Google cancelado."),
  });

  // Facebook OAuth via FB JS SDK
  const handleFacebookLogin = () => {
    if (!window.FB) {
      setError("O Facebook ainda está a carregar. Tenta daqui a um momento.");
      return;
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    window.FB.login((response: any) => {
      if (response?.authResponse?.accessToken) {
        handleFacebookAuth(response.authResponse.accessToken);
      }
    }, { scope: "public_profile" });
  };

  const handleFacebookAuth = async (accessToken: string) => {
    setLoading(true);
    setError("");
    try {
      const auth = await authApi.facebookAuth(accessToken);
      loginWithToken(auth.token, auth.user);
      navigate("/discover");
    } catch {
      setError("Não foi possível entrar com o Facebook. Tenta outra vez.");
    } finally {
      setLoading(false);
    }
  };

  const socialBtn =
    "w-full h-12 rounded-full border border-border bg-background hover:bg-muted text-foreground font-semibold text-[15px] flex items-center justify-center gap-3 transition-colors disabled:opacity-60";

  return (
    <div className="min-h-[100dvh] bg-primary flex flex-col">
      {/* Marca */}
      <div className="relative flex-1 min-h-[200px] flex flex-col items-center justify-center px-6 safe-top overflow-hidden">
        <AfricanPattern className="absolute inset-0 text-white opacity-[0.12] pointer-events-none" />
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: EASE_OUT }}
          className="relative text-center"
        >
          <Wordmark size="lg" inverted />
          <p className="text-white/85 mt-3 text-[15px] font-normal">Conhece pessoas perto de ti, em todo o país.</p>
        </motion.div>
      </div>

      {/* Folha com o formulário */}
      <motion.div
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.7, delay: 0.1, ease: EASE_OUT }}
        className="relative bg-background rounded-t-[28px] px-6 pt-7 pb-6 safe-bottom shadow-[0_-8px_30px_rgba(0,0,0,0.12)]"
      >
        <div className="max-w-sm mx-auto">
          <h1 className="font-display text-[26px] font-bold tracking-[-0.02em] text-foreground">Entrar</h1>
          <p className="text-sm font-normal text-muted-foreground mt-1 mb-5">Bem-vindo de volta. É grátis, sempre.</p>

          <form onSubmit={handleLogin} className="space-y-3" noValidate>
            <label className="block">
              <span className="sr-only">Email</span>
              <div className="relative">
                <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-[18px] h-[18px] text-muted-foreground" aria-hidden="true" />
                <Input
                  type="email" autoComplete="email" inputMode="email" value={email}
                  onChange={(e) => setEmail(e.target.value)} placeholder="Email"
                  className="pl-11 h-12 rounded-xl border-transparent bg-input-background text-[16px] focus-visible:ring-offset-0"
                />
              </div>
            </label>
            <label className="block">
              <span className="sr-only">Senha</span>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-[18px] h-[18px] text-muted-foreground" aria-hidden="true" />
                <Input
                  type={showPassword ? "text" : "password"} autoComplete="current-password" value={password}
                  onChange={(e) => setPassword(e.target.value)} placeholder="Senha"
                  className="pl-11 pr-12 h-12 rounded-xl border-transparent bg-input-background text-[16px] focus-visible:ring-offset-0"
                />
                <button
                  type="button" onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Esconder senha" : "Mostrar senha"}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground"
                >
                  {showPassword ? <EyeOff className="w-[18px] h-[18px]" /> : <Eye className="w-[18px] h-[18px]" />}
                </button>
              </div>
            </label>

            {error && <p role="alert" className="text-sm text-destructive font-medium">{error}</p>}

            <Button
              type="submit" disabled={loading}
              className="w-full h-12 rounded-full text-[16px] font-semibold shadow-[0_6px_16px_-6px_rgba(206,17,38,0.6)]"
            >
              {loading ? "A entrar…" : "Entrar"}
            </Button>
          </form>

          <div className="flex items-center gap-3 my-5" aria-hidden="true">
            <div className="flex-1 h-px bg-border" />
            <span className="text-xs text-muted-foreground font-normal">ou</span>
            <div className="flex-1 h-px bg-border" />
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => {
                setError("");
                if (!GOOGLE_CLIENT_ID) return setError("O login com a Google está indisponível de momento.");
                googleLogin();
              }}
              disabled={loading}
              className={socialBtn}
            >
              <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
              </svg>
              Continuar com Google
            </button>
            <button
              type="button"
              onClick={() => {
                setError("");
                if (!FACEBOOK_APP_ID) return setError("O login com o Facebook está indisponível de momento.");
                handleFacebookLogin();
              }}
              disabled={loading}
              className={socialBtn}
            >
              <svg viewBox="0 0 24 24" className="w-5 h-5" fill="#1877F2" aria-hidden="true">
                <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
              </svg>
              Continuar com Facebook
            </button>
          </div>

          <p className="text-center text-sm font-normal text-muted-foreground mt-6">
            Ainda não tens conta?{" "}
            <button type="button" onClick={() => navigate("/register")} className="text-primary font-semibold hover:underline underline-offset-4">
              Criar conta grátis
            </button>
          </p>

          <p className="text-center text-xs font-normal text-muted-foreground mt-5 leading-relaxed">
            Ao continuar aceitas os{" "}
            <a href="https://angotinder.me/termos/" className="underline underline-offset-2 hover:text-foreground">Termos</a>
            {" "}e a{" "}
            <a href="https://angotinder.me/privacy/" className="underline underline-offset-2 hover:text-foreground">Política de Privacidade</a>.
          </p>
        </div>
      </motion.div>
    </div>
  );
}
