import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { DEFAULT_AVATAR_ID, DEVILS_PLAN_3_AVATARS } from './src/data/avatars';
import { BOARD_PRESETS, MARKERS, PLAYER_COLORS } from './src/data/boards';
import {
  getColorUsage,
  getSingletons,
  isPlayableCell,
  keyOf,
  MarkerMap,
  validateProofPaths,
} from './src/engine/solver';
import { AvatarId, BoardPreset, Coord, MarkerId, PlayerColorId, PlayerSide, RoundOutcome } from './src/types/game';
import {
  ClientWSMessage,
  OnlineRoomState,
  PublicRoomSummary,
  RoomFXPayload,
  ServerWSMessage,
} from './src/types/multiplayer';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const DEFAULT_TURN_SECONDS = 180;
const DEFAULT_PROOF_SECONDS = 300;
const ROOM_IDLE_TTL_MS = 30 * 60 * 1000;
const VALID_MARKERS = new Set<MarkerId>(['X', 'Y', ...PLAYER_COLORS]);
const VALID_AVATARS = new Set<AvatarId>(DEVILS_PLAN_3_AVATARS.map((a) => a.id));

function sanitizeAvatarId(raw: unknown): AvatarId {
  return typeof raw === 'string' && VALID_AVATARS.has(raw as AvatarId)
    ? (raw as AvatarId)
    : DEFAULT_AVATAR_ID;
}

interface ServerPlayerSlot {
  token: string;
  name: string;
  avatarId: AvatarId;
  uid: string | null;
  connected: boolean;
  ws: WebSocket | null;
}

interface InternalRoom {
  publicId: string;
  roomCode: string;
  isPublic: boolean;
  timerEnabled: boolean;
  turnSeconds: number;
  proofSeconds: number;
  initialRoundIndex: number;
  customBoard: BoardPreset | null;
  phase: OnlineRoomState['phase'];
  p1: ServerPlayerSlot | null;
  p2: ServerPlayerSlot | null;
  spectators: Set<WebSocket>;
  scores: { P1: number; P2: number };
  roundIndex: number;
  previousLoser: PlayerSide | null;
  roundHistory: RoundOutcome[];
  activePlayer: PlayerSide;
  turnCount: number;
  markers: MarkerMap;
  lastMovedCoords: Coord[];
  provingPlayer: PlayerSide;
  challengerPlayer: PlayerSide;
  proofInitialMarkers: MarkerMap;
  proofHadSingletons: boolean;
  proofPaths: Record<string, Coord[]>;
  remainingSeconds: number;
  coinResult: PlayerSide | null;
  banner: string;
  roundResult: RoundOutcome | null;
  lastActivityAt: number;
}

const rooms = new Map<string, InternalRoom>();
const socketMeta = new Map<
  WebSocket,
  { roomCode: string | null; side: PlayerSide | null; isSpectator: boolean; inLobby: boolean }
>();

function sanitizeServerBoard(raw: BoardPreset | null | undefined): BoardPreset | null {
  if (!raw || typeof raw !== 'object') return null;
  const rows = Math.max(4, Math.min(15, Math.floor(Number(raw.rows) || 0)));
  const cols = Math.max(4, Math.min(15, Math.floor(Number(raw.cols) || 0)));
  if (rows < 4 || cols < 4) return null;
  if (!Array.isArray(raw.layout) || raw.layout.length !== rows) return null;

  const layout = [];
  for (let r = 0; r < rows; r++) {
    const row = raw.layout[r];
    if (!Array.isArray(row) || row.length !== cols) return null;
    layout.push(row.map((cell) => (cell === 'WALL' || cell === 'VOID' ? cell : 'EMPTY')));
  }

  const initialMarkers: Array<{ id: MarkerId; pos: Coord }> = [];
  if (Array.isArray(raw.initialMarkers)) {
    const seen = new Set<string>();
    const counts: Partial<Record<MarkerId, number>> = {};
    for (const m of raw.initialMarkers) {
      if (!m || !m.pos || !VALID_MARKERS.has(m.id)) continue;
      const r = Math.floor(Number(m.pos.r));
      const c = Math.floor(Number(m.pos.c));
      if (r < 0 || r >= rows || c < 0 || c >= cols) continue;
      if (layout[r][c] !== 'EMPTY') continue;
      const k = `${r},${c}`;
      if (seen.has(k)) continue;
      if ((counts[m.id] ?? 0) >= 2) continue;
      seen.add(k);
      counts[m.id] = (counts[m.id] ?? 0) + 1;
      initialMarkers.push({ id: m.id, pos: { r, c } });
    }
  }

  return {
    id: String(raw.id || 'custom').slice(0, 40),
    roundNumber: 1,
    name: String(raw.name || `自定义棋盘 (${rows}×${cols})`).slice(0, 32),
    subtitle: String(raw.subtitle || `${rows}×${cols} 自定义棋盘`).slice(0, 48),
    rows,
    cols,
    layout,
    initialMarkers,
    strategyNote: String(raw.strategyNote || '房主自选拓扑棋盘。').slice(0, 140),
    isCustom: true,
  };
}

