import React, { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  X,
  QrCode,
  Users,
  Copy,
  Check,
  Share2,
  Wifi,
  WifiOff,
  RefreshCw,
  LogOut,
  Smartphone,
  ArrowRight,
  AlertCircle
} from 'lucide-react';
import { MEEPLES } from '../types/kingdomino';
import { buildRoomInviteUrl, normalizeRoomCode } from '../utils/multiplayerProtocol';
import { playClickSound } from '../utils/audioHaptics';

export default function MultiplayerModal({
  isOpen,
  onClose,
  role,
  roomCode,
  brokerIndex = 0,
  status,
  errorMessage,
  connectedClientsCount,
  selectedMeeples = [],
  playerNames = {},
  meepleOwners = {},
  onCreateSession,
  onCloseSession,
  onJoinSession,
  onLeaveSession,
  onReconnect
}) {
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const inviteUrl = roomCode ? buildRoomInviteUrl(roomCode, brokerIndex) : '';
  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const handleCopyLink = async () => {
    playClickSound();
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback silencieux
    }
  };

  const handleShareLink = async () => {
    playClickSound();
    if (!canNativeShare) {
      handleCopyLink();
      return;
    }
    try {
      await navigator.share({
        title: 'KingdomiGuide — Rejoindre la partie',
        text: `Rejoins ma partie de Kingdomino (code : ${roomCode})`,
        url: inviteUrl
      });
    } catch {
      // Utilisateur a annulé le partage
    }
  };

  const handleJoinSubmit = (e) => {
    e.preventDefault();
    const cleaned = normalizeRoomCode(joinCodeInput);
    if (cleaned.length !== 4) return;
    playClickSound();
    onJoinSession(cleaned);
  };

  const renderStatusBadge = () => {
    if (status === 'connected') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[11px] font-bold">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          {role === 'host'
            ? `En ligne • ${connectedClientsCount} ${connectedClientsCount > 1 ? 'invités' : 'invité'}`
            : `Connecté à ${roomCode}`}
        </span>
      );
    }
    if (status === 'connecting' || status === 'reconnecting') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[11px] font-bold">
          <RefreshCw size={11} className="animate-spin" />
          {status === 'reconnecting' ? 'Reconnexion...' : 'Connexion...'}
        </span>
      );
    }
    if (status === 'error') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-400 text-[11px] font-bold">
          <WifiOff size={11} />
          Hors-ligne
        </span>
      );
    }
    return null;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center safe-modal-backdrop bg-zinc-950/60 dark:bg-zinc-950/80 backdrop-blur-md animate-fade-in overflow-y-auto">
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 rounded-3xl p-5 w-full max-w-sm shadow-2xl space-y-4 relative my-auto max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-500 flex items-center justify-center">
              <QrCode size={17} />
            </div>
            <div>
              <span className="font-display font-extrabold text-base text-zinc-900 dark:text-zinc-100 block leading-tight">
                Multijoueur
              </span>
              <span className="text-[11px] text-zinc-400 dark:text-zinc-500 block">
                Jouez à plusieurs facilement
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

        {/* Erreur éventuelle */}
        {errorMessage && (
          <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-600 dark:text-rose-300 flex items-center gap-2">
            <AlertCircle size={15} className="flex-shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* ÉTAT 1 : SOLO (Créer ou Rejoindre) */}
        {role === 'solo' && (
          <div className="space-y-3.5">
            <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800/80 space-y-3">
              <div className="space-y-1">
                <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                  <Users size={14} className="text-amber-500" />
                  Héberger une partie
                </span>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                  Créez un salon où chaque participant suit l'avancée de la partie sur son smartphone.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  onCreateSession();
                }}
                className="w-full py-3 px-4 rounded-xl bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950 font-bold font-display text-xs flex items-center justify-center gap-2 shadow-sm hover:opacity-95 active:scale-[0.98] transition-all"
              >
                <QrCode size={15} />
                <span>Créer un salon</span>
              </button>
            </div>

            <div className="flex items-center gap-2 text-[11px] text-zinc-400">
              <div className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
              <span>ou rejoindre avec un code</span>
              <div className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
            </div>

            <form onSubmit={handleJoinSubmit} className="flex items-center gap-2">
              <input
                type="text"
                maxLength={4}
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(normalizeRoomCode(e.target.value))}
                placeholder="ex: K7M4"
                className="flex-1 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3.5 py-2 text-base sm:text-xs font-mono font-bold tracking-widest uppercase text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 placeholder:normal-case placeholder:tracking-normal placeholder:font-sans focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
              <button
                type="submit"
                disabled={joinCodeInput.length !== 4}
                className={`py-2.5 px-4 rounded-xl font-bold text-xs flex items-center gap-1 transition-all ${
                  joinCodeInput.length === 4
                    ? 'bg-amber-500 text-zinc-950 hover:bg-amber-400'
                    : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-400 cursor-not-allowed'
                }`}
              >
                <span>Rejoindre</span>
                <ArrowRight size={14} />
              </button>
            </form>
          </div>
        )}

        {/* ÉTAT 2 : HÔTE (QR Code + Liste connectés) */}
        {role === 'host' && (
          <div className="space-y-4">
            <div className="flex items-center justify-center">
              {renderStatusBadge()}
            </div>

            {/* Bloc QR Code toujours sur fond blanc pur pour scan garanti */}
            <div className="flex flex-col items-center gap-3 p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800/80">
              <div className="p-3.5 bg-white rounded-2xl shadow-sm border border-zinc-100">
                <QRCodeSVG
                  value={inviteUrl}
                  size={176}
                  level="M"
                  bgColor="#FFFFFF"
                  fgColor="#09090B"
                />
              </div>

              <div className="text-center space-y-0.5">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400 block">
                  Code de la session
                </span>
                <span className="text-2xl font-extrabold font-mono tracking-[0.28em] text-zinc-900 dark:text-white pl-1.5">
                  {roomCode}
                </span>
              </div>

              <div className="flex items-center gap-2 w-full pt-1">
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="flex-1 py-2 px-3 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center gap-1.5 transition-all"
                >
                  {copied ? <Check size={14} className="text-emerald-500" /> : <Copy size={14} />}
                  <span>{copied ? 'Lien copié !' : 'Copier le lien'}</span>
                </button>

                {canNativeShare && (
                  <button
                    type="button"
                    onClick={handleShareLink}
                    className="py-2 px-3.5 rounded-xl bg-amber-500 text-zinc-950 text-xs font-bold hover:bg-amber-400 flex items-center justify-center gap-1.5 transition-all"
                  >
                    <Share2 size={14} />
                    <span>Partager</span>
                  </button>
                )}
              </div>
            </div>

            {/* Aperçu des participants inscrits */}
            {selectedMeeples.length > 0 && (
              <div className="space-y-1.5">
                <span className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider px-1">
                  Participants ({selectedMeeples.length})
                </span>
                <div className="bg-zinc-50 dark:bg-zinc-950/50 rounded-2xl border border-zinc-200/70 dark:border-zinc-800/80 divide-y divide-zinc-200/50 dark:divide-zinc-800/70">
                  {selectedMeeples.map((id) => {
                    const m = MEEPLES.find(x => x.id === id);
                    const isRemote = meepleOwners[id] && meepleOwners[id] !== 'host';
                    return (
                      <div key={id} className="px-3 py-2 flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: m?.color }} />
                          <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                            {playerNames[id] || m?.label}
                          </span>
                        </div>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 ${
                          isRemote
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                            : 'bg-zinc-200/80 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400'
                        }`}>
                          {isRemote ? (
                            <>
                              <Smartphone size={10} /> Distant
                            </>
                          ) : (
                            'Hôte / Local'
                          )}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Actions Hôte */}
            <div className="flex items-center gap-2">
              {status !== 'connected' && (
                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    onReconnect();
                  }}
                  className="flex-1 py-2.5 px-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 font-bold text-xs flex items-center justify-center gap-1.5"
                >
                  <RefreshCw size={14} />
                  <span>Reconnecter</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  onCloseSession();
                }}
                className="flex-1 py-2.5 px-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 hover:bg-rose-500/15 font-bold text-xs flex items-center justify-center gap-1.5 transition-all"
              >
                <LogOut size={14} />
                <span>Arrêter la session</span>
              </button>
            </div>
          </div>
        )}

        {/* ÉTAT 3 : INVITÉ */}
        {role === 'guest' && (
          <div className="space-y-4">
            <div className="flex flex-col items-center gap-2.5 p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800/80 text-center">
              <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center">
                <Wifi size={22} />
              </div>
              {renderStatusBadge()}
              <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                Vous participez à la session <strong className="font-mono text-zinc-900 dark:text-white">{roomCode}</strong>. L'hôte choisit les règles et lance les étapes ; vous remplissez votre propre royaume sur cet écran.
              </p>
            </div>

            <div className="flex items-center gap-2">
              {status !== 'connected' && (
                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    onReconnect();
                  }}
                  className="flex-1 py-3 px-4 rounded-xl bg-amber-500 text-zinc-950 font-bold text-xs flex items-center justify-center gap-1.5"
                >
                  <RefreshCw size={14} />
                  <span>Reconnecter</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  onLeaveSession();
                  onClose();
                }}
                className="flex-1 py-3 px-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 hover:bg-rose-500/15 font-bold text-xs flex items-center justify-center gap-1.5 transition-all"
              >
                <LogOut size={14} />
                <span>Quitter la session</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
