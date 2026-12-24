import { Mail, Lock, User, MapPin, Briefcase, Eye, EyeOff, ChevronDown, ChevronLeft, Camera, X } from "lucide-react";

export const ANGOLA_PROVINCES = [
  "Cabinda",
  "Zaire",
  "Uíge",
  "Bengo",
  "Luanda",
  "Icolo e Bengo",
  "Cuanza Norte",
  "Cuanza Sul",
  "Malanje",
  "Lunda Norte",
  "Lunda Sul",
  "Moxico",
  "Moxico Leste",
  "Bié",
  "Huambo",
  "Benguela",
  "Namibe",
  "Huíla",
  "Cunene",
  "Cubango",
  "Cuando",
];
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Textarea } from "./ui/textarea";
import { useNavigate } from "react-router";
import { AfricanPattern } from "./AfricanPatterns";
import { motion } from "motion/react";
import { useApp } from "../context";
import { profilesApi } from "../api";
import { useState, useRef } from "react";

export function TelaRegisto() {
  const navigate = useNavigate();
  const { register } = useApp();
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [accountCreated, setAccountCreated] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const [form, setForm] = useState({
    email: "",
    password: "",
    name: "",
    age: "",
    location: "Luanda",
    gender: "other",
    looking_for: "all",
    bio: "",
    work: "",
  });

  const set = (field: string, value: string) =>
    setForm((f) => ({ ...f, [field]: value }));

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoFile(file);
    const reader = new FileReader();
    reader.onload = (ev) => setPhotoPreview(ev.target?.result as string);
    reader.readAsDataURL(file);
  };

  const handleUploadAndFinish = async () => {
    if (!photoFile) { navigate("/discover"); return; }
    setUploadingPhoto(true);
    try { await profilesApi.uploadPhoto(photoFile); } catch { /* ignore */ }
    setUploadingPhoto(false);
    navigate("/discover");
  };

  const handleNext = () => {
    setError("");
    if (step === 1) {
      if (!form.email.trim() || !form.password.trim()) return setError("Preencha todos os campos");
      if (!/^[^@]+@[^@]+\.[^@]+$/.test(form.email)) return setError("Email inválido");
      if (form.password.length < 6) return setError("A senha deve ter pelo menos 6 caracteres");
    }
    if (step === 2) {
      if (!form.name.trim()) return setError("Nome é obrigatório");
      const age = parseInt(form.age);
      if (!form.age || isNaN(age) || age < 18 || age > 99) return setError("Idade deve ser entre 18 e 99");
      if (!form.location.trim()) return setError("Localização é obrigatória");
    }
    setStep((s) => s + 1);
  };

  const handleSubmit = async () => {
    setError("");
    setLoading(true);
    try {
      await register({
        email: form.email.trim(),
        password: form.password,
        name: form.name.trim(),
        age: parseInt(form.age),
        location: form.location.trim(),
        gender: form.gender,
        looking_for: form.looking_for,
        bio: form.bio.trim(),
        work: form.work.trim(),
      });
      setAccountCreated(true);
      setStep(4);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "";
      try {
        const parsed = JSON.parse(msg);
        const detail = parsed.detail;
        if (typeof detail === "string") {
          setError(detail);
        } else if (Array.isArray(detail) && detail.length > 0) {
          // FastAPI validation error: [{ loc, msg, type }]
          setError(detail[0]?.msg || "Erro de validação");
        } else {
          setError("Erro ao criar conta");
        }
      } catch {
        if (msg.includes("409") || msg.toLowerCase().includes("already")) {
          setError("Este email já está registado.");
        } else {
          setError("Erro ao criar conta. Tente novamente.");
        }
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-background">
      <div className="h-1 bg-muted safe-top" role="progressbar" aria-valuemin={1} aria-valuemax={4} aria-valuenow={step} aria-label={`Passo ${step} de 4`}>
        <motion.div className="h-full bg-primary rounded-r-full" initial={false} animate={{ width: `${(step / 4) * 100}%` }} transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }} />
      </div>

      <div className="relative min-h-[calc(100dvh-4px)] flex flex-col px-6 pt-3 pb-8">
        <div className="h-12 flex items-center -ml-2 mb-4">
          <button
            type="button"
            onClick={() => (step === 1 ? navigate("/") : step === 4 ? null : setStep((s) => s - 1))}
            aria-label="Voltar"
            className={`w-10 h-10 rounded-full flex items-center justify-center text-foreground/70 hover:bg-muted hover:text-foreground ${step === 4 ? "invisible" : ""}`}
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
        </div>

        <motion.div
          key={step}
          initial={{ opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="max-w-md mx-auto w-full flex-1 flex flex-col"
        >
          {step === 1 && (
            <>
              <div className="mb-8">
                <h1 className="font-display text-[32px] leading-tight font-bold tracking-[-0.025em] text-foreground">Cria a tua conta</h1>
                <p className="text-muted-foreground font-normal mt-2">É grátis e demora menos de um minuto.</p>
              </div>

              <div className="space-y-4">
                <div className="relative">
                  <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-[18px] h-[18px] text-muted-foreground" />
                  <Input
                    type="email"
                    autoComplete="email"
                    inputMode="email"
                    value={form.email}
                    onChange={(e) => set("email", e.target.value)}
                    placeholder="Email"
                    className="pl-11 h-12 bg-input-background border-transparent text-foreground placeholder:text-muted-foreground rounded-xl text-[16px] focus-visible:ring-offset-0"
                  />
                </div>

                <div className="relative">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-[18px] h-[18px] text-muted-foreground" />
                  <Input
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    value={form.password}
                    onChange={(e) => set("password", e.target.value)}
                    placeholder="Senha (mín. 6 caracteres)"
                    className="pl-11 pr-12 h-12 bg-input-background border-transparent text-foreground placeholder:text-muted-foreground rounded-xl text-[16px] focus-visible:ring-offset-0"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? "Esconder senha" : "Mostrar senha"}
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground"
                  >
                    {showPassword ? <EyeOff className="w-[18px] h-[18px]" /> : <Eye className="w-[18px] h-[18px]" />}
                  </button>
                </div>
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <div className="mb-8">
                <h1 className="font-display text-[32px] leading-tight font-bold tracking-[-0.025em] text-foreground">Fala-nos de ti</h1>
                <p className="text-muted-foreground font-normal mt-2">Isto aparece no teu cartão.</p>
              </div>

              <div className="space-y-4">
                <div className="relative">
                  <User className="absolute left-4 top-1/2 -translate-y-1/2 w-[18px] h-[18px] text-muted-foreground" />
                  <Input
                    value={form.name}
                    onChange={(e) => set("name", e.target.value)}
                    placeholder="Nome completo"
                    className="pl-11 h-12 bg-input-background border-transparent text-foreground placeholder:text-muted-foreground rounded-xl text-[16px] focus-visible:ring-offset-0"
                  />
                </div>

                <Input
                  type="number"
                  value={form.age}
                  onChange={(e) => set("age", e.target.value)}
                  placeholder="Idade"
                  min={18}
                  max={99}
                  className="h-12 bg-input-background border-transparent text-foreground placeholder:text-muted-foreground rounded-xl text-[16px] focus-visible:ring-offset-0 px-5"
                />

                <div className="relative">
                  <MapPin className="absolute left-4 top-1/2 -translate-y-1/2 w-[18px] h-[18px] text-muted-foreground z-10" />
                  <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 w-[18px] h-[18px] text-muted-foreground z-10 pointer-events-none" />
                  <select
                    value={form.location}
                    onChange={(e) => set("location", e.target.value)}
                    className="w-full pl-11 pr-10 h-12 bg-input-background text-foreground rounded-xl text-[16px] appearance-none cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {ANGOLA_PROVINCES.map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </div>

                <div className="relative">
                  <Briefcase className="absolute left-4 top-1/2 -translate-y-1/2 w-[18px] h-[18px] text-muted-foreground" />
                  <Input
                    value={form.work}
                    onChange={(e) => set("work", e.target.value)}
                    placeholder="Profissão (opcional)"
                    className="pl-11 h-12 bg-input-background border-transparent text-foreground placeholder:text-muted-foreground rounded-xl text-[16px] focus-visible:ring-offset-0"
                  />
                </div>
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <div className="mb-8">
                <h1 className="font-display text-[32px] leading-tight font-bold tracking-[-0.025em] text-foreground">Quem queres conhecer?</h1>
                <p className="text-muted-foreground font-normal mt-2">Podes mudar isto mais tarde nos filtros.</p>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="text-foreground text-[15px] font-semibold mb-2 block">Género</label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { v: "male", l: "Homem" },
                      { v: "female", l: "Mulher" },
                      { v: "other", l: "Outro" },
                    ].map(({ v, l }) => (
                      <button
                        key={v}
                        onClick={() => set("gender", v)}
                        type="button"
                        aria-pressed={form.gender === v}
                        className={`h-12 rounded-full font-semibold text-[15px] border transition-colors ${
                          form.gender === v
                            ? "border-primary bg-primary/5 text-primary"
                            : "border-border text-foreground hover:border-foreground/40"
                        }`}
                      >
                        {l}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-foreground text-[15px] font-semibold mb-2 block">Procuro</label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { v: "women", l: "Mulheres" },
                      { v: "men", l: "Homens" },
                      { v: "all", l: "Todos" },
                    ].map(({ v, l }) => (
                      <button
                        key={v}
                        onClick={() => set("looking_for", v)}
                        type="button"
                        aria-pressed={form.looking_for === v}
                        className={`h-12 rounded-full font-semibold text-[15px] border transition-colors ${
                          form.looking_for === v
                            ? "border-primary bg-primary/5 text-primary"
                            : "border-border text-foreground hover:border-foreground/40"
                        }`}
                      >
                        {l}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-foreground text-[15px] font-semibold mb-2 block">Sobre mim (opcional)</label>
                  <Textarea
                    value={form.bio}
                    onChange={(e) => set("bio", e.target.value)}
                    placeholder="Uma frase sobre ti"
                    rows={3}
                    className="bg-input-background border-transparent text-foreground placeholder:text-muted-foreground rounded-xl text-[16px] focus-visible:ring-offset-0 px-4 py-3 resize-none"
                  />
                </div>
              </div>
            </>
          )}

          {/* ── Passo 4: Foto ── */}
          {step === 4 && accountCreated && (
            <>
              <div className="mb-8">
                <h1 className="font-display text-[32px] leading-tight font-bold tracking-[-0.025em] text-foreground">Adiciona uma foto</h1>
                <p className="text-muted-foreground font-normal mt-2">Com foto, as pessoas sabem com quem estão a falar.</p>
              </div>
              <div className="flex flex-col items-center gap-6">
                <button onClick={() => fileRef.current?.click()}
                  className="relative w-48 aspect-[2/3] rounded-2xl overflow-hidden border-2 border-dashed border-foreground/15 hover:border-primary/60 transition-colors bg-muted flex items-center justify-center">
                  {photoPreview ? (
                    <>
                      <img src={photoPreview} alt="foto" className="w-full h-full object-cover" />
                      <button onClick={(e) => { e.stopPropagation(); setPhotoPreview(null); setPhotoFile(null); }}
                        className="absolute top-2 right-2 w-8 h-8 bg-black/70 rounded-full flex items-center justify-center">
                        <X className="w-4 h-4 text-white" />
                      </button>
                    </>
                  ) : (
                    <div className="text-center">
                      <span className="w-12 h-12 rounded-full bg-primary text-white flex items-center justify-center mx-auto mb-2 shadow-md">
                        <Camera className="w-6 h-6" />
                      </span>
                      <p className="text-foreground text-sm font-semibold">Escolher foto</p>
                    </div>
                  )}
                </button>
                <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handlePhotoSelect} />
                <Button onClick={handleUploadAndFinish} disabled={uploadingPhoto}
                  className="w-full h-12 rounded-full text-[16px] font-semibold">
                  {uploadingPhoto ? "A enviar…" : photoFile ? "Guardar e entrar" : "Saltar por agora"}
                </Button>
                {!photoFile && (
                  <p className="text-muted-foreground text-xs text-center font-normal">Podes adicionar fotos mais tarde no teu perfil.</p>
                )}
              </div>
            </>
          )}

          {error && (
            <p role="alert" className="text-destructive text-sm font-medium mt-4">{error}</p>
          )}

          {step < 4 && (
            <div className="mt-auto pt-8">
              {step < 3 ? (
                <Button
                  onClick={handleNext}
                  className="w-full h-12 rounded-full text-[16px] font-semibold"
                >
                  Continuar
                </Button>
              ) : (
                <Button
                  onClick={handleSubmit}
                  disabled={loading}
                  className="w-full h-12 rounded-full text-[16px] font-semibold"
                >
                  {loading ? "A criar conta…" : "Criar conta"}
                </Button>
              )}
            </div>
          )}

          {step === 1 && (
            <p className="text-center text-muted-foreground text-sm mt-4 font-normal">
              Já tens conta?{" "}
              <button type="button" onClick={() => navigate("/")} className="text-primary font-semibold hover:underline underline-offset-4">
                Entrar
              </button>
            </p>
          )}
        </motion.div>
      </div>
    </div>
  );
}
