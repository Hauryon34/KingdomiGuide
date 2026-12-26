import { useState, useEffect, useRef, useCallback } from 'react';
import mqtt from 'mqtt';
import {
  generateRoomCode,
  normalizeRoomCode,
  getRoomParamsFromUrl,
  clearRoomCodeFromUrl,
  getOrCreateClientId,
  saveMultiplayerSession,
  loadMultiplayerSession
} from '../utils/multiplayerProtocol';

// Serveurs MQTT sur WebSocket sécurisé (WSS / TLS) testés en direct par ordre de rapidité
const MQTT_BROKERS = [
  'wss://broker.connectmq.com:8084/mqtt',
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
 * Hook Multijoueur temps réel sur WebSocket sécurisé (Port 443 en priorité + failover propre)
 */
export function useMultiplayer({ getLatestState, onHostReceiveAction, onGuestReceiveState }) {
  const clientIdRef = useRef(getOrCreateClientId());

  const [role, setRole] = useState('solo'); // 'solo' | 'host' | 'guest'
  const [roomCode, setRoomCode] = useState('');
  const [brokerIndex, setBrokerIndex] = useState(0);
  const [status, setStatus] = useState('idle'); // 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'error'
  const [errorMessage, setErrorMessage] = useState(null);
  const [connectedClientsCount, setConnectedClientsCount] = useState(0);

  const mqttRef = useRef(null);
  const activeTopicsRef = useRef(null);
  const hostSessionIdRef = useRef(null);
  const activeGuestsRef = useRef(new Map()); // clientId -> lastSeenTs
  const heartbeatRef = useRef(null);
  const pruneRef = useRef(null);
  const joinRetryRef = useRef(null);
  const connectTimeoutRef = useRef(null);
  const hasConnectedOnceRef = useRef(false);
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
    if (joinRetryRef.current) {
      clearTimeout(joinRetryRef.current);
      joinRetryRef.current = null;
    }
    if (connectTimeoutRef.current) {
      clearTimeout(connectTimeoutRef.current);
      connectTimeoutRef.current = null;
    }
    activeGuestsRef.current.clear();
    setConnectedClientsCount(0);
    hasConnectedOnceRef.current = false;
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

  const createSession = useCallback((requestedCode = null, targetBrokerIdx = 0) => {
    intentionalCloseRef.current = true;
    cleanupClient();
    intentionalCloseRef.current = false;

    const code = normalizeRoomCode(requestedCode || generateRoomCode());
    const safeBrokerIdx = targetBrokerIdx >= 0 && targetBrokerIdx < MQTT_BROKERS.length ? targetBrokerIdx : 0;
    const topics = getTopics(code);
    activeTopicsRef.current = topics;
    hostSessionIdRef.current = `${clientIdRef.current}_${Date.now()}`;

    setRole('host');
    setRoomCode(code);
    setBrokerIndex(safeBrokerIdx);
    setStatus('connecting');
    setErrorMessage(null);

    const brokerUrl = MQTT_BROKERS[safeBrokerIdx];
    const shortRand = Math.random().toString(16).slice(2, 6);
    const client = mqtt.connect(brokerUrl, {
      clientId: `kgh_${clientIdRef.current}_${shortRand}`.slice(0, 22),
      protocolId: 'MQTT',
      protocolVersion: 4,
      clean: true,
      connectTimeout: 4500,
      reconnectPeriod: 0, // Pas de boucle aveugle avant le 1er connect : on gère le failover proprement
      keepalive: 25
    });
    mqttRef.current = client;

    const handleFailover = () => {
      if (intentionalCloseRef.current || hasConnectedOnceRef.current) return;
      if (safeBrokerIdx + 1 < MQTT_BROKERS.length) {
        createSession(code, safeBrokerIdx + 1);
      } else {
        cleanupClient();
        setStatus('error');
        setErrorMessage("Connexion au serveur impossible. Vérifiez votre accès Internet puis réessayez.");
      }
    };

    connectTimeoutRef.current = setTimeout(() => {
      if (!client.connected && !hasConnectedOnceRef.current) {
        handleFailover();
      }
    }, 5000);

    client.on('connect', () => {
      if (connectTimeoutRef.current) {
        clearTimeout(connectTimeoutRef.current);
        connectTimeoutRef.current = null;
      }
      hasConnectedOnceRef.current = true;
      // Une fois connecté, activer la reconnexion automatique propre
      if (client.options) {
        client.options.reconnectPeriod = 2500;
      }
      setStatus('connected');
      setErrorMessage(null);
      saveMultiplayerSession({ role: 'host', roomCode: code, brokerIndex: safeBrokerIdx });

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
      if (!intentionalCloseRef.current && hasConnectedOnceRef.current) {
        setStatus('reconnecting');
      }
    });

    client.on('offline', () => {
      if (!intentionalCloseRef.current && hasConnectedOnceRef.current) {
        setStatus('reconnecting');
      }
    });

    client.on('error', () => {
      if (intentionalCloseRef.current) return;
      if (!hasConnectedOnceRef.current) {
        if (connectTimeoutRef.current) {
          clearTimeout(connectTimeoutRef.current);
          connectTimeoutRef.current = null;
        }
        handleFailover();
      } else {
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
        client.publish(topics.state, '', { retain: true, qos: 0 });
      } catch {
        // Ignore
      }
    }
    cleanupClient();
    setRole('solo');
    setRoomCode('');
    setBrokerIndex(0);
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
    setBrokerIndex(0);
    setStatus('idle');
    setErrorMessage(reasonMsg);
    saveMultiplayerSession(null);
    clearRoomCodeFromUrl();
  }, [cleanupClient]);

  const joinSession = useCallback((rawCode, targetBrokerIdx = 0) => {
    const code = normalizeRoomCode(rawCode);
    if (code.length !== 4) {
      setErrorMessage("Le code du salon doit contenir 4 caractères.");
      return;
    }

    intentionalCloseRef.current = true;
    cleanupClient();
    intentionalCloseRef.current = false;

    const safeBrokerIdx = targetBrokerIdx >= 0 && targetBrokerIdx < MQTT_BROKERS.length ? targetBrokerIdx : 0;
    const topics = getTopics(code);
    activeTopicsRef.current = topics;
    hasSyncedRef.current = false;

    setRole('guest');
    setRoomCode(code);
    setBrokerIndex(safeBrokerIdx);
    setStatus('connecting');
    setErrorMessage(null);
    saveMultiplayerSession({ role: 'guest', roomCode: code, brokerIndex: safeBrokerIdx });

    const brokerUrl = MQTT_BROKERS[safeBrokerIdx];
    const shortRand = Math.random().toString(16).slice(2, 6);
    const client = mqtt.connect(brokerUrl, {
      clientId: `kgg_${clientIdRef.current}_${shortRand}`.slice(0, 22),
      protocolId: 'MQTT',
      protocolVersion: 4,
      clean: true,
      connectTimeout: 4500,
      reconnectPeriod: 0,
      keepalive: 25
    });
    mqttRef.current = client;

    const handleGuestFailover = () => {
      if (intentionalCloseRef.current || hasSyncedRef.current) return;
      if (safeBrokerIdx + 1 < MQTT_BROKERS.length) {
        joinSession(code, safeBrokerIdx + 1);
      } else {
        cleanupClient();
        setStatus('error');
        setErrorMessage(`Salon ${code} introuvable ou hôte hors-ligne. Vérifiez le code.`);
      }
    };

    connectTimeoutRef.current = setTimeout(() => {
      if (!hasSyncedRef.current) {
        handleGuestFailover();
      }
    }, 6500);

    client.on('connect', () => {
      hasConnectedOnceRef.current = true;
      if (client.options) {
        client.options.reconnectPeriod = 2500;
      }

      const sendJoinAnnouncement = () => {
        if (!client.connected) return;
        try {
          client.publish(
            topics.presence,
            JSON.stringify({ type: 'JOIN', clientId: clientIdRef.current, ts: Date.now() }),
            { qos: 0 }
          );
        } catch {
          // Ignore
        }
      };

      client.subscribe(topics.state, { qos: 0 }, () => {
        sendJoinAnnouncement();
        // Relance de sécurité 1.5s après si l'état n'est pas encore arrivé
        if (joinRetryRef.current) clearTimeout(joinRetryRef.current);
        joinRetryRef.current = setTimeout(() => {
          if (!hasSyncedRef.current && client.connected) {
            sendJoinAnnouncement();
          }
        }, 1500);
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
          leaveSession("L'hôte a fermé le salon.");
          return;
        }

        if (msg.type === 'STATE_SYNC' && msg.state) {
          if (typeof msg.ts === 'number' && Date.now() - msg.ts > STALE_RETAINED_MS) {
            return;
          }
          if (connectTimeoutRef.current) {
            clearTimeout(connectTimeoutRef.current);
            connectTimeoutRef.current = null;
          }
          if (joinRetryRef.current) {
            clearTimeout(joinRetryRef.current);
            joinRetryRef.current = null;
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
      if (!intentionalCloseRef.current && hasSyncedRef.current) {
        setStatus('reconnecting');
      }
    });

    client.on('offline', () => {
      if (!intentionalCloseRef.current && hasSyncedRef.current) {
        setStatus('reconnecting');
      }
    });

    client.on('error', () => {
      if (intentionalCloseRef.current) return;
      if (!hasConnectedOnceRef.current) {
        if (connectTimeoutRef.current) {
          clearTimeout(connectTimeoutRef.current);
          connectTimeoutRef.current = null;
        }
        handleGuestFailover();
      } else {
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
      joinSession(roomCode, 0);
    } else if (role === 'host' && roomCode) {
      createSession(roomCode, 0);
    }
  }, [role, roomCode, joinSession, createSession]);

  // Auto-join si ?room=XXXX présent dans l'URL, ou reprise de session invité en cas de refresh
  useEffect(() => {
    const { roomCode: urlCode, brokerIndex: urlBroker } = getRoomParamsFromUrl();
    if (urlCode) {
      joinSession(urlCode, urlBroker);
      return;
    }
    const savedSession = loadMultiplayerSession();
    if (savedSession?.role === 'guest' && savedSession?.roomCode) {
      joinSession(savedSession.roomCode, savedSession.brokerIndex || 0);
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
          joinSession(roomCode, brokerIndex);
        }
      } else if (role === 'host' && roomCode) {
        if (client?.connected) {
          const snapshot = getLatestStateRef.current?.();
          if (snapshot) broadcastState(snapshot);
        } else {
          createSession(roomCode, brokerIndex);
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [role, roomCode, brokerIndex, joinSession, createSession, broadcastState]);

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
    brokerIndex,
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
