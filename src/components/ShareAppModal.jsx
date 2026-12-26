import React, { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  X,
  Share2,
  Copy,
  Check,
  Download,
  Smartphone,
  PlusSquare,
  CheckCircle2
} from 'lucide-react';
import { playClickSound } from '../utils/audioHaptics';

export default function ShareAppModal({
  isOpen,
  onClose,
  canPromptInstall = false,
  isStandalone = false,
  isIos = false,
  onPromptInstall
}) {
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  // URL permanente et propre de l'application (toujours sans ?room= ni ?s=)
  const cleanAppUrl = typeof window !== 'undefined'
    ? `${window.location.origin}${window.location.pathname}`
    : 'https://hauryon34.github.io/KingdomiGuide/';

  const displayHostPath = cleanAppUrl.replace(/^https?:\/\//, '').replace(/\/$/, '');
  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const handleCopy = async () => {
    playClickSound();
    try {
      await navigator.clipboard.writeText(cleanAppUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback silencieux
    }
  };

  const handleNativeShare = async () => {
    playClickSound();
    if (!canNativeShare) {
      handleCopy();
      return;
    }
    try {
      await navigator.share({
        title: 'KingdomiGuide — Compagnon Kingdomino',
        text: "Découvre KingdomiGuide, l'application compagnon pour compter les points et gérer les parties de Kingdomino !",
        url: cleanAppUrl
      });
    } catch {
      // Partage annulé par l'utilisateur
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center safe-modal-backdrop bg-zinc-950/60 dark:bg-zinc-950/80 backdrop-blur-md animate-fade-in overflow-y-auto">
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 rounded-3xl p-5 w-full max-w-sm shadow-2xl space-y-4 relative my-auto max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-sky-500/15 text-sky-500 flex items-center justify-center">
              <Share2 size={17} />
            </div>
            <div>
              <span className="font-display font-extrabold text-base text-zinc-900 dark:text-zinc-100 block leading-tight">
                Partager l'application
              </span>
              <span className="text-[11px] text-zinc-400 dark:text-zinc-500 block">
                Faites découvrir KingdomiGuide
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              playClickSound();
              onClose();
            }}
            className="p-1.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
          >
            <X size={16} />
          </button>
        </div>

        {/* Bloc QR Code permanent */}
        <div className="flex flex-col items-center gap-3 p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800/80">
          <div className="p-3.5 bg-white rounded-2xl shadow-sm border border-zinc-100">
            <QRCodeSVG
              value={cleanAppUrl}
              size={176}
              level="M"
              bgColor="#FFFFFF"
              fgColor="#09090B"
            />
          </div>

          <div className="text-center space-y-0.5 max-w-full">
            <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 block">
              Scannez pour ouvrir dans le navigateur
            </span>
            <span className="text-[11px] font-mono font-semibold text-zinc-700 dark:text-zinc-300 block truncate">
              {displayHostPath}
            </span>
          </div>

          <div className="flex items-center gap-2 w-full pt-1">
            <button
              type="button"
              onClick={handleCopy}
              className="flex-1 py-2.5 px-3 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center gap-1.5 transition-all"
            >
              {copied ? <Check size={14} className="text-emerald-500" /> : <Copy size={14} />}
              <span>{copied ? 'Lien copié !' : 'Copier le lien'}</span>
            </button>

            {canNativeShare && (
              <button
                type="button"
                onClick={handleNativeShare}
                className="py-2.5 px-4 rounded-xl bg-sky-500 text-white text-xs font-bold hover:bg-sky-400 flex items-center justify-center gap-1.5 transition-all"
              >
                <Share2 size={14} />
                <span>Partager</span>
              </button>
            )}
          </div>
        </div>

        {/* Bloc Installation sur l'écran d'accueil */}
        <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800/80 space-y-2.5">
          <div className="flex items-center gap-2">
            <Smartphone size={15} className="text-emerald-500 flex-shrink-0" />
            <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
              Installer en plein écran
            </span>
          </div>

          {isStandalone ? (
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-3 py-2 rounded-xl">
              <CheckCircle2 size={15} className="flex-shrink-0" />
              <span>Application déjà installée sur cet appareil</span>
            </div>
          ) : canPromptInstall ? (
            <button
              type="button"
              onClick={() => {
                playClickSound();
                onPromptInstall?.();
              }}
              className="w-full py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm transition-all active:scale-[0.98]"
            >
              <Download size={14} />
              <span>Installer sur l'écran d'accueil</span>
            </button>
          ) : isIos ? (
            <ol className="text-[11px] text-zinc-600 dark:text-zinc-400 space-y-1.5 leading-snug">
              <li className="flex items-center gap-2">
                <span className="w-4 h-4 rounded-full bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-bold text-[10px] flex items-center justify-center flex-shrink-0">1</span>
                <span>Touchez <strong className="text-zinc-900 dark:text-zinc-200">Partager</strong> dans la barre Safari</span>
              </li>
              <li className="flex items-center gap-2">
                <span className="w-4 h-4 rounded-full bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-bold text-[10px] flex items-center justify-center flex-shrink-0">2</span>
                <span className="inline-flex items-center gap-1">Choisissez <strong className="text-zinc-900 dark:text-zinc-200">Sur l'écran d'accueil</strong> <PlusSquare size={12} className="inline" /></span>
              </li>
            </ol>
          ) : (
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
              Ouvrez le menu <strong className="text-zinc-800 dark:text-zinc-200">⋮</strong> de votre navigateur puis choisissez <strong className="text-zinc-800 dark:text-zinc-200">« Installer l'application »</strong> pour l'ouvrir en plein écran.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
