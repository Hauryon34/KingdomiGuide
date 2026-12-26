import { useState, useEffect, useRef, useCallback } from 'react';
import mqtt from 'mqtt';
import {
  generateRoomCode,
  normalizeRoomCode,
  getRoomCodeFromUrl,
  clearRoomCodeFromUrl,
  getOrCreateClientId,
  saveMultiplayerSession,
  loadMultiplayerSession
} from '../utils/multiplayerProtocol';

// Brokers MQTT publics sur WebSocket sécurisé (WSS / TLS) — passent 100% des 4G/5G, Wi-Fi et navigateurs mobiles
const MQTT_BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt'
];

const TOPIC_PREFIX = 'kingdomiguide/v2/room';
const STALE_RETAINED_MS = 1000 * 60 * 60 * 6; // 6 heures max pour un message retenu
const GUEST_TIMEOUT_MS = 35000;

function getTopics(code) {
  const clean = normalizeRoomCode(code);
  return {
    state: `${TOPIC_PREFIX}/${clean}/state`,
    actions: `${TOPIC_PREFIX}/${clean}/actions`,
    presence: `${TOPIC_PREFIX}/${clean}/presence`
  };
}

/**
 * Hook Multijoueur temps réel sur WebSocket sécurisé (MQTT over WSS)
 * Fiable sur Wi-Fi, 4G/5G, Android Chrome, Samsung Internet et Safari iOS.
 */