function getRoomBoard(room: InternalRoom): BoardPreset {
  if (room.customBoard) {
    return {
      ...room.customBoard,
      roundNumber: room.roundIndex + 1,
    };
  }
  return BOARD_PRESETS[room.roundIndex] ?? BOARD_PRESETS[0];
}

function formatDurationLabel(sec: number): string {
  if (sec % 60 === 0) return `${sec / 60} 分钟`;
  return `${sec} 秒`;
}

function buildInitialMarkers(board: BoardPreset): MarkerMap {
  const map: MarkerMap = {};
  for (const m of board.initialMarkers) {
    map[keyOf(m.pos)] = m.id;
  }
  return map;
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return rooms.has(code) ? generateRoomCode() : code;
}

function generatePublicId(): string {
  const id = `pub_${Math.random().toString(36).slice(2, 10)}`;
  for (const r of rooms.values()) {
    if (r.publicId === id) return generatePublicId();
  }
  return id;
}

function findRoomByLookup(roomCode?: string, roomId?: string): InternalRoom | undefined {
  if (roomCode && roomCode.trim()) {
    return rooms.get(roomCode.trim().toUpperCase());
  }
  if (roomId && roomId.trim()) {
    const cleanId = roomId.trim();
    for (const r of rooms.values()) {
      if (r.publicId === cleanId && r.isPublic) return r;
    }
  }
  return undefined;
}

function sendWS(ws: WebSocket | null | undefined, msg: ServerWSMessage) {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify(msg));
}

function toPublicState(room: InternalRoom, viewerSide: PlayerSide | null): OnlineRoomState {
  const board = getRoomBoard(room);
  const hideInviteCode = room.isPublic && viewerSide !== 'P1';
  const safeBanner =
    hideInviteCode && room.banner.includes(room.roomCode)
      ? room.banner.split(room.roomCode).join('公开房')
      : room.banner;

  return {
    roomId: room.publicId,
    roomCode: hideInviteCode ? '' : room.roomCode,
    isPublic: room.isPublic,
    spectatorCount: room.spectators.size,
    timerEnabled: room.timerEnabled,
    turnSeconds: room.turnSeconds,
    proofSeconds: room.proofSeconds,
    phase: room.phase,
    players: {
      P1: room.p1
        ? {
            side: 'P1',
            name: room.p1.name,
            avatarId: room.p1.avatarId,
            connected: room.p1.connected,
            uid: room.p1.uid,
          }
        : null,
      P2: room.p2
        ? {
            side: 'P2',
            name: room.p2.name,
            avatarId: room.p2.avatarId,
            connected: room.p2.connected,
            uid: room.p2.uid,
          }
        : null,
    },
    scores: room.scores,
    roundIndex: room.roundIndex,
    board,
    previousLoser: room.previousLoser,
    roundHistory: room.roundHistory,
    activePlayer: room.activePlayer,
    turnCount: room.turnCount,
    markers: room.markers,
    lastMovedCoords: room.lastMovedCoords,
    provingPlayer: room.provingPlayer,
    challengerPlayer: room.challengerPlayer,
    proofInitialMarkers: room.proofInitialMarkers,
    proofHadSingletons: room.proofHadSingletons,
    proofPaths: room.proofPaths,
    remainingSeconds: room.remainingSeconds,
    coinResult: room.coinResult,
    banner: safeBanner,
    roundResult: room.roundResult,
  };
}

function broadcastRoomState(room: InternalRoom) {
  if (room.p1?.ws) {
    sendWS(room.p1.ws, { type: 'room:state', room: toPublicState(room, 'P1'), youAre: 'P1' });
  }
  if (room.p2?.ws) {
    sendWS(room.p2.ws, { type: 'room:state', room: toPublicState(room, 'P2'), youAre: 'P2' });
  }
  if (room.spectators.size > 0) {
    const spectatorState = toPublicState(room, null);
    for (const specWs of room.spectators) {
      sendWS(specWs, { type: 'room:state', room: spectatorState, youAre: null });
    }
  }
}

function broadcastRoomFX(room: InternalRoom, fx: RoomFXPayload) {
  sendWS(room.p1?.ws, { type: 'room:fx', fx });
  sendWS(room.p2?.ws, { type: 'room:fx', fx });
  for (const specWs of room.spectators) {
    sendWS(specWs, { type: 'room:fx', fx });
  }
}

