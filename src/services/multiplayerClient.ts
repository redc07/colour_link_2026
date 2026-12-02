import { loadPlayerProfile } from './playerProfile';
import { ClientWSMessage, ServerWSMessage } from '../types/multiplayer';

const TOKEN_KEY = 'colorlink_player_token';
const ROOM_KEY = 'colorlink_active_room';
const NAME_KEY = 'colorlink_player_name';

const memoryStorage: Record<string, string> = {};

function safeGetItem(key: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return memoryStorage[key] ?? null;
  }
}

function safeSetItem(key: string, val: string) {
  memoryStorage[key] = val;
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, val);
  } catch {
    // Fallback to in-memory storage when cookies/storage are restricted
  }
}

function safeRemoveItem(key: string) {
  delete memoryStorage[key];
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage restriction
  }
}

export function getOrCreatePlayerToken(): string {
  if (typeof window === 'undefined') return 'ssr-token';
  let token = safeGetItem(TOKEN_KEY);
  if (!token) {
    token =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `cl_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    safeSetItem(TOKEN_KEY, token);
  }
  return token;
}

export function getSavedPlayerName(): string {
  return safeGetItem(NAME_KEY) || '';
}

export function savePlayerName(name: string) {
  safeSetItem(NAME_KEY, name);
}

export function getSavedActiveRoom(): string | null {
  return safeGetItem(ROOM_KEY);
}

export function saveActiveRoom(roomCode: string | null) {
  if (roomCode) {
    safeSetItem(ROOM_KEY, roomCode);
  } else {
    safeRemoveItem(ROOM_KEY);
  }
}

export function getConfiguredWsUrl(): string | null {
  const raw = (import.meta.env && (import.meta.env.VITE_WS_URL as string | undefined))?.trim();
  return raw ? raw : null;
}

export function isStaticHostingWithoutMultiplayer(): boolean {
  if (getConfiguredWsUrl()) return false;
  if (typeof window === 'undefined') return false;
  const { hostname, protocol } = window.location;
  return protocol === 'file:' || /(^|\.)itch\.(zone|io)$/i.test(hostname);
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private reconnectTimer: number | null = null;
  private attempt = 0;
  private manuallyClosed = false;
  private listeners = new Set<(msg: ServerWSMessage) => void>();
  private statusListeners = new Set<(connected: boolean) => void>();
  public isConnected = false;

  connect() {
    if (typeof window === 'undefined') return;
    if (isStaticHostingWithoutMultiplayer()) {
      this.isConnected = false;
      this.emitStatus(false);
      return;
    }
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    this.manuallyClosed = false;
    const customUrl = getConfiguredWsUrl();
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = customUrl || `${protocol}//${window.location.host}/ws`;
    const socket = new WebSocket(url);
    this.ws = socket;

    socket.onopen = () => {
      this.isConnected = true;
      this.attempt = 0;
      this.emitStatus(true);
      this.send({ type: 'lobby:subscribe' });

      // Attempt seamless reconnect if a room was active
      const savedRoom = getSavedActiveRoom();
      if (savedRoom) {
        const profile = loadPlayerProfile();
        const isPublicId = savedRoom.startsWith('pub_');
        this.send({
          type: 'room:reconnect',
          roomCode: isPublicId ? '' : savedRoom,
          roomId: isPublicId ? savedRoom : undefined,
          playerToken: getOrCreatePlayerToken(),
          playerName: profile.nickname || getSavedPlayerName() || '玩家',
          avatarId: profile.avatarId,
        });
      }
    };

    socket.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data as string) as ServerWSMessage;
        if (msg.type === 'room:error' && msg.code === 'ROOM_NOT_FOUND') {
          saveActiveRoom(null);
        }
        if (msg.type === 'room:state' && msg.youAre !== null) {
          saveActiveRoom(msg.room.roomCode || msg.room.roomId);
        }
        for (const fn of this.listeners) {
          fn(msg);
        }
      } catch {
        // Ignore malformed packets
      }
    };

    socket.onclose = () => {
      this.isConnected = false;
      this.emitStatus(false);
      this.ws = null;
      if (!this.manuallyClosed) {
        const delay = Math.min(4000, 600 * Math.pow(1.6, this.attempt));
        this.attempt += 1;
        this.reconnectTimer = window.setTimeout(() => this.connect(), delay);
      }
    };

    socket.onerror = () => {
      socket.close();
    };
  }

  disconnect() {
    this.manuallyClosed = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.ws?.close();
    this.ws = null;
  }

  send(msg: ClientWSMessage) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  onMessage(fn: (msg: ServerWSMessage) => void): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  onStatus(fn: (connected: boolean) => void): () => void {
    this.statusListeners.add(fn);
    fn(this.isConnected);
    return () => {
      this.statusListeners.delete(fn);
    };
  }

  private emitStatus(connected: boolean) {
    for (const fn of this.statusListeners) {
      fn(connected);
    }
  }
}

export const mpClient = new MultiplayerClient();