export function useMultiplayer({ getLatestState, onHostReceiveAction, onGuestReceiveState }) {
  const clientIdRef = useRef(getOrCreateClientId());

  const [role, setRole] = useState('solo'); // 'solo' | 'host' | 'guest'
  const [roomCode, setRoomCode] = useState('');
  const [status, setStatus] = useState('idle'); // 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'error'
  const [errorMessage, setErrorMessage] = useState(null);
  const [connectedClientsCount, setConnectedClientsCount] = useState(0);

  const mqttRef = useRef(null);
  const activeTopicsRef = useRef(null);
  const hostSessionIdRef = useRef(null);
  const activeGuestsRef = useRef(new Map()); // clientId -> lastSeenTs
  const heartbeatRef = useRef(null);
  const pruneRef = useRef(null);
  const hostWaitTimeoutRef = useRef(null);
  const hasSyncedRef = useRef(false);
  const intentionalCloseRef = useRef(false);

  const getLatestStateRef = useRef(getLatestState);
  const onHostReceiveActionRef = useRef(onHostReceiveAction);
  const onGuestReceiveStateRef = useRef(onGuestReceiveState);

  useEffect(() => {
    getLatestStateRef.current = getLatestState;
    onHostReceiveActionRef.current = onHostReceiveAction;
    onGuestReceiveStateRef.current = onGuestReceiveState;
  }, [getLatestState, onHostReceiveAction, onGuestReceiveState]);

  const cleanupClient = useCallback(() => {
    if (heartbeatRef.current) {
      clearInterval(heartbeatRef.current);
      heartbeatRef.current = null;
    }
    if (pruneRef.current) {
      clearInterval(pruneRef.current);
      pruneRef.current = null;
    }
    if (hostWaitTimeoutRef.current) {
      clearTimeout(hostWaitTimeoutRef.current);
      hostWaitTimeoutRef.current = null;
    }
    activeGuestsRef.current.clear();
    setConnectedClientsCount(0);
    hasSyncedRef.current = false;
    activeTopicsRef.current = null;

    if (mqttRef.current) {
      try {
        mqttRef.current.removeAllListeners();
        mqttRef.current.end(true);
      } catch {
        // Ignore
      }
      mqttRef.current = null;
    }
  }, []);

  const broadcastState = useCallback((stateSnapshot) => {
    const client = mqttRef.current;
    const topics = activeTopicsRef.current;
    if (!client?.connected || !topics) return;

    try {
      const payload = JSON.stringify({
        type: 'STATE_SYNC',
        hostId: hostSessionIdRef.current,
        ts: Date.now(),
        state: stateSnapshot
      });
      client.publish(topics.state, payload, { retain: true, qos: 0 });
    } catch {
      // Ignore transient publish errors
    }
  }, []);

  const createSession = useCallback((requestedCode = null, brokerIndex = 0) => {
    intentionalCloseRef.current = true;
    cleanupClient();
    intentionalCloseRef.current = false;

    const code = normalizeRoomCode(requestedCode || generateRoomCode());
    const topics = getTopics(code);
    activeTopicsRef.current = topics;
    hostSessionIdRef.current = `${clientIdRef.current}_${Date.now()}`;

    setRole('host');
    setRoomCode(code);
    setStatus('connecting');
    setErrorMessage(null);

    const brokerUrl = MQTT_BROKERS[brokerIndex] || MQTT_BROKERS[0];
    const client = mqtt.connect(brokerUrl, {
      clientId: `kg_h_${clientIdRef.current}_${Math.random().toString(16).slice(2, 6)}`,
      clean: true,
      connectTimeout: 6000,
      reconnectPeriod: 2000,
      keepalive: 25
    });
    mqttRef.current = client;

    // Failover si le broker principal ne répond pas sous 6s
    hostWaitTimeoutRef.current = setTimeout(() => {
      if (!client.connected && !intentionalCloseRef.current) {
        if (brokerIndex + 1 < MQTT_BROKERS.length) {
          createSession(code, brokerIndex + 1);
        } else {
          setStatus('error');
          setErrorMessage("Impossible de joindre le serveur temps réel. Vérifiez votre connexion Internet.");
        }
      }
    }, 6500);

    client.on('connect', () => {
      if (hostWaitTimeoutRef.current) {
        clearTimeout(hostWaitTimeoutRef.current);
        hostWaitTimeoutRef.current = null;
      }
      setStatus('connected');
      setErrorMessage(null);
      saveMultiplayerSession({ role: 'host', roomCode: code });

      client.subscribe([topics.actions, topics.presence], { qos: 0 }, () => {
        const snapshot = getLatestStateRef.current?.();
        if (snapshot) {
          broadcastState(snapshot);
        }
      });

      if (pruneRef.current) clearInterval(pruneRef.current);
      pruneRef.current = setInterval(() => {
        const now = Date.now();
        let changed = false;
        activeGuestsRef.current.forEach((lastSeen, id) => {
          if (now - lastSeen > GUEST_TIMEOUT_MS) {
            activeGuestsRef.current.delete(id);
            changed = true;
          }
        });
        if (changed) {
          setConnectedClientsCount(activeGuestsRef.current.size);
        }
      }, 8000);
    });

    client.on('message', (topic, messageBuffer) => {
      try {
        const text = messageBuffer.toString();
        if (!text) return;
        const msg = JSON.parse(text);
        if (!msg || typeof msg !== 'object') return;

        if (topic === topics.presence) {
          if (typeof msg.clientId !== 'string' || msg.clientId === clientIdRef.current) return;

          if (msg.type === 'LEAVE') {
            if (activeGuestsRef.current.delete(msg.clientId)) {
              setConnectedClientsCount(activeGuestsRef.current.size);
            }
            return;
          }

          if (msg.type === 'JOIN' || msg.type === 'HEARTBEAT') {
            const isNewGuest = !activeGuestsRef.current.has(msg.clientId);
            activeGuestsRef.current.set(msg.clientId, Date.now());
            setConnectedClientsCount(activeGuestsRef.current.size);

            if (msg.type === 'JOIN' || isNewGuest) {
              const snapshot = getLatestStateRef.current?.();
              if (snapshot) {
                broadcastState(snapshot);
              }
            }
          }
          return;
        }

        if (topic === topics.actions) {
          if (typeof msg.clientId === 'string' && msg.clientId !== clientIdRef.current) {
            activeGuestsRef.current.set(msg.clientId, Date.now());
            setConnectedClientsCount(activeGuestsRef.current.size);
          }
          onHostReceiveActionRef.current?.(msg);
        }
      } catch {
        // Ignorer les paquets malformés
      }
    });

    client.on('reconnect', () => {
      if (!intentionalCloseRef.current) {
        setStatus('reconnecting');
      }
    });

    client.on('offline', () => {
      if (!intentionalCloseRef.current) {
        setStatus('reconnecting');
      }
    });

    client.on('error', () => {
      if (!intentionalCloseRef.current) {
        setStatus('reconnecting');
      }
    });
  }, [cleanupClient, broadcastState]);

  const closeSession = useCallback(() => {
    intentionalCloseRef.current = true;
    const client = mqttRef.current;
    const topics = activeTopicsRef.current;
    if (client?.connected && topics) {
      try {
        client.publish(
          topics.state,
          JSON.stringify({ type: 'ROOM_CLOSED', hostId: hostSessionIdRef.current, ts: Date.now() }),
          { retain: false, qos: 0 }
        );
        // Nettoyer le message retenu du broker
        client.publish(topics.state, '', { retain: true, qos: 0 });
      } catch {
        // Ignore
      }
    }
    cleanupClient();
    setRole('solo');
    setRoomCode('');
    setStatus('idle');
    setErrorMessage(null);
    saveMultiplayerSession(null);
    clearRoomCodeFromUrl();
  }, [cleanupClient]);

  const leaveSession = useCallback((reasonMsg = null) => {
    intentionalCloseRef.current = true;
    const client = mqttRef.current;
    const topics = activeTopicsRef.current;
    if (client?.connected && topics) {
      try {
        client.publish(
          topics.presence,
          JSON.stringify({ type: 'LEAVE', clientId: clientIdRef.current, ts: Date.now() }),
          { qos: 0 }
        );
      } catch {
        // Ignore
      }
    }
    cleanupClient();
    setRole('solo');
    setRoomCode('');
    setStatus('idle');
    setErrorMessage(reasonMsg);
    saveMultiplayerSession(null);
    clearRoomCodeFromUrl();
  }, [cleanupClient]);

  const joinSession = useCallback((rawCode, brokerIndex = 0) => {
    const code = normalizeRoomCode(rawCode);
    if (code.length !== 4) {
      setErrorMessage("Le code de session doit contenir 4 caractères.");
      return;
    }

    intentionalCloseRef.current = true;
    cleanupClient();
    intentionalCloseRef.current = false;

    const topics = getTopics(code);
    activeTopicsRef.current = topics;
    hasSyncedRef.current = false;

    setRole('guest');
    setRoomCode(code);
    setStatus('connecting');
    setErrorMessage(null);
    saveMultiplayerSession({ role: 'guest', roomCode: code });

    const brokerUrl = MQTT_BROKERS[brokerIndex] || MQTT_BROKERS[0];
    const client = mqtt.connect(brokerUrl, {
      clientId: `kg_g_${clientIdRef.current}_${Math.random().toString(16).slice(2, 6)}`,
      clean: true,
      connectTimeout: 6000,
      reconnectPeriod: 2000,
      keepalive: 25
    });
    mqttRef.current = client;

    hostWaitTimeoutRef.current = setTimeout(() => {
      if (!hasSyncedRef.current && !intentionalCloseRef.current) {
        if (!client.connected && brokerIndex + 1 < MQTT_BROKERS.length) {
          joinSession(code, brokerIndex + 1);
        } else {
          setStatus('error');
          setErrorMessage(`Session ${code} introuvable ou hôte hors-ligne. Vérifiez le code.`);
        }
      }
    }, 8500);

    client.on('connect', () => {
      client.subscribe(topics.state, { qos: 0 }, () => {
        try {
          client.publish(
            topics.presence,
            JSON.stringify({ type: 'JOIN', clientId: clientIdRef.current, ts: Date.now() }),
            { qos: 0 }
          );
        } catch {
          // Ignore
        }
      });

      if (heartbeatRef.current) clearInterval(heartbeatRef.current);
      heartbeatRef.current = setInterval(() => {
        if (client.connected) {
          try {
            client.publish(
              topics.presence,
              JSON.stringify({ type: 'HEARTBEAT', clientId: clientIdRef.current, ts: Date.now() }),
              { qos: 0 }
            );
          } catch {
            // Ignore
          }
        }
      }, 12000);
    });

    client.on('message', (topic, messageBuffer) => {
      if (topic !== topics.state) return;
      try {
        const text = messageBuffer.toString();
        if (!text) return;
        const msg = JSON.parse(text);
        if (!msg || typeof msg !== 'object') return;

        if (msg.type === 'ROOM_CLOSED') {
          leaveSession("L'hôte a fermé la session multijoueur.");
          return;
        }

        if (msg.type === 'STATE_SYNC' && msg.state) {
          // Ignorer un éventuel vieux message retenu expiré
          if (typeof msg.ts === 'number' && Date.now() - msg.ts > STALE_RETAINED_MS) {
            return;
          }
          if (hostWaitTimeoutRef.current) {
            clearTimeout(hostWaitTimeoutRef.current);
            hostWaitTimeoutRef.current = null;
          }
          hasSyncedRef.current = true;
          setStatus('connected');
          setErrorMessage(null);
          onGuestReceiveStateRef.current?.(msg.state);
        }
      } catch {
        // Ignorer les paquets malformés
      }
    });

    client.on('reconnect', () => {
      if (!intentionalCloseRef.current) {
        setStatus('reconnecting');
      }
    });

    client.on('offline', () => {
      if (!intentionalCloseRef.current) {
        setStatus('reconnecting');
      }
    });

    client.on('error', () => {
      if (!intentionalCloseRef.current) {
        setStatus('reconnecting');
      }
    });
  }, [cleanupClient, leaveSession]);

  const sendAction = useCallback((action) => {
    const client = mqttRef.current;
    const topics = activeTopicsRef.current;
    if (!client?.connected || !topics) return false;
    try {
      client.publish(
        topics.actions,
        JSON.stringify({
          ...action,
          clientId: clientIdRef.current,
          ts: Date.now()
        }),
        { qos: 0 }
      );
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

  // Re-annoncer sa présence au retour au premier plan sur mobile
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      const client = mqttRef.current;
      const topics = activeTopicsRef.current;
      if (role === 'guest' && roomCode) {
        if (client?.connected && topics) {
          client.publish(
            topics.presence,
            JSON.stringify({ type: 'JOIN', clientId: clientIdRef.current, ts: Date.now() }),
            { qos: 0 }
          );
        } else {
          joinSession(roomCode);
        }
      } else if (role === 'host' && roomCode) {
        if (client?.connected) {
          const snapshot = getLatestStateRef.current?.();
          if (snapshot) broadcastState(snapshot);
        } else {
          createSession(roomCode);
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [role, roomCode, joinSession, createSession, broadcastState]);

  // Nettoyage à la fermeture
  useEffect(() => {
    return () => {
      intentionalCloseRef.current = true;
      cleanupClient();
    };
  }, [cleanupClient]);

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
