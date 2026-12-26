import React from 'react';
import {
  X,
  Users,
  Share2,
  Download,
  CheckCircle2,
  ChevronRight,
  Sun,
  Moon,
  Laptop,
  Monitor,
  Smartphone,
  ShieldCheck,
  Volume2,
  VolumeX,
  Vibrate,
  RotateCcw
} from 'lucide-react';
import { playClickSound } from '../utils/audioHaptics';

export default function SettingsModal({
  isOpen,
  onClose,
  mpRole,
  mpRoomCode,
  mpConnectedCount,
  onOpenMultiplayer,
  onOpenShareApp,
  canPromptInstall,
  isStandalone,
  onPromptInstall,
  themeMode,
  setThemeMode,
  isMobileFrame,
  setIsMobileFrame,
  keepAwake,
  onToggleKeepAwake,
  soundOn,
  onToggleSound,
  hapticOn,
  onToggleHaptic,
  confirmReset,
  onResetGame
}) {
  if (!isOpen) return null;

  const handleInstallRowClick = () => {
    playClickSound();
    if (canPromptInstall) {
      onPromptInstall?.();
    } else {
      onClose();
      onOpenShareApp?.();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center safe-modal-backdrop bg-zinc-950/60 dark:bg-zinc-950/80 backdrop-blur-md animate-fade-in">
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 rounded-3xl w-full max-w-sm shadow-2xl flex flex-col max-h-[86dvh] overflow-hidden">
        {/* En-tête fixe */}
        <div className="shrink-0 flex items-center justify-between px-5 pt-5 pb-3 border-b border-zinc-100 dark:border-zinc-800/80">
          <span className="font-display font-extrabold text-base text-zinc-900 dark:text-zinc-100">
            Paramètres
          </span>
          <button
            type="button"
            onClick={() => {
              playClickSound();
              onClose();
            }}
            className="p-1.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        {/* Corps défilable organisé en 4 catégories */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-4 space-y-5">
          {/* 1. PARTAGE & MULTIJOUEUR */}
          <section className="space-y-1.5">
            <span className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider px-1 block">
              Partage & Multijoueur
            </span>
            <div className="bg-zinc-50 dark:bg-zinc-950/60 rounded-2xl border border-zinc-200/70 dark:border-zinc-800/80 divide-y divide-zinc-200/60 dark:divide-zinc-800/70 overflow-hidden">
              {/* Salon Multijoueur */}
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  onClose();
                  onOpenMultiplayer();
                }}
                className="w-full p-3.5 flex items-center justify-between text-left hover:bg-zinc-100/80 dark:hover:bg-zinc-900/60 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-500 flex items-center justify-center flex-shrink-0">
                    <Users size={16} />
                  </div>
                  <div className="min-w-0">
                    <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100 block truncate">
                      {mpRole === 'host'
                        ? `Salon ${mpRoomCode}`
                        : mpRole === 'guest'
                        ? `Salon ${mpRoomCode} (Invité)`
                        : 'Salon Multijoueur'}
                    </span>
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block truncate">
                      {mpRole === 'host'
                        ? `${mpConnectedCount} ${mpConnectedCount > 1 ? 'invités connectés' : 'invité connecté'}`
                        : mpRole === 'guest'
                        ? 'Voir le statut ou quitter le salon'
                        : 'Créer ou rejoindre une partie en direct'}
                    </span>
                  </div>
                </div>
                <ChevronRight size={15} className="text-zinc-400 flex-shrink-0" />
              </button>

              {/* Partager l'application (QR Code permanent) */}
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  onClose();
                  onOpenShareApp();
                }}
                className="w-full p-3.5 flex items-center justify-between text-left hover:bg-zinc-100/80 dark:hover:bg-zinc-900/60 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-sky-500/15 text-sky-500 flex items-center justify-center flex-shrink-0">
                    <Share2 size={16} />
                  </div>
                  <div className="min-w-0">
                    <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100 block truncate">
                      Partager l'application
                    </span>
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block truncate">
                      QR Code permanent & lien pour vos amis
                    </span>
                  </div>
                </div>
                <ChevronRight size={15} className="text-zinc-400 flex-shrink-0" />
              </button>

              {/* Installer l'application */}
              {isStandalone ? (
                <div className="p-3.5 flex items-center justify-between">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center flex-shrink-0">
                      <CheckCircle2 size={16} />
                    </div>
                    <div className="min-w-0">
                      <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100 block truncate">
                        Application installée
                      </span>
                      <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block truncate">
                        Mode plein écran actif
                      </span>
                    </div>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex-shrink-0">
                    Installée ✓
                  </span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleInstallRowClick}
                  className="w-full p-3.5 flex items-center justify-between text-left hover:bg-zinc-100/80 dark:hover:bg-zinc-900/60 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center flex-shrink-0">
                      <Download size={16} />
                    </div>
                    <div className="min-w-0">
                      <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100 block truncate">
                        Installer l'application
                      </span>
                      <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block truncate">
                        {canPromptInstall ? "Ajouter sur l'écran d'accueil en 1 clic" : "Guide d'installation plein écran"}
                      </span>
                    </div>
                  </div>
                  {canPromptInstall ? (
                    <span className="text-[11px] font-bold px-2.5 py-1 rounded-xl bg-emerald-500 text-white flex-shrink-0">
                      Installer
                    </span>
                  ) : (
                    <ChevronRight size={15} className="text-zinc-400 flex-shrink-0" />
                  )}
                </button>
              )}
            </div>
          </section>

          {/* 2. APPARENCE */}
          <section className="space-y-1.5">
            <span className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider px-1 block">
              Apparence
            </span>
            <div className="space-y-2">
              <div className="grid grid-cols-3 gap-1 bg-zinc-100 dark:bg-zinc-950 p-1 rounded-2xl border border-zinc-200/70 dark:border-zinc-800">
                {[
                  { id: 'light', label: 'Clair', icon: Sun },
                  { id: 'dark', label: 'Sombre', icon: Moon },
                  { id: 'auto', label: 'Auto', icon: Laptop }
                ].map(({ id, label, icon: Icon }) => {
                  const active = themeMode === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        playClickSound();
                        setThemeMode(id);
                      }}
                      className={`py-2 px-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                        active
                          ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-xs'
                          : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                      }`}
                    >
                      <Icon size={13} />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Simulateur PC uniquement */}
              <div className="hidden md:flex items-center justify-between p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200/70 dark:border-zinc-800/80">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-zinc-500/10 text-zinc-500 flex items-center justify-center">
                    {isMobileFrame ? <Monitor size={16} /> : <Smartphone size={16} />}
                  </div>
                  <div>
                    <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100 block">Cadre S25 Ultra</span>
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block">Format 19.5:9 sur ordinateur</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    setIsMobileFrame(!isMobileFrame);
                  }}
                  className="px-2.5 py-1 rounded-xl bg-zinc-200/80 dark:bg-zinc-800 text-xs font-semibold text-zinc-800 dark:text-zinc-200"
                >
                  {isMobileFrame ? 'Actif' : 'Inactif'}
                </button>
              </div>
            </div>
          </section>

          {/* 3. CONFORT DE JEU */}
          <section className="space-y-1.5">
            <span className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider px-1 block">
              Confort de jeu
            </span>
            <div className="bg-zinc-50 dark:bg-zinc-950/60 rounded-2xl border border-zinc-200/70 dark:border-zinc-800/80 divide-y divide-zinc-200/60 dark:divide-zinc-800/70 overflow-hidden">
              {/* Anti-Veille & Éco OLED */}
              <div className="flex items-center justify-between p-3.5">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center">
                    <ShieldCheck size={16} />
                  </div>
                  <div>
                    <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100 block">Anti-Veille & Éco OLED</span>
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block">Garde la partie et le salon actifs</span>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={keepAwake}
                  onClick={onToggleKeepAwake}
                  className={`w-11 h-6 flex items-center rounded-full p-0.5 transition-colors flex-shrink-0 ${
                    keepAwake ? 'bg-emerald-500 justify-end' : 'bg-zinc-300 dark:bg-zinc-800 justify-start'
                  }`}
                >
                  <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
                </button>
              </div>

              {/* Effets sonores */}
              <div className="flex items-center justify-between p-3.5">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center">
                    {soundOn ? <Volume2 size={16} /> : <VolumeX size={16} />}
                  </div>
                  <div>
                    <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100 block">Effets sonores</span>
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block">Sons de tuiles, dés et victoires</span>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={soundOn}
                  onClick={onToggleSound}
                  className={`w-11 h-6 flex items-center rounded-full p-0.5 transition-colors flex-shrink-0 ${
                    soundOn ? 'bg-amber-500 justify-end' : 'bg-zinc-300 dark:bg-zinc-800 justify-start'
                  }`}
                >
                  <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
                </button>
              </div>

              {/* Retours haptiques */}
              <div className="flex items-center justify-between p-3.5">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-indigo-500/10 text-indigo-500 flex items-center justify-center">
                    <Vibrate size={16} />
                  </div>
                  <div>
                    <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100 block">Retours haptiques</span>
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block">Vibrations au toucher</span>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={hapticOn}
                  onClick={onToggleHaptic}
                  className={`w-11 h-6 flex items-center rounded-full p-0.5 transition-colors flex-shrink-0 ${
                    hapticOn ? 'bg-indigo-500 justify-end' : 'bg-zinc-300 dark:bg-zinc-800 justify-start'
                  }`}
                >
                  <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
                </button>
              </div>
            </div>
          </section>

          {/* 4. PARTIE EN COURS */}
          <section className="space-y-2">
            <span className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider px-1 block">
              Partie en cours
            </span>
            <button
              type="button"
              onClick={onResetGame}
              className={`w-full py-3 px-4 rounded-2xl border font-bold text-xs flex items-center justify-center gap-2 transition-all ${
                confirmReset
                  ? 'bg-rose-600 text-white border-rose-500 animate-pulse'
                  : 'bg-rose-500/10 border-rose-500/20 text-rose-600 dark:text-rose-400 hover:bg-rose-500/15'
              }`}
            >
              <RotateCcw size={14} />
              <span>
                {confirmReset
                  ? 'Confirmer la réinitialisation ?'
                  : 'Réinitialiser la partie'}
              </span>
            </button>
            <p className="text-[10px] text-center text-zinc-400 dark:text-zinc-600 font-mono pt-1">
              KingdomiGuide v2.4
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
