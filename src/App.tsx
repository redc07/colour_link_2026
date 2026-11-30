import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { BalatroAmbientLayer, BalatroFXOverlay, FloatingCallout } from './components/BalatroFX';
import { BoardGalleryView } from './components/BoardGalleryView';
import { GameBoard } from './components/GameBoard';
import { MarkerTray } from './components/MarkerTray';
import { OnlineLobbyView } from './components/OnlineLobbyView';
import { OrderSelectModal } from './components/OrderSelectModal';
import { RulesView } from './components/RulesView';
import { TitleMenuView } from './components/TitleMenuView';
import { BOARD_PRESETS, MARKERS, PLAYER_COLORS } from './data/boards';
import { sound } from './engine/sound';
import {
  analyzeAndSolve,
  chooseAIMove,
  getColorUsage,
  getEmptyCells,
  getSingletons,
  keyOf,
  MarkerMap,
  validateProofPaths,
} from './engine/solver';
import {
  getOrCreatePlayerToken,
  getSavedPlayerName,
  mpClient,
  saveActiveRoom,
  savePlayerName,
} from './services/multiplayerClient';
import {
  BoardPreset,
  Coord,
  GameModeView,
  MarkerId,
  OpponentType,
  PlayerColorId,
  PlayerSide,
  RoundOutcome,
  RoundPhase,
  SolveReport,
  StagedPlacement,
} from './types/game';
import { OnlineRoomState, PublicRoomSummary } from './types/multiplayer';

const TURN_SECONDS = 180;
const PROOF_SECONDS = 300;

function buildInitialMarkers(board: BoardPreset): MarkerMap {
  const map: MarkerMap = {};
  for (const m of board.initialMarkers) {
    map[keyOf(m.pos)] = m.id;
  }
  return map;
}

function cloneBoard(board: BoardPreset): BoardPreset {
  return {
    ...board,
    layout: board.layout.map((r) => [...r]),
    initialMarkers: board.initialMarkers.map((m) => ({ id: m.id, pos: { ...m.pos } })),
  };
}

