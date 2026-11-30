import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { BOARD_PRESETS, MARKERS, PLAYER_COLORS } from './src/data/boards';
import {
  getColorUsage,
  getSingletons,
  isPlayableCell,
  keyOf,
  MarkerMap,
  validateProofPaths,
} from './src/engine/solver';
import { BoardPreset, Coord, MarkerId, PlayerColorId, PlayerSide, RoundOutcome } from './src/types/game';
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
const TURN_SECONDS = 180;
const PROOF_SECONDS = 300;
const ROOM_IDLE_TTL_MS = 30 * 60 * 1000;

interface ServerPlayerSlot {
  token: string;
  name: string;
  connected: boolean;
  ws: WebSocket | null;
}

interface InternalRoom {
  roomCode: string;
  isPublic: boolean;
  timerEnabled: boolean;
  phase: OnlineRoomState['phase'];
  p1: ServerPlayerSlot | null;
  p2: ServerPlayerSlot | null;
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
const socketMeta = new Map<WebSocket, { roomCode: string | null; side: PlayerSide | null; inLobby: boolean }>();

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

function sendWS(ws: WebSocket | null | undefined, msg: ServerWSMessage) {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify(msg));
}

function toPublicState(room: InternalRoom): OnlineRoomState {
  const board = BOARD_PRESETS[room.roundIndex] ?? BOARD_PRESETS[0];
  return {
    roomCode: room.roomCode,
    isPublic: room.isPublic,
    timerEnabled: room.timerEnabled,
    phase: room.phase,
    players: {
      P1: room.p1 ? { side: 'P1', name: room.p1.name, connected: room.p1.connected } : null,
      P2: room.p2 ? { side: 'P2', name: room.p2.name, connected: room.p2.connected } : null,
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
    banner: room.banner,
    roundResult: room.roundResult,
  };
}

function broadcastRoomState(room: InternalRoom) {
  const state = toPublicState(room);
  sendWS(room.p1?.ws, { type: 'room:state', room: state, youAre: 'P1' });
  sendWS(room.p2?.ws, { type: 'room:state', room: state, youAre: 'P2' });
}

function broadcastRoomFX(room: InternalRoom, fx: RoomFXPayload) {
  sendWS(room.p1?.ws, { type: 'room:fx', fx });
  sendWS(room.p2?.ws, { type: 'room:fx', fx });
}

function getPublicLobbyList(): PublicRoomSummary[] {
  const list: PublicRoomSummary[] = [];
  for (const room of rooms.values()) {
    if (!room.isPublic) continue;
    const count = (room.p1 ? 1 : 0) + (room.p2 ? 1 : 0);
    if (count === 0) continue;
    if (room.phase === 'MATCH_OVER') continue;
    list.push({
      roomCode: room.roomCode,
      hostName: room.p1?.name ?? '房主',
      playerCount: count,
      maxPlayers: 2,
      roundNumber: (BOARD_PRESETS[room.roundIndex] ?? BOARD_PRESETS[0]).roundNumber,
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
  const board = BOARD_PRESETS[room.roundIndex] ?? BOARD_PRESETS[0];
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
  const board = BOARD_PRESETS[nextIdx] ?? BOARD_PRESETS[0];
  room.roundIndex = nextIdx;
  room.markers = buildInitialMarkers(board);
  room.lastMovedCoords = [];
  room.proofInitialMarkers = {};
  room.proofHadSingletons = false;
  room.proofPaths = {};
  room.turnCount = 0;
  room.remainingSeconds = TURN_SECONDS;
  room.coinResult = null;
  room.roundResult = null;
  room.phase = 'ORDER_SELECT';
  room.banner = `第 ${board.roundNumber} 局棋盘已揭晓，正在决定先后手。`;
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
    socketMeta.set(ws, { roomCode: null, side: null, inLobby: true });
    sendWS(ws, { type: 'lobby:list', rooms: getPublicLobbyList() });

    ws.on('message', (raw) => {
      let msg: ClientWSMessage;
      try {
        msg = JSON.parse(raw.toString()) as ClientWSMessage;
      } catch {
        return;
      }

      const meta = socketMeta.get(ws) ?? { roomCode: null, side: null, inLobby: true };

      if (msg.type === 'lobby:subscribe') {
        meta.inLobby = true;
        socketMeta.set(ws, meta);
        sendWS(ws, { type: 'lobby:list', rooms: getPublicLobbyList() });
        return;
      }

      if (msg.type === 'lobby:create') {
        const cleanName = (msg.playerName || '玩家 1').trim().slice(0, 16) || '玩家 1';
        const code = generateRoomCode();
        const is1_0 = msg.scenario === 'FINALS_1_0';
        const roundIdx = is1_0 ? 1 : 0;
        const board = BOARD_PRESETS[roundIdx];

        const room: InternalRoom = {
          roomCode: code,
          isPublic: Boolean(msg.isPublic),
          timerEnabled: Boolean(msg.timerEnabled),
          phase: 'WAITING',
          p1: { token: msg.playerToken, name: cleanName, connected: true, ws },
          p2: null,
          scores: is1_0 ? { P1: 1, P2: 0 } : { P1: 0, P2: 0 },
          roundIndex: roundIdx,
          previousLoser: is1_0 ? 'P2' : null,
          roundHistory: is1_0
            ? [
                {
                  roundNumber: 1,
                  boardName: BOARD_PRESETS[0].name,
                  winner: 'P1',
                  reason: '预设开局背景：房主首局 1:0 领先',
                },
              ]
            : [],
          activePlayer: 'P1',
          turnCount: 0,
          markers: buildInitialMarkers(board),
          lastMovedCoords: [],
          provingPlayer: 'P1',
          challengerPlayer: 'P2',
          proofInitialMarkers: {},
          proofHadSingletons: false,
          proofPaths: {},
          remainingSeconds: TURN_SECONDS,
          coinResult: null,
          banner: `房间 ${code} 已创建，等待对手加入...`,
          roundResult: null,
          lastActivityAt: Date.now(),
        };

        rooms.set(code, room);
        socketMeta.set(ws, { roomCode: code, side: 'P1', inLobby: false });
        broadcastRoomState(room);
        broadcastLobbyList();
        return;
      }

      if (msg.type === 'lobby:join' || msg.type === 'room:reconnect') {
        const code = (msg.roomCode || '').trim().toUpperCase();
        const room = rooms.get(code);
        if (!room) {
          sendWS(ws, {
            type: 'room:error',
            code: 'ROOM_NOT_FOUND',
            message: `未找到房间 ${code}，可能已关闭或超时解散。`,
          });
          return;
        }

        const cleanName = (msg.playerName || '挑战者').trim().slice(0, 16) || '挑战者';
        room.lastActivityAt = Date.now();

        // Check reconnection by token first
        if (room.p1 && room.p1.token === msg.playerToken) {
          room.p1.ws = ws;
          room.p1.connected = true;
          if (cleanName) room.p1.name = cleanName;
          socketMeta.set(ws, { roomCode: code, side: 'P1', inLobby: false });
          broadcastRoomState(room);
          return;
        }

        if (room.p2 && room.p2.token === msg.playerToken) {
          room.p2.ws = ws;
          room.p2.connected = true;
          if (cleanName) room.p2.name = cleanName;
          socketMeta.set(ws, { roomCode: code, side: 'P2', inLobby: false });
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

        // Join empty P2 slot
        if (!room.p2) {
          room.p2 = { token: msg.playerToken, name: cleanName, connected: true, ws };
          socketMeta.set(ws, { roomCode: code, side: 'P2', inLobby: false });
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
          message: `房间 ${code} 已满（2/2）。`,
        });
        return;
      }

      if (msg.type === 'room:leave') {
        if (meta.roomCode) {
          const room = rooms.get(meta.roomCode);
          if (room) {
            if (room.phase === 'WAITING' && meta.side === 'P1' && !room.p2) {
              rooms.delete(room.roomCode);
            } else {
              if (meta.side === 'P1' && room.p1) {
                room.p1.connected = false;
                room.p1.ws = null;
              }
              if (meta.side === 'P2' && room.p2) {
                room.p2.connected = false;
                room.p2.ws = null;
              }
              broadcastRoomState(room);
            }
          }
        }
        socketMeta.set(ws, { roomCode: null, side: null, inLobby: true });
        broadcastLobbyList();
        return;
      }

      // All subsequent actions require being seated in an active room
      if (!meta.roomCode || !meta.side) return;
      const room = rooms.get(meta.roomCode);
      if (!room) return;

      const side = meta.side;
      const board = BOARD_PRESETS[room.roundIndex] ?? BOARD_PRESETS[0];
      room.lastActivityAt = Date.now();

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
        room.remainingSeconds = TURN_SECONDS;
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
        room.remainingSeconds = TURN_SECONDS;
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
        room.remainingSeconds = PROOF_SECONDS;
        room.banner = `${challengerName} 宣布“不可能”！${proverName} 须在 5 分钟内完成现场证明。`;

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

        // Check if this pair just snapped together >= 6 cells for celebratory FX!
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

        broadcastRoomState(room);
        if (justLinked) {
          broadcastRoomFX(room, {
            type: 'PAIR_LINKED',
            actor: side,
            colorHex: MARKERS[msg.markerId].hex,
            label: `${msg.markerId} 连通 · ${msg.path.length}格 ✓`,
          });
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
        const nextIdx = Math.min(room.roundIndex + 1, BOARD_PRESETS.length - 1);
        startNextRoundOnRoom(room, nextIdx);
        return;
      }

      if (msg.type === 'room:rematch') {
        if (room.phase !== 'MATCH_OVER') return;
        room.scores = { P1: 0, P2: 0 };
        room.previousLoser = null;
        room.roundHistory = [];
        startNextRoundOnRoom(room, 0);
        return;
      }
    });

    ws.on('close', () => {
      const meta = socketMeta.get(ws);
      socketMeta.delete(ws);
      if (meta?.roomCode) {
        const room = rooms.get(meta.roomCode);
        if (room) {
          if (meta.side === 'P1' && room.p1?.ws === ws) {
            room.p1.connected = false;
            room.p1.ws = null;
          }
          if (meta.side === 'P2' && room.p2?.ws === ws) {
            room.p2.connected = false;
            room.p2.ws = null;
          }
          // If still waiting and host left with no opponent, prune quickly after grace, else broadcast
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
      const anyConnected = Boolean(room.p1?.connected || room.p2?.connected);
      if (!anyConnected && now - room.lastActivityAt > ROOM_IDLE_TTL_MS) {
        rooms.delete(code);
        lobbyDirty = true;
        continue;
      }

      if (room.timerEnabled && (room.phase === 'PLAYING' || room.phase === 'PROOF')) {
        room.remainingSeconds = Math.max(0, room.remainingSeconds - 1);
        sendWS(room.p1?.ws, {
          type: 'room:tick',
          remainingSeconds: room.remainingSeconds,
          phase: room.phase,
        });
        sendWS(room.p2?.ws, {
          type: 'room:tick',
          remainingSeconds: room.remainingSeconds,
          phase: room.phase,
        });

        if (room.remainingSeconds === 0) {
          if (room.phase === 'PLAYING') {
            const winner: PlayerSide = room.activePlayer === 'P1' ? 'P2' : 'P1';
            const loserName =
              room.activePlayer === 'P1' ? room.p1?.name ?? 'P1' : room.p2?.name ?? 'P2';
            finishServerRound(room, winner, `${loserName} 思考超过 3 分钟，超时判负！`);
          } else {
            const proverName =
              room.provingPlayer === 'P1' ? room.p1?.name ?? 'P1' : room.p2?.name ?? 'P2';
            finishServerRound(
              room,
              room.challengerPlayer,
              `${proverName} 5 分钟证明超时，挑战方宣布“不可能”成功！`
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
