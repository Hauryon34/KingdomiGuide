import { TERRAINS } from '../types/kingdomino';
import { createEmptyGrid } from './scoreCalculator';

export const ROOM_PREFIX = 'kg-room-';
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CLIENT_ID_STORAGE_KEY = 'kingdomiguide_client_id';
const SESSION_STORAGE_KEY = 'kingdomiguide_mp_session';

export function generateRoomCode(length = 4) {
  let code = '';
  for (let i = 0; i < length; i++) {
    code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return code;
}

export function normalizeRoomCode(raw) {
  if (typeof raw !== 'string') return '';
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
}

export function peerIdFromRoomCode(code) {
  return `${ROOM_PREFIX}${normalizeRoomCode(code)}`;
}

export function getRoomParamsFromUrl() {
  if (typeof window === 'undefined') return { roomCode: null, brokerIndex: 0 };
  try {
    const params = new URLSearchParams(window.location.search);
    const code = normalizeRoomCode(params.get('room') || '');
    const rawServer = parseInt(params.get('s') || '0', 10);
    const brokerIndex = Number.isInteger(rawServer) && rawServer >= 0 && rawServer <= 2 ? rawServer : 0;
    return {
      roomCode: code.length === 4 ? code : null,
      brokerIndex
    };
  } catch {
    return { roomCode: null, brokerIndex: 0 };
  }
}

export function getRoomCodeFromUrl() {
  return getRoomParamsFromUrl().roomCode;
}

export function buildRoomInviteUrl(code, brokerIndex = 0) {
  if (typeof window === 'undefined') return '';
  const cleanCode = normalizeRoomCode(code);
  const url = new URL(window.location.href);
  url.searchParams.set('room', cleanCode);
  if (brokerIndex > 0) {
    url.searchParams.set('s', String(brokerIndex));
  } else {
    url.searchParams.delete('s');
  }
  return url.toString();
}

export function clearRoomCodeFromUrl() {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    let changed = false;
    if (url.searchParams.has('room')) {
      url.searchParams.delete('room');
      changed = true;
    }
    if (url.searchParams.has('s')) {
      url.searchParams.delete('s');
      changed = true;
    }
    if (changed) {
      window.history.replaceState({}, '', url.toString());
    }
  } catch {
    // Ignore history API restrictions
  }
}

export function getOrCreateClientId() {
  if (typeof window === 'undefined') return 'c_ssr00000';
  try {
    let existing = sessionStorage.getItem(CLIENT_ID_STORAGE_KEY);
    if (!existing || existing.length > 12) {
      existing = `c_${Math.random().toString(36).slice(2, 10)}`;
      sessionStorage.setItem(CLIENT_ID_STORAGE_KEY, existing);
    }
    return existing;
  } catch {
    return `c_${Math.random().toString(36).slice(2, 10)}`;
  }
}

export function saveMultiplayerSession(session) {
  if (typeof window === 'undefined') return;
  try {
    if (!session) {
      sessionStorage.removeItem(SESSION_STORAGE_KEY);
    } else {
      sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore storage errors
  }
}

export function loadMultiplayerSession() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function sanitizePlayerName(name) {
  if (typeof name !== 'string') return '';
  return name.slice(0, 18);
}

const VALID_LINKS = new Set(['top', 'bottom', 'left', 'right']);

/**
 * Valide et normalise une grille reçue par réseau (dimensions, terrains, couronnes, liaisons)
 */
export function sanitizeSyncedGrid(rawGrid, gridSize = 5) {
  const validTerrains = new Set(Object.keys(TERRAINS));
  const cleanGrid = createEmptyGrid(gridSize);
  let castleFound = false;

  if (!Array.isArray(rawGrid)) return cleanGrid;

  for (let r = 0; r < gridSize; r++) {
    const row = Array.isArray(rawGrid[r]) ? rawGrid[r] : [];
    for (let c = 0; c < gridSize; c++) {
      const cell = row[c] || {};
      let terrain = typeof cell.terrain === 'string' && validTerrains.has(cell.terrain)
        ? cell.terrain
        : 'empty';

      if (terrain === 'chateau') {
        if (castleFound) {
          terrain = 'empty';
        } else {
          castleFound = true;
        }
      }

      const maxCrowns = TERRAINS[terrain]?.maxCrowns || 0;
      const rawCrowns = Number.isInteger(cell.crowns) ? cell.crowns : 0;
      const crowns = Math.max(0, Math.min(maxCrowns, rawCrowns));
      const link = (terrain !== 'empty' && terrain !== 'chateau' && VALID_LINKS.has(cell.link))
        ? cell.link
        : null;

      cleanGrid[r][c] = { terrain, crowns, link };
    }
  }

  // Vérifier la réciprocité des liaisons de dominos
  for (let r = 0; r < gridSize; r++) {
    for (let c = 0; c < gridSize; c++) {
      const link = cleanGrid[r][c].link;
      if (!link) continue;
      if (link === 'right' && (c + 1 >= gridSize || cleanGrid[r][c + 1].link !== 'left')) {
        cleanGrid[r][c].link = null;
      } else if (link === 'left' && (c - 1 < 0 || cleanGrid[r][c - 1].link !== 'right')) {
        cleanGrid[r][c].link = null;
      } else if (link === 'bottom' && (r + 1 >= gridSize || cleanGrid[r + 1][c].link !== 'top')) {
        cleanGrid[r][c].link = null;
      } else if (link === 'top' && (r - 1 < 0 || cleanGrid[r - 1][c].link !== 'bottom')) {
        cleanGrid[r][c].link = null;
      }
    }
  }

  return cleanGrid;
}
