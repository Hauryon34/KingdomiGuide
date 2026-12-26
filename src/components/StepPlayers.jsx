import React from 'react';
import { MEEPLES } from '../types/kingdomino';
import MeepleIcon from './MeepleIcon';
import { Check, QrCode, Smartphone, Lock, RefreshCw, AlertCircle } from 'lucide-react';
import { playClickSound, triggerHaptic } from '../utils/audioHaptics';

export default function StepPlayers({
  selectedMeeples,
  setSelectedMeeples,
  playerNames,
  setPlayerNames,
  mpRole = 'solo',
  mpStatus = 'idle',
  mpError = null,
  mpRoomCode = '',
  mpConnectedCount = 0,
  mpClientId = '',
  meepleOwners = {},
  onOpenMultiplayer,
  onReconnect,
  onGuestClaimMeeple,
  onGuestReleaseMeeple,
  onGuestUpdateName
}) {
  const isGuest = mpRole === 'guest';
  const isHost = mpRole === 'host';
  const isGuestWaitingConnection = isGuest && mpStatus !== 'connected';

  const handleToggle = (meepleId) => {
    const owner = meepleOwners[meepleId];

    if (isGuest) {
      if (isGuestWaitingConnection) return;
      const isSelected = selectedMeeples.includes(meepleId);
      const isMine = owner === mpClientId;
      if (isSelected && !isMine) return; // Pris par un autre joueur

      playClickSound();
      triggerHaptic(20);
      if (isMine) {
        onGuestReleaseMeeple?.(meepleId);
      } else {
        onGuestClaimMeeple?.(meepleId);
      }
      return;
    }

    // Mode Solo ou Hôte
    playClickSound();
    triggerHaptic(20);
    if (selectedMeeples.includes(meepleId)) {
      setSelectedMeeples(selectedMeeples.filter(id => id !== meepleId));
    } else {
      setSelectedMeeples([...selectedMeeples, meepleId]);
    }
  };

  return (
    <div className="space-y-4 max-w-sm mx-auto px-1 animate-fade-in">
      {/* Title Section */}
      <div className="text-center space-y-1.5">
        <h2 className="text-xl font-extrabold font-display tracking-tight text-zinc-900 dark:text-zinc-100">
          {isGuest ? 'Choisissez votre pion' : 'Qui participe ?'}
        </h2>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          {isGuest
            ? 'Touchez une couleur disponible puis entrez votre prénom'
            : 'Sélectionnez les couleurs des joueurs autour de la table'}
        </p>

        {/* Bouton rapide QR Code / Statut Multijoueur */}
        {onOpenMultiplayer && (
          <div className="pt-1 flex justify-center">
            <button
              type="button"
              onClick={() => {
                playClickSound();
                onOpenMultiplayer();
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-all active:scale-95 ${
                isHost || isGuest
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-400'
                  : 'bg-white dark:bg-zinc-900 border-zinc-200/80 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 hover:border-amber-500/50 shadow-xs'
              }`}
            >
              {isHost ? (
                <>
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  <QrCode size={13} />
                  <span>Salon {mpRoomCode} • {mpConnectedCount} {mpConnectedCount > 1 ? 'invités' : 'invité'}</span>
                </>
              ) : isGuest ? (
                mpStatus === 'connected' ? (
                  <>
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    <span>Connecté au salon {mpRoomCode}</span>
                  </>
                ) : (
                  <>
                    <RefreshCw size={12} className={mpStatus === 'error' ? 'text-rose-500' : 'animate-spin text-amber-500'} />
                    <span>{mpStatus === 'error' ? `Déconnecté (${mpRoomCode})` : `Connexion au salon ${mpRoomCode}…`}</span>
                  </>
                )
              ) : (
                <>
                  <QrCode size={13} className="text-amber-500" />
                  <span>Créer un salon</span>
                </>
              )}
            </button>
          </div>
        )}

        {/* Alerte de connexion en direct côté Invité */}
        {isGuest && mpError && (
          <div className="mt-2 p-3 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-600 dark:text-rose-300 flex items-center justify-between gap-2 text-left">
            <div className="flex items-center gap-2 min-w-0">
              <AlertCircle size={15} className="flex-shrink-0" />
              <span className="leading-snug">{mpError}</span>
            </div>
            {onReconnect && (
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  onReconnect();
                }}
                className="px-2.5 py-1 rounded-xl bg-rose-500 text-white font-bold text-[11px] flex-shrink-0"
              >
                Réessayer
              </button>
            )}
          </div>
        )}
      </div>

      {/* 2x2 Bento Grid de Figurines Modernes */}
      <div className={`grid grid-cols-2 gap-2.5 transition-opacity ${isGuestWaitingConnection ? 'opacity-50 pointer-events-none' : ''}`}>
        {MEEPLES.map((meeple) => {
          const isSelected = selectedMeeples.includes(meeple.id);
          const owner = meepleOwners[meeple.id];
          const isRemote = Boolean(owner && owner !== 'host');
          const isMine = isGuest && owner === mpClientId;
          const isTakenByOther = isGuest && isSelected && !isMine;

          return (
            <button
              key={meeple.id}
              type="button"
              disabled={isTakenByOther}
              onClick={() => handleToggle(meeple.id)}
              className={`p-3.5 rounded-2xl border flex flex-col items-center justify-center gap-2 transition-all duration-200 relative ${
                isSelected
                  ? `bg-white dark:bg-zinc-900 ${meeple.border} ring-2 ${meeple.border}/25 shadow-card ${isTakenByOther ? 'opacity-60 cursor-not-allowed' : ''}`
                  : 'border-zinc-200/80 dark:border-zinc-800/80 bg-white/60 dark:bg-zinc-900/40 opacity-65 hover:opacity-100'
              }`}
            >
              {/* Badge d'état en haut à gauche (Distant / Vous / Pris) */}
              {isHost && isSelected && isRemote && (
                <div className="absolute top-2.5 left-2.5 px-1.5 py-0.5 rounded-md bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[9px] font-bold flex items-center gap-0.5">
                  <Smartphone size={9} />
                  <span>Distant</span>
                </div>
              )}
              {isMine && (
                <div className="absolute top-2.5 left-2.5 px-1.5 py-0.5 rounded-md bg-amber-500 text-zinc-950 text-[9px] font-extrabold">
                  Vous
                </div>
              )}
              {isTakenByOther && (
                <div className="absolute top-2.5 left-2.5 px-1.5 py-0.5 rounded-md bg-zinc-200 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 text-[9px] font-bold flex items-center gap-0.5">
                  <Lock size={9} />
                  <span>Pris</span>
                </div>
              )}

              {/* Coche de sélection */}
              <div
                className={`absolute top-2.5 right-2.5 w-5 h-5 rounded-full flex items-center justify-center transition-all ${
                  isSelected
                    ? 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 scale-100'
                    : 'border border-zinc-300 dark:border-zinc-700 bg-transparent scale-90 opacity-50'
                }`}
              >
                {isSelected && <Check size={12} strokeWidth={3} />}
              </div>

              <MeepleIcon color={meeple.color} size={44} showCrown={isSelected} />

              <span className={`text-xs font-bold tracking-tight ${
                isSelected ? 'text-zinc-900 dark:text-zinc-100' : 'text-zinc-500 dark:text-zinc-400'
              }`}>
                {meeple.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* Champs de prénoms style iOS Grouped List */}
      {selectedMeeples.length > 0 && (
        <div className="space-y-2 pt-1 animate-fade-in text-left">
          <div className="flex items-center justify-between px-1">
            <span className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
              Participants
            </span>
            <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-full">
              {selectedMeeples.length} {selectedMeeples.length > 1 ? 'joueurs' : 'joueur'}
            </span>
          </div>

          <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 shadow-soft divide-y divide-zinc-100 dark:divide-zinc-800/70 overflow-hidden">
            {selectedMeeples.map((meepleId, idx) => {
              const meeple = MEEPLES.find(m => m.id === meepleId);
              const owner = meepleOwners[meepleId];
              const isMine = isGuest && owner === mpClientId;
              const isReadOnlyInput = isGuest && !isMine;

              return (
                <div
                  key={meepleId}
                  className="flex items-center gap-3 px-3.5 py-2.5 focus-within:bg-zinc-50/80 dark:focus-within:bg-zinc-800/40 transition-colors"
                >
                  <span
                    className="w-3 h-3 rounded-full flex-shrink-0 shadow-xs"
                    style={{ backgroundColor: meeple.color }}
                  />
                  <div className="flex-1 min-w-0">
                    {isReadOnlyInput ? (
                      <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block truncate">
                        {playerNames[meepleId] || `Joueur ${idx + 1} (${meeple.label})`}
                      </span>
                    ) : (
                      <input
                        type="text"
                        maxLength={18}
                        enterKeyHint="done"
                        value={playerNames[meepleId] || ''}
                        placeholder={`Joueur ${idx + 1} (${meeple.label})`}
                        onFocus={(e) => {
                          setTimeout(() => {
                            e.target.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                          }, 150);
                        }}
                        onChange={(e) => {
                          if (isGuest && isMine) {
                            onGuestUpdateName?.(meepleId, e.target.value);
                          } else {
                            setPlayerNames({
                              ...playerNames,
                              [meepleId]: e.target.value
                            });
                          }
                        }}
                        className="bg-transparent text-base sm:text-xs font-medium text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none w-full"
                      />
                    )}
                  </div>
                  <span className="text-[11px] font-medium text-zinc-400 dark:text-zinc-500 flex-shrink-0">
                    {isMine ? 'Vous' : meeple.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
