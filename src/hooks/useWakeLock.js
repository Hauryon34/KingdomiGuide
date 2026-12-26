import { useState, useEffect, useRef, useCallback } from 'react';

/**
 * Hook Anti-Veille (Screen Wake Lock API) + Économiseur d'écran OLED noir pur
 * Maintient la connexion WebRTC active sur mobile sans vider la batterie pendant la partie.
 */
export function useWakeLock({ enabled = false, dimTimeoutMs = 90000 } = {}) {
  const [isWakeLockActive, setIsWakeLockActive] = useState(false);
  const [isDimmed, setIsDimmed] = useState(false);
  const wakeLockRef = useRef(null);
  const dimTimerRef = useRef(null);

  const releaseWakeLock = useCallback(async () => {
    if (wakeLockRef.current) {
      try {
        await wakeLockRef.current.release();
      } catch {
        // Ignore release errors
      }
      wakeLockRef.current = null;
    }
    setIsWakeLockActive(false);
  }, []);

  const requestWakeLock = useCallback(async () => {
    if (!enabled) return;
    if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) return;
    if (document.visibilityState !== 'visible') return;

    try {
      const sentinel = await navigator.wakeLock.request('screen');
      wakeLockRef.current = sentinel;
      setIsWakeLockActive(true);
      sentinel.addEventListener('release', () => {
        if (wakeLockRef.current === sentinel) {
          wakeLockRef.current = null;
          setIsWakeLockActive(false);
        }
      });
    } catch {
      // Peut être refusé si économie d'énergie stricte ou onglet en arrière-plan
      setIsWakeLockActive(false);
    }
  }, [enabled]);

  const resetDimTimer = useCallback(() => {
    if (dimTimerRef.current) {
      clearTimeout(dimTimerRef.current);
      dimTimerRef.current = null;
    }
    if (enabled && dimTimeoutMs > 0) {
      dimTimerRef.current = setTimeout(() => {
        if (document.visibilityState === 'visible') {
          setIsDimmed(true);
        }
      }, dimTimeoutMs);
    }
  }, [enabled, dimTimeoutMs]);

  const wakeUp = useCallback(() => {
    setIsDimmed(false);
    resetDimTimer();
  }, [resetDimTimer]);

  const triggerDimNow = useCallback(() => {
    if (enabled) {
      setIsDimmed(true);
    }
  }, [enabled]);

  // Acquisition / ré-acquisition du Wake Lock natif
  useEffect(() => {
    if (!enabled) {
      releaseWakeLock();
      setIsDimmed(false);
      if (dimTimerRef.current) {
        clearTimeout(dimTimerRef.current);
        dimTimerRef.current = null;
      }
      return;
    }

    requestWakeLock();
    resetDimTimer();

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        requestWakeLock();
        resetDimTimer();
      }
    };

    const handleActivity = () => {
      setIsDimmed(false);
      resetDimTimer();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pointerdown', handleActivity, { passive: true });
    window.addEventListener('keydown', handleActivity, { passive: true });

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pointerdown', handleActivity);
      window.removeEventListener('keydown', handleActivity);
      if (dimTimerRef.current) {
        clearTimeout(dimTimerRef.current);
        dimTimerRef.current = null;
      }
      releaseWakeLock();
    };
  }, [enabled, requestWakeLock, releaseWakeLock, resetDimTimer]);

  return {
    isWakeLockActive,
    isDimmed,
    wakeUp,
    triggerDimNow,
    isSupported: typeof navigator !== 'undefined' && 'wakeLock' in navigator
  };
}