function formatClock(sec: number): string {
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export default function App() {
  const [view, setView] = useState<GameModeView>('MENU');

  // Global Preferences
  const [timerEnabled, setTimerEnabled] = useState<boolean>(true);
  const [showMathHelper, setShowMathHelper] = useState<boolean>(true);
  const [fxEnabled, setFxEnabled] = useState<boolean>(true);
  const [muted, setMuted] = useState<boolean>(false);
  const [showNewMatchModal, setShowNewMatchModal] = useState<boolean>(false);

  // Balatro FX state
  const [callouts, setCallouts] = useState<FloatingCallout[]>([]);
  const [burstTrigger, setBurstTrigger] = useState<{
    id: number;
    color: string;
    count?: number;
  } | null>(null);
  const [challengeFlashTrigger, setChallengeFlashTrigger] = useState<number>(0);
  const [shakeEvent, setShakeEvent] = useState<{
    id: number;
    intensity: 'LIGHT' | 'HEAVY';
  } | null>(null);
  const fxIdRef = useRef<number>(1);

  const pushCallout = useCallback(
    (text: string, tone: FloatingCallout['tone'], subtext?: string) => {
      if (!fxEnabled) return;
      const id = fxIdRef.current++;
      const color =
        tone === 'GOLD'
          ? '#F59E0B'
          : tone === 'CRIMSON'
            ? '#F43F5E'
            : tone === 'EMERALD'
              ? '#10B981'
              : '#38BDF8';
      setCallouts((prev) => [...prev.slice(-2), { id, text, subtext, color, tone }]);
      window.setTimeout(() => {
        setCallouts((prev) => prev.filter((c) => c.id !== id));
      }, 1450);
    },
    [fxEnabled]
  );

  const triggerBurst = useCallback(
    (color: string, count = 18) => {
      if (!fxEnabled) return;
      setBurstTrigger({ id: fxIdRef.current++, color, count });
    },
    [fxEnabled]
  );

  const triggerShake = useCallback(
    (intensity: 'LIGHT' | 'HEAVY') => {
      if (!fxEnabled) return;
      setShakeEvent({ id: fxIdRef.current++, intensity });
    },
    [fxEnabled]
  );

  // Local Match State (AI / 2P Pass & Play)
  const [opponentType, setOpponentType] = useState<OpponentType>('AI');
  const [p1Name, setP1Name] = useState('张东民');
  const [p2Name, setP2Name] = useState('玄京烈 (AI)');
  const [scores, setScores] = useState<{ P1: number; P2: number }>({ P1: 0, P2: 0 });
  const [roundIndex, setRoundIndex] = useState<number>(0);
  const [previousLoser, setPreviousLoser] = useState<PlayerSide | null>(null);
  const [roundHistory, setRoundHistory] = useState<RoundOutcome[]>([]);

  const currentBoard = BOARD_PRESETS[roundIndex] ?? BOARD_PRESETS[0];
  const [phase, setPhase] = useState<RoundPhase>('ORDER_SELECT');
  const [markers, setMarkers] = useState<MarkerMap>(() => buildInitialMarkers(BOARD_PRESETS[0]));
  const [activePlayer, setActivePlayer] = useState<PlayerSide>('P1');
  const [turnCount, setTurnCount] = useState<number>(0);
  const [stagedPlacements, setStagedPlacements] = useState<StagedPlacement[]>([]);
  const [selectedColor, setSelectedColor] = useState<MarkerId | null>('A');
  const [lastMovedCoords, setLastMovedCoords] = useState<Coord[]>([]);
  const [turnTimer, setTurnTimer] = useState<number>(TURN_SECONDS);

  // Local Private Auxiliary Lines
  const [playAuxMode, setPlayAuxMode] = useState<boolean>(false);
  const [auxPaths, setAuxPaths] = useState<Record<string, Coord[]>>({});
  const [activeAuxColor, setActiveAuxColor] = useState<MarkerId | null>('A');

  // Proof Phase State
  const [provingPlayer, setProvingPlayer] = useState<PlayerSide>('P1');
  const [challengerPlayer, setChallengerPlayer] = useState<PlayerSide>('P2');
  const [proofInitialMarkers, setProofInitialMarkers] = useState<MarkerMap>({});
  const [proofHadSingletons, setProofHadSingletons] = useState<boolean>(false);
  const [proofPaths, setProofPaths] = useState<Record<string, Coord[]>>({});
  const [activeDrawColor, setActiveDrawColor] = useState<MarkerId | null>('X');
  const [proofTimer, setProofTimer] = useState<number>(PROOF_SECONDS);
  const [aiThinking, setAiThinking] = useState<boolean>(false);
  const [actionBanner, setActionBanner] = useState<string>(
    '欢迎来到颜色连线决赛舞台，请先决定首局先手。'
  );
  const [roundResult, setRoundResult] = useState<RoundOutcome | null>(null);

  // Online Multiplayer State
  const [wsConnected, setWsConnected] = useState<boolean>(false);
  const [playerName, setPlayerName] = useState<string>(() => getSavedPlayerName() || '挑战者');
  const [publicRooms, setPublicRooms] = useState<PublicRoomSummary[]>([]);
  const [onlineRoom, setOnlineRoom] = useState<OnlineRoomState | null>(null);
  const [youAre, setYouAre] = useState<PlayerSide | null>(null);
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [onlineStaged, setOnlineStaged] = useState<StagedPlacement[]>([]);
  const [onlineMovePending, setOnlineMovePending] = useState<boolean>(false);
  const [onlineSelectedColor, setOnlineSelectedColor] = useState<MarkerId | null>('A');
  const [onlineAuxMode, setOnlineAuxMode] = useState<boolean>(false);
  const [onlineAuxPaths, setOnlineAuxPaths] = useState<Record<string, Coord[]>>({});
  const [onlineActiveAuxColor, setOnlineActiveAuxColor] = useState<MarkerId | null>('A');
  const [onlineDrawColor, setOnlineDrawColor] = useState<MarkerId | null>('X');
  const [inviteJoinCode, setInviteJoinCode] = useState<string>('');
  const [copiedInvite, setCopiedInvite] = useState<boolean>(false);

  // Sandbox State
  const [sandboxBoardIdx, setSandboxBoardIdx] = useState<number>(4);
  const [customRows, setCustomRows] = useState<number>(BOARD_PRESETS[4].rows);
  const [customCols, setCustomCols] = useState<number>(BOARD_PRESETS[4].cols);
  const [sandboxBoard, setSandboxBoard] = useState<BoardPreset>(() =>
    cloneBoard(BOARD_PRESETS[4])
  );
  const [sandboxMarkers, setSandboxMarkers] = useState<MarkerMap>(() =>
    buildInitialMarkers(BOARD_PRESETS[4])
  );
  const [sandboxTool, setSandboxTool] = useState<
    'PLACE' | 'DRAW' | 'AUX' | 'WALL' | 'ERASER'
  >('PLACE');
  const [sandboxColor, setSandboxColor] = useState<MarkerId>('A');
  const [sandboxPaths, setSandboxPaths] = useState<Record<string, Coord[]>>({});
  const [sandboxAuxPaths, setSandboxAuxPaths] = useState<Record<string, Coord[]>>({});
  const [sandboxDrawColor, setSandboxDrawColor] = useState<MarkerId | null>('X');
  const [sandboxReport, setSandboxReport] = useState<SolveReport | null>(null);

  const aiTimeoutRef = useRef<number | null>(null);
  const lastOnlineRoundRef = useRef<number>(-1);
  const onlineStagedRef = useRef<StagedPlacement[]>([]);

  useEffect(() => {
    onlineStagedRef.current = onlineStaged;
  }, [onlineStaged]);

  const clearAITimer = () => {
    if (aiTimeoutRef.current !== null) {
      window.clearTimeout(aiTimeoutRef.current);
      aiTimeoutRef.current = null;
    }
  };

  useEffect(() => {
    sound.muted = muted;
  }, [muted]);

  // Connect WebSocket client once & handle ?room=XXXXXX invite links
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const code = params.get('room');
      if (code) {
        setInviteJoinCode(code.toUpperCase().slice(0, 6));
        setView('ONLINE');
      }
    }

    mpClient.connect();
    const unsubStatus = mpClient.onStatus((c) => setWsConnected(c));
    const unsubMsg = mpClient.onMessage((msg) => {
      if (msg.type === 'lobby:list') {
        setPublicRooms(msg.rooms);
      } else if (msg.type === 'room:state') {
        const roundChanged = lastOnlineRoundRef.current !== msg.room.roundIndex;
        const stagedConfirmed = onlineStagedRef.current.some(
          (s) => Boolean(msg.room.markers[keyOf(s.pos)])
        );
        const turnPassed =
          msg.room.phase !== 'PLAYING' || msg.room.activePlayer !== msg.youAre;

        setOnlineRoom(msg.room);
        setYouAre(msg.youAre);
        setOnlineError(null);
        setOnlineMovePending(false);

        if (roundChanged) {
          lastOnlineRoundRef.current = msg.room.roundIndex;
          setOnlineAuxPaths({});
          setOnlineAuxMode(false);
          setOnlineStaged([]);
        } else if (stagedConfirmed || turnPassed) {
          // Clear staged tokens in the exact same render as confirmed server markers to avoid flicker
          setOnlineStaged([]);
        }

        if (msg.room.phase === 'PROOF') {
          setOnlineStaged([]);
          setOnlineAuxMode(false);
          const sings = getSingletons(msg.room.markers);
          if (sings.length > 0) {
            setOnlineSelectedColor((prev) =>
              prev && prev !== 'X' && prev !== 'Y' && sings.includes(prev as PlayerColorId)
                ? prev
                : sings[0]
            );
          }
        }
      } else if (msg.type === 'room:tick') {
        setOnlineRoom((prev) =>
          prev
            ? { ...prev, remainingSeconds: msg.remainingSeconds, phase: msg.phase }
            : prev
        );
      } else if (msg.type === 'room:fx') {
        const fx = msg.fx;
        if (fx.type === 'PLACE') {
          sound.place();
          triggerBurst(fx.colorHex || '#F59E0B', 10);
        } else if (fx.type === 'PAIR_LINKED') {
          sound.pairLinked();
          triggerShake('LIGHT');
          triggerBurst(fx.colorHex || '#10B981', 20);
          pushCallout(fx.label || '已连通 ✓', 'EMERALD');
        } else if (fx.type === 'CHALLENGE') {
          sound.challenge();
          triggerShake('HEAVY');
          setChallengeFlashTrigger((n) => n + 1);
          triggerBurst('#F43F5E', 26);
          pushCallout('不可能！', 'CRIMSON', '5 分钟证明开始');
        } else if (fx.type === 'WIN') {
          sound.win();
          triggerShake('LIGHT');
          triggerBurst('#F59E0B', 30);
          pushCallout('+1 分！', 'GOLD', '赢得本局');
        }
      } else if (msg.type === 'room:error') {
        setOnlineError(msg.message);
        setOnlineMovePending(false);
        if (msg.code === 'ROOM_NOT_FOUND') {
          setOnlineRoom(null);
          setYouAre(null);
          setOnlineStaged([]);
        }
      }
    });

    return () => {
      unsubStatus();
      unsubMsg();
    };
  }, [pushCallout, triggerBurst, triggerShake]);

  // Derived local board stats
  const boardStats = useMemo(() => {
    const emptyCount = getEmptyCells(currentBoard, markers).length;
    const usage = getColorUsage(markers);
    const placedSingletons = PLAYER_COLORS.filter((c) => usage[c] === 1).length;
    const presetPairs = new Set(currentBoard.initialMarkers.map((m) => m.id)).size;
    const playerPairs = PLAYER_COLORS.filter((c) => usage[c] === 2).length;
    const totalPairs = presetPairs + playerPairs;
    const minEmptyNeeded = totalPairs * 4 + placedSingletons * 5;
    return { emptyCount, totalPairs, placedSingletons, minEmptyNeeded };
  }, [currentBoard, markers]);

  const proofCheck = useMemo(
    () => validateProofPaths(currentBoard, markers, proofPaths),
    [currentBoard, markers, proofPaths]
  );

  const proofRemovableKeys = useMemo(() => {
    if (phase !== 'PROOF') return undefined;
    const set = new Set<string>();
    for (const k of Object.keys(markers)) {
      if (!proofInitialMarkers[k]) set.add(k);
    }
    return set;
  }, [markers, phase, proofInitialMarkers]);

  // Online derived stats
  const onlineStats = useMemo(() => {
    if (!onlineRoom) return null;
    const b = onlineRoom.board;
    const emptyCount = getEmptyCells(b, onlineRoom.markers).length;
    const usage = getColorUsage(onlineRoom.markers);
    const placedSingletons = PLAYER_COLORS.filter((c) => usage[c] === 1).length;
    const presetPairs = new Set(b.initialMarkers.map((m) => m.id)).size;
    const playerPairs = PLAYER_COLORS.filter((c) => usage[c] === 2).length;
    const totalPairs = presetPairs + playerPairs;
    const minEmptyNeeded = totalPairs * 4 + placedSingletons * 5;
    return { emptyCount, totalPairs, placedSingletons, minEmptyNeeded };
  }, [onlineRoom]);

  const onlineProofCheck = useMemo(() => {
    if (!onlineRoom) return null;
    return validateProofPaths(onlineRoom.board, onlineRoom.markers, onlineRoom.proofPaths);
  }, [onlineRoom]);

  const onlineRemovableKeys = useMemo(() => {
    if (!onlineRoom || onlineRoom.phase !== 'PROOF') return undefined;
    const set = new Set<string>();
    for (const k of Object.keys(onlineRoom.markers)) {
      if (!onlineRoom.proofInitialMarkers[k]) set.add(k);
    }
    return set;
  }, [onlineRoom]);

  const sandboxCheck = useMemo(
    () => validateProofPaths(sandboxBoard, sandboxMarkers, sandboxPaths),
    [sandboxBoard, sandboxMarkers, sandboxPaths]
  );

  const sandboxStats = useMemo(() => {
    let playable = 0;
    for (const row of sandboxBoard.layout) {
      for (const cell of row) {
        if (cell === 'EMPTY') playable++;
      }
    }
    const totalMarkers = Object.keys(sandboxMarkers).length;
    const singletons = getSingletons(sandboxMarkers).length;
    return { playable, totalMarkers, singletons };
  }, [sandboxBoard, sandboxMarkers]);

  const finishRound = useCallback(
    (winner: PlayerSide, reason: string) => {
      clearAITimer();
      setAiThinking(false);
      const loser: PlayerSide = winner === 'P1' ? 'P2' : 'P1';
      const outcome: RoundOutcome = {
        roundNumber: currentBoard.roundNumber,
        boardName: currentBoard.name,
        winner,
        reason,
      };

      setScores((prev) => {
        const next = { ...prev, [winner]: prev[winner] + 1 };
        const isMatchEnd = next.P1 >= 3 || next.P2 >= 3;
        setPhase(isMatchEnd ? 'MATCH_OVER' : 'ROUND_OVER');
        return next;
      });
      setPreviousLoser(loser);
      setRoundResult(outcome);
      setRoundHistory((prev) => [...prev, outcome]);
      setActionBanner(reason);

      if (opponentType === 'AI' && winner === 'P2') {
        sound.lose();
        pushCallout('对手得分', 'CRIMSON', '+1 分');
      } else {
        sound.win();
        triggerShake('LIGHT');
        triggerBurst('#F59E0B', 28);
        pushCallout('+1 分！', 'GOLD', `${winner === 'P1' ? p1Name : p2Name} 获胜`);
      }
    },
    [currentBoard, opponentType, p1Name, p2Name, pushCallout, triggerBurst, triggerShake]
  );

  // Countdown clock for local match
  useEffect(() => {
    if (view !== 'MATCH' || !timerEnabled) return;
    if (phase !== 'PLAYING' && phase !== 'PROOF') return;

    const id = window.setInterval(() => {
      if (phase === 'PLAYING') {
        setTurnTimer((prev) => {
          if (prev <= 1) {
            const winner: PlayerSide = activePlayer === 'P1' ? 'P2' : 'P1';
            const loserName = activePlayer === 'P1' ? p1Name : p2Name;
            finishRound(winner, `${loserName} 回合思考超过 3 分钟，判负！`);
            return 0;
          }
          return prev - 1;
        });
      } else if (phase === 'PROOF') {
        setProofTimer((prev) => {
          if (prev <= 1) {
            const proverName = provingPlayer === 'P1' ? p1Name : p2Name;
            finishRound(
              challengerPlayer,
              `${proverName} 5 分钟证明超时，挑战方宣布“不可能”成功！`
            );
            return 0;
          }
          return prev - 1;
        });
      }
    }, 1000);

    return () => window.clearInterval(id);
  }, [
    activePlayer,
    challengerPlayer,
    finishRound,
    p1Name,
    p2Name,
    phase,
    provingPlayer,
    timerEnabled,
    view,
  ]);

  const pickNextAvailableColor = useCallback(
    (curMarkers: MarkerMap, curStaged: StagedPlacement[]): PlayerColorId | null => {
      const usage = getColorUsage(curMarkers);
      const stagedCounts: Partial<Record<PlayerColorId, number>> = {};
      for (const s of curStaged) {
        stagedCounts[s.markerId] = (stagedCounts[s.markerId] ?? 0) + 1;
      }
      const firstColor = curStaged[0]?.markerId;
      return (
        PLAYER_COLORS.find((c) => {
          const rem = 2 - usage[c] - (stagedCounts[c] ?? 0);
          return rem > 0 && c !== firstColor;
        }) ?? null
      );
    },
    []
  );

  const startRoundAt = useCallback((idx: number, resetMatch = false) => {
    clearAITimer();
    const board = BOARD_PRESETS[idx] ?? BOARD_PRESETS[0];
    setRoundIndex(idx);
    setMarkers(buildInitialMarkers(board));
    setStagedPlacements([]);
    setSelectedColor('A');
    setLastMovedCoords([]);
    setAuxPaths({});
    setPlayAuxMode(false);
    setProofPaths({});
    setProofInitialMarkers({});
    setProofHadSingletons(false);
    setTurnCount(0);
    setTurnTimer(TURN_SECONDS);
    setProofTimer(PROOF_SECONDS);
    setRoundResult(null);
    setAiThinking(false);
    setPhase('ORDER_SELECT');
    setActionBanner(`第 ${board.roundNumber} 局棋盘已揭晓，正在确定先后手。`);

    if (resetMatch) {
      setScores({ P1: 0, P2: 0 });
      setPreviousLoser(null);
      setRoundHistory([]);
    }
  }, []);

  const startNewMatch = (mode: OpponentType, presetScenario: 'FRESH' | 'FINALS_1_0') => {
    clearAITimer();
    setOpponentType(mode);
    setP1Name(mode === 'AI' ? '张东民' : '玩家 1');
    setP2Name(mode === 'AI' ? '玄京烈 (AI)' : '玩家 2');
    setShowNewMatchModal(false);
    setView('MATCH');

    if (presetScenario === 'FINALS_1_0') {
      const board = BOARD_PRESETS[1];
      setRoundIndex(1);
      setMarkers(buildInitialMarkers(board));
      setStagedPlacements([]);
      setSelectedColor('A');
      setLastMovedCoords([]);
      setAuxPaths({});
      setPlayAuxMode(false);
      setProofPaths({});
      setProofInitialMarkers({});
      setProofHadSingletons(false);
      setTurnCount(0);
      setTurnTimer(TURN_SECONDS);
      setProofTimer(PROOF_SECONDS);
      setRoundResult(null);
      setAiThinking(false);
      setScores({ P1: 1, P2: 0 });
      setPreviousLoser('P2');
      setRoundHistory([
        {
          roundNumber: 1,
          boardName: BOARD_PRESETS[0].name,
          winner: 'P1',
          reason: '预设开局背景：张东民首局获胜 1:0 领先',
        },
      ]);
      setPhase('ORDER_SELECT');
      setActionBanner('已加载决赛 1:0 领先剧本，由上一局败者决定第 2 局先后手。');
    } else {
      startRoundAt(0, true);
    }
  };

  const handleConfirmFirstPlayer = (first: PlayerSide) => {
    setActivePlayer(first);
    setTurnCount(0);
    setTurnTimer(TURN_SECONDS);
    setPhase('PLAYING');
    const name = first === 'P1' ? p1Name : p2Name;
    setActionBanner(`${name} 先手！首回合请在棋盘上放置 1 枚标记。`);
  };

  const enterProofPhase = useCallback(
    (prover: PlayerSide, challenger: PlayerSide, bannerText: string) => {
      const snapshot = { ...markers };
      const initialSingletons = getSingletons(snapshot);
      setPhase('PROOF');
      setPlayAuxMode(false);
      setProvingPlayer(prover);
      setChallengerPlayer(challenger);
      setProofInitialMarkers(snapshot);
      setProofHadSingletons(initialSingletons.length > 0);
      setProofPaths({});
      setProofTimer(PROOF_SECONDS);
      setSelectedColor(initialSingletons[0] ?? null);
      setActiveDrawColor('X');
      setActionBanner(bannerText);
    },
    [markers]
  );

  // AI Turn Orchestration
  useEffect(() => {
    if (view !== 'MATCH' || opponentType !== 'AI') return;
    if (phase !== 'PLAYING' || activePlayer !== 'P2') return;

    setAiThinking(true);
    const isFirst = turnCount === 0;
    const delay = isFirst ? 650 : 900;

    aiTimeoutRef.current = window.setTimeout(() => {
      const decision = chooseAIMove(currentBoard, markers, isFirst);
      setAiThinking(false);

      if (decision.action === 'CHALLENGE') {
        sound.challenge();
        triggerShake('HEAVY');
        setChallengeFlashTrigger((n) => n + 1);
        triggerBurst('#F43F5E', 24);
        pushCallout('不可能！', 'CRIMSON', '5 分钟证明开始');
        enterProofPhase(
          'P1',
          'P2',
          `${p2Name} 宣布“不可能”！（${decision.reason}）请在 5 分钟内画出全部合法连线证明！`
        );
        return;
      }

      if (decision.placements && decision.placements.length > 0) {
        const nextMarkers = { ...markers };
        const movedCoords: Coord[] = [];
        for (const pl of decision.placements) {
          nextMarkers[keyOf(pl.pos)] = pl.markerId;
          movedCoords.push(pl.pos);
        }
        sound.place();
        const lastCol = decision.placements[decision.placements.length - 1].markerId;
        triggerBurst(MARKERS[lastCol].hex, 12);
        setMarkers(nextMarkers);
        setLastMovedCoords(movedCoords);
        setTurnCount((c) => c + 1);
        setActivePlayer('P1');
        setTurnTimer(TURN_SECONDS);
        const nextCol = pickNextAvailableColor(nextMarkers, []);
        setSelectedColor(nextCol);
        const placedText = decision.placements
          .map((p) => `${p.markerId}(${p.pos.r},${p.pos.c})`)
          .join('、');
        setActionBanner(
          `${p2Name} 落子：${placedText}。轮到你行动（放置 2 枚不同色标记，或宣布不可能）。`
        );
      }
    }, delay);

    return () => clearAITimer();
  }, [
    activePlayer,
    currentBoard,
    enterProofPhase,
    markers,
    opponentType,
    p2Name,
    phase,
    pickNextAvailableColor,
    pushCallout,
    triggerBurst,
    triggerShake,
    turnCount,
    view,
  ]);

  const requiredPlacementsThisTurn = turnCount === 0 ? 1 : 2;

  const handleCellClickPlace = (pos: Coord) => {
    if (phase === 'PLAYING') {
      if (opponentType === 'AI' && activePlayer === 'P2') return;

      const k = keyOf(pos);
      const existingStagedIdx = stagedPlacements.findIndex((s) => keyOf(s.pos) === k);
      if (existingStagedIdx !== -1) {
        const next = stagedPlacements.filter((_, i) => i !== existingStagedIdx);
        setStagedPlacements(next);
        return;
      }

      if (markers[k]) return;
      if (stagedPlacements.length >= requiredPlacementsThisTurn) return;
      if (!selectedColor || selectedColor === 'X' || selectedColor === 'Y') return;
      if (stagedPlacements.some((s) => s.markerId === selectedColor)) return;

      sound.place();
      triggerBurst(MARKERS[selectedColor].hex, 10);
      const nextStaged = [
        ...stagedPlacements,
        { markerId: selectedColor as PlayerColorId, pos },
      ];
      setStagedPlacements(nextStaged);

      if (nextStaged.length < requiredPlacementsThisTurn) {
        const nextCol = pickNextAvailableColor(markers, nextStaged);
        setSelectedColor(nextCol);
      }
    } else if (phase === 'PROOF') {
      if (opponentType === 'AI' && provingPlayer === 'P2') return;
      const singletons = getSingletons(markers);
      if (singletons.length === 0) return;

      const k = keyOf(pos);
      if (markers[k]) return;
      const targetColor =
        selectedColor &&
        selectedColor !== 'X' &&
        selectedColor !== 'Y' &&
        singletons.includes(selectedColor as PlayerColorId)
          ? (selectedColor as PlayerColorId)
          : singletons[0];

      sound.place();
      triggerBurst(MARKERS[targetColor].hex, 10);
      const nextMarkers: MarkerMap = { ...markers, [k]: targetColor };
      setMarkers(nextMarkers);
      const remSingletons = getSingletons(nextMarkers);
      setSelectedColor(remSingletons[0] ?? null);
      if (remSingletons.length === 0) {
        setActionBanner(
          '落单标记已全部补齐！现在可拖拽画线（右键可取消已补放的标记或重置路径）。'
        );
      }
    }
  };

  const handleMatchRightClickCell = (pos: Coord) => {
    const k = keyOf(pos);

    if (phase === 'PLAYING') {
      if (opponentType === 'AI' && activePlayer === 'P2') return;
      const idx = stagedPlacements.findIndex((s) => keyOf(s.pos) === k);
      if (idx !== -1) {
        sound.step();
        const removed = stagedPlacements[idx];
        const next = stagedPlacements.filter((_, i) => i !== idx);
        setStagedPlacements(next);
        setSelectedColor(removed.markerId);
      }
      return;
    }

    if (phase === 'PROOF') {
      if (opponentType === 'AI' && provingPlayer === 'P2') return;
      if (!proofInitialMarkers[k] && markers[k]) {
        const removedId = markers[k];
        sound.step();
        const nextMarkers = { ...markers };
        delete nextMarkers[k];
        setMarkers(nextMarkers);
        setProofPaths((prev) => {
          const nextPaths = { ...prev };
          delete nextPaths[removedId];
          return nextPaths;
        });
        setSelectedColor(removedId);
        setActionBanner(`已取消 ${removedId} 的补位落子，请重新选择位置摆放。`);
      }
    }
  };

  const handleResetProofSingletons = () => {
    if (phase !== 'PROOF') return;
    sound.step();
    const restored = { ...proofInitialMarkers };
    const singletons = getSingletons(restored);
    setMarkers(restored);
    setProofPaths((prev) => {
      const next = { ...prev };
      for (const s of singletons) {
        delete next[s];
      }
      return next;
    });
    setSelectedColor(singletons[0] ?? null);
    setActionBanner('已恢复至挑战前的落子状态，请重新补齐落单标记。');
  };

  const handleConfirmTurn = () => {
    if (stagedPlacements.length !== requiredPlacementsThisTurn) return;
    const nextMarkers = { ...markers };
    const movedCoords: Coord[] = [];
    for (const s of stagedPlacements) {
      nextMarkers[keyOf(s.pos)] = s.markerId;
      movedCoords.push(s.pos);
    }
    const nextPlayer: PlayerSide = activePlayer === 'P1' ? 'P2' : 'P1';
    const nextName = nextPlayer === 'P1' ? p1Name : p2Name;
    const placedText = stagedPlacements
      .map((p) => `${p.markerId}(${p.pos.r},${p.pos.c})`)
      .join('、');

    triggerShake('LIGHT');
    setMarkers(nextMarkers);
    setStagedPlacements([]);
    setLastMovedCoords(movedCoords);
    setPlayAuxMode(false);
    setTurnCount((c) => c + 1);
    setActivePlayer(nextPlayer);
    setTurnTimer(TURN_SECONDS);
    setSelectedColor(pickNextAvailableColor(nextMarkers, []));
    setActionBanner(
      `${activePlayer === 'P1' ? p1Name : p2Name} 已落子 ${placedText}。轮到 ${nextName}。`
    );
  };

  const handleDeclareImpossible = () => {
    if (phase !== 'PLAYING' || turnCount === 0) return;
    clearAITimer();
    sound.challenge();
    triggerShake('HEAVY');
    setChallengeFlashTrigger((n) => n + 1);
    triggerBurst('#F43F5E', 26);
    pushCallout('不可能！', 'CRIMSON', '5 分钟证明开始');

    const challenger = activePlayer;
    const prover: PlayerSide = activePlayer === 'P1' ? 'P2' : 'P1';
    const challengerName = challenger === 'P1' ? p1Name : p2Name;
    const proverName = prover === 'P1' ? p1Name : p2Name;

    setStagedPlacements([]);

    if (opponentType === 'AI' && prover === 'P2') {
      setPhase('PROOF');
      setPlayAuxMode(false);
      setChallengerPlayer(challenger);
      setProvingPlayer(prover);
      setProofInitialMarkers({ ...markers });
      setProofHadSingletons(getSingletons(markers).length > 0);
      setProofPaths({});
      setProofTimer(PROOF_SECONDS);
      setAiThinking(true);
      setActionBanner(`${challengerName} 宣布“不可能”！${proverName} 正在进行现场路径证明...`);
      aiTimeoutRef.current = window.setTimeout(() => {
        const res = analyzeAndSolve(currentBoard, markers, 650);
        setAiThinking(false);
        if (res.status === 'SOLVABLE' && res.paths) {
          const completedMarkers = { ...markers };
          if (res.singletonCompletions) {
            for (const sc of res.singletonCompletions) {
              completedMarkers[keyOf(sc.pos)] = sc.markerId;
            }
          }
          setMarkers(completedMarkers);
          setProofPaths(res.paths);
          finishRound(
            'P2',
            `${proverName} 成功补全落单标记并画出全套 ≥6 格无交叉连线，证明有效！`
          );
        } else {
          finishRound(
            'P1',
            `${proverName} 无法在盘面上给出合法连通方案，${challengerName} 挑战成功得 1 分！`
          );
        }
      }, 950);
    } else {
      enterProofPhase(
        prover,
        challenger,
        `${challengerName} 宣布“不可能”！请 ${proverName} 在 5 分钟内完成证明。`
      );
    }
  };

  const handleUpdateProofPath = (id: MarkerId, path: Coord[]) => {
    setProofPaths((prev) => {
      const next = { ...prev, [id]: path };
      const endpoints = Object.entries(markers)
        .filter(([, v]) => v === id)
        .map(([k]) => k);
      if (
        endpoints.length === 2 &&
        path.length >= 6 &&
        path.length > (prev[id]?.length ?? 0) &&
        ((keyOf(path[0]) === endpoints[0] && keyOf(path[path.length - 1]) === endpoints[1]) ||
          (keyOf(path[0]) === endpoints[1] && keyOf(path[path.length - 1]) === endpoints[0]))
      ) {
        sound.pairLinked();
        triggerShake('LIGHT');
        triggerBurst(MARKERS[id].hex, 18);
        pushCallout(`${id} 连通`, 'EMERALD', `${path.length} 格 ✓`);
      } else if (path.length > (prev[id]?.length ?? 0)) {
        sound.step();
      }
      return next;
    });
  };

  const handleSubmitProof = () => {
    if (!proofCheck.allValid) return;
    const proverName = provingPlayer === 'P1' ? p1Name : p2Name;
    finishRound(provingPlayer, `${proverName} 现场证明成功！所有路径 ≥ 6 格且互不相交。`);
  };

  const handleConcedeProof = () => {
    const proverName = provingPlayer === 'P1' ? p1Name : p2Name;
    const challengerName = challengerPlayer === 'P1' ? p1Name : p2Name;
    finishRound(challengerPlayer, `${proverName} 放弃证明，${challengerName} 挑战成功得 1 分！`);
  };

  // Online Handlers
  const handleOnlineCellClickPlace = (pos: Coord) => {
    if (!onlineRoom || !youAre) return;
    const k = keyOf(pos);

    if (onlineRoom.phase === 'PLAYING') {
      if (onlineRoom.activePlayer !== youAre || onlineMovePending) return;
      const required = onlineRoom.turnCount === 0 ? 1 : 2;
      const existingIdx = onlineStaged.findIndex((s) => keyOf(s.pos) === k);
      if (existingIdx !== -1) {
        setOnlineStaged((prev) => prev.filter((_, i) => i !== existingIdx));
        return;
      }
      if (onlineRoom.markers[k] || onlineStaged.length >= required) return;
      if (!onlineSelectedColor || onlineSelectedColor === 'X' || onlineSelectedColor === 'Y') return;
      if (onlineStaged.some((s) => s.markerId === onlineSelectedColor)) return;

      sound.place();
      triggerBurst(MARKERS[onlineSelectedColor].hex, 10);
      const nextStaged = [
        ...onlineStaged,
        { markerId: onlineSelectedColor as PlayerColorId, pos },
      ];
      setOnlineStaged(nextStaged);
      if (nextStaged.length < required) {
        setOnlineSelectedColor(pickNextAvailableColor(onlineRoom.markers, nextStaged));
      }
    } else if (onlineRoom.phase === 'PROOF') {
      if (onlineRoom.provingPlayer !== youAre) return;
      const singletons = getSingletons(onlineRoom.markers);
      if (singletons.length === 0 || onlineRoom.markers[k]) return;
      const targetColor =
        onlineSelectedColor &&
        onlineSelectedColor !== 'X' &&
        onlineSelectedColor !== 'Y' &&
        singletons.includes(onlineSelectedColor as PlayerColorId)
          ? (onlineSelectedColor as PlayerColorId)
          : singletons[0];
      mpClient.send({ type: 'room:proof_place', markerId: targetColor, pos });
    }
  };

  const handleOnlineRightClickCell = (pos: Coord) => {
    if (!onlineRoom || !youAre) return;
    const k = keyOf(pos);

    if (onlineRoom.phase === 'PLAYING') {
      if (onlineRoom.activePlayer !== youAre || onlineMovePending) return;
      const idx = onlineStaged.findIndex((s) => keyOf(s.pos) === k);
      if (idx !== -1) {
        sound.step();
        const removed = onlineStaged[idx];
        setOnlineStaged((prev) => prev.filter((_, i) => i !== idx));
        setOnlineSelectedColor(removed.markerId);
      }
      return;
    }

    if (onlineRoom.phase === 'PROOF') {
      if (onlineRoom.provingPlayer !== youAre) return;
      if (!onlineRoom.proofInitialMarkers[k] && onlineRoom.markers[k]) {
        sound.step();
        mpClient.send({ type: 'room:proof_remove', pos });
      }
    }
  };

  const handleCopyInviteLink = () => {
    if (!onlineRoom || typeof window === 'undefined') return;
    const url = `${window.location.origin}/?room=${onlineRoom.roomCode}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedInvite(true);
    pushCallout('已复制邀请链接', 'CYAN', onlineRoom.roomCode);
    window.setTimeout(() => setCopiedInvite(false), 2000);
  };

  // Sandbox handlers
  const switchSandboxBoard = (idx: number) => {
    const cloned = cloneBoard(BOARD_PRESETS[idx]);
    setSandboxBoardIdx(idx);
    setCustomRows(cloned.rows);
    setCustomCols(cloned.cols);
    setSandboxBoard(cloned);
    setSandboxMarkers(buildInitialMarkers(cloned));
    setSandboxPaths({});
    setSandboxAuxPaths({});
    setSandboxReport(null);
  };

  const applySandboxDimensions = (rowsInput: number, colsInput: number, clearAll = false) => {
    const rows = Math.max(4, Math.min(15, Math.floor(rowsInput || 8)));
    const cols = Math.max(4, Math.min(15, Math.floor(colsInput || 8)));
    const layout: BoardPreset['layout'] = Array.from({ length: rows }, (_, r) =>
      Array.from({ length: cols }, (_, c) => {
        if (clearAll) return 'EMPTY';
        const prev = sandboxBoard.layout[r]?.[c];
        return prev === 'WALL' ? 'WALL' : 'EMPTY';
      })
    );

    const nextMarkers: MarkerMap = {};
    if (!clearAll) {
      for (const [k, mId] of Object.entries(sandboxMarkers)) {
        const [rs, cs] = k.split(',').map(Number);
        if (rs >= 0 && rs < rows && cs >= 0 && cs < cols && layout[rs][cs] === 'EMPTY') {
          nextMarkers[k] = mId;
        }
      }
    }

    const customPreset: BoardPreset = {
      id: `custom-${rows}x${cols}`,
      roundNumber: 0,
      name: `自定义棋盘 (${rows}×${cols})`,
      subtitle: `${rows}×${cols} 自定义自由摆盘`,
      rows,
      cols,
      layout,
      initialMarkers: [],
      strategyNote: '可使用障碍墙笔刷自定义地形，随后运行精确求解验证。',
    };

    sound.place();
    setSandboxBoardIdx(-1);
    setCustomRows(rows);
    setCustomCols(cols);
    setSandboxBoard(customPreset);
    setSandboxMarkers(nextMarkers);
    setSandboxPaths({});
    setSandboxAuxPaths({});
    setSandboxReport(null);
  };

  const handleSandboxPlace = (pos: Coord) => {
    const k = keyOf(pos);
    if (sandboxTool === 'WALL') {
      if (sandboxMarkers[k]) return;
      const nextBoard = cloneBoard(sandboxBoard);
      const cur = nextBoard.layout[pos.r][pos.c];
      if (cur === 'VOID') return;
      nextBoard.layout[pos.r][pos.c] = cur === 'WALL' ? 'EMPTY' : 'WALL';
      sound.place();
      setSandboxBoard(nextBoard);
      setSandboxPaths({});
      setSandboxReport(null);
      return;
    }

    if (sandboxTool === 'ERASER') {
      if (sandboxMarkers[k]) {
        const next = { ...sandboxMarkers };
        delete next[k];
        sound.step();
        setSandboxMarkers(next);
        setSandboxPaths({});
        setSandboxReport(null);
      } else if (sandboxBoard.layout[pos.r][pos.c] === 'WALL') {
        const nextBoard = cloneBoard(sandboxBoard);
        nextBoard.layout[pos.r][pos.c] = 'EMPTY';
        sound.step();
        setSandboxBoard(nextBoard);
        setSandboxReport(null);
      }
      return;
    }

    const existing = sandboxMarkers[k];
    if (existing) {
      const next = { ...sandboxMarkers };
      delete next[k];
      sound.step();
      setSandboxMarkers(next);
      setSandboxPaths({});
      setSandboxReport(null);
      return;
    }

    const countOfColor = Object.values(sandboxMarkers).filter((v) => v === sandboxColor).length;
    if (countOfColor >= 2) return;
    sound.place();
    triggerBurst(MARKERS[sandboxColor].hex, 10);
    const next = { ...sandboxMarkers, [k]: sandboxColor };
    setSandboxMarkers(next);
    setSandboxReport(null);
    if (countOfColor + 1 >= 2) {
      const allIds: MarkerId[] = ['X', 'Y', ...PLAYER_COLORS];
      const nextAvail = allIds.find(
        (c) => c !== sandboxColor && Object.values(next).filter((v) => v === c).length < 2
      );
      if (nextAvail) setSandboxColor(nextAvail);
    }
  };

  const handleSandboxRightClick = (pos: Coord) => {
    const k = keyOf(pos);
    if (sandboxMarkers[k]) {
      const removed = sandboxMarkers[k];
      const next = { ...sandboxMarkers };
      delete next[k];
      sound.step();
      setSandboxMarkers(next);
      setSandboxPaths((prev) => {
        const np = { ...prev };
        delete np[removed];
        return np;
      });
      setSandboxReport(null);
      return;
    }
    if (sandboxBoard.layout[pos.r][pos.c] === 'WALL') {
      const nextBoard = cloneBoard(sandboxBoard);
      nextBoard.layout[pos.r][pos.c] = 'EMPTY';
      sound.step();
      setSandboxBoard(nextBoard);
      setSandboxReport(null);
    }
  };

  const handleRunSandboxSolver = () => {
    const report = analyzeAndSolve(sandboxBoard, sandboxMarkers, 420);
    setSandboxReport(report);
    if (report.status === 'SOLVABLE' && report.paths) {
      const nextMarkers = { ...sandboxMarkers };
      if (report.singletonCompletions) {
        for (const sc of report.singletonCompletions) {
          nextMarkers[keyOf(sc.pos)] = sc.markerId;
        }
      }
      setSandboxMarkers(nextMarkers);
      setSandboxPaths(report.paths);
      sound.pairLinked();
      triggerShake('LIGHT');
      triggerBurst('#10B981', 22);
      pushCallout('全局可解 ✓', 'EMERALD', '已绘制方案');
    } else if (report.status === 'IMPOSSIBLE') {
      sound.challenge();
      triggerShake('HEAVY');
      setChallengeFlashTrigger((n) => n + 1);
      pushCallout('确定无解！', 'CRIMSON');
    }
  };

  const singletonsOnBoard = getSingletons(markers);
  const isHumanTurnPlaying =
    phase === 'PLAYING' && !(opponentType === 'AI' && activePlayer === 'P2');
  const isHumanProving =
    phase === 'PROOF' && !(opponentType === 'AI' && provingPlayer === 'P2');

  const boardInteractiveMode: 'PLACE' | 'DRAW_PATH' | 'DRAW_AUX' | 'READONLY' =
    phase === 'PLAYING'
      ? !isHumanTurnPlaying
        ? 'READONLY'
        : playAuxMode
          ? 'DRAW_AUX'
          : 'PLACE'
      : phase === 'PROOF'
        ? !isHumanProving
          ? 'READONLY'
          : singletonsOnBoard.length > 0
            ? 'PLACE'
            : 'DRAW_PATH'
        : 'READONLY';

  return (
    <div className="min-h-screen text-slate-100 flex flex-col relative">
      {/* Balatro Swirling Vortex Shader & CRT Scanlines */}
      <BalatroAmbientLayer enabled={fxEnabled} intense={view === 'MENU'} />
      <BalatroFXOverlay
        enabled={fxEnabled}
        callouts={callouts}
        burstTrigger={burstTrigger}
        challengeFlashTrigger={challengeFlashTrigger}
      />

      {/* Top Navigation Bar — Strict 3-Zone Contract */}
      <header className="sticky top-0 z-40 bg-[#0B121D]/90 backdrop-blur border-b-2 border-[#2B384E]">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setView('MENU')}
            className="text-base sm:text-lg font-pixel font-bold tracking-wider text-white whitespace-nowrap shrink-0 hover:text-amber-400 transition-colors cursor-pointer"
          >
            COLOR LINK
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-semibold">
            <button
              type="button"
              onClick={() => setView('MENU')}
              className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                view === 'MENU' ? 'text-amber-400' : 'text-slate-400 hover:text-white'
              }`}
            >
              主菜单
            </button>
            <button
              type="button"
              onClick={() => setView('MATCH')}
              className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                view === 'MATCH' ? 'text-amber-400' : 'text-slate-400 hover:text-white'
              }`}
            >
              竞技对局
            </button>
            <button
              type="button"
              onClick={() => setView('ONLINE')}
              className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                view === 'ONLINE' ? 'text-amber-400' : 'text-slate-400 hover:text-white'
              }`}
            >
              联机对战
            </button>
            <button
              type="button"
              onClick={() => setView('SANDBOX')}
              className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                view === 'SANDBOX' ? 'text-amber-400' : 'text-slate-400 hover:text-white'
              }`}
            >
              自由摆盘
            </button>
            <button
              type="button"
              onClick={() => setView('GALLERY')}
              className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                view === 'GALLERY' ? 'text-amber-400' : 'text-slate-400 hover:text-white'
              }`}
            >
              棋盘库
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setShowNewMatchModal(true)}
              className="balatro-btn px-4 py-2 rounded-lg bg-[#FE5F55] hover:bg-[#ff736a] border-2 border-[#ff9a93] border-b-[#991b1b] text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
            >
              新对局
            </button>
          </div>
        </div>

        {/* Mobile Nav */}
        <div className="md:hidden flex items-center justify-around border-t border-slate-800/70 px-2 py-2 text-xs font-medium">
          {(
            [
              ['MENU', '菜单'],
              ['MATCH', '竞技'],
              ['ONLINE', '联机'],
              ['SANDBOX', '摆盘'],
              ['GALLERY', '棋盘'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setView(id)}
              className={`px-2 py-1 rounded whitespace-nowrap ${
                view === id ? 'text-amber-400 font-semibold' : 'text-slate-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      {/* Main Views */}
      <main className="flex-1 relative z-10">
        {view === 'MENU' && (
          <TitleMenuView
            fxEnabled={fxEnabled}
            onToggleFX={() => setFxEnabled((v) => !v)}
            onStartAI={(scenario) => startNewMatch('AI', scenario)}
            onStartLocal2P={() => startNewMatch('LOCAL', 'FRESH')}
            onOpenOnline={() => setView('ONLINE')}
            onOpenSandbox={() => setView('SANDBOX')}
            onOpenGallery={() => setView('GALLERY')}
            onOpenRules={() => setView('RULES')}
          />
        )}

        {view === 'GALLERY' && (
          <BoardGalleryView
            onPlayBoardInMatch={(idx) => {
              setView('MATCH');
              startRoundAt(idx, true);
            }}
            onOpenSandbox={(idx) => {
              switchSandboxBoard(idx);
              setView('SANDBOX');
            }}
          />
        )}

        {view === 'RULES' && <RulesView onStartMatch={() => setView('MATCH')} />}

        {/* ONLINE MULTIPLAYER VIEW */}
        {view === 'ONLINE' && !onlineRoom && (
          <OnlineLobbyView
            connected={wsConnected}
            playerName={playerName}
            onChangeName={(name) => {
              setPlayerName(name);
              savePlayerName(name);
            }}
            publicRooms={publicRooms}
            initialJoinCode={inviteJoinCode}
            errorMsg={onlineError}
            onCreateRoom={(opts) => {
              setOnlineError(null);
              mpClient.send({
                type: 'lobby:create',
                playerToken: getOrCreatePlayerToken(),
                playerName: playerName.trim() || '房主',
                isPublic: opts.isPublic,
                scenario: opts.scenario,
                timerEnabled: opts.timerEnabled,
              });
            }}
            onJoinRoom={(code) => {
              setOnlineError(null);
              mpClient.send({
                type: 'lobby:join',
                roomCode: code,
                playerToken: getOrCreatePlayerToken(),
                playerName: playerName.trim() || '挑战者',
              });
            }}
            onRefreshLobby={() => mpClient.send({ type: 'lobby:subscribe' })}
          />
        )}

        {view === 'ONLINE' && onlineRoom && onlineRoom.phase === 'WAITING' && (
          <div className="max-w-lg mx-auto px-4 py-14">
            <motion.div
              initial={{ scale: 0.92, y: 16, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 420, damping: 24 }}
              className="p-6 rounded-2xl balatro-panel space-y-6 text-center"
            >
              <div className="space-y-1.5">
                <div className="text-xs font-pixel text-[#FFAA00]">
                  {onlineRoom.isPublic ? 'PUBLIC LOBBY' : 'PRIVATE ROOM'} · WAITING
                </div>
                <div className="text-4xl font-pixel font-bold tracking-[0.2em] text-white pt-2">
                  {onlineRoom.roomCode}
                </div>
              </div>

              <div className="p-4 rounded-xl balatro-subpanel text-xs text-slate-300 space-y-2">
                <div>房主：{onlineRoom.players.P1?.name ?? '你'}</div>
                <div>将 6 位房间号发给好友，或点击下方一键复制直连邀请链接。</div>
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleCopyInviteLink}
                  className="balatro-btn flex-1 py-2.5 px-4 rounded-xl bg-[#FFAA00] hover:bg-[#ffb92e] border-2 border-[#ffd479] border-b-[#92400e] text-slate-950 font-bold text-sm cursor-pointer"
                >
                  {copiedInvite ? '已复制链接 ✓' : '复制邀请链接'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    saveActiveRoom(null);
                    mpClient.send({ type: 'room:leave' });
                    setOnlineRoom(null);
                    setYouAre(null);
                    setOnlineStaged([]);
                    setOnlineMovePending(false);
                  }}
                  className="balatro-btn px-4 py-2.5 rounded-xl bg-[#1A2538] hover:bg-[#24324A] border-2 border-[#3C4D69] border-b-[#0B121D] text-slate-200 text-sm font-bold cursor-pointer"
                >
                  取消房间
                </button>
              </div>
            </motion.div>
          </div>
        )}

        {view === 'ONLINE' && onlineRoom && onlineRoom.phase !== 'WAITING' && (() => {
          const op1Name = onlineRoom.players.P1?.name ?? '玩家 1';
          const op2Name = onlineRoom.players.P2?.name ?? '玩家 2';
          const op1Conn = onlineRoom.players.P1?.connected ?? false;
          const op2Conn = onlineRoom.players.P2?.connected ?? false;
          const isMyTurnPlaying =
            onlineRoom.phase === 'PLAYING' && onlineRoom.activePlayer === youAre;
          const isMyProving =
            onlineRoom.phase === 'PROOF' && onlineRoom.provingPlayer === youAre;
          const onlineSingletons = getSingletons(onlineRoom.markers);
          const onlineReq = onlineRoom.turnCount === 0 ? 1 : 2;
          const onlineBoardMode: 'PLACE' | 'DRAW_PATH' | 'DRAW_AUX' | 'READONLY' =
            onlineRoom.phase === 'PLAYING'
              ? onlineAuxMode
                ? 'DRAW_AUX'
                : isMyTurnPlaying
                  ? 'PLACE'
                  : 'READONLY'
              : onlineRoom.phase === 'PROOF'
                ? !isMyProving
                  ? 'READONLY'
                  : onlineSingletons.length > 0
                    ? 'PLACE'
                    : 'DRAW_PATH'
                : 'READONLY';

          return (
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 space-y-5">
              {/* Online Top Arena Strip */}
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-4 rounded-xl balatro-panel">
                <div className="flex flex-wrap items-center gap-6">
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <div className="text-xs text-slate-400">
                        {youAre === 'P1' ? '（你）' : ''}
                        {op1Name}
                        {!op1Conn && ' · 离线重连中'}
                      </div>
                      <div className="text-2xl font-display font-bold font-mono-tabular text-white">
                        {onlineRoom.scores.P1}
                      </div>
                    </div>
                    <div className="flex flex-col items-center px-3 border-x border-slate-700/80">
                      <span className="text-[11px] text-slate-400 font-mono-tabular">
                        房间 {onlineRoom.roomCode} · 第 {onlineRoom.board.roundNumber}/5 局
                      </span>
                      <span className="text-xs font-semibold text-amber-400 mt-0.5">
                        {onlineRoom.board.rows}×{onlineRoom.board.cols}
                      </span>
                    </div>
                    <div>
                      <div className="text-xs text-slate-400">
                        {op2Name}
                        {youAre === 'P2' ? '（你）' : ''}
                        {!op2Conn && ' · 离线重连中'}
                      </div>
                      <div className="text-2xl font-display font-bold font-mono-tabular text-white">
                        {onlineRoom.scores.P2}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setFxEnabled((v) => !v)}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                      fxEnabled
                        ? 'bg-[#152238] border-amber-500/50 text-amber-200'
                        : 'bg-[#09111E] border-slate-800 text-slate-400'
                    }`}
                  >
                    {fxEnabled ? '氛围特效：开' : '氛围特效：关'}
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyInviteLink}
                    className="px-3 py-1.5 rounded-lg bg-[#152238] border border-slate-700 hover:border-slate-500 text-xs text-slate-200 whitespace-nowrap"
                  >
                    {copiedInvite ? '已复制 ✓' : '复制房号链接'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      saveActiveRoom(null);
                      mpClient.send({ type: 'room:leave' });
                      setOnlineRoom(null);
                      setYouAre(null);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-rose-950/50 border border-rose-800/60 hover:bg-rose-900/60 text-xs text-rose-200 whitespace-nowrap"
                  >
                    退出房间
                  </button>

                  <div
                    className={`px-4 py-1.5 rounded-lg border font-mono-tabular text-base font-bold ${
                      onlineRoom.phase === 'PROOF'
                        ? 'bg-rose-950/50 border-rose-500/60 text-rose-300'
                        : onlineRoom.remainingSeconds <= 30 && onlineRoom.timerEnabled
                          ? 'bg-amber-950/50 border-amber-500/60 text-amber-300'
                          : 'bg-[#09111E] border-slate-700 text-white'
                    }`}
                  >
                    {!onlineRoom.timerEnabled
                      ? '无限时'
                      : onlineRoom.phase === 'PROOF'
                        ? `证明 ${formatClock(onlineRoom.remainingSeconds)}`
                        : formatClock(onlineRoom.remainingSeconds)}
                  </div>
                </div>
              </div>

              {onlineError && (
                <div className="p-3 rounded-lg bg-rose-950/60 border border-rose-700/70 text-xs text-rose-200">
                  {onlineError}
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Online Board */}
                <div className="lg:col-span-7 flex flex-col items-center space-y-2.5">
                  <div className="w-full max-w-[500px] flex items-center justify-between text-xs text-slate-300 px-1">
                    <span className="font-medium text-amber-300">{onlineRoom.board.name}</span>
                    <span>
                      {onlineRoom.phase === 'PROOF'
                        ? '证明阶段路径实时同步 · 个人辅助线仅本地可见'
                        : '个人辅助线完全私密（对手不可见）'}
                    </span>
                  </div>

                  <GameBoard
                    board={onlineRoom.board}
                    markers={onlineRoom.markers}
                    stagedPlacements={onlineStaged}
                    paths={
                      onlineRoom.phase === 'PROOF' ||
                      onlineRoom.phase === 'ROUND_OVER' ||
                      onlineRoom.phase === 'MATCH_OVER'
                        ? onlineRoom.proofPaths
                        : {}
                    }
                    auxPaths={onlineRoom.phase === 'PLAYING' ? onlineAuxPaths : {}}
                    interactiveMode={onlineBoardMode}
                    activeDrawColor={
                      onlineRoom.phase === 'PLAYING' && onlineAuxMode
                        ? onlineActiveAuxColor
                        : onlineDrawColor
                    }
                    onSelectDrawColor={(id) => {
                      if (onlineRoom.phase === 'PLAYING') setOnlineActiveAuxColor(id);
                      else setOnlineDrawColor(id);
                    }}
                    onCellClickPlace={handleOnlineCellClickPlace}
                    onRightClickCell={handleOnlineRightClickCell}
                    onUpdatePath={(id, path) => {
                      if (!isMyProving) return;
                      mpClient.send({ type: 'room:proof_path', markerId: id, path });
                    }}
                    onUpdateAuxPath={(id, path) =>
                      setOnlineAuxPaths((prev) => ({ ...prev, [id]: path }))
                    }
                    highlightLastMoves={onlineRoom.lastMovedCoords}
                    removableKeys={onlineRemovableKeys}
                    fxEnabled={fxEnabled}
                    shakeEvent={shakeEvent}
                  />
                </div>

                {/* Online Right Controls */}
                <div className="lg:col-span-5 space-y-4">
                  <div className="p-4 rounded-xl balatro-panel space-y-2">
                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span>
                        {onlineRoom.phase === 'PROOF'
                          ? `证明阶段 · ${onlineRoom.provingPlayer === youAre ? '由你证明' : '对方证明中'}`
                          : `第 ${onlineRoom.turnCount + 1} 手 · ${isMyTurnPlaying ? '你的回合' : '等待对手落子'}`}
                      </span>
                      <span className={wsConnected ? 'text-emerald-400' : 'text-amber-400'}>
                        {wsConnected ? '实时同步中' : '重连中...'}
                      </span>
                    </div>
                    <p className="text-sm text-slate-100 leading-relaxed font-medium">
                      {onlineRoom.banner}
                    </p>
                    {showMathHelper && onlineStats && (
                      <div className="pt-2 border-t border-slate-800/80 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono-tabular text-slate-400">
                        <span>剩余空格：{onlineStats.emptyCount}</span>
                        <span>已成对：{onlineStats.totalPairs}</span>
                        <span>落单：{onlineStats.placedSingletons}</span>
                        <span
                          className={
                            onlineStats.minEmptyNeeded > onlineStats.emptyCount
                              ? 'text-rose-400 font-semibold'
                              : 'text-slate-300'
                          }
                        >
                          理论最低需格：{onlineStats.minEmptyNeeded}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="p-5 rounded-xl balatro-panel space-y-4">
                    {onlineRoom.phase === 'PLAYING' && (
                      <>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setOnlineAuxMode(false)}
                              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                                !onlineAuxMode
                                  ? 'bg-amber-500 text-slate-950 font-semibold'
                                  : 'bg-[#152238] border border-slate-700 text-slate-300 hover:text-white'
                              }`}
                            >
                              落子 ({onlineStaged.length}/{onlineReq})
                            </button>
                            <button
                              type="button"
                              onClick={() => setOnlineAuxMode(true)}
                              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                                onlineAuxMode
                                  ? 'bg-sky-500 text-slate-950 font-semibold'
                                  : 'bg-[#152238] border border-slate-700 text-slate-300 hover:text-white'
                              }`}
                            >
                              画私密辅助线
                            </button>
                            {Object.values(onlineAuxPaths).some((p) => p && p.length > 0) && (
                              <button
                                type="button"
                                onClick={() => setOnlineAuxPaths({})}
                                className="px-2.5 py-1.5 rounded-lg bg-[#152238] border border-slate-700 hover:border-slate-500 text-slate-300 text-xs whitespace-nowrap"
                              >
                                清辅助线
                              </button>
                            )}
                          </div>
                          <span className="text-[11px] text-slate-400">
                            {onlineAuxMode ? '仅自己可见' : '左键落子 · 右键取消'}
                          </span>
                        </div>

                        <MarkerTray
                          mode={onlineAuxMode ? 'SANDBOX_PLACE' : 'PLACE'}
                          markers={onlineRoom.markers}
                          stagedPlacements={onlineStaged}
                          selectedColor={onlineAuxMode ? onlineActiveAuxColor : onlineSelectedColor}
                          onSelectColor={(c) => {
                            if (onlineAuxMode) setOnlineActiveAuxColor(c);
                            else setOnlineSelectedColor(c);
                          }}
                          isAuxDrawing={onlineAuxMode}
                          fxEnabled={fxEnabled}
                        />

                        <div className="pt-3 border-t border-slate-800/80 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <button
                              type="button"
                              disabled={
                                onlineStaged.length === 0 || !isMyTurnPlaying || onlineMovePending
                              }
                              onClick={() => setOnlineStaged([])}
                              className="px-3 py-2 rounded-lg bg-[#152238] hover:bg-[#1E304F] disabled:opacity-40 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap"
                            >
                              撤销选点
                            </button>
                            <button
                              type="button"
                              disabled={
                                onlineStaged.length !== onlineReq ||
                                !isMyTurnPlaying ||
                                onlineMovePending
                              }
                              onClick={() => {
                                setOnlineMovePending(true);
                                setOnlineAuxMode(false);
                                mpClient.send({ type: 'room:place', placements: onlineStaged });
                              }}
                              className="flex-1 py-2.5 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
                            >
                              {onlineMovePending
                                ? '落子同步中...'
                                : isMyTurnPlaying
                                  ? `确认落子 (${onlineStaged.length}/${onlineReq})`
                                  : '等待对手行动'}
                            </button>
                          </div>

                          {onlineRoom.turnCount > 0 && isMyTurnPlaying && !onlineMovePending && (
                            <button
                              type="button"
                              onClick={() => mpClient.send({ type: 'room:challenge' })}
                              className="w-full py-2.5 px-4 rounded-lg bg-rose-950/60 hover:bg-rose-900/70 border border-rose-700/60 text-rose-200 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
                            >
                              质疑对手无解：宣布“不可能”
                            </button>
                          )}
                        </div>
                      </>
                    )}

                    {onlineRoom.phase === 'PROOF' && onlineProofCheck && (
                      <>
                        <div className="flex items-center justify-between">
                          <h2 className="text-sm font-display font-semibold text-white">
                            {isMyProving ? '现场证明面板（全部须 ≥ 6 格）' : '正在实时观战对方证明...'}
                          </h2>
                          <span className="text-xs font-mono-tabular text-slate-400">
                            {onlineProofCheck.validations.filter((v) => v.valid).length}/
                            {onlineProofCheck.validations.length} 对完成
                          </span>
                        </div>

                        <MarkerTray
                          mode="PROOF"
                          markers={onlineRoom.markers}
                          stagedPlacements={[]}
                          selectedColor={onlineSelectedColor}
                          onSelectColor={setOnlineSelectedColor}
                          validations={onlineProofCheck.validations}
                          activeDrawColor={onlineDrawColor}
                          onSelectDrawColor={setOnlineDrawColor}
                          onClearPath={(id) => {
                            if (!isMyProving) return;
                            mpClient.send({ type: 'room:proof_path', markerId: id, path: [] });
                          }}
                          fxEnabled={fxEnabled}
                        />

                        {isMyProving && (
                          <div className="pt-3 border-t border-slate-800/80 flex flex-wrap items-center gap-2">
                            {onlineRoom.proofHadSingletons && (
                              <button
                                type="button"
                                onClick={() =>
                                  mpClient.send({ type: 'room:proof_reset_singletons' })
                                }
                                className="px-3 py-2 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/50 text-xs font-semibold text-amber-200 transition-colors whitespace-nowrap"
                              >
                                重新摆子
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => mpClient.send({ type: 'room:proof_clear_all' })}
                              className="px-3 py-2 rounded-lg bg-[#152238] hover:bg-[#1E304F] text-xs font-medium text-slate-200 transition-colors whitespace-nowrap"
                            >
                              重置连线
                            </button>
                            <button
                              type="button"
                              onClick={() => mpClient.send({ type: 'room:proof_concede' })}
                              className="px-3 py-2 rounded-lg bg-rose-950/60 hover:bg-rose-900/70 border border-rose-800/60 text-xs font-medium text-rose-200 transition-colors whitespace-nowrap"
                            >
                              放弃证明
                            </button>
                            <button
                              type="button"
                              disabled={!onlineProofCheck.allValid}
                              onClick={() => mpClient.send({ type: 'room:proof_submit' })}
                              className="flex-1 py-2.5 px-4 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
                            >
                              提交完整证明
                            </button>
                          </div>
                        )}
                      </>
                    )}

                    {(onlineRoom.phase === 'ROUND_OVER' || onlineRoom.phase === 'MATCH_OVER') &&
                      onlineRoom.roundResult && (
                        <div className="space-y-4">
                          <div className="p-4 rounded-lg bg-[#09111E] border border-slate-700/80 space-y-2">
                            <div className="text-xs font-mono-tabular text-amber-400">
                              {onlineRoom.phase === 'MATCH_OVER'
                                ? '五局三胜决战终局'
                                : `第 ${onlineRoom.roundResult.roundNumber} 局结束`}
                            </div>
                            <h3 className="text-lg font-display font-bold text-white">
                              {onlineRoom.roundResult.winner === 'P1' ? op1Name : op2Name}{' '}
                              赢得本局（+1 分）
                            </h3>
                            <p className="text-xs text-slate-300 leading-relaxed">
                              {onlineRoom.roundResult.reason}
                            </p>
                          </div>

                          {onlineRoom.phase === 'MATCH_OVER' ? (
                            <div className="space-y-3">
                              <div className="p-4 rounded-lg bg-amber-500/15 border border-amber-500/40 text-center">
                                <div className="text-xs text-amber-300">最终总冠军</div>
                                <div className="mt-1 text-2xl font-display font-bold text-white">
                                  {onlineRoom.scores.P1 >= 3 ? op1Name : op2Name}（
                                  {onlineRoom.scores.P1} : {onlineRoom.scores.P2}）
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => mpClient.send({ type: 'room:rematch' })}
                                className="w-full py-2.5 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm transition-colors"
                              >
                                再战一轮五局三胜
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => mpClient.send({ type: 'room:next_round' })}
                              className="w-full py-2.5 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm transition-colors"
                            >
                              揭晓第 {onlineRoom.roundIndex + 2} 局棋盘
                            </button>
                          )}
                        </div>
                      )}
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

        {/* SANDBOX VIEW */}
        {view === 'SANDBOX' && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 flex flex-col items-center space-y-3">
              <div className="w-full max-w-[560px] flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm font-display font-semibold text-amber-300">
                  {sandboxBoard.name}
                </div>
                <div className="text-xs font-mono-tabular text-slate-300">
                  {sandboxBoard.rows}×{sandboxBoard.cols} · 可走 {sandboxStats.playable} 格 · 筹码{' '}
                  {sandboxStats.totalMarkers} 枚 ({sandboxStats.singletons} 落单)
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-1 p-1 bg-[#0E182B] rounded-lg border border-slate-700/70">
                {BOARD_PRESETS.map((b, idx) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => switchSandboxBoard(idx)}
                    className={`px-3 py-1 text-xs font-mono-tabular rounded-md transition-colors whitespace-nowrap ${
                      sandboxBoardIdx === idx
                        ? 'bg-amber-500 text-slate-950 font-semibold'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    第 {b.roundNumber} 局
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => applySandboxDimensions(customRows, customCols, false)}
                  className={`px-3 py-1 text-xs font-mono-tabular rounded-md transition-colors whitespace-nowrap ${
                    sandboxBoardIdx === -1
                      ? 'bg-sky-500 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  自定义 ({customRows}×{customCols})
                </button>
              </div>

              {/* Custom Dimensions Bar (up to 15x15) */}
              <div className="w-full max-w-[560px] p-2.5 rounded-xl balatro-subpanel flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-pixel text-[11px] text-[#FFAA00]">自定义尺寸 (4–15)</span>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="flex items-center gap-1 text-slate-300">
                    <span>行</span>
                    <input
                      type="number"
                      min={4}
                      max={15}
                      value={customRows}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setCustomRows(Number.isNaN(v) ? 4 : Math.max(4, Math.min(15, v)));
                      }}
                      className="w-12 px-1.5 py-1 rounded bg-[#09111E] border border-slate-700 text-center font-mono-tabular text-white"
                    />
                  </label>
                  <span className="text-slate-500">×</span>
                  <label className="flex items-center gap-1 text-slate-300">
                    <span>列</span>
                    <input
                      type="number"
                      min={4}
                      max={15}
                      value={customCols}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setCustomCols(Number.isNaN(v) ? 4 : Math.max(4, Math.min(15, v)));
                      }}
                      className="w-12 px-1.5 py-1 rounded bg-[#09111E] border border-slate-700 text-center font-mono-tabular text-white"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => applySandboxDimensions(customRows, customCols, false)}
                    className="balatro-btn px-2.5 py-1 rounded-lg bg-[#009DFF] hover:bg-[#24adff] border border-[#7cd0ff] border-b-[#075985] text-slate-950 font-bold text-[11px] whitespace-nowrap cursor-pointer"
                  >
                    应用尺寸
                  </button>
                  <button
                    type="button"
                    onClick={() => applySandboxDimensions(customRows, customCols, true)}
                    className="balatro-btn px-2.5 py-1 rounded-lg bg-[#1A2538] hover:bg-[#24324A] border border-[#3C4D69] border-b-[#0B121D] text-slate-200 font-bold text-[11px] whitespace-nowrap cursor-pointer"
                  >
                    新建空盘
                  </button>
                </div>
              </div>

              <GameBoard
                board={sandboxBoard}
                markers={sandboxMarkers}
                paths={sandboxPaths}
                auxPaths={sandboxAuxPaths}
                interactiveMode={
                  sandboxTool === 'DRAW'
                    ? 'DRAW_PATH'
                    : sandboxTool === 'AUX'
                      ? 'DRAW_AUX'
                      : 'PLACE'
                }
                activeDrawColor={sandboxTool === 'AUX' ? sandboxColor : sandboxDrawColor}
                onSelectDrawColor={(id) => {
                  setSandboxDrawColor(id);
                  setSandboxColor(id);
                }}
                onCellClickPlace={handleSandboxPlace}
                onRightClickCell={handleSandboxRightClick}
                onUpdatePath={(id, path) =>
                  setSandboxPaths((prev) => ({ ...prev, [id]: path }))
                }
                onUpdateAuxPath={(id, path) =>
                  setSandboxAuxPaths((prev) => ({ ...prev, [id]: path }))
                }
                fxEnabled={fxEnabled}
                shakeEvent={shakeEvent}
              />
            </div>

            <div className="lg:col-span-5 space-y-4">
              <div className="p-5 rounded-xl balatro-panel space-y-4">
                <div className="text-xs text-slate-300">
                  手牌笔刷（左键放子 · 右键擦除 · Shift+拖拽随时画辅助线）
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSandboxTool('PLACE')}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                      sandboxTool === 'PLACE'
                        ? 'bg-amber-500 border-amber-400 text-slate-950 font-semibold'
                        : 'bg-[#152238] border-slate-700 text-slate-200 hover:border-slate-500'
                    }`}
                  >
                    摆子模式
                  </button>
                  <button
                    type="button"
                    onClick={() => setSandboxTool('AUX')}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                      sandboxTool === 'AUX'
                        ? 'bg-sky-500 border-sky-400 text-slate-950 font-semibold'
                        : 'bg-[#152238] border-slate-700 text-slate-200 hover:border-slate-500'
                    }`}
                  >
                    画辅助线
                  </button>
                  <button
                    type="button"
                    onClick={() => setSandboxAuxPaths({})}
                    className="px-3 py-1.5 rounded-lg bg-[#152238] border border-slate-700 hover:border-slate-500 text-slate-200 text-xs font-medium whitespace-nowrap"
                  >
                    清辅助线
                  </button>
                  <button
                    type="button"
                    onClick={() => setSandboxTool('WALL')}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                      sandboxTool === 'WALL'
                        ? 'bg-slate-200 border-white text-slate-950 font-semibold'
                        : 'bg-[#152238] border-slate-700 text-slate-200 hover:border-slate-500'
                    }`}
                  >
                    障碍墙
                  </button>
                  <button
                    type="button"
                    onClick={() => setSandboxTool('ERASER')}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                      sandboxTool === 'ERASER'
                        ? 'bg-rose-500 border-rose-400 text-white font-semibold'
                        : 'bg-[#152238] border-slate-700 text-slate-200 hover:border-slate-500'
                    }`}
                  >
                    橡皮擦
                  </button>
                  <button
                    type="button"
                    onClick={() => setSandboxTool('DRAW')}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                      sandboxTool === 'DRAW'
                        ? 'bg-emerald-500 border-emerald-400 text-slate-950 font-semibold'
                        : 'bg-[#152238] border-slate-700 text-slate-200 hover:border-slate-500'
                    }`}
                  >
                    正式连线
                  </button>
                </div>

                {sandboxTool === 'DRAW' ? (
                  <MarkerTray
                    mode="PROOF"
                    markers={sandboxMarkers}
                    stagedPlacements={[]}
                    selectedColor={sandboxColor}
                    onSelectColor={setSandboxColor}
                    validations={sandboxCheck.validations}
                    activeDrawColor={sandboxDrawColor}
                    onSelectDrawColor={setSandboxDrawColor}
                    onClearPath={(id) =>
                      setSandboxPaths((prev) => ({ ...prev, [id]: [] }))
                    }
                    fxEnabled={fxEnabled}
                  />
                ) : (
                  <MarkerTray
                    mode="SANDBOX_PLACE"
                    markers={sandboxMarkers}
                    stagedPlacements={[]}
                    selectedColor={sandboxColor}
                    onSelectColor={setSandboxColor}
                    isAuxDrawing={sandboxTool === 'AUX'}
                    fxEnabled={fxEnabled}
                  />
                )}

                <div className="flex items-center gap-2 pt-2 border-t border-slate-800">
                  <button
                    type="button"
                    onClick={handleRunSandboxSolver}
                    className="flex-1 py-2.5 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap"
                  >
                    运行精确求解验证
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (sandboxBoardIdx === -1) {
                        applySandboxDimensions(customRows, customCols, true);
                      } else {
                        switchSandboxBoard(sandboxBoardIdx);
                      }
                    }}
                    className="py-2.5 px-4 rounded-lg bg-[#152238] hover:bg-[#1E304F] border border-slate-700 text-slate-200 text-xs font-medium transition-colors whitespace-nowrap"
                  >
                    重置棋盘
                  </button>
                </div>

                {sandboxReport && (
                  <div
                    className={`p-4 rounded-lg border text-xs space-y-1.5 ${
                      sandboxReport.status === 'SOLVABLE'
                        ? 'bg-emerald-950/30 border-emerald-700/50 text-emerald-200'
                        : sandboxReport.status === 'IMPOSSIBLE'
                          ? 'bg-rose-950/30 border-rose-700/50 text-rose-200'
                          : 'bg-amber-950/30 border-amber-700/50 text-amber-200'
                    }`}
                  >
                    <div className="font-semibold text-sm">
                      {sandboxReport.status === 'SOLVABLE'
                        ? '判定结果：存在合法全局解（已绘出示例路径）'
                        : sandboxReport.status === 'IMPOSSIBLE'
                          ? '判定结果：确定无解（不可能）'
                          : '判定结果：搜索超预算（未发现明显死锁）'}
                    </div>
                    <p className="opacity-90 leading-relaxed">{sandboxReport.reason}</p>
                    <div className="pt-1 font-mono-tabular text-[11px] opacity-80">
                      当前空格：{sandboxReport.emptyCount} 格 · 理论最低需求：
                      {sandboxReport.minRequiredEmpty} 格
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* LOCAL / AI MATCH VIEW */}
        {view === 'MATCH' && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-4 rounded-xl balatro-panel">
              <div className="flex flex-wrap items-center gap-6">
                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <div className="text-xs text-slate-400">
                      {activePlayer === 'P1' && phase === 'PLAYING' ? '行动中 · ' : ''}
                      {p1Name}
                    </div>
                    <div className="text-2xl font-display font-bold font-mono-tabular text-white">
                      {scores.P1}
                    </div>
                  </div>
                  <div className="flex flex-col items-center px-3 border-x border-slate-700/80">
                    <span className="text-[11px] text-slate-400 font-mono-tabular">
                      第 {currentBoard.roundNumber}/5 局 · 五局三胜
                    </span>
                    <span className="text-xs font-semibold text-amber-400 mt-0.5">
                      {currentBoard.rows}×{currentBoard.cols}
                    </span>
                  </div>
                  <div>
                    <div className="text-xs text-slate-400">
                      {p2Name}
                      {activePlayer === 'P2' && phase === 'PLAYING' ? ' · 行动中' : ''}
                    </div>
                    <div className="text-2xl font-display font-bold font-mono-tabular text-white">
                      {scores.P2}
                    </div>
                  </div>
                </div>

                <div className="hidden sm:flex items-center gap-1.5 text-xs font-mono-tabular text-slate-400">
                  {BOARD_PRESETS.map((b, i) => {
                    const past = roundHistory.find((h) => h.roundNumber === b.roundNumber);
                    const isCurrent = i === roundIndex;
                    return (
                      <span
                        key={b.id}
                        className={`px-2 py-1 rounded border ${
                          isCurrent
                            ? 'bg-amber-500/15 border-amber-400/70 text-amber-300 font-semibold'
                            : past
                              ? 'bg-[#152238] border-slate-700 text-slate-200'
                              : 'bg-[#09111E] border-slate-800 text-slate-500'
                        }`}
                      >
                        R{b.roundNumber}
                        {past ? (past.winner === 'P1' ? `·${p1Name[0]}` : `·${p2Name[0]}`) : ''}
                      </span>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setFxEnabled((v) => !v)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                    fxEnabled
                      ? 'bg-[#152238] border-amber-500/50 text-amber-200'
                      : 'bg-[#09111E] border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {fxEnabled ? '氛围特效：开' : '氛围特效：关'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowMathHelper((v) => !v)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                    showMathHelper
                      ? 'bg-[#152238] border-slate-600 text-slate-200'
                      : 'bg-[#09111E] border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {showMathHelper ? '算术辅助：开' : '算术辅助：关'}
                </button>
                <button
                  type="button"
                  onClick={() => setTimerEnabled((v) => !v)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                    timerEnabled
                      ? 'bg-[#152238] border-slate-600 text-slate-200'
                      : 'bg-[#09111E] border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {timerEnabled ? '计时：开' : '计时：关'}
                </button>
                <button
                  type="button"
                  onClick={() => setMuted((m) => !m)}
                  className="px-3 py-1.5 rounded-lg bg-[#09111E] border border-slate-800 hover:border-slate-700 text-xs text-slate-300 whitespace-nowrap"
                >
                  {muted ? '音效：关' : '音效：开'}
                </button>

                <div
                  className={`px-4 py-1.5 rounded-lg border font-mono-tabular text-base font-bold ${
                    phase === 'PROOF'
                      ? 'bg-rose-950/50 border-rose-500/60 text-rose-300'
                      : turnTimer <= 30 && timerEnabled
                        ? 'bg-amber-950/50 border-amber-500/60 text-amber-300'
                        : 'bg-[#09111E] border-slate-700 text-white'
                  }`}
                >
                  {!timerEnabled
                    ? '无限时'
                    : phase === 'PROOF'
                      ? `证明 ${formatClock(proofTimer)}`
                      : formatClock(turnTimer)}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-7 flex flex-col items-center space-y-2.5">
                <div className="w-full max-w-[500px] flex items-center justify-between text-xs text-slate-300 px-1">
                  <span className="font-medium text-amber-300">{currentBoard.name}</span>
                  <span>
                    {phase === 'PROOF'
                      ? '左键落子/拖拽连线 · 右键取消补子或清线'
                      : turnCount === 0
                        ? '首手放 1 枚 · Shift+拖拽可画辅助线'
                        : '常规放 2 枚不同色 · Shift+拖拽画辅助线'}
                  </span>
                </div>

                <GameBoard
                  board={currentBoard}
                  markers={markers}
                  stagedPlacements={stagedPlacements}
                  paths={
                    phase === 'PROOF' || phase === 'ROUND_OVER' || phase === 'MATCH_OVER'
                      ? proofPaths
                      : {}
                  }
                  auxPaths={phase === 'PLAYING' ? auxPaths : {}}
                  interactiveMode={boardInteractiveMode}
                  activeDrawColor={
                    phase === 'PLAYING' && playAuxMode ? activeAuxColor : activeDrawColor
                  }
                  onSelectDrawColor={(id) => {
                    if (phase === 'PLAYING') setActiveAuxColor(id);
                    else setActiveDrawColor(id);
                  }}
                  onCellClickPlace={handleCellClickPlace}
                  onRightClickCell={handleMatchRightClickCell}
                  onUpdatePath={handleUpdateProofPath}
                  onUpdateAuxPath={(id, path) =>
                    setAuxPaths((prev) => ({ ...prev, [id]: path }))
                  }
                  highlightLastMoves={lastMovedCoords}
                  removableKeys={proofRemovableKeys}
                  fxEnabled={fxEnabled}
                  shakeEvent={shakeEvent}
                />
              </div>

              <div className="lg:col-span-5 space-y-4">
                <div className="p-4 rounded-xl balatro-panel space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>
                      {phase === 'PROOF'
                        ? `挑战证明阶段 · ${provingPlayer === 'P1' ? p1Name : p2Name} 证明中`
                        : `第 ${turnCount + 1} 手 · ${activePlayer === 'P1' ? p1Name : p2Name} 回合`}
                    </span>
                    {aiThinking && <span className="text-amber-400 font-medium">对手推演中...</span>}
                  </div>
                  <p className="text-sm text-slate-100 leading-relaxed font-medium">
                    {actionBanner}
                  </p>

                  {showMathHelper && (
                    <div className="pt-2 border-t border-slate-800/80 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono-tabular text-slate-400">
                      <span>剩余空格：{boardStats.emptyCount}</span>
                      <span>已成对：{boardStats.totalPairs}</span>
                      <span>落单：{boardStats.placedSingletons}</span>
                      <span
                        className={
                          boardStats.minEmptyNeeded > boardStats.emptyCount
                            ? 'text-rose-400 font-semibold'
                            : 'text-slate-300'
                        }
                      >
                        理论最低需格：{boardStats.minEmptyNeeded}
                      </span>
                    </div>
                  )}
                </div>

                <div className="p-5 rounded-xl balatro-panel space-y-4">
                  {phase === 'PLAYING' && (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPlayAuxMode(false)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                              !playAuxMode
                                ? 'bg-amber-500 text-slate-950 font-semibold'
                                : 'bg-[#152238] border border-slate-700 text-slate-300 hover:text-white'
                            }`}
                          >
                            落子 ({stagedPlacements.length}/{requiredPlacementsThisTurn})
                          </button>
                          <button
                            type="button"
                            onClick={() => setPlayAuxMode(true)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                              playAuxMode
                                ? 'bg-sky-500 text-slate-950 font-semibold'
                                : 'bg-[#152238] border border-slate-700 text-slate-300 hover:text-white'
                            }`}
                          >
                            画辅助线
                          </button>
                          {Object.values(auxPaths).some((p) => p && p.length > 0) && (
                            <button
                              type="button"
                              onClick={() => setAuxPaths({})}
                              className="px-2.5 py-1.5 rounded-lg bg-[#152238] border border-slate-700 hover:border-slate-500 text-slate-300 text-xs whitespace-nowrap"
                            >
                              清辅助线
                            </button>
                          )}
                        </div>
                        <span className="text-[11px] text-slate-400">
                          {playAuxMode ? '拖拽画草稿线（不消耗棋子）' : '左键落子 · 右键取消'}
                        </span>
                      </div>

                      <MarkerTray
                        mode={playAuxMode ? 'SANDBOX_PLACE' : 'PLACE'}
                        markers={markers}
                        stagedPlacements={stagedPlacements}
                        selectedColor={playAuxMode ? activeAuxColor : selectedColor}
                        onSelectColor={(c) => {
                          if (playAuxMode) setActiveAuxColor(c);
                          else setSelectedColor(c);
                        }}
                        isAuxDrawing={playAuxMode}
                        fxEnabled={fxEnabled}
                      />

                      <div className="pt-3 border-t border-slate-800/80 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <button
                            type="button"
                            disabled={stagedPlacements.length === 0 || !isHumanTurnPlaying}
                            onClick={() => setStagedPlacements([])}
                            className="px-3 py-2 rounded-lg bg-[#152238] hover:bg-[#1E304F] disabled:opacity-40 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap"
                          >
                            撤销选点
                          </button>

                          <button
                            type="button"
                            disabled={
                              stagedPlacements.length !== requiredPlacementsThisTurn ||
                              !isHumanTurnPlaying
                            }
                            onClick={handleConfirmTurn}
                            className="flex-1 py-2.5 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
                          >
                            确认落子 ({stagedPlacements.length}/{requiredPlacementsThisTurn})
                          </button>
                        </div>

                        {turnCount > 0 && isHumanTurnPlaying && (
                          <button
                            type="button"
                            onClick={handleDeclareImpossible}
                            className="w-full py-2.5 px-4 rounded-lg bg-rose-950/60 hover:bg-rose-900/70 border border-rose-700/60 text-rose-200 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
                          >
                            质疑对手无解：宣布“不可能”
                          </button>
                        )}
                      </div>
                    </>
                  )}

                  {phase === 'PROOF' && (
                    <>
                      <div className="flex items-center justify-between">
                        <h2 className="text-sm font-display font-semibold text-white">
                          现场证明面板（全部连线须 ≥ 6 格）
                        </h2>
                        <span className="text-xs font-mono-tabular text-slate-400">
                          {proofCheck.validations.filter((v) => v.valid).length}/
                          {proofCheck.validations.length} 对完成
                        </span>
                      </div>

                      <MarkerTray
                        mode="PROOF"
                        markers={markers}
                        stagedPlacements={[]}
                        selectedColor={selectedColor}
                        onSelectColor={setSelectedColor}
                        validations={proofCheck.validations}
                        activeDrawColor={activeDrawColor}
                        onSelectDrawColor={setActiveDrawColor}
                        onClearPath={(id) => handleUpdateProofPath(id, [])}
                        fxEnabled={fxEnabled}
                      />

                      {isHumanProving && (
                        <div className="pt-3 border-t border-slate-800/80 flex flex-wrap items-center gap-2">
                          {proofHadSingletons && (
                            <button
                              type="button"
                              onClick={handleResetProofSingletons}
                              className="px-3 py-2 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/50 text-xs font-semibold text-amber-200 transition-colors whitespace-nowrap"
                            >
                              重新摆子
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setProofPaths({})}
                            className="px-3 py-2 rounded-lg bg-[#152238] hover:bg-[#1E304F] text-xs font-medium text-slate-200 transition-colors whitespace-nowrap"
                          >
                            重置连线
                          </button>
                          <button
                            type="button"
                            onClick={handleConcedeProof}
                            className="px-3 py-2 rounded-lg bg-rose-950/60 hover:bg-rose-900/70 border border-rose-800/60 text-xs font-medium text-rose-200 transition-colors whitespace-nowrap"
                          >
                            放弃证明
                          </button>
                          <button
                            type="button"
                            disabled={!proofCheck.allValid}
                            onClick={handleSubmitProof}
                            className="flex-1 py-2.5 px-4 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
                          >
                            提交完整证明
                          </button>
                        </div>
                      )}
                    </>
                  )}

                  {(phase === 'ROUND_OVER' || phase === 'MATCH_OVER') && roundResult && (
                    <div className="space-y-4">
                      <div className="p-4 rounded-lg bg-[#09111E] border border-slate-700/80 space-y-2">
                        <div className="text-xs font-mono-tabular text-amber-400">
                          {phase === 'MATCH_OVER'
                            ? '五局三胜决战终局'
                            : `第 ${roundResult.roundNumber} 局结束`}
                        </div>
                        <h3 className="text-lg font-display font-bold text-white">
                          {roundResult.winner === 'P1' ? p1Name : p2Name} 赢得本局（+1 分）
                        </h3>
                        <p className="text-xs text-slate-300 leading-relaxed">
                          {roundResult.reason}
                        </p>
                      </div>

                      {phase === 'MATCH_OVER' ? (
                        <div className="space-y-3">
                          <div className="p-4 rounded-lg bg-amber-500/15 border border-amber-500/40 text-center">
                            <div className="text-xs text-amber-300">最终总冠军</div>
                            <div className="mt-1 text-2xl font-display font-bold text-white">
                              {scores.P1 >= 3 ? p1Name : p2Name}（{scores.P1} : {scores.P2}）
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setShowNewMatchModal(true)}
                            className="w-full py-2.5 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm transition-colors"
                          >
                            再开一轮新比赛
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            startRoundAt(Math.min(roundIndex + 1, BOARD_PRESETS.length - 1))
                          }
                          className="w-full py-2.5 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm transition-colors"
                        >
                          揭晓第 {roundIndex + 2} 局棋盘
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Local First-Player Modal */}
      {view === 'MATCH' && phase === 'ORDER_SELECT' && (
        <OrderSelectModal
          roundNumber={currentBoard.roundNumber}
          board={currentBoard}
          opponentType={opponentType}
          previousLoser={previousLoser}
          p1Name={p1Name}
          p2Name={p2Name}
          onConfirmFirstPlayer={handleConfirmFirstPlayer}
        />
      )}

      {/* Online First-Player Modal */}
      {view === 'ONLINE' && onlineRoom && onlineRoom.phase === 'ORDER_SELECT' && (
        <OrderSelectModal
          roundNumber={onlineRoom.board.roundNumber}
          board={onlineRoom.board}
          opponentType="LOCAL"
          previousLoser={onlineRoom.previousLoser}
          p1Name={onlineRoom.players.P1?.name ?? '房主'}
          p2Name={onlineRoom.players.P2?.name ?? '挑战者'}
          isOnline={true}
          youAre={youAre}
          serverCoinResult={onlineRoom.coinResult}
          onOnlineCoinFlip={() => mpClient.send({ type: 'room:coin_flip' })}
          onConfirmFirstPlayer={(first) =>
            mpClient.send({ type: 'room:select_order', firstPlayer: first })
          }
        />
      )}

      {/* New Match Modal — Balatro Style */}
      {showNewMatchModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <motion.div
            initial={{ scale: 0.9, y: 16, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 420, damping: 24 }}
            className="w-full max-w-md rounded-2xl balatro-panel p-6 space-y-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="text-xs font-pixel text-[#FFAA00]">NEW MATCH · BO5</div>
                <h2 className="text-xl font-display font-bold text-white tracking-wide">
                  开启新比赛（五局三胜）
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowNewMatchModal(false)}
                className="balatro-btn px-3 py-1 rounded-lg bg-[#1A2538] hover:bg-[#24324A] border-2 border-[#3C4D69] border-b-[#0B121D] text-xs font-bold text-slate-200 cursor-pointer"
              >
                关闭
              </button>
            </div>

            <div className="p-4 rounded-xl balatro-subpanel space-y-3">
              <div className="text-xs font-pixel text-slate-300">
                SOLO VS AI · 张东民 vs 玄京烈
              </div>
              <div className="grid grid-cols-1 gap-2.5">
                <button
                  type="button"
                  onClick={() => startNewMatch('AI', 'FRESH')}
                  className="balatro-btn w-full py-3 px-4 rounded-xl bg-[#FFAA00] hover:bg-[#ffb92e] border-2 border-[#ffd479] border-b-[#92400e] text-slate-950 font-bold text-sm text-left flex items-center justify-between cursor-pointer"
                >
                  <span>人机博弈 · 从第 1 局 (0:0) 开始</span>
                  <span className="text-xs font-pixel opacity-85">COIN</span>
                </button>
                <button
                  type="button"
                  onClick={() => startNewMatch('AI', 'FINALS_1_0')}
                  className="balatro-btn w-full py-3 px-4 rounded-xl bg-[#FE5F55] hover:bg-[#ff736a] border-2 border-[#ff9a93] border-b-[#991b1b] text-white font-bold text-sm text-left flex items-center justify-between cursor-pointer"
                >
                  <span>人机博弈 · 决赛剧本 (1:0 第 2 局)</span>
                  <span className="text-xs font-pixel opacity-90">1:0</span>
                </button>
              </div>
            </div>

            <div className="p-4 rounded-xl balatro-subpanel space-y-2.5">
              <div className="text-xs font-pixel text-slate-300">VERSUS MODE · 双人对战</div>
              <button
                type="button"
                onClick={() => {
                  setShowNewMatchModal(false);
                  setView('ONLINE');
                }}
                className="balatro-btn w-full py-3 px-4 rounded-xl bg-[#009DFF] hover:bg-[#24adff] border-2 border-[#7cd0ff] border-b-[#075985] text-slate-950 font-bold text-sm cursor-pointer"
              >
                进入实时联机大厅（双人在线对战）
              </button>
              <button
                type="button"
                onClick={() => startNewMatch('LOCAL', 'FRESH')}
                className="balatro-btn w-full py-3 px-4 rounded-xl bg-[#1A2538] hover:bg-[#24324A] border-2 border-[#3C4D69] border-b-[#0B121D] text-slate-100 font-bold text-sm cursor-pointer"
              >
                本地同屏双人对战 · 从第 1 局开始
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
}