function getPublicLobbyList(): PublicRoomSummary[] {
  const list: PublicRoomSummary[] = [];
  for (const room of rooms.values()) {
    if (!room.isPublic) continue;
    const count = (room.p1 ? 1 : 0) + (room.p2 ? 1 : 0);
    if (count === 0) continue;
    if (room.phase === 'MATCH_OVER') continue;
    const board = getRoomBoard(room);
    list.push({
      roomId: room.publicId,
      hostName: room.p1?.name ?? '房主',
      playerCount: count,
      maxPlayers: 2,
      spectatorCount: room.spectators.size,
      roundNumber: board.roundNumber,
      boardName: board.name,
      turnSeconds: room.turnSeconds,
      proofSeconds: room.proofSeconds,
      timerEnabled: room.timerEnabled,
      phase: room.phase,
      scores: room.scores,
      createdAt: room.lastActivityAt,
    });
  }
  return list.sort((a, b) => b.createdAt - a.createdAt);
}

function broadcastLobbyList() {
  const roomsList = getPublicLobbyList();
  for (const [ws, meta] of socketMeta.entries()) {
    if (meta.inLobby && ws.readyState === WebSocket.OPEN) {
      sendWS(ws, { type: 'lobby:list', rooms: roomsList });
    }
  }
}

function finishServerRound(room: InternalRoom, winner: PlayerSide, reason: string) {
  const board = getRoomBoard(room);
  const loser: PlayerSide = winner === 'P1' ? 'P2' : 'P1';
  const outcome: RoundOutcome = {
    roundNumber: board.roundNumber,
    boardName: board.name,
    winner,
    reason,
  };

  room.scores = { ...room.scores, [winner]: room.scores[winner] + 1 };
  room.phase = room.scores.P1 >= 3 || room.scores.P2 >= 3 ? 'MATCH_OVER' : 'ROUND_OVER';
  room.previousLoser = loser;
  room.roundResult = outcome;
  room.roundHistory = [...room.roundHistory, outcome];
  room.banner = reason;
  room.lastActivityAt = Date.now();

  broadcastRoomState(room);
  broadcastRoomFX(room, {
    type: 'WIN',
    actor: winner,
    colorHex: '#F59E0B',
    label: '+1 分',
  });
  broadcastLobbyList();
}

function startNextRoundOnRoom(room: InternalRoom, nextIdx: number) {
  room.roundIndex = room.customBoard ? nextIdx : Math.max(0, Math.min(BOARD_PRESETS.length - 1, nextIdx));
  const board = getRoomBoard(room);
  room.markers = buildInitialMarkers(board);
  room.lastMovedCoords = [];
  room.proofInitialMarkers = {};
  room.proofHadSingletons = false;
  room.proofPaths = {};
  room.turnCount = 0;
  room.remainingSeconds = room.turnSeconds;
  room.coinResult = null;
  room.roundResult = null;
  room.phase = 'ORDER_SELECT';
  room.banner = `第 ${board.roundNumber} 局棋盘（${board.name}）已揭晓，正在决定先后手。`;
  room.lastActivityAt = Date.now();
  broadcastRoomState(room);
  broadcastLobbyList();
}

