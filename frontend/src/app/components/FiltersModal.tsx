import { useState, useEffect } from "react";
import { motion } from "motion/react";
import { X, Navigation } from "lucide-react";
import { Button } from "./ui/button";
import { Slider } from "./ui/slider";
import { Switch } from "./ui/switch";
import { AfricanPattern } from "./AfricanPatterns";

export interface Filters {
  ageRange: [number, number];
  distance: number;
  showVerifiedOnly: boolean;
  gender: "all" | "women" | "men";
  useGps: boolean;
}

interface FiltersModalProps {
  isOpen: boolean;
  onClose: () => void;
  onApply: (filters: Filters, coords: { lat: number; lon: number } | null) => void;
  initial?: Filters;
}

type GpsStatus = "idle" | "requesting" | "granted" | "denied";

export function FiltersModal({ isOpen, onClose, onApply, initial }: FiltersModalProps) {
  const [filters, setFilters] = useState<Filters>(
    initial || { ageRange: [18, 99], distance: 150, showVerifiedOnly: false, gender: "all", useGps: false }
  );
  const [gpsStatus, setGpsStatus] = useState<GpsStatus>("idle");
  const [gpsCoords, setGpsCoords] = useState<{ lat: number; lon: number } | null>(null);

  useEffect(() => {
    if (initial) setFilters(initial);
  }, [initial]);

  const requestGps = () => {
    if (!navigator.geolocation) {
      setGpsStatus("denied");
      return;
    }
    setGpsStatus("requesting");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsCoords({ lat: pos.coords.latitude, lon: pos.coords.longitude });
        setGpsStatus("granted");
        setFilters((f) => ({ ...f, useGps: true }));
      },
      () => {
        setGpsStatus("denied");
        setFilters((f) => ({ ...f, useGps: false }));
      },
      { timeout: 8000, maximumAge: 60000 }
    );
  };

  if (!isOpen) return null;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="filters-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4"
    >
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="absolute inset-0 bg-black/50"
        onClick={onClose}
      />
      <motion.div
        initial={{ y: "100%" }}
        animate={{ y: 0 }}
        transition={{ type: "spring", stiffness: 380, damping: 38 }}
        className="relative max-w-lg w-full max-h-[90dvh] overflow-y-auto"
      >
        <div className="bg-background rounded-t-[24px] sm:rounded-2xl shadow-2xl overflow-hidden safe-bottom">

          <div className="sm:hidden flex justify-center pt-2.5" aria-hidden="true">
            <span className="w-10 h-1 rounded-full bg-foreground/15" />
          </div>
          <div className="px-5 pt-3 pb-2 flex items-center justify-between">
            <h2 id="filters-title" className="font-display text-[22px] font-bold tracking-[-0.02em]">Filtros</h2>
            <button type="button" onClick={onClose} aria-label="Fechar filtros" className="w-10 h-10 -mr-2 flex items-center justify-center rounded-full text-foreground/70 hover:bg-muted transition-colors">
              <X className="w-6 h-6" />
            </button>
          </div>

          <div className="px-5 pt-2 pb-5 space-y-7">

            {/* Idade */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <label className="font-semibold text-[15px]">Idade</label>
                </div>
                <span className="text-[15px] font-medium text-muted-foreground tabular-nums">{filters.ageRange[0]}–{filters.ageRange[1]}{filters.ageRange[1] === 99 ? "+" : ""}</span>
              </div>
              <Slider
                value={filters.ageRange}
                onValueChange={(v) => setFilters({ ...filters, ageRange: v as [number, number] })}
                min={18} max={99} step={1}
              />
            </div>

            {/* GPS + Distância */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <label className="font-semibold text-[15px]">Distância máxima</label>
                </div>
                <span className="text-[15px] font-medium text-muted-foreground tabular-nums">{filters.distance} km</span>
              </div>
              <Slider
                value={[filters.distance]}
                onValueChange={(v) => setFilters({ ...filters, distance: v[0] })}
                min={5} max={500} step={5}
              />
              <div className="mt-4 px-4 py-3 bg-card rounded-2xl border border-border flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <Navigation className={`w-5 h-5 flex-shrink-0 ${gpsStatus === "granted" ? "text-green-500" : gpsStatus === "denied" ? "text-red-500" : "text-muted-foreground"}`} />
                  <div>
                    <p className="font-medium text-[15px]">Usar a minha localização</p>
                    <p className="text-[13px] text-muted-foreground font-normal">
                      {gpsStatus === "granted" ? "Localização ativa" :
                       gpsStatus === "denied" ? "Permissão negada" :
                       gpsStatus === "requesting" ? "A obter localização…" :
                       "Para filtrar por distância real"}
                    </p>
                  </div>
                </div>
                {gpsStatus === "granted" ? (
                  <Switch
                    checked={filters.useGps}
                    onCheckedChange={(c) => setFilters((f) => ({ ...f, useGps: c }))}
                  />
                ) : (
                  <button
                    onClick={requestGps}
                    disabled={gpsStatus === "requesting"}
                    className="text-[13px] font-semibold h-9 px-3.5 bg-primary text-white rounded-full hover:bg-primary/90 disabled:opacity-50 transition-colors flex-shrink-0"
                  >
                    {gpsStatus === "requesting" ? "…" : gpsStatus === "denied" ? "Tentar de novo" : "Ativar"}
                  </button>
                )}
              </div>
            </div>

            {/* Género */}
            <div>
              <label className="block font-semibold text-[15px] mb-3">Mostrar-me</label>
              <div className="grid grid-cols-3 gap-2">
                {[{ value: "all", label: "Todos" }, { value: "women", label: "Mulheres" }, { value: "men", label: "Homens" }].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={filters.gender === opt.value}
                    onClick={() => setFilters({ ...filters, gender: opt.value as Filters["gender"] })}
                    className={`h-11 rounded-full font-semibold text-[15px] transition-colors border ${
                      filters.gender === opt.value
                        ? "border-primary bg-primary/5 text-primary"
                        : "border-border text-foreground hover:border-foreground/40"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Apenas Verificados */}
            <div className="flex items-center justify-between gap-4 px-4 py-3 bg-card rounded-2xl border border-border">
              <div>
                <p className="font-medium text-[15px]">Só perfis verificados</p>
                <p className="text-[13px] text-muted-foreground font-normal">Com o selo azul de verificação</p>
              </div>
              <Switch
                checked={filters.showVerifiedOnly}
                onCheckedChange={(c) => setFilters({ ...filters, showVerifiedOnly: c })}
              />
            </div>
          </div>

          <div className="px-5 pb-5">
            <Button
              onClick={() => {
                const coords = filters.useGps && gpsCoords ? gpsCoords : null;
                onApply(filters, coords);
                onClose();
              }}
              className="w-full h-12 rounded-full font-semibold text-[16px]"
            >
              Aplicar
            </Button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
