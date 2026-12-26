import { useState, useEffect, useRef, useCallback } from 'react';
import Peer from 'peerjs';
import {
  generateRoomCode,
  normalizeRoomCode,
  peerIdFromRoomCode,
  getRoomCodeFromUrl,
  clearRoomCodeFromUrl,
  getOrCreateClientId,
  saveMultiplayerSession,
  loadMultiplayerSession
} from '../utils/multiplayerProtocol';

/**
 * Hook Multijoueur PeerJS (WebRTC DataChannel, topologie étoile Hôte autoritaire)
 */
export function useMultiplayer({ getLatestState, onHostReceiveAction, onGuestReceiveState }) {
  const clientIdRef = useRef(getOrCreateClientId());

  const [role, setRole] = useState('solo'); // 'solo' | 'host' | 'guest'
  const [roomCode, setRoomCode] = useState('');
  const [status, setStatus] = useState('idle'); // 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'error'
  const [errorMessage, setErrorMessage] = useState(null);
  const [connectedClientsCount, setConnectedClientsCount] = useState(0);

  const peerRef = useRef(null);
  const hostConnectionsRef = useRef(new Map()); // peerId -> { conn, clientId }
  const guestConnRef = useRef(null);
  const heartbeatRef = useRef(null);
  const connectTimeoutRef = useRef(null);
  const intentionalCloseRef = useRef(false);

  const getLatestStateRef = useRef(getLatestState);
  const onHostReceiveActionRef = useRef(onHostReceiveAction);
  const onGuestReceiveStateRef = useRef(onGuestReceiveState);

  useEffect(() => {
    getLatestStateRef.current = getLatestState;
    onHostReceiveActionRef.current = onHostReceiveAction;
    onGuestReceiveStateRef.current = onGuestReceiveState;
  }, [getLatestState, onHostReceiveAction, onGuestReceiveState]);

  const cleanupPeer = useCallback(() => {
    if (heartbeatRef.current) {
      clearInterval(heartbeatRef.current);
      heartbeatRef.current = null;
    }
    if (connectTimeoutRef.current) {
      clearTimeout(connectTimeoutRef.current);
      connectTimeoutRef.current = null;
    }
    if (guestConnRef.current) {
      try {
        guestConnRef.current.close();
      } catch {
        // Ignore
      }
      guestConnRef.current = null;
    }
    hostConnectionsRef.current.forEach(({ conn }) => {
      try {
        conn.close();
      } catch {
        // Ignore
      }
    });
    hostConnectionsRef.current.clear();
    setConnectedClientsCount(0);

    if (peerRef.current) {
      try {
        peerRef.current.destroy();
      } catch {
        // Ignore
      }
      peerRef.current = null;
    }
  }, []);

  const updateConnectedCount = useCallback(() => {
    let openCount = 0;
    hostConnectionsRef.current.forEach(({ conn }) => {
      if (conn?.open) openCount++;
    });
    setConnectedClientsCount(openCount);
  }, []);

  const broadcastState = useCallback((stateSnapshot) => {
    if (hostConnectionsRef.current.size === 0) return;
    const payload = {
      type: 'STATE_SYNC',
      state: stateSnapshot
    };
    hostConnectionsRef.current.forEach(({ conn }) => {
      if (conn?.open) {
        try {
          conn.send(payload);
        } catch {
          // Ignore send errors on closing channel
        }
      }
    });
  }, []);

  const createSession = useCallback((requestedCode = null, retryCount = 0) => {
    intentionalCloseRef.current = true;
    cleanupPeer();
    intentionalCloseRef.current = false;

    const code = normalizeRoomCode(requestedCode || generateRoomCode());
    setRole('host');
    setRoomCode(code);
    setStatus('connecting');
    setErrorMessage(null);

    const peer = new Peer(peerIdFromRoomCode(code), {
      debug: 0
    });
    peerRef.current = peer;

    peer.on('open', () => {
      setStatus('connected');
      setErrorMessage(null);
      saveMultiplayerSession({ role: 'host', roomCode: code });
    });

    peer.on('connection', (conn) => {
      hostConnectionsRef.current.set(conn.peer, { conn, clientId: null });

      conn.on('open', () => {
        updateConnectedCount();
        const snapshot = getLatestStateRef.current?.();
        if (snapshot) {
          try {
            conn.send({ type: 'STATE_SYNC', state: snapshot });
          } catch {
            // Ignore
          }
        }
      });

      conn.on('data', (msg) => {
        if (!msg || typeof msg !== 'object') return;
        if (msg.type === 'PING') {
          try {
            conn.send({ type: 'PONG' });
          } catch {
            // Ignore
          }
          return;
        }
        if (msg.type === 'JOIN' && typeof msg.clientId === 'string') {
          hostConnectionsRef.current.set(conn.peer, { conn, clientId: msg.clientId });
          updateConnectedCount();
          const snapshot = getLatestStateRef.current?.();
          if (snapshot) {
            try {
              conn.send({ type: 'STATE_SYNC', state: snapshot });
            } catch {
              // Ignore
            }
          }
          return;
        }
        onHostReceiveActionRef.current?.(msg);
      });

      conn.on('close', () => {
        hostConnectionsRef.current.delete(conn.peer);
        updateConnectedCount();
      });

      conn.on('error', () => {
        hostConnectionsRef.current.delete(conn.peer);
        updateConnectedCount();
      });
    });

    peer.on('disconnected', () => {
      if (intentionalCloseRef.current) return;
      setStatus('reconnecting');
      try {
        peer.reconnect();
      } catch {
        // Ignore
      }
    });

    peer.on('error', (err) => {
      if (intentionalCloseRef.current) return;
      if (err?.type === 'unavailable-id' && retryCount < 2) {
        createSession(generateRoomCode(), retryCount + 1);
        return;
      }
      setStatus('error');
      setErrorMessage("Connexion réseau interrompue. Vérifiez votre accès Internet puis réessayez.");
    });
  }, [cleanupPeer, updateConnectedCount]);

  const closeSession = useCallback(() => {
    intentionalCloseRef.current = true;
    hostConnectionsRef.current.forEach(({ conn }) => {
      if (conn?.open) {
        try {
          conn.send({ type: 'ROOM_CLOSED' });
        } catch {
          // Ignore
        }
      }
    });
    cleanupPeer();
    setRole('solo');
    setRoomCode('');
    setStatus('idle');
    setErrorMessage(null);
    saveMultiplayerSession(null);
    clearRoomCodeFromUrl();
  }, [cleanupPeer]);

  const leaveSession = useCallback((reasonMsg = null) => {
    intentionalCloseRef.current = true;
    cleanupPeer();
    setRole('solo');
    setRoomCode('');
    setStatus('idle');
    setErrorMessage(reasonMsg);
    saveMultiplayerSession(null);
    clearRoomCodeFromUrl();
  }, [cleanupPeer]);

  const joinSession = useCallback((rawCode) => {
    const code = normalizeRoomCode(rawCode);
    if (code.length !== 4) {
      setErrorMessage("Le code de session doit contenir 4 caractères.");
      return;
    }

    intentionalCloseRef.current = true;
    cleanupPeer();
    intentionalCloseRef.current = false;

    setRole('guest');
    setRoomCode(code);
    setStatus('connecting');
    setErrorMessage(null);
    saveMultiplayerSession({ role: 'guest', roomCode: code });

    const peer = new Peer({ debug: 0 });
    peerRef.current = peer;

    connectTimeoutRef.current = setTimeout(() => {
      if (!guestConnRef.current?.open) {
        setStatus('error');
        setErrorMessage(`Impossible de joindre la session ${code}. Vérifiez que l'hôte est en ligne.`);
      }
    }, 12000);

    peer.on('open', () => {
      const conn = peer.connect(peerIdFromRoomCode(code), { reliable: true });
      guestConnRef.current = conn;

      conn.on('open', () => {
        if (connectTimeoutRef.current) {
          clearTimeout(connectTimeoutRef.current);
          connectTimeoutRef.current = null;
        }
        setStatus('connected');
        setErrorMessage(null);

        try {
          conn.send({ type: 'JOIN', clientId: clientIdRef.current });
        } catch {
          // Ignore
        }

        if (heartbeatRef.current) clearInterval(heartbeatRef.current);
        heartbeatRef.current = setInterval(() => {
          if (conn.open) {
            try {
              conn.send({ type: 'PING' });
            } catch {
              // Ignore
            }
          }
        }, 10000);
      });

      conn.on('data', (msg) => {
        if (!msg || typeof msg !== 'object') return;
        if (msg.type === 'PONG') return;
        if (msg.type === 'STATE_SYNC' && msg.state) {
          onGuestReceiveStateRef.current?.(msg.state);
        } else if (msg.type === 'ROOM_CLOSED') {
          leaveSession("L'hôte a fermé la session multijoueur.");
        }
      });

      conn.on('close', () => {
        if (intentionalCloseRef.current) return;
        setStatus('reconnecting');
      });

      conn.on('error', () => {
        if (intentionalCloseRef.current) return;
        setStatus('error');
        setErrorMessage("Connexion perdue avec l'hôte.");
      });
    });

    peer.on('error', (err) => {
      if (intentionalCloseRef.current) return;
      if (connectTimeoutRef.current) {
        clearTimeout(connectTimeoutRef.current);
        connectTimeoutRef.current = null;
      }
      setStatus('error');
      if (err?.type === 'peer-unavailable') {
        setErrorMessage(`Session ${code} introuvable. Vérifiez le code auprès de l'hôte.`);
      } else {
        setErrorMessage("Erreur réseau WebRTC. Cliquez sur Reconnecter.");
      }
    });
  }, [cleanupPeer, leaveSession]);

  const sendAction = useCallback((action) => {
    if (!guestConnRef.current?.open) return false;
    try {
      guestConnRef.current.send({
        ...action,
        clientId: clientIdRef.current
      });
      return true;
    } catch {
      return false;
    }
  }, []);

  const reconnect = useCallback(() => {
    if (role === 'guest' && roomCode) {
      joinSession(roomCode);
    } else if (role === 'host' && roomCode) {
      createSession(roomCode);
    }
  }, [role, roomCode, joinSession, createSession]);

  // Auto-join si ?room=XXXX présent dans l'URL, ou reprise de session invité en cas de refresh
  useEffect(() => {
    const urlCode = getRoomCodeFromUrl();
    if (urlCode) {
      joinSession(urlCode);
      return;
    }
    const savedSession = loadMultiplayerSession();
    if (savedSession?.role === 'guest' && savedSession?.roomCode) {
      joinSession(savedSession.roomCode);
    }
  }, [joinSession]);

  // Reconnexion automatique au retour au premier plan sur mobile
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      if (role === 'guest' && roomCode && !guestConnRef.current?.open) {
        joinSession(roomCode);
      } else if (role === 'host' && peerRef.current?.disconnected && !peerRef.current?.destroyed) {
        try {
          peerRef.current.reconnect();
        } catch {
          // Ignore
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [role, roomCode, joinSession]);

  // Nettoyage à la fermeture
  useEffect(() => {
    return () => {
      intentionalCloseRef.current = true;
      cleanupPeer();
    };
  }, [cleanupPeer]);

  return {
    role,
    roomCode,
    status,
    errorMessage,
    connectedClientsCount,
    clientId: clientIdRef.current,
    createSession,
    closeSession,
    joinSession,
    leaveSession,
    broadcastState,
    sendAction,
    reconnect
  };
}