async function bootstrap() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws: WebSocket) => {
    socketMeta.set(ws, { roomCode: null, side: null, isSpectator: false, inLobby: true });
    sendWS(ws, { type: 'lobby:list', rooms: getPublicLobbyList() });

    ws.on('message', (raw) => {
      let msg: ClientWSMessage;
      try {
        msg = JSON.parse(raw.toString()) as ClientWSMessage;
      } catch {
        return;
      }

      const meta = socketMeta.get(ws) ?? {
        roomCode: null,
        side: null,
        isSpectator: false,
        inLobby: true,
      };

      if (msg.type === 'lobby:subscribe') {
        meta.inLobby = true;
        socketMeta.set(ws, meta);
        sendWS(ws, { type: 'lobby:list', rooms: getPublicLobbyList() });
        return;
      }

      if (msg.type === 'lobby:create') {
        const wantsPublic = Boolean(msg.isPublic);
        if (wantsPublic && !msg.isVerifiedUser) {
          sendWS(ws, {
            type: 'room:error',
            code: 'AUTH_REQUIRED',
            message: '创建公开房间需先完成邮箱验证注册并登录。',
          });
          return;
        }

        const cleanName = (msg.playerName || '玩家 1').trim().slice(0, 16) || '玩家 1';
        const code = generateRoomCode();
        const publicId = generatePublicId();
        const customBoard = sanitizeServerBoard(msg.customBoard);
        const requestedStart =
          typeof msg.startRoundIndex === 'number'
            ? Math.max(0, Math.min(BOARD_PRESETS.length - 1, Math.floor(msg.startRoundIndex)))
            : 0;
        const roundIdx = customBoard ? 0 : requestedStart;

        const turnSeconds =
          typeof msg.turnSeconds === 'number'
            ? Math.max(30, Math.min(1800, Math.floor(msg.turnSeconds)))
            : DEFAULT_TURN_SECONDS;
        const proofSeconds =
          typeof msg.proofSeconds === 'number'
            ? Math.max(60, Math.min(1800, Math.floor(msg.proofSeconds)))
            : DEFAULT_PROOF_SECONDS;
        const safeUid =
          msg.isVerifiedUser && typeof msg.userUid === 'string' && msg.userUid.trim()
            ? msg.userUid.trim().slice(0, 128)
            : null;

        const room: InternalRoom = {
          publicId,
          roomCode: code,
          isPublic: wantsPublic,
          timerEnabled: Boolean(msg.timerEnabled),
          turnSeconds,
          proofSeconds,
          initialRoundIndex: roundIdx,
          customBoard,
          phase: 'WAITING',
          p1: {
            token: msg.playerToken,
            name: cleanName,
            avatarId: sanitizeAvatarId(msg.avatarId),
            uid: safeUid,
            connected: true,
            ws,
          },
          p2: null,
          spectators: new Set<WebSocket>(),
          scores: { P1: 0, P2: 0 },
          roundIndex: roundIdx,
          previousLoser: null,
          roundHistory: [],
          activePlayer: 'P1',
          turnCount: 0,
          markers: {},
          lastMovedCoords: [],
          provingPlayer: 'P1',
          challengerPlayer: 'P2',
          proofInitialMarkers: {},
          proofHadSingletons: false,
          proofPaths: {},
          remainingSeconds: turnSeconds,
          coinResult: null,
          banner: wantsPublic
            ? `公开对局室已创建，等待挑战者加入...`
            : `房间 ${code} 已创建，等待对手加入...`,
          roundResult: null,
          lastActivityAt: Date.now(),
        };
        room.markers = buildInitialMarkers(getRoomBoard(room));

        rooms.set(code, room);
        socketMeta.set(ws, { roomCode: code, side: 'P1', isSpectator: false, inLobby: false });
        broadcastRoomState(room);
        broadcastLobbyList();
        return;
      }

      if (msg.type === 'lobby:spectate') {
        const room = findRoomByLookup(msg.roomCode, msg.roomId);
        if (!room) {
          sendWS(ws, {
            type: 'room:error',
            code: 'ROOM_NOT_FOUND',
            message: '未找到可观战的房间，可能已关闭或解散。',
          });
          return;
        }

        // Remove from any prior spectated room
        if (meta.roomCode && meta.isSpectator) {
          const prevRoom = rooms.get(meta.roomCode);
          if (prevRoom && prevRoom !== room) {
            prevRoom.spectators.delete(ws);
            broadcastRoomState(prevRoom);
          }
        }

        room.spectators.add(ws);
        socketMeta.set(ws, {
          roomCode: room.roomCode,
          side: null,
          isSpectator: true,
          inLobby: false,
        });
        broadcastRoomState(room);
        broadcastLobbyList();
        return;
      }

      if (msg.type === 'lobby:join' || msg.type === 'room:reconnect') {
        const room = findRoomByLookup(msg.roomCode, msg.roomId);
        if (!room) {
          sendWS(ws, {
            type: 'room:error',
            code: 'ROOM_NOT_FOUND',
            message: msg.roomCode
              ? `未找到房间 ${msg.roomCode.trim().toUpperCase()}，可能已关闭或超时解散。`
              : '未找到该公开房间，可能已关闭或超时解散。',
          });
          return;
        }

        const code = room.roomCode;
        const cleanName = (msg.playerName || '挑战者').trim().slice(0, 16) || '挑战者';
        const safeUid =
          msg.isVerifiedUser && typeof msg.userUid === 'string' && msg.userUid.trim()
            ? msg.userUid.trim().slice(0, 128)
            : null;
        room.lastActivityAt = Date.now();

        // Check reconnection by token first
        if (room.p1 && room.p1.token === msg.playerToken) {
          room.spectators.delete(ws);
          room.p1.ws = ws;
          room.p1.connected = true;
          if (cleanName) room.p1.name = cleanName;
          if (msg.avatarId) room.p1.avatarId = sanitizeAvatarId(msg.avatarId);
          if (safeUid) room.p1.uid = safeUid;
          socketMeta.set(ws, { roomCode: code, side: 'P1', isSpectator: false, inLobby: false });
          broadcastRoomState(room);
          return;
        }

        if (room.p2 && room.p2.token === msg.playerToken) {
          room.spectators.delete(ws);
          room.p2.ws = ws;
          room.p2.connected = true;
          if (cleanName) room.p2.name = cleanName;
          if (msg.avatarId) room.p2.avatarId = sanitizeAvatarId(msg.avatarId);
          if (safeUid) room.p2.uid = safeUid;
          socketMeta.set(ws, { roomCode: code, side: 'P2', isSpectator: false, inLobby: false });
          broadcastRoomState(room);
          return;
        }

        if (msg.type === 'room:reconnect') {
          sendWS(ws, {
            type: 'room:error',
            code: 'ROOM_NOT_FOUND',
            message: '重连会话已过期。',
          });
          return;
        }

        // Public rooms strictly require verified registration to join as a player
        if (room.isPublic && !msg.isVerifiedUser) {
          sendWS(ws, {
            type: 'room:error',
            code: 'AUTH_REQUIRED',
            message: '参加公开房间需先完成邮箱验证注册并登录（未注册用户可点击观战）。',
          });
          return;
        }

        // Join empty P2 slot
        if (!room.p2) {
          room.spectators.delete(ws);
          room.p2 = {
            token: msg.playerToken,
            name: cleanName,
            avatarId: sanitizeAvatarId(msg.avatarId),
            uid: safeUid,
            connected: true,
            ws,
          };
          socketMeta.set(ws, { roomCode: code, side: 'P2', isSpectator: false, inLobby: false });
          if (room.phase === 'WAITING') {
            room.phase = 'ORDER_SELECT';
            room.banner = `${cleanName} 已加入房间！请决定第 ${room.roundIndex + 1} 局先后手。`;
          }
          broadcastRoomState(room);
          broadcastLobbyList();
          return;
        }

        sendWS(ws, {
          type: 'room:error',
          code: 'ROOM_FULL',
          message: '该房间已满（2/2），你可以点击「观战」实时观看本场对局。',
        });
        return;
      }

      if (msg.type === 'room:leave') {
        if (meta.roomCode && meta.isSpectator && !meta.side) {
          const room = rooms.get(meta.roomCode);
          if (room) {
            room.spectators.delete(ws);
            broadcastRoomState(room);
          }
          socketMeta.set(ws, { roomCode: null, side: null, isSpectator: false, inLobby: true });
          broadcastLobbyList();
          return;
        }

        if (meta.roomCode && meta.side) {
          const room = rooms.get(meta.roomCode);
          if (room) {
            const leaverSide = meta.side;
            const leaverSlot = leaverSide === 'P1' ? room.p1 : room.p2;
            const winnerSide: PlayerSide = leaverSide === 'P1' ? 'P2' : 'P1';
            const winnerSlot = winnerSide === 'P1' ? room.p1 : room.p2;

            if (room.phase === 'WAITING') {
              if (leaverSide === 'P1' && !room.p2) {
                for (const specWs of room.spectators) {
                  sendWS(specWs, {
                    type: 'room:error',
                    code: 'ROOM_NOT_FOUND',
                    message: '房主已取消该房间。',
                  });
                  socketMeta.set(specWs, {
                    roomCode: null,
                    side: null,
                    isSpectator: false,
                    inLobby: true,
                  });
                }
                rooms.delete(room.roomCode);
              } else {
                if (leaverSide === 'P2') {
                  room.p2 = null;
                } else if (room.p1) {
                  room.p1.connected = false;
                  room.p1.ws = null;
                }
                broadcastRoomState(room);
              }
            } else if (
              room.phase === 'ORDER_SELECT' &&
              room.roundIndex === 0 &&
              room.roundHistory.length === 0
            ) {
              // Pre-game Round 1 coin flip: allow leaving cleanly without ranked forfeit
              if (leaverSide === 'P2') {
                room.p2 = null;
                room.phase = 'WAITING';
                room.coinResult = null;
                room.banner = '对手已退出房间，继续等待新玩家加入...';
                room.lastActivityAt = Date.now();
                broadcastRoomState(room);
              } else if (room.p2 && room.p2.connected && room.p2.ws) {
                // Promote remaining guest to host in WAITING state
                const promotedWs = room.p2.ws;
                room.p1 = room.p2;
                room.p2 = null;
                room.phase = 'WAITING';
                room.coinResult = null;
                room.banner = '原房主已退出，你已成为新房主，等待其他玩家加入...';
                room.lastActivityAt = Date.now();
                socketMeta.set(promotedWs, {
                  roomCode: room.roomCode,
                  side: 'P1',
                  isSpectator: false,
                  inLobby: false,
                });
                broadcastRoomState(room);
              } else {
                for (const specWs of room.spectators) {
                  sendWS(specWs, {
                    type: 'room:error',
                    code: 'ROOM_NOT_FOUND',
                    message: '房主已关闭该房间。',
                  });
                  socketMeta.set(specWs, {
                    roomCode: null,
                    side: null,
                    isSpectator: false,
                    inLobby: true,
                  });
                }
                rooms.delete(room.roomCode);
              }
            } else if (room.phase === 'MATCH_OVER') {
              if (leaverSlot) {
                leaverSlot.connected = false;
                leaverSlot.ws = null;
                leaverSlot.token = '';
              }
              if (!room.p1?.ws && !room.p2?.ws && room.spectators.size === 0) {
                rooms.delete(room.roomCode);
              } else {
                broadcastRoomState(room);
              }
            } else {
              // Active match forfeit: leaver loses automatically and opponent wins the match
              const board = getRoomBoard(room);
              const leaverName = leaverSlot?.name ?? (leaverSide === 'P1' ? '玩家 1' : '玩家 2');
              const winnerName = winnerSlot?.name ?? (winnerSide === 'P1' ? '玩家 1' : '玩家 2');
              if (leaverSlot) {
                leaverSlot.connected = false;
                leaverSlot.ws = null;
                leaverSlot.token = '';
              }
              const reason = `${leaverName} 主动认输退出对局（自动判负），${winnerName} 直接获胜！`;
              const outcome: RoundOutcome = {
                roundNumber: board.roundNumber,
                boardName: board.name,
                winner: winnerSide,
                reason,
              };
              room.scores = {
                ...room.scores,
                [winnerSide]: Math.max(3, room.scores[winnerSide]),
              };
              room.phase = 'MATCH_OVER';
              room.previousLoser = leaverSide;
              room.roundResult = outcome;
              room.roundHistory = [...room.roundHistory, outcome];
              room.banner = reason;
              room.lastActivityAt = Date.now();

              broadcastRoomState(room);
              broadcastRoomFX(room, {
                type: 'WIN',
                actor: winnerSide,
                colorHex: '#F59E0B',
                label: '对方认输退出 · 自动获胜！',
              });
            }
          }
        }
        socketMeta.set(ws, { roomCode: null, side: null, isSpectator: false, inLobby: true });
        broadcastLobbyList();
        return;
      }

      // All subsequent actions require being seated in an active room
      if (!meta.roomCode || !meta.side) return;
      const room = rooms.get(meta.roomCode);
      if (!room) return;

      const side = meta.side;
      const board = getRoomBoard(room);
      room.lastActivityAt = Date.now();

      if (msg.type === 'room:update_profile') {
        const slot = side === 'P1' ? room.p1 : room.p2;
        if (slot) {
          const clean = (msg.playerName || '').trim().slice(0, 16);
          if (clean) slot.name = clean;
          if (msg.avatarId) slot.avatarId = sanitizeAvatarId(msg.avatarId);
          broadcastRoomState(room);
          broadcastLobbyList();
        }
        return;
      }

      if (msg.type === 'room:coin_flip') {
        if (room.phase !== 'ORDER_SELECT' || room.coinResult !== null) return;
        room.coinResult = Math.random() < 0.5 ? 'P1' : 'P2';
        broadcastRoomState(room);
        return;
      }

      if (msg.type === 'room:select_order') {
        if (room.phase !== 'ORDER_SELECT') return;
        if (room.previousLoser && room.previousLoser !== side) {
          sendWS(ws, { type: 'room:error', message: '需由上一局败者决定先后手。' });
          return;
        }
        room.activePlayer = msg.firstPlayer;
        room.turnCount = 0;
        room.remainingSeconds = room.turnSeconds;
        room.phase = 'PLAYING';
        const firstName =
          msg.firstPlayer === 'P1' ? room.p1?.name ?? '玩家 1' : room.p2?.name ?? '玩家 2';
        room.banner = `${firstName} 先手！首回合请在棋盘上放置 1 枚标记。`;
        broadcastRoomState(room);
        broadcastLobbyList();
        return;
      }

      if (msg.type === 'room:place') {
        if (room.phase !== 'PLAYING' || room.activePlayer !== side) return;
        const required = room.turnCount === 0 ? 1 : 2;
        if (!Array.isArray(msg.placements) || msg.placements.length !== required) return;

        const usage = getColorUsage(room.markers);
        const seenColors = new Set<PlayerColorId>();
        const seenKeys = new Set<string>();

        for (const pl of msg.placements) {
          if (!PLAYER_COLORS.includes(pl.markerId)) return;
          if (seenColors.has(pl.markerId)) return; // must be different colors
          seenColors.add(pl.markerId);
          if (usage[pl.markerId] >= 2) return;
          if (!isPlayableCell(board, pl.pos)) return;
          const k = keyOf(pl.pos);
          if (room.markers[k] || seenKeys.has(k)) return;
          seenKeys.add(k);
        }

        const movedCoords: Coord[] = [];
        for (const pl of msg.placements) {
          room.markers[keyOf(pl.pos)] = pl.markerId;
          movedCoords.push(pl.pos);
        }

        const moverName = side === 'P1' ? room.p1?.name ?? 'P1' : room.p2?.name ?? 'P2';
        const nextSide: PlayerSide = side === 'P1' ? 'P2' : 'P1';
        const nextName = nextSide === 'P1' ? room.p1?.name ?? 'P1' : room.p2?.name ?? 'P2';
        const placedText = msg.placements
          .map((p) => `${p.markerId}(${p.pos.r},${p.pos.c})`)
          .join('、');

        room.lastMovedCoords = movedCoords;
        room.turnCount += 1;
        room.activePlayer = nextSide;
        room.remainingSeconds = room.turnSeconds;
        room.banner = `${moverName} 落子 ${placedText}。轮到 ${nextName} 行动。`;

        const lastColorHex = MARKERS[msg.placements[msg.placements.length - 1].markerId].hex;
        broadcastRoomState(room);
        broadcastRoomFX(room, {
          type: 'PLACE',
          actor: side,
          colorHex: lastColorHex,
          coords: movedCoords,
        });
        return;
      }

      if (msg.type === 'room:challenge') {
        if (room.phase !== 'PLAYING' || room.turnCount === 0 || room.activePlayer !== side) return;
        const challenger = side;
        const prover: PlayerSide = side === 'P1' ? 'P2' : 'P1';
        const challengerName =
          challenger === 'P1' ? room.p1?.name ?? 'P1' : room.p2?.name ?? 'P2';
        const proverName = prover === 'P1' ? room.p1?.name ?? 'P1' : room.p2?.name ?? 'P2';

        room.phase = 'PROOF';
        room.challengerPlayer = challenger;
        room.provingPlayer = prover;
        room.proofInitialMarkers = { ...room.markers };
        room.proofHadSingletons = getSingletons(room.markers).length > 0;
        room.proofPaths = {};
        room.remainingSeconds = room.proofSeconds;
        room.banner = `${challengerName} 宣布“不可能”！${proverName} 须在 ${formatDurationLabel(room.proofSeconds)}内完成现场证明。`;

        broadcastRoomState(room);
        broadcastRoomFX(room, {
          type: 'CHALLENGE',
          actor: challenger,
          colorHex: '#F43F5E',
          label: '不可能！',
        });
        broadcastLobbyList();
        return;
      }

      if (msg.type === 'room:proof_place') {
        if (room.phase !== 'PROOF' || room.provingPlayer !== side) return;
        const singletons = getSingletons(room.markers);
        if (!singletons.includes(msg.markerId)) return;
        if (!isPlayableCell(board, msg.pos)) return;
        const k = keyOf(msg.pos);
        if (room.markers[k]) return;

        room.markers[k] = msg.markerId;
        broadcastRoomState(room);
        broadcastRoomFX(room, {
          type: 'PLACE',
          actor: side,
          colorHex: MARKERS[msg.markerId].hex,
          coords: [msg.pos],
        });
        return;
      }

      if (msg.type === 'room:proof_remove') {
        if (room.phase !== 'PROOF' || room.provingPlayer !== side) return;
        const k = keyOf(msg.pos);
        if (room.proofInitialMarkers[k] || !room.markers[k]) return;
        const removedId = room.markers[k];
        delete room.markers[k];
        delete room.proofPaths[removedId];
        broadcastRoomState(room);
        return;
      }

      if (msg.type === 'room:proof_reset_singletons') {
        if (room.phase !== 'PROOF' || room.provingPlayer !== side) return;
        const restored = { ...room.proofInitialMarkers };
        const singletons = getSingletons(restored);
        room.markers = restored;
        for (const s of singletons) {
          delete room.proofPaths[s];
        }
        broadcastRoomState(room);
        return;
      }

      if (msg.type === 'room:proof_path') {
        if (room.phase !== 'PROOF' || room.provingPlayer !== side) return;
        const prevLen = room.proofPaths[msg.markerId]?.length ?? 0;
        room.proofPaths = { ...room.proofPaths, [msg.markerId]: msg.path };

        // Check if this pair just snapped together >= 6 cells for celebratory FX
        const endpoints = Object.entries(room.markers)
          .filter(([, v]) => v === msg.markerId)
          .map(([k]) => k);
        const justLinked =
          endpoints.length === 2 &&
          msg.path.length >= 6 &&
          prevLen < msg.path.length &&
          ((keyOf(msg.path[0]) === endpoints[0] &&
            keyOf(msg.path[msg.path.length - 1]) === endpoints[1]) ||
            (keyOf(msg.path[0]) === endpoints[1] &&
              keyOf(msg.path[msg.path.length - 1]) === endpoints[0]));

        // Send lightweight live proof path sync to opponent AND all spectators so prover never lags/overwrites
        const oppWs = side === 'P1' ? room.p2?.ws : room.p1?.ws;
        sendWS(oppWs, { type: 'room:proof_sync', proofPaths: room.proofPaths });
        for (const specWs of room.spectators) {
          sendWS(specWs, { type: 'room:proof_sync', proofPaths: room.proofPaths });
        }

        if (justLinked) {
          const fxPayload: RoomFXPayload = {
            type: 'PAIR_LINKED',
            actor: side,
            colorHex: MARKERS[msg.markerId].hex,
            label: `${msg.markerId} 连通 · ${msg.path.length}格 ✓`,
          };
          sendWS(oppWs, { type: 'room:fx', fx: fxPayload });
          for (const specWs of room.spectators) {
            sendWS(specWs, { type: 'room:fx', fx: fxPayload });
          }
        }
        return;
      }

      if (msg.type === 'room:proof_clear_all') {
        if (room.phase !== 'PROOF' || room.provingPlayer !== side) return;
        room.proofPaths = {};
        broadcastRoomState(room);
        return;
      }

      if (msg.type === 'room:proof_submit') {
        if (room.phase !== 'PROOF' || room.provingPlayer !== side) return;
        if (msg.proofPaths && typeof msg.proofPaths === 'object') {
          room.proofPaths = msg.proofPaths;
        }
        const check = validateProofPaths(board, room.markers, room.proofPaths);
        if (!check.allValid) {
          sendWS(ws, { type: 'room:error', message: '证明路径尚不完整或存在长度不足 6 格的连线。' });
          return;
        }
        const proverName = side === 'P1' ? room.p1?.name ?? 'P1' : room.p2?.name ?? 'P2';
        finishServerRound(room, side, `${proverName} 现场证明成功！全部路径 ≥ 6 格且互不相交。`);
        return;
      }

      if (msg.type === 'room:proof_concede') {
        if (room.phase !== 'PROOF' || room.provingPlayer !== side) return;
        const proverName = side === 'P1' ? room.p1?.name ?? 'P1' : room.p2?.name ?? 'P2';
        const challengerName =
          room.challengerPlayer === 'P1' ? room.p1?.name ?? 'P1' : room.p2?.name ?? 'P2';
        finishServerRound(
          room,
          room.challengerPlayer,
          `${proverName} 放弃证明，${challengerName} 挑战成功得 1 分！`
        );
        return;
      }

      if (msg.type === 'room:next_round') {
        if (room.phase !== 'ROUND_OVER') return;
        const nextIdx = room.customBoard
          ? room.roundIndex + 1
          : Math.min(room.roundIndex + 1, BOARD_PRESETS.length - 1);
        startNextRoundOnRoom(room, nextIdx);
        return;
      }

      if (msg.type === 'room:rematch') {
        if (room.phase !== 'MATCH_OVER') return;
        room.scores = { P1: 0, P2: 0 };
        room.previousLoser = null;
        room.roundHistory = [];
        startNextRoundOnRoom(room, room.initialRoundIndex);
        return;
      }
    });

    ws.on('close', () => {
      const meta = socketMeta.get(ws);
      socketMeta.delete(ws);
      if (meta?.roomCode) {
        const room = rooms.get(meta.roomCode);
        if (room) {
          if (meta.isSpectator) {
            room.spectators.delete(ws);
          }
          if (meta.side === 'P1' && room.p1?.ws === ws) {
            room.p1.connected = false;
            room.p1.ws = null;
          }
          if (meta.side === 'P2' && room.p2?.ws === ws) {
            room.p2.connected = false;
            room.p2.ws = null;
          }
          broadcastRoomState(room);
          broadcastLobbyList();
        }
      }
    });
  });

  // Authoritative 1-second timer tick & idle room GC
  setInterval(() => {
    const now = Date.now();
    let lobbyDirty = false;

    for (const [code, room] of rooms.entries()) {
      const anyConnected = Boolean(room.p1?.connected || room.p2?.connected || room.spectators.size > 0);
      if (!anyConnected && now - room.lastActivityAt > ROOM_IDLE_TTL_MS) {
        rooms.delete(code);
        lobbyDirty = true;
        continue;
      }

      if (
        room.timerEnabled &&
        (room.phase === 'PLAYING' ||
          room.phase === 'PROOF' ||
          (room.phase === 'ORDER_SELECT' && room.previousLoser !== null))
      ) {
        room.remainingSeconds = Math.max(0, room.remainingSeconds - 1);
        const tickMsg: ServerWSMessage = {
          type: 'room:tick',
          remainingSeconds: room.remainingSeconds,
          phase: room.phase,
        };
        sendWS(room.p1?.ws, tickMsg);
        sendWS(room.p2?.ws, tickMsg);
        for (const specWs of room.spectators) {
          sendWS(specWs, tickMsg);
        }

        if (room.remainingSeconds === 0) {
          if (room.phase === 'ORDER_SELECT' && room.previousLoser) {
            const winner: PlayerSide = room.previousLoser === 'P1' ? 'P2' : 'P1';
            const loserName =
              room.previousLoser === 'P1' ? room.p1?.name ?? 'P1' : room.p2?.name ?? 'P2';
            finishServerRound(
              room,
              winner,
              `${loserName} 选择先后手超过 ${formatDurationLabel(room.turnSeconds)}，超时判负！`
            );
          } else if (room.phase === 'PLAYING') {
            const winner: PlayerSide = room.activePlayer === 'P1' ? 'P2' : 'P1';
            const loserName =
              room.activePlayer === 'P1' ? room.p1?.name ?? 'P1' : room.p2?.name ?? 'P2';
            finishServerRound(
              room,
              winner,
              `${loserName} 思考超过 ${formatDurationLabel(room.turnSeconds)}，超时判负！`
            );
          } else {
            const proverName =
              room.provingPlayer === 'P1' ? room.p1?.name ?? 'P1' : room.p2?.name ?? 'P2';
            finishServerRound(
              room,
              room.challengerPlayer,
              `${proverName} ${formatDurationLabel(room.proofSeconds)}证明超时，挑战方宣布“不可能”成功！`
            );
          }
        }
      }
    }

    if (lobbyDirty) {
      broadcastLobbyList();
    }
  }, 1000);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Color Link server listening on http://0.0.0.0:${PORT}`);
  });
}

bootstrap();
