import { ClientWSMessage, ServerWSMessage } from '../types/multiplayer';

const TOKEN_KEY = 'colorlink_player_token';
const ROOM_KEY = 'colorlink_active_room';
const NAME_KEY = 'colorlink_player_name';

export function getOrCreatePlayerToken(): string {
  if (typeof window === 'undefined') return 'ssr-token';
  let token = window.localStorage.getItem(TOKEN_KEY);
  if (!token) {
    token =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `cl_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(TOKEN_KEY, token);
  }
  return token;
}

export function getSavedPlayerName(): string {
  if (typeof window === 'undefined') return '玩家';
  return window.localStorage.getItem(NAME_KEY) || '';
}

export function savePlayerName(name: string) {
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(NAME_KEY, name);
  }
}

export function getSavedActiveRoom(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(ROOM_KEY);
}

export function saveActiveRoom(roomCode: string | null) {
  if (typeof window === 'undefined') return;
  if (roomCode) {
    window.localStorage.setItem(ROOM_KEY, roomCode);
  } else {
    window.localStorage.removeItem(ROOM_KEY);
  }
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
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    this.manuallyClosed = false;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${protocol}//${window.location.host}/ws`;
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
        this.send({
          type: 'room:reconnect',
          roomCode: savedRoom,
          playerToken: getOrCreatePlayerToken(),
          playerName: getSavedPlayerName() || '玩家',
        });
      }
    };

    socket.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data as string) as ServerWSMessage;
        if (msg.type === 'room:error' && msg.code === 'ROOM_NOT_FOUND') {
          saveActiveRoom(null);
        }
        if (msg.type === 'room:state') {
          saveActiveRoom(msg.room.roomCode);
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
