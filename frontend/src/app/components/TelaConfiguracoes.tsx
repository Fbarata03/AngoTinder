import { useState, useEffect } from "react";
import { Settings, User, Bell, Shield, HelpCircle, LogOut, ChevronRight, Heart, MessageCircle, Eye, EyeOff, MapPin, Mail, Lock, X, Check, ExternalLink, Moon, Sun, Trash2, AlertTriangle, ShieldCheck } from "lucide-react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Switch } from "./ui/switch";
import { useNavigate } from "react-router";
import { ScreenHeader, HeaderIconButton } from "./ScreenHeader";
import { AfricanPattern } from "./AfricanPatterns";
import { BottomNav } from "./BottomNav";
import { motion, AnimatePresence } from "motion/react";
import { useApp } from "../context";
import { authApi, supportApi } from "../api";
import { HelpSheet } from "./HelpSheet";

const SETTINGS_KEY = "angotinder_settings";
function loadSettings() {
  try {
    return JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
  } catch {
    return {};
  }
}

export function TelaConfiguracoes() {
  const navigate = useNavigate();
  const { logout, currentUser, isLoggedIn } = useApp();

  const saved = loadSettings();
  const [settings, setSettings] = useState({
    notifications: { newMatches: true, messages: true, likes: true, ...saved.notifications },
    privacy: { showDistance: true, showOnline: true, incognito: false, showOnlyVerified: false, ...saved.privacy },
    discovery: { showMe: true, globalMode: false, ...saved.discovery },
  });

  const [showChangePw, setShowChangePw] = useState(false);
  const [showPrivacy, setShowPrivacy] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [adminError, setAdminError] = useState("");

  const openAdminPanel = async () => {
    setAdminError("");
    try {
      const { token } = await supportApi.openAdminSession();
      localStorage.setItem("admin_token", token);
      navigate("/admin");
    } catch {
      setAdminError("Não foi possível abrir o painel. Tenta outra vez.");
    }
  };
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem("angotinder_dark") === "true");

  // Apply dark mode
  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add("dark");
      localStorage.setItem("angotinder_dark", "true");
    } else {
      document.documentElement.classList.remove("dark");
      localStorage.setItem("angotinder_dark", "false");
    }
  }, [darkMode]);
  const [pw, setPw] = useState({ current: "", new: "", confirm: "" });
  const [showPw, setShowPw] = useState(false);
  const [pwLoading, setPwLoading] = useState(false);
  const [pwError, setPwError] = useState("");
  const [pwSuccess, setPwSuccess] = useState(false);

  useEffect(() => {
    if (!isLoggedIn) navigate("/");
  }, [isLoggedIn]);

  // Persist settings to localStorage whenever they change
  const updateSettings = (next: typeof settings) => {
    setSettings(next);
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  };

  const handleChangePw = async () => {
    setPwError("");
    if (!pw.current || !pw.new || !pw.confirm) return setPwError("Preencha todos os campos");
    if (pw.new !== pw.confirm) return setPwError("As novas senhas não coincidem");
    if (pw.new.length < 6) return setPwError("A nova senha deve ter pelo menos 6 caracteres");
    setPwLoading(true);
    try {
      await authApi.changePassword(pw.current, pw.new);
      setPwSuccess(true);
      setPw({ current: "", new: "", confirm: "" });
      setTimeout(() => { setPwSuccess(false); setShowChangePw(false); }, 2000);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "";
      try { setPwError(JSON.parse(msg).detail || "Senha atual incorreta"); }
      catch { setPwError("Senha atual incorreta"); }
    } finally {
      setPwLoading(false);
    }
  };

  const Section = ({ icon: Icon, title, children }: { icon: React.ElementType; title: string; children: React.ReactNode }) => (
    <section className="mb-7" aria-label={title}>
      <h2 className="px-1 mb-2 text-[15px] font-semibold text-foreground flex items-center gap-2">
        <Icon className="w-4 h-4 text-muted-foreground" aria-hidden="true" />
        {title}
      </h2>
      <div className="bg-card rounded-2xl border border-border overflow-hidden">{children}</div>
    </section>
  );

  const SwitchItem = ({ icon: Icon, label, description, value, onChange }: {
    icon: React.ElementType; label: string; description?: string; value: boolean; onChange: (v: boolean) => void;
  }) => (
    <div className="flex items-center gap-4 px-4 py-3.5 border-b border-border last:border-0 hover:bg-muted/60 transition-colors">
      <Icon className="w-5 h-5 text-foreground/70 flex-shrink-0" aria-hidden="true" />
      <div className="flex-1 min-w-0">
        <p className="font-medium text-[15px]">{label}</p>
        {description && <p className="text-[13px] text-muted-foreground font-normal">{description}</p>}
      </div>
      <Switch checked={value} onCheckedChange={onChange} />
    </div>
  );

  const NavItem = ({ icon: Icon, label, description, onClick }: {
    icon: React.ElementType; label: string; description?: string; onClick?: () => void;
  }) => (
    <button onClick={onClick} className="w-full flex items-center gap-4 px-4 py-3.5 border-b border-border last:border-0 hover:bg-muted/60 transition-colors text-left">
      <Icon className="w-5 h-5 text-foreground/70 flex-shrink-0" aria-hidden="true" />
      <div className="flex-1 min-w-0">
        <p className="font-medium text-[15px]">{label}</p>
        {description && <p className="text-[13px] text-muted-foreground font-normal truncate">{description}</p>}
      </div>
      <ChevronRight className="w-5 h-5 text-muted-foreground flex-shrink-0" />
    </button>
  );

  return (
    <div className="min-h-[100dvh] h-[100dvh] overflow-y-auto bg-background relative">

      <ScreenHeader
        title="Definições"
        actions={<HeaderIconButton label="Editar perfil" onClick={() => navigate("/profile")}><User className="w-[22px] h-[22px]" /></HeaderIconButton>}
      />

      <div className="max-w-2xl mx-auto px-4 pt-5 pb-28">
        <p className="mb-6 rounded-2xl bg-muted px-4 py-3 text-sm text-foreground/80 font-normal">
          O AngoTinder é <strong className="font-semibold text-foreground">100% grátis</strong>: likes ilimitados, ver quem gostou de ti, voltar atrás e mensagens, sem assinaturas.
        </p>
        {/* Account section with real data */}
        <Section icon={User} title="Conta">
          <NavItem
            icon={Mail}
            label="Email"
            description={currentUser?.email || "—"}
            onClick={() => {}}
          />
          <NavItem
            icon={Lock}
            label="Alterar senha"
            description="Muda a tua senha de acesso"
            onClick={() => { setShowChangePw(true); setPwError(""); }}
          />
        </Section>

        {/* Change password modal */}
        <AnimatePresence>
          {showChangePw && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-6"
            >
              <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.9, opacity: 0 }}
                className="bg-card rounded-2xl p-8 w-full max-w-sm shadow-2xl"
              >
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-xl font-bold">Alterar senha</h3>
                  <button onClick={() => setShowChangePw(false)} className="p-2 hover:bg-gray-100 rounded-xl">
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {pwSuccess ? (
                  <div className="text-center py-4">
                    <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-3">
                      <Check className="w-8 h-8 text-green-600" />
                    </div>
                    <p className="font-bold text-green-600">Senha alterada com sucesso!</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="relative">
                      <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                      <Input
                        type={showPw ? "text" : "password"}
                        placeholder="Senha atual"
                        value={pw.current}
                        onChange={(e) => setPw({ ...pw, current: e.target.value })}
                        className="pl-10 h-12 rounded-2xl border-2"
                      />
                    </div>
                    <div className="relative">
                      <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                      <Input
                        type={showPw ? "text" : "password"}
                        placeholder="Nova senha"
                        value={pw.new}
                        onChange={(e) => setPw({ ...pw, new: e.target.value })}
                        className="pl-10 h-12 rounded-2xl border-2"
                      />
                    </div>
                    <div className="relative">
                      <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                      <Input
                        type={showPw ? "text" : "password"}
                        placeholder="Confirmar nova senha"
                        value={pw.confirm}
                        onChange={(e) => setPw({ ...pw, confirm: e.target.value })}
                        className="pl-10 h-12 rounded-2xl border-2"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowPw(!showPw)}
                      className="flex items-center gap-2 text-sm text-gray-500 hover:text-gray-700"
                    >
                      {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      {showPw ? "Ocultar senhas" : "Mostrar senhas"}
                    </button>

                    {pwError && <p className="text-red-500 text-sm font-medium">{pwError}</p>}

                    <Button
                      onClick={handleChangePw}
                      disabled={pwLoading}
                      className="w-full h-12 bg-primary text-white font-bold rounded-2xl"
                    >
                      {pwLoading ? "A alterar..." : "Alterar senha"}
                    </Button>
                  </div>
                )}
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        <Section icon={Bell} title="Notificações">
          <SwitchItem icon={Heart} label="Novos Matches" description="Receber notificações de novos matches"
            value={settings.notifications.newMatches}
            onChange={(v) => updateSettings({ ...settings, notifications: { ...settings.notifications, newMatches: v } })} />
          <SwitchItem icon={MessageCircle} label="Mensagens" description="Receber notificações de novas mensagens"
            value={settings.notifications.messages}
            onChange={(v) => updateSettings({ ...settings, notifications: { ...settings.notifications, messages: v } })} />
          <SwitchItem icon={Heart} label="Likes" description="Avisar quando alguém gostar de ti"
            value={settings.notifications.likes}
            onChange={(v) => updateSettings({ ...settings, notifications: { ...settings.notifications, likes: v } })} />
        </Section>

        <Section icon={Shield} title="Privacidade">
          <SwitchItem icon={MapPin} label="Mostrar distância" description="Mostrar a distância no teu perfil"
            value={settings.privacy.showDistance}
            onChange={(v) => updateSettings({ ...settings, privacy: { ...settings.privacy, showDistance: v } })} />
          <SwitchItem icon={Eye} label="Mostrar quando estou online" description="Os outros veem quando estás online"
            value={settings.privacy.showOnline}
            onChange={(v) => updateSettings({ ...settings, privacy: { ...settings.privacy, showOnline: v } })} />
          <SwitchItem icon={EyeOff} label="Modo incógnito" description="Só quem tu gostares vê o teu perfil"
            value={settings.privacy.incognito}
            onChange={(v) => updateSettings({ ...settings, privacy: { ...settings.privacy, incognito: v } })} />
        </Section>

        <Section icon={Heart} title="Descoberta">
          <SwitchItem icon={Eye} label="Mostrar-me no AngoTinder" description="Desliga para pausar a tua conta"
            value={settings.discovery.showMe}
            onChange={(v) => updateSettings({ ...settings, discovery: { ...settings.discovery, showMe: v } })} />
          <SwitchItem icon={MapPin} label="Modo global" description="Vê pessoas de qualquer província"
            value={settings.discovery.globalMode}
            onChange={(v) => updateSettings({ ...settings, discovery: { ...settings.discovery, globalMode: v } })} />
        </Section>

        {currentUser?.is_admin && (
          <Section icon={ShieldCheck} title="Administração">
            <NavItem icon={ShieldCheck} label="Painel de administração"
              description={adminError || "Pedidos de ajuda, denúncias, utilizadores e estatísticas"}
              onClick={openAdminPanel} />
          </Section>
        )}

        <Section icon={Settings} title="Outros">
          <NavItem icon={HelpCircle} label="Ajuda"
            description="Fala com a equipa do AngoTinder"
            onClick={() => setShowHelp(true)} />
          <NavItem icon={Shield} label="Segurança e privacidade"
            description="Gerir dados e conta"
            onClick={() => setShowPrivacy(true)} />
          <div className="flex items-center gap-4 px-4 py-3.5 border-b border-border last:border-0 hover:bg-muted/60 transition-colors cursor-pointer"
            onClick={() => setDarkMode(!darkMode)}>
            {darkMode ? <Sun className="w-5 h-5 text-foreground/70" /> : <Moon className="w-5 h-5 text-foreground/70" />}
            <div className="flex-1">
              <p className="font-medium text-[15px]">{darkMode ? "Modo claro" : "Modo escuro"}</p>
              <p className="text-[13px] text-muted-foreground font-normal">{darkMode ? "Mudar para tema claro" : "Mudar para tema escuro"}</p>
            </div>
            <div className={`w-12 h-6 rounded-full transition-colors flex items-center px-1 ${darkMode ? "bg-primary" : "bg-gray-300"}`}>
              <div className={`w-4 h-4 rounded-full bg-white shadow transition-transform ${darkMode ? "translate-x-6" : "translate-x-0"}`} />
            </div>
          </div>
        </Section>

        <Button
          onClick={() => { logout(); navigate("/"); }}
          variant="outline"
          className="w-full h-12 border border-border bg-card hover:bg-muted rounded-full font-semibold text-primary text-[15px] flex items-center justify-center gap-2"
        >
          <LogOut className="w-5 h-5" />
          Terminar sessão
        </Button>

        <p className="text-center text-sm text-muted-foreground mt-6 font-normal">
          AngoTinder v1.0.0 · criado por Feliciano Barata ·{" "}
          <a href="https://angotinder.me/sobre/" className="underline underline-offset-2 hover:text-foreground">Sobre</a>
        </p>
      </div>


      <AnimatePresence>
        {showHelp && <HelpSheet onClose={() => setShowHelp(false)} />}
      </AnimatePresence>

      {/* Security & Privacy Modal */}
      <AnimatePresence>
        {showPrivacy && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
            <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-card rounded-2xl w-full max-w-sm shadow-2xl overflow-hidden">
              <div className="bg-primary p-6 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Shield className="w-6 h-6 text-secondary" />
                  <h3 className="text-xl font-bold text-white">Segurança e privacidade</h3>
                </div>
                <button onClick={() => setShowPrivacy(false)} className="text-white/70 hover:text-white">
                  <X className="w-6 h-6" />
                </button>
              </div>
              <div className="p-6 space-y-4">
                <div className="bg-primary/5 rounded-2xl p-4 border-2 border-primary/20">
                  <div className="flex items-center gap-2 mb-2">
                    <Lock className="w-4 h-4 text-primary" />
                    <p className="font-bold text-sm">A tua conta está protegida</p>
                  </div>
                  <p className="text-xs text-muted-foreground">Os teus dados são encriptados e nunca partilhados com terceiros.</p>
                </div>

                <button onClick={() => { setShowPrivacy(false); setShowChangePw(true); }}
                  className="w-full flex items-center gap-3 p-4 rounded-2xl border-2 border-primary/20 hover:bg-primary/5 transition-colors text-left">
                  <Lock className="w-5 h-5 text-primary" />
                  <div>
                    <p className="font-bold text-sm">Alterar senha</p>
                    <p className="text-xs text-muted-foreground">Muda a palavra-passe da conta</p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-muted-foreground ml-auto" />
                </button>

                <div className="bg-yellow-50 rounded-2xl p-4 border-2 border-yellow-200">
                  <div className="flex items-center gap-2 mb-2">
                    <AlertTriangle className="w-4 h-4 text-yellow-600" />
                    <p className="font-bold text-sm text-yellow-800">Dados pessoais</p>
                  </div>
                  <p className="text-xs text-yellow-700">O AngoTinder guarda apenas o que colocas no perfil. Não acedemos aos teus contactos, mensagens privadas ou câmara sem permissão.</p>
                </div>

                <div className="bg-red-50 rounded-2xl p-4 border-2 border-red-200">
                  <div className="flex items-center gap-2 mb-3">
                    <Trash2 className="w-4 h-4 text-red-600" />
                    <p className="font-bold text-sm text-red-800">Eliminar conta</p>
                  </div>
                  <p className="text-xs text-red-700 mb-3">Para eliminar a tua conta, envia email para: <strong>suporte@angotinder.me</strong></p>
                </div>

                <div className="flex items-center justify-center gap-3 text-xs text-muted-foreground">
                  <a href="https://angotinder.me/privacy/" target="_blank" rel="noopener noreferrer" className="hover:text-primary underline">Política de Privacidade</a>
                  <span>·</span>
                  <a href="https://angotinder.me/termos/" target="_blank" rel="noopener noreferrer" className="hover:text-primary underline">Termos de Utilização</a>
                </div>

                <Button onClick={() => setShowPrivacy(false)}
                  className="w-full h-12 bg-primary text-white font-bold rounded-2xl">
                  Fechar
                </Button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <BottomNav active="settings" />
    </div>
  );
}
