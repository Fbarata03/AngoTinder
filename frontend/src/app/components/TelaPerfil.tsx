import { useState, useEffect, useRef } from "react";
import { Camera, LogOut, MapPin, Settings, ChevronDown, X, EyeOff, BadgeCheck } from "lucide-react";
import { ScreenHeader, HeaderIconButton } from "./ScreenHeader";
import { ANGOLA_PROVINCES } from "./TelaRegisto";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Textarea } from "./ui/textarea";
import { Switch } from "./ui/switch";
import { useNavigate } from "react-router";
import { AfricanPattern } from "./AfricanPatterns";
import { BottomNav } from "./BottomNav";
import { compressImage } from "../utils/compressImage";
import { profilesApi, socialApi, resolveMediaUrl, User as UserType } from "../api";
import { useApp } from "../context";

export function TelaPerfil() {
  const navigate = useNavigate();
  const { currentUser, isLoggedIn, logout, updateUser } = useApp();
  const [profile, setProfile] = useState<UserType | null>(currentUser);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [interestInput, setInterestInput] = useState("");
  const [socialStats, setSocialStats] = useState<{ followers: number; following: number } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isLoggedIn) { navigate("/"); return; }
    if (currentUser) setProfile(currentUser);
  }, [currentUser, isLoggedIn]);

  useEffect(() => {
    if (!currentUser?.id) return;
    socialApi.getStats(currentUser.id)
      .then((s) => setSocialStats({ followers: s.followers, following: s.following }))
      .catch(() => {});
  }, [currentUser?.id]);

  const handleSave = async () => {
    if (!profile) return;
    setSaving(true);
    try {
      const updated = await profilesApi.updateProfile({
        name: profile.name,
        age: profile.age,
        location: profile.location,
        work: profile.work,
        bio: profile.bio,
        education: profile.education,
        hometown: profile.hometown,
        interests: profile.interests,
        incognito_mode: profile.incognito_mode ?? 0,
        gender: profile.gender,
        looking_for: profile.looking_for,
      });
      updateUser(updated);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch { /* ignore */ } finally {
      setSaving(false);
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !profile) return;
    setUploading(true);
    try {
      const compressed = await compressImage(file);
      const res = await profilesApi.uploadPhoto(compressed);
      const updated = { ...profile, photos: res.photos };
      setProfile(updated);
      updateUser(updated);
    } catch { /* ignore */ } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleDeletePhoto = async (url: string) => {
    if (!profile) return;
    try {
      const res = await profilesApi.deletePhoto(url);
      const updated = { ...profile, photos: res.photos };
      setProfile(updated);
      updateUser(updated);
    } catch { /* ignore */ }
  };

  if (!profile) return null;

  return (
    <div className="min-h-[100dvh] h-[100dvh] overflow-y-auto bg-background relative">
      <ScreenHeader
        title="Editar perfil"
        subtitle={socialStats ? `${socialStats.followers} seguidores · ${socialStats.following} a seguir` : undefined}
        actions={
          <>
            <HeaderIconButton label="Definições" onClick={() => navigate("/settings")}><Settings className="w-[22px] h-[22px]" /></HeaderIconButton>
            <HeaderIconButton label="Terminar sessão" onClick={() => { logout(); navigate("/"); }}><LogOut className="w-[22px] h-[22px]" /></HeaderIconButton>
          </>
        }
      />

      <div className="max-w-2xl mx-auto px-4 pt-5 pb-28">
        {profile.is_verified === 1 && (
          <div className="mb-6 flex items-center gap-3 rounded-2xl bg-muted px-4 py-3">
            <BadgeCheck className="w-6 h-6 flex-shrink-0 text-white fill-[#1C8CF0]" aria-hidden="true" />
            <p className="text-sm text-foreground font-normal"><strong className="font-semibold">Perfil verificado.</strong> Os outros veem o selo azul no teu cartão.</p>
          </div>
        )}

        {/* Fotos */}
        <div className="mb-8">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="text-[15px] font-semibold">Fotos</h2>
            <span className="text-[13px] text-muted-foreground font-normal tabular-nums">{profile.photos.length}/6</span>
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            {profile.photos.map((photo, i) => (
              <div key={i} className="aspect-[2/3] rounded-xl overflow-hidden bg-muted relative group">
                <img src={resolveMediaUrl(photo)} alt={`Foto ${i + 1}`} className="w-full h-full object-cover" />
                <button
                  type="button"
                  onClick={() => handleDeletePhoto(photo)}
                  aria-label={`Apagar foto ${i + 1}`}
                  className="absolute bottom-1.5 right-1.5 w-8 h-8 bg-white rounded-full flex items-center justify-center shadow-md md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100 transition-opacity"
                >
                  <X className="w-4 h-4 text-primary" strokeWidth={3} />
                </button>
              </div>
            ))}
            {profile.photos.length < 6 && (
              <label
                htmlFor="profilePhotoInput"
                className={`aspect-[2/3] rounded-xl bg-muted border-2 border-dashed border-foreground/15 flex flex-col items-center justify-center hover:border-primary/60 transition-colors cursor-pointer ${uploading ? "opacity-60 pointer-events-none" : ""}`}
              >
                <span className="w-9 h-9 rounded-full bg-primary text-white flex items-center justify-center mb-1.5 shadow-md">
                  <Camera className="w-[18px] h-[18px]" />
                </span>
                <span className="text-[13px] font-semibold text-foreground">{uploading ? "A enviar…" : "Adicionar"}</span>
              </label>
            )}
          </div>
          <input
            id="profilePhotoInput"
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handlePhotoUpload}
          />
        </div>

        <div className="mb-5">
          <label className="block mb-2 font-semibold text-[15px]">Nome</label>
          <Input value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })}
            className="bg-input-background border-transparent h-12 rounded-xl text-[16px] font-normal pl-4"
            placeholder="O teu nome" />
        </div>

        <div className="mb-5">
          <label className="block mb-2 font-semibold text-[15px]">Idade</label>
          <Input type="number" value={profile.age} onChange={(e) => setProfile({ ...profile, age: parseInt(e.target.value) || profile.age })}
            className="bg-input-background border-transparent h-12 rounded-xl text-[16px] font-normal pl-4"
            placeholder="A tua idade" />
        </div>

        <ChoiceRow
          label="Sou"
          value={profile.gender || "other"}
          options={[{ v: "male", l: "Homem" }, { v: "female", l: "Mulher" }, { v: "other", l: "Outro" }]}
          onChange={(v) => setProfile({ ...profile, gender: v })}
        />
        <ChoiceRow
          label="Quero conhecer"
          value={profile.looking_for || "all"}
          options={[{ v: "women", l: "Mulheres" }, { v: "men", l: "Homens" }, { v: "all", l: "Todos" }]}
          onChange={(v) => setProfile({ ...profile, looking_for: v })}
        />

        <div className="mb-5">
          <label className="block mb-2 font-semibold text-[15px] flex items-center gap-1.5">
            <MapPin className="w-4 h-4 text-muted-foreground" /> Província
          </label>
          <div className="relative">
            <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground pointer-events-none" />
            <select
              value={profile.location}
              onChange={(e) => setProfile({ ...profile, location: e.target.value })}
              className="w-full bg-input-background border-transparent h-12 rounded-xl text-[16px] font-normal pl-4 pr-10 appearance-none cursor-pointer"
            >
              {ANGOLA_PROVINCES.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="mb-5">
          <label className="block mb-2 font-semibold text-[15px]">Profissão</label>
          <Input value={profile.work || ""} onChange={(e) => setProfile({ ...profile, work: e.target.value })}
            className="bg-input-background border-transparent h-12 rounded-xl text-[16px] font-normal pl-4"
            placeholder="Ex: Engenheiro, Professor..." />
        </div>

        <div className="mb-5">
          <label className="block mb-2 font-semibold text-[15px]">Educação</label>
          <Input value={profile.education || ""} onChange={(e) => setProfile({ ...profile, education: e.target.value })}
            className="bg-input-background border-transparent h-12 rounded-xl text-[16px] font-normal pl-4"
            placeholder="Ex: Universidade Agostinho Neto..." />
        </div>

        <div className="mb-5">
          <label className="block mb-2 font-semibold text-[15px]">Cidade natal</label>
          <Input value={profile.hometown || ""} onChange={(e) => setProfile({ ...profile, hometown: e.target.value })}
            className="bg-input-background border-transparent h-12 rounded-xl text-[16px] font-normal pl-4"
            placeholder="Ex: Luanda, Benguela..." />
        </div>

        <div className="mb-8">
          <label className="block mb-2 font-semibold text-[15px]">Sobre mim</label>
          <Textarea value={profile.bio || ""} onChange={(e) => setProfile({ ...profile, bio: e.target.value })}
            className="bg-input-background border-transparent rounded-xl min-h-32 resize-none text-[16px] p-4 font-normal"
            placeholder="Fala um pouco de ti: o que gostas de fazer, o que procuras…" />
          <div className="flex items-center justify-end mt-1.5">
            <p className="text-[13px] text-muted-foreground font-normal tabular-nums">{(profile.bio || "").length}/500</p>
          </div>
        </div>

        <div className="mb-8">
          <label className="block mb-2 font-semibold text-[15px]">Interesses <span className="text-sm text-muted-foreground font-normal">({(profile.interests || []).length}/10)</span></label>
          <div className="flex flex-wrap gap-2 min-h-[48px] p-3 bg-input-background rounded-xl mb-3">
            {(profile.interests || []).map((interest) => (
              <span key={interest} className="inline-flex items-center gap-1 pl-3 pr-2 py-1.5 bg-background text-foreground rounded-full text-sm font-medium border border-border">
                {interest}
                <button type="button" onClick={() => setProfile({ ...profile, interests: (profile.interests || []).filter((i) => i !== interest) })}
                  aria-label={`Remover ${interest}`} className="text-muted-foreground hover:text-primary ml-0.5">
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
            {(profile.interests || []).length === 0 && (
              <span className="text-muted-foreground text-sm font-medium self-center">Nenhum interesse adicionado</span>
            )}
          </div>
          <Input
            value={interestInput}
            onChange={(e) => setInterestInput(e.target.value)}
            onKeyDown={(e) => {
              if ((e.key === "Enter" || e.key === ",") && interestInput.trim()) {
                e.preventDefault();
                const val = interestInput.trim().replace(/,$/, "");
                const current = profile.interests || [];
                if (val && !current.includes(val) && current.length < 10) {
                  setProfile({ ...profile, interests: [...current, val] });
                }
                setInterestInput("");
              }
            }}
            placeholder="Escreve um interesse e carrega Enter"
            className="bg-input-background border-transparent h-12 rounded-xl text-[16px] font-normal pl-4 mb-3"
          />
          <div className="flex flex-wrap gap-2">
            {["Música","Desporto","Viagens","Cozinha","Cinema","Arte","Leitura","Dança","Gaming","Natureza","Fotografia","Moda"]
              .filter((s) => !(profile.interests || []).includes(s))
              .slice(0, 8)
              .map((s) => (
                <button key={s} type="button"
                  onClick={() => {
                    const current = profile.interests || [];
                    if (current.length < 10) setProfile({ ...profile, interests: [...current, s] });
                  }}
                  className="px-3 py-1.5 bg-background hover:bg-muted text-foreground/80 rounded-full text-[13px] font-medium border border-border transition-colors">
                  + {s}
                </button>
              ))}
          </div>
        </div>

        {/* Modo Incógnito */}
        <div className="mb-8 px-4 py-3.5 bg-card rounded-2xl border border-border flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <EyeOff className="w-5 h-5 text-foreground/70 flex-shrink-0" />
            <div>
              <p className="font-medium text-[15px]">Pausar o meu perfil</p>
              <p className="text-sm text-muted-foreground font-medium">
                {(profile.incognito_mode ?? 0) === 1
                  ? "Não apareces no Descobrir de ninguém"
                  : "Estás visível no Descobrir"}
              </p>
            </div>
          </div>
          <Switch
            checked={(profile.incognito_mode ?? 0) === 1}
            onCheckedChange={(c) => setProfile({ ...profile, incognito_mode: c ? 1 : 0 })}
          />
        </div>

        <Button onClick={handleSave} disabled={saving}
          className="w-full h-12 rounded-full font-semibold text-[16px] shadow-[0_6px_16px_-6px_rgba(206,17,38,0.6)]">
          {saving ? "A guardar…" : saved ? "Guardado" : "Guardar alterações"}
        </Button>
      </div>

      <BottomNav active="settings" />
    </div>
  );
}

function ChoiceRow({ label, value, options, onChange }: {
  label: string;
  value: string;
  options: { v: string; l: string }[];
  onChange: (v: string) => void;
}) {
  return (
    <fieldset className="mb-5">
      <legend className="block mb-2 font-semibold text-[15px]">{label}</legend>
      <div className="grid grid-cols-3 gap-2">
        {options.map((o) => (
          <button
            key={o.v}
            type="button"
            aria-pressed={value === o.v}
            onClick={() => onChange(o.v)}
            className={`h-11 rounded-full font-semibold text-[15px] border transition-colors ${
              value === o.v ? "border-primary bg-primary/5 text-primary" : "border-border text-foreground hover:border-foreground/40"
            }`}
          >
            {o.l}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
