import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowLeft,
  Eye,
  Globe,
  Grid3X3,
  Home,
  LayoutGrid,
  Music,
  Settings,
  ShieldCheck,
  Swords,
  Trophy,
  UserPlus,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { AuthModal } from './components/AuthModal';
import { BalatroAmbientLayer, BalatroFXOverlay, FloatingCallout } from './components/BalatroFX';
import { BoardGalleryView } from './components/BoardGalleryView';
import { GameBoard } from './components/GameBoard';
import { LeaderboardView } from './components/LeaderboardView';
import { MarkerTray } from './components/MarkerTray';
import { OnboardingModal } from './components/OnboardingModal';
import { OnlineLobbyView } from './components/OnlineLobbyView';
import { OrderSelectModal } from './components/OrderSelectModal';
import { PixelAvatar } from './components/PixelAvatar';
import { RulesView } from './components/RulesView';
import { SettingsView } from './components/SettingsView';
import { TitleMenuView } from './components/TitleMenuView';
import { TutorialView } from './components/TutorialView';
import { AVATAR_MAP, DEFAULT_AVATAR_ID, STORY_AI_AVATAR_ID } from './data/avatars';
import { BOARD_PRESETS, MARKERS, PLAYER_COLORS } from './data/boards';
import { bgm, BGMTrackId } from './engine/bgm';
import {
  getRankInfo,
  INITIAL_RATING,
  RatingCalcOutput,
} from './engine/ranking';
import { sound } from './engine/sound';
import {
  auth,
  ensureVerifiedUserDocuments,
  fetchPlayerRating,
  LeaderboardEntry,
  MatchRecordEntry,
  recordRankedMatchResult,
  subscribeLeaderboard,
  subscribeMyMatchRecords,
  syncVerifiedProfile,
} from './firebase/client';
import {
  analyzeAndSolve,
  chooseAIMove,
  getColorUsage,
  getEmptyCells,
  getSingletons,
  keyOf,
  MarkerMap,
  parseKey,
  validateProofPaths,
} from './engine/solver';
import {
  deleteCustomBoard,
  loadCustomBoards,
  saveCustomBoard,
} from './services/customBoards';
import {
  getOrCreatePlayerToken,
  mpClient,
  saveActiveRoom,
  savePlayerName,
} from './services/multiplayerClient';
import {
  loadPlayerProfile,
  PlayerProfileSettings as PlayerProfile,
  savePlayerProfile,
} from './services/playerProfile';
import {
  AvatarId,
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
import { LANGUAGE_OPTIONS, Language, useI18n } from './i18n';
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
  const { lang, setLang, tx, getAvatarInfo, getBoardInfo, getRankTierName } = useI18n();
  const [view, setView] = useState<GameModeView>('MENU');
  const [lastNonSettingsView, setLastNonSettingsView] =
    useState<Exclude<GameModeView, 'SETTINGS'>>('MENU');

  // Player Profile & Audio Preferences
  const [profile, setProfile] = useState<PlayerProfile>(() => loadPlayerProfile());
  const [showOnboarding, setShowOnboarding] = useState<boolean>(
    () => !loadPlayerProfile().onboarded
  );

  // Global Preferences
  const [timerEnabled, setTimerEnabled] = useState<boolean>(true);
  const [showMathHelper, setShowMathHelper] = useState<boolean>(true);
  const [fxEnabled, setFxEnabled] = useState<boolean>(true);
  const [showNewMatchModal, setShowNewMatchModal] = useState<boolean>(false);
  const [showMobileMenuSheet, setShowMobileMenuSheet] = useState<boolean>(false);

  // Firebase Auth & Ranked Leaderboard State
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [showAuthModal, setShowAuthModal] = useState<boolean>(false);
  const [leaderboardEntries, setLeaderboardEntries] = useState<LeaderboardEntry[]>([]);
  const [myMatchRecords, setMyMatchRecords] = useState<MatchRecordEntry[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState<boolean>(true);
  const [leaderboardError, setLeaderboardError] = useState<string | null>(null);
  const [lastOnlineRatingChange, setLastOnlineRatingChange] = useState<RatingCalcOutput | null>(null);
  const recordedOnlineMatchKeyRef = useRef<string | null>(null);
  const [pendingOnlineLeaveTarget, setPendingOnlineLeaveTarget] = useState<
    'LEAVE_ROOM' | GameModeView | null
  >(null);
  const [forfeitingOnline, setForfeitingOnline] = useState<boolean>(false);

  const bgmEnabled = profile.bgmEnabled;
  const bgmVolume = profile.bgmVolume;
  const sfxEnabled = profile.sfxEnabled;
  const sfxVolume = profile.sfxVolume;
  const muted = !sfxEnabled;
  const playerAvatarId = profile.avatarId;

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
  const [p1Name, setP1Name] = useState<string>(() => {
    const p = loadPlayerProfile();
    return p.nickname.trim() || getAvatarInfo(p.avatarId).name;
  });
  const [p2Name, setP2Name] = useState<string>(() => `${getAvatarInfo(STORY_AI_AVATAR_ID).name} (AI)`);
  const [scores, setScores] = useState<{ P1: number; P2: number }>({ P1: 0, P2: 0 });
  const [roundIndex, setRoundIndex] = useState<number>(0);
  const [previousLoser, setPreviousLoser] = useState<PlayerSide | null>(null);
  const [roundHistory, setRoundHistory] = useState<RoundOutcome[]>([]);

  const [customMatchBoard, setCustomMatchBoard] = useState<BoardPreset | null>(null);
  const currentBoard = customMatchBoard ?? BOARD_PRESETS[roundIndex] ?? BOARD_PRESETS[0];
  const [phase, setPhase] = useState<RoundPhase>('ORDER_SELECT');
  const [markers, setMarkers] = useState<MarkerMap>(() => buildInitialMarkers(BOARD_PRESETS[0]));
  const [activePlayer, setActivePlayer] = useState<PlayerSide>('P1');
  const [turnCount, setTurnCount] = useState<number>(0);
  const [stagedPlacements, setStagedPlacements] = useState<StagedPlacement[]>([]);
  const [selectedColor, setSelectedColor] = useState<MarkerId | null>('A');
  const [lastMovedCoords, setLastMovedCoords] = useState<Coord[]>([]);
  const [turnTimer, setTurnTimer] = useState<number>(TURN_SECONDS);
  const [orderTimer, setOrderTimer] = useState<number>(TURN_SECONDS);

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
  const [actionBanner, setActionBanner] = useState<string>(() =>
    tx(
      '欢迎来到颜色连线决赛舞台，请先决定首局先手。',
      'Welcome to the Color Link Finals. Flip the coin to decide who goes first.',
      '컬러 링크 결승 무대에 오신 것을 환영합니다. 먼저 1라운드 선공을 정해 주세요.'
    )
  );
  const [roundResult, setRoundResult] = useState<RoundOutcome | null>(null);

  // Online Multiplayer State
  const [wsConnected, setWsConnected] = useState<boolean>(false);
  const [playerName, setPlayerName] = useState<string>(
    () => loadPlayerProfile().nickname || tx('挑战者', 'Challenger', '도전자')
  );
  const [publicRooms, setPublicRooms] = useState<PublicRoomSummary[]>([]);
  const [onlineRoom, setOnlineRoom] = useState<OnlineRoomState | null>(null);
  const [youAre, setYouAre] = useState<PlayerSide | null>(null);
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [onlineStaged, setOnlineStaged] = useState<StagedPlacement[]>([]);
  const [onlineMovePending, setOnlineMovePending] = useState<boolean>(false);
  const [onlineProofPaths, setOnlineProofPaths] = useState<Record<string, Coord[]>>({});
  const [onlineSelectedColor, setOnlineSelectedColor] = useState<MarkerId | null>('A');
  const [onlineAuxMode, setOnlineAuxMode] = useState<boolean>(false);
  const [onlineAuxPaths, setOnlineAuxPaths] = useState<Record<string, Coord[]>>({});
  const [onlineActiveAuxColor, setOnlineActiveAuxColor] = useState<MarkerId | null>('A');
  const [onlineDrawColor, setOnlineDrawColor] = useState<MarkerId | null>('X');
  const [inviteJoinCode, setInviteJoinCode] = useState<string>('');
  const [copiedInvite, setCopiedInvite] = useState<boolean>(false);
  const [preselectedOnlineBoardId, setPreselectedOnlineBoardId] = useState<string | null>(null);
  const [dismissedMatchOverKey, setDismissedMatchOverKey] = useState<string | null>(null);
  const lastOnlineTurnNotifyRef = useRef<string | null>(null);
  const lastLocalTurnNotifyRef = useRef<string | null>(null);

  // Saved Custom Boards & Sandbox State
  const [savedBoards, setSavedBoards] = useState<BoardPreset[]>(() => loadCustomBoards());
  const [sandboxBoardIdx, setSandboxBoardIdx] = useState<number>(4);
  const [customRows, setCustomRows] = useState<number>(BOARD_PRESETS[4].rows);
  const [customCols, setCustomCols] = useState<number>(BOARD_PRESETS[4].cols);
  const [sandboxBoard, setSandboxBoard] = useState<BoardPreset>(() =>
    cloneBoard(BOARD_PRESETS[4])
  );
  const [sandboxBoardName, setSandboxBoardName] = useState<string>('');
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
  const lastOnlinePhaseRef = useRef<string | null>(null);
  const onlineStagedRef = useRef<StagedPlacement[]>([]);
  const onlineProofPathsRef = useRef<Record<string, Coord[]>>({});
  const pendingProofColorsRef = useRef<Set<MarkerId>>(new Set());
  const proofSyncTimerRef = useRef<number | null>(null);

  useEffect(() => {
    onlineStagedRef.current = onlineStaged;
  }, [onlineStaged]);

  useEffect(() => {
    onlineProofPathsRef.current = onlineProofPaths;
  }, [onlineProofPaths]);

  const flushOnlineProofPaths = useCallback(() => {
    if (proofSyncTimerRef.current !== null) {
      window.clearTimeout(proofSyncTimerRef.current);
      proofSyncTimerRef.current = null;
    }
    if (pendingProofColorsRef.current.size === 0) return;
    const colors = Array.from(pendingProofColorsRef.current);
    pendingProofColorsRef.current.clear();
    for (const id of colors) {
      mpClient.send({
        type: 'room:proof_path',
        markerId: id,
        path: onlineProofPathsRef.current[id] ?? [],
      });
    }
  }, []);

  useEffect(() => {
    const onUp = () => flushOnlineProofPaths();
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [flushOnlineProofPaths]);

  const clearAITimer = () => {
    if (aiTimeoutRef.current !== null) {
      window.clearTimeout(aiTimeoutRef.current);
      aiTimeoutRef.current = null;
    }
  };

  useEffect(() => {
    sound.muted = muted;
    sound.volume = sfxVolume;
  }, [muted, sfxVolume]);

  useEffect(() => {
    bgm.setEnabled(bgmEnabled);
    bgm.setVolume(bgmVolume);
  }, [bgmEnabled, bgmVolume]);

  useEffect(() => {
    const handleFirstGesture = () => {
      bgm.unlock();
    };
    window.addEventListener('pointerdown', handleFirstGesture, { passive: true });
    window.addEventListener('keydown', handleFirstGesture, { passive: true });
    window.addEventListener('touchstart', handleFirstGesture, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', handleFirstGesture);
      window.removeEventListener('keydown', handleFirstGesture);
      window.removeEventListener('touchstart', handleFirstGesture);
    };
  }, []);

  const updateProfile = useCallback(
    (patch: Partial<PlayerProfile>) => {
      setProfile((prev) => {
        const next: PlayerProfile = { ...prev, ...patch };
        savePlayerProfile(next);
        if (patch.nickname !== undefined) {
          setPlayerName(next.nickname);
          savePlayerName(next.nickname);
          setP1Name((cur) => {
            if (
              opponentType === 'AI' ||
              cur === prev.nickname ||
              cur === '玩家 1' ||
              cur === 'Player 1' ||
              cur === '플레이어 1'
            ) {
              return next.nickname.trim() || getAvatarInfo(next.avatarId).name;
            }
            return cur;
          });
        }
        return next;
      });
    },
    [getAvatarInfo, opponentType]
  );

  // Keep Story AI name & local P2 default synced with active language
  useEffect(() => {
    if (opponentType === 'AI') {
      setP2Name(`${getAvatarInfo(STORY_AI_AVATAR_ID).name} (AI)`);
    }
  }, [getAvatarInfo, opponentType]);

  const handleSwitchLanguage = useCallback(
    (nextLang: Language) => {
      setLang(nextLang);
      updateProfile({ language: nextLang });
    },
    [setLang, updateProfile]
  );

  const toggleBGM = useCallback(() => {
    bgm.unlock();
    updateProfile({ bgmEnabled: !profile.bgmEnabled });
  }, [profile.bgmEnabled, updateProfile]);

  const toggleSFX = useCallback(() => {
    updateProfile({ sfxEnabled: !profile.sfxEnabled });
  }, [profile.sfxEnabled, updateProfile]);

  const isSpectatingOnline = Boolean(onlineRoom && youAre === null);
  const isSeatedInActiveOnlineMatch = Boolean(
    onlineRoom &&
      youAre !== null &&
      onlineRoom.phase !== 'WAITING' &&
      onlineRoom.phase !== 'MATCH_OVER' &&
      !(
        onlineRoom.phase === 'ORDER_SELECT' &&
        onlineRoom.roundIndex === 0 &&
        onlineRoom.roundHistory.length === 0
      )
  );

  const openSettings = useCallback(() => {
    if (view !== 'SETTINGS') {
      setLastNonSettingsView(view);
    }
    setShowMobileMenuSheet(false);
    setView('SETTINGS');
  }, [view]);

  const executeOnlineLeave = useCallback(
    async (destination: 'LEAVE_ROOM' | GameModeView, forfeitNow: boolean) => {
      if (forfeitNow && onlineRoom && youAre && firebaseUser?.emailVerified) {
        setForfeitingOnline(true);
        try {
          const scoreSelf = youAre === 'P1' ? onlineRoom.scores.P1 : onlineRoom.scores.P2;
          const scoreOpp = Math.max(
            3,
            youAre === 'P1' ? onlineRoom.scores.P2 : onlineRoom.scores.P1
          );
          const oppInfo = youAre === 'P1' ? onlineRoom.players.P2 : onlineRoom.players.P1;
          const oppName = oppInfo?.name ?? '联机对手';
          const oppRating = oppInfo?.uid
            ? await fetchPlayerRating(oppInfo.uid)
            : INITIAL_RATING;
          const nick =
            profile.nickname.trim() || AVATAR_MAP[playerAvatarId]?.name || '挑战者';
          recordedOnlineMatchKeyRef.current = `forfeit_${onlineRoom.roomId}_${Date.now()}`;
          await recordRankedMatchResult(firebaseUser, {
            mode: 'ONLINE',
            opponentName: oppName,
            opponentRating: oppRating,
            won: false,
            scoreSelf,
            scoreOpp,
            nickname: nick,
            avatarId: playerAvatarId,
          });
        } catch (err) {
          console.error('Failed to record online forfeit loss:', err);
        } finally {
          setForfeitingOnline(false);
        }
      }

      saveActiveRoom(null);
      mpClient.send({ type: 'room:leave' });
      setOnlineRoom(null);
      setYouAre(null);
      setOnlineStaged([]);
      setOnlineMovePending(false);
      setOnlineAuxPaths({});
      setOnlineAuxMode(false);
      setDismissedMatchOverKey(null);
      setPendingOnlineLeaveTarget(null);
      setShowMobileMenuSheet(false);

      if (destination !== 'LEAVE_ROOM') {
        if (destination === 'SETTINGS') {
          openSettings();
        } else {
          setLastNonSettingsView(destination);
          setView(destination);
        }
      }
    },
    [firebaseUser, onlineRoom, openSettings, playerAvatarId, profile.nickname, youAre]
  );

  const requestOnlineLeave = useCallback(
    (destination: 'LEAVE_ROOM' | GameModeView) => {
      if (isSeatedInActiveOnlineMatch) {
        setShowMobileMenuSheet(false);
        setPendingOnlineLeaveTarget(destination);
        return;
      }
      if (destination === 'LEAVE_ROOM' || isSpectatingOnline) {
        void executeOnlineLeave(destination, false);
        return;
      }
      if (destination === 'SETTINGS') {
        openSettings();
      } else {
        setLastNonSettingsView(destination);
        setView(destination);
      }
    },
    [executeOnlineLeave, isSeatedInActiveOnlineMatch, isSpectatingOnline, openSettings]
  );

  const navigateTo = useCallback(
    (next: GameModeView) => {
      if (next === 'SETTINGS') {
        openSettings();
        return;
      }
      if (view === 'ONLINE' && next !== 'ONLINE') {
        if (isSeatedInActiveOnlineMatch) {
          setShowMobileMenuSheet(false);
          setPendingOnlineLeaveTarget(next);
          return;
        }
        if (isSpectatingOnline) {
          void executeOnlineLeave(next, false);
          return;
        }
      }
      setLastNonSettingsView(next);
      setView(next);
    },
    [executeOnlineLeave, isSeatedInActiveOnlineMatch, isSpectatingOnline, openSettings, view]
  );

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
        const enteringProof =
          lastOnlinePhaseRef.current !== 'PROOF' && msg.room.phase === 'PROOF';
        const leavingProof =
          lastOnlinePhaseRef.current === 'PROOF' && msg.room.phase !== 'PROOF';
        const isSpectator = msg.room.provingPlayer !== msg.youAre;
        const stagedConfirmed = onlineStagedRef.current.some(
          (s) => Boolean(msg.room.markers[keyOf(s.pos)])
        );
        const turnPassed =
          msg.room.phase !== 'PLAYING' || msg.room.activePlayer !== msg.youAre;

        lastOnlinePhaseRef.current = msg.room.phase;
        setOnlineRoom(msg.room);
        setYouAre(msg.youAre);
        setOnlineError(null);
        setOnlineMovePending(false);

        if (roundChanged) {
          lastOnlineRoundRef.current = msg.room.roundIndex;
          setOnlineAuxPaths({});
          setOnlineAuxMode(false);
          setOnlineStaged([]);
          pendingProofColorsRef.current.clear();
          onlineProofPathsRef.current = {};
          setOnlineProofPaths({});
          setDismissedMatchOverKey(null);
        } else if (stagedConfirmed || turnPassed) {
          // Clear staged tokens in the exact same render as confirmed server markers to avoid flicker
          setOnlineStaged([]);
        }

        if (msg.room.phase !== 'MATCH_OVER') {
          setDismissedMatchOverKey(null);
        }

        // Notify player subtly when turn passes to them
        const onlineTurnKey = `${msg.room.roomId}-${msg.room.roundIndex}-${msg.room.phase}-${msg.room.turnCount}-${msg.room.activePlayer}-${msg.room.provingPlayer}-${msg.room.previousLoser}`;
        if (lastOnlineTurnNotifyRef.current !== onlineTurnKey) {
          lastOnlineTurnNotifyRef.current = onlineTurnKey;
          if (msg.youAre) {
            const becameMyPlay =
              msg.room.phase === 'PLAYING' && msg.room.activePlayer === msg.youAre;
            const becameMyProof =
              msg.room.phase === 'PROOF' && msg.room.provingPlayer === msg.youAre;
            const becameMyOrder =
              msg.room.phase === 'ORDER_SELECT' &&
              msg.room.previousLoser === msg.youAre;
            if (becameMyPlay) {
              pushCallout(
                tx('轮到你落子！', 'Your Turn!', '내 차례!'),
                'GOLD',
                tx(
                  `需放 ${msg.room.turnCount === 0 ? 1 : 2} 枚`,
                  `Place ${msg.room.turnCount === 0 ? 1 : 2}`,
                  `${msg.room.turnCount === 0 ? 1 : 2}개 배치`
                )
              );
            } else if (becameMyProof) {
              pushCallout(
                tx('轮到你证明！', 'Prove It!', '증명 시작!'),
                'CRIMSON',
                tx('请完成连通', 'Link all pairs', '모두 연결하세요')
              );
            } else if (becameMyOrder) {
              pushCallout(tx('由你选先后手', 'Pick Turn Order', '선후공 선택'), 'GOLD');
            }
          }
        }

        if (leavingProof) {
          pendingProofColorsRef.current.clear();
          if (proofSyncTimerRef.current !== null) {
            window.clearTimeout(proofSyncTimerRef.current);
            proofSyncTimerRef.current = null;
          }
        }

        if (msg.room.phase === 'PROOF') {
          setOnlineStaged([]);
          setOnlineAuxMode(false);
          if (enteringProof || isSpectator) {
            const initialPaths = msg.room.proofPaths || {};
            onlineProofPathsRef.current = initialPaths;
            setOnlineProofPaths(initialPaths);
          }
          const sings = getSingletons(msg.room.markers);
          if (sings.length > 0) {
            setOnlineSelectedColor((prev) =>
              prev && prev !== 'X' && prev !== 'Y' && sings.includes(prev as PlayerColorId)
                ? prev
                : sings[0]
            );
          }
        }
      } else if (msg.type === 'room:proof_sync') {
        setOnlineRoom((prev) => (prev ? { ...prev, proofPaths: msg.proofPaths } : prev));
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
          pushCallout(fx.label || tx('已连通 ✓', 'Linked ✓', '연결 ✓'), 'EMERALD');
        } else if (fx.type === 'CHALLENGE') {
          sound.challenge();
          triggerShake('HEAVY');
          setChallengeFlashTrigger((n) => n + 1);
          triggerBurst('#F43F5E', 26);
          pushCallout(
            tx('不可能！', 'IMPOSSIBLE!', '불가능!'),
            'CRIMSON',
            tx('现场证明开始', 'Proof Phase Started', '현장 증명 시작')
          );
        } else if (fx.type === 'WIN') {
          sound.win();
          triggerShake('LIGHT');
          triggerBurst('#F59E0B', 30);
          pushCallout(
            fx.label || tx('+1 分！', '+1 PT!', '+1점!'),
            'GOLD',
            tx('对局结算', 'Round Settled', '라운드 정산')
          );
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
    const markerVals = Object.values(markers);
    const xyPairs = (['X', 'Y'] as const).filter(
      (id) => markerVals.filter((v) => v === id).length === 2
    ).length;
    const xySingletons = (['X', 'Y'] as const).filter(
      (id) => markerVals.filter((v) => v === id).length === 1
    ).length;
    const playerPairs = PLAYER_COLORS.filter((c) => usage[c] === 2).length;
    const playerSingletons = PLAYER_COLORS.filter((c) => usage[c] === 1).length;
    const placedSingletons = xySingletons + playerSingletons;
    const totalPairs = xyPairs + playerPairs;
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
    const markerVals = Object.values(onlineRoom.markers);
    const xyPairs = (['X', 'Y'] as const).filter(
      (id) => markerVals.filter((v) => v === id).length === 2
    ).length;
    const xySingletons = (['X', 'Y'] as const).filter(
      (id) => markerVals.filter((v) => v === id).length === 1
    ).length;
    const playerPairs = PLAYER_COLORS.filter((c) => usage[c] === 2).length;
    const playerSingletons = PLAYER_COLORS.filter((c) => usage[c] === 1).length;
    const placedSingletons = xySingletons + playerSingletons;
    const totalPairs = xyPairs + playerPairs;
    const minEmptyNeeded = totalPairs * 4 + placedSingletons * 5;
    return { emptyCount, totalPairs, placedSingletons, minEmptyNeeded };
  }, [onlineRoom]);

  const onlineProofCheck = useMemo(() => {
    if (!onlineRoom) return null;
    const activePaths =
      onlineRoom.phase === 'PROOF' && onlineRoom.provingPlayer === youAre
        ? onlineProofPaths
        : onlineRoom.proofPaths;
    return validateProofPaths(onlineRoom.board, onlineRoom.markers, activePaths);
  }, [onlineProofPaths, onlineRoom, youAre]);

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
        pushCallout(tx('对手得分', 'Opponent Scores', '상대 득점'), 'CRIMSON', tx('+1 分', '+1 PT', '+1점'));
      } else {
        sound.win();
        triggerShake('LIGHT');
        triggerBurst('#F59E0B', 28);
        pushCallout(
          tx('+1 分！', '+1 PT!', '+1점!'),
          'GOLD',
          tx(
            `${winner === 'P1' ? p1Name : p2Name} 获胜`,
            `${winner === 'P1' ? p1Name : p2Name} Wins`,
            `${winner === 'P1' ? p1Name : p2Name} 승리`
          )
        );
      }
    },
    [currentBoard, opponentType, p1Name, p2Name, pushCallout, triggerBurst, triggerShake, tx]
  );

  // Countdown clock for local / story match
  useEffect(() => {
    if (view !== 'MATCH' || !timerEnabled) return;
    const isOrderTimed = phase === 'ORDER_SELECT' && previousLoser !== null;
    if (phase !== 'PLAYING' && phase !== 'PROOF' && !isOrderTimed) return;

    const id = window.setInterval(() => {
      if (phase === 'ORDER_SELECT' && previousLoser !== null) {
        setOrderTimer((prev) => {
          if (prev <= 1) {
            if (opponentType === 'AI' && previousLoser === 'P2') {
              return 1;
            }
            const winner: PlayerSide = previousLoser === 'P1' ? 'P2' : 'P1';
            const loserName = previousLoser === 'P1' ? p1Name : p2Name;
            finishRound(
              winner,
              tx(
                `${loserName} 选择先后手超过 3 分钟，超时判负！`,
                `${loserName} exceeded the 3-minute order selection timer and forfeited the round!`,
                `${loserName}님이 선후공 선택 제한 시간(3분)을 초과해 시간패했습니다!`
              )
            );
            return 0;
          }
          return prev - 1;
        });
      } else if (phase === 'PLAYING') {
        setTurnTimer((prev) => {
          if (prev <= 1) {
            const winner: PlayerSide = activePlayer === 'P1' ? 'P2' : 'P1';
            const loserName = activePlayer === 'P1' ? p1Name : p2Name;
            finishRound(
              winner,
              tx(
                `${loserName} 回合思考超过 3 分钟，判负！`,
                `${loserName} ran out of time (3 min) and lost the round!`,
                `${loserName}님이 턴 제한 시간(3분)을 초과해 패배했습니다!`
              )
            );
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
              tx(
                `${proverName} 5 分钟证明超时，挑战方宣布“不可能”成功！`,
                `${proverName} ran out of time (5 min) during proof — challenge succeeds!`,
                `${proverName}님이 5분 증명 시간을 초과하여 도전 측의 "불가능" 선언이 성공했습니다!`
              )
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
    opponentType,
    p1Name,
    p2Name,
    phase,
    previousLoser,
    provingPlayer,
    timerEnabled,
    tx,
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

  const startRoundAt = useCallback(
    (idx: number, resetMatch = false) => {
      clearAITimer();
      const board = BOARD_PRESETS[idx] ?? BOARD_PRESETS[0];
      setCustomMatchBoard(null);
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
      setOrderTimer(TURN_SECONDS);
      setProofTimer(PROOF_SECONDS);
      setRoundResult(null);
      setAiThinking(false);
      setPhase('ORDER_SELECT');
      setActionBanner(
        tx(
          `第 ${board.roundNumber} 局棋盘已揭晓，正在确定先后手。`,
          `Round ${board.roundNumber} board revealed. Deciding turn order.`,
          `${board.roundNumber}라운드 보드가 공개되었습니다. 선후공을 결정합니다.`
        )
      );

      if (resetMatch) {
        setScores({ P1: 0, P2: 0 });
        setPreviousLoser(null);
        setRoundHistory([]);
      }
    },
    [tx]
  );

  const startCustomBoardMatch = useCallback(
    (board: BoardPreset, resetMatch = true) => {
      clearAITimer();
      const cloned = cloneBoard({ ...board, roundNumber: 1 });
      setOpponentType('LOCAL');
      setP1Name(profile.nickname.trim() || getAvatarInfo(profile.avatarId).name);
      setP2Name(tx('玩家 2', 'Player 2', '플레이어 2'));
      setShowNewMatchModal(false);
      setShowMobileMenuSheet(false);
      setCustomMatchBoard(cloned);
      setRoundIndex(0);
      setMarkers(buildInitialMarkers(cloned));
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
      setOrderTimer(TURN_SECONDS);
      setProofTimer(PROOF_SECONDS);
      setRoundResult(null);
      setAiThinking(false);
      setPhase('ORDER_SELECT');
      setActionBanner(
        tx(
          `自制棋盘「${cloned.name}」已就绪，请决定先后手。`,
          `Custom board "${cloned.name}" ready. Decide who goes first.`,
          `커스텀 보드 "${cloned.name}" 준비 완료. 선후공을 정해 주세요.`
        )
      );
      if (resetMatch) {
        setScores({ P1: 0, P2: 0 });
        setPreviousLoser(null);
        setRoundHistory([]);
      }
      setView('MATCH');
    },
    [getAvatarInfo, profile.avatarId, profile.nickname, tx]
  );

  const startNewMatch = (mode: OpponentType) => {
    clearAITimer();
    setCustomMatchBoard(null);
    setOpponentType(mode);
    const resolvedP1 =
      profile.nickname.trim() ||
      getAvatarInfo(profile.avatarId).name;
    setP1Name(resolvedP1);
    setP2Name(
      mode === 'AI'
        ? `${getAvatarInfo(STORY_AI_AVATAR_ID).name} (AI)`
        : tx('玩家 2', 'Player 2', '플레이어 2')
    );
    setShowNewMatchModal(false);
    setShowMobileMenuSheet(false);
    setView('MATCH');
    startRoundAt(0, true);
  };

  const handleConfirmFirstPlayer = useCallback(
    (first: PlayerSide) => {
      setActivePlayer(first);
      setTurnCount(0);
      setTurnTimer(TURN_SECONDS);
      setOrderTimer(TURN_SECONDS);
      setPhase('PLAYING');
      const name = first === 'P1' ? p1Name : p2Name;
      setActionBanner(
        tx(
          `${name} 先手！首回合请在棋盘上放置 1 枚标记。`,
          `${name} goes first! Place 1 token on the board for Turn 1.`,
          `${name} 선공! 첫 번째 턴에 마커 1개를 배치해 주세요.`
        )
      );
    },
    [p1Name, p2Name, tx]
  );

  // Story Mode AI order selection while board is visible (3-minute budget)
  useEffect(() => {
    if (view !== 'MATCH' || opponentType !== 'AI') return;
    if (phase !== 'ORDER_SELECT' || previousLoser !== 'P2') return;

    setAiThinking(true);
    setActionBanner(
      tx(
        `第 ${currentBoard.roundNumber} 局棋盘已揭晓！上一局败者 ${p2Name} 正在观察棋盘选择先后手...`,
        `Round ${currentBoard.roundNumber} revealed! ${p2Name} is inspecting the board to choose turn order...`,
        `${currentBoard.roundNumber}라운드 보드 공개! 이전 라운드 패배자 ${p2Name}가 선후공을 고르고 있습니다...`
      )
    );
    const chosen: PlayerSide = currentBoard.roundNumber % 2 === 0 ? 'P2' : 'P1';
    const t = window.setTimeout(() => {
      setAiThinking(false);
      handleConfirmFirstPlayer(chosen);
    }, 1800);

    return () => {
      window.clearTimeout(t);
      setAiThinking(false);
    };
  }, [currentBoard.roundNumber, handleConfirmFirstPlayer, opponentType, p2Name, phase, previousLoser, tx, view]);

  useEffect(() => {
    setShowMobileMenuSheet(false);
  }, [view]);

  // Prominent callout when turn passes to a human player in Story/Local match
  useEffect(() => {
    if (view !== 'MATCH') {
      lastLocalTurnNotifyRef.current = null;
      return;
    }
    const localKey = `${roundIndex}-${phase}-${turnCount}-${activePlayer}-${provingPlayer}`;
    if (lastLocalTurnNotifyRef.current === localKey) return;
    lastLocalTurnNotifyRef.current = localKey;

    if (phase === 'PLAYING') {
      if (opponentType === 'AI') {
        if (activePlayer === 'P1') {
          pushCallout(
            tx('轮到你落子！', 'Your Turn!', '내 차례!'),
            'GOLD',
            tx(`需放 ${turnCount === 0 ? 1 : 2} 枚`, `Place ${turnCount === 0 ? 1 : 2}`, `${turnCount === 0 ? 1 : 2}개 배치`)
          );
        }
      } else {
        const who = activePlayer === 'P1' ? p1Name : p2Name;
        pushCallout(
          tx(`${who} 的回合`, `${who}'s Turn`, `${who}의 차례`),
          activePlayer === 'P1' ? 'GOLD' : 'EMERALD',
          tx(`需放 ${turnCount === 0 ? 1 : 2} 枚`, `Place ${turnCount === 0 ? 1 : 2}`, `${turnCount === 0 ? 1 : 2}개 배치`)
        );
      }
    }
  }, [activePlayer, opponentType, p1Name, p2Name, phase, provingPlayer, pushCallout, roundIndex, turnCount, tx, view]);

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
        pushCallout(
          tx('不可能！', 'IMPOSSIBLE!', '불가능!'),
          'CRIMSON',
          tx('5 分钟证明开始', '5-Min Proof Begins', '5분 증명 시작')
        );
        enterProofPhase(
          'P1',
          'P2',
          tx(
            `${p2Name} 宣布“不可能”！（${decision.reason}）请在 5 分钟内画出全部合法连线证明！`,
            `${p2Name} declared "Impossible!" Prove the board is solvable within 5 minutes!`,
            `${p2Name}가 "불가능!"을 선언했습니다! 5분 안에 모든 합법 경로를 그려 증명하세요!`
          )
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
          .join(', ');
        setActionBanner(
          tx(
            `${p2Name} 落子：${placedText}。轮到你行动（放置 2 枚不同色标记，或宣布不可能）。`,
            `${p2Name} placed ${placedText}. Your turn: place 2 different colors or call "Impossible!".`,
            `${p2Name} 착수: ${placedText}. 당신의 차례입니다 (서로 다른 색 2개 배치 또는 불가능 선언).`
          )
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
    tx,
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
          tx(
            '落单标记已全部补齐！现在可拖拽画线（右键可取消已补放的标记或重置路径）。',
            'All singletons paired! Drag to draw paths now (right-click removes placed mates or clears paths).',
            '단일 마커 보완 완료! 이제 드래그해 경로를 그리세요 (우클릭으로 보완 마커 제거/경로 초기화).'
          )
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
        setActionBanner(
          tx(
            `已取消 ${removedId} 的补位落子，请重新选择位置摆放。`,
            `Removed mate token ${removedId}. Select a new cell to place it.`,
            `${removedId} 보완 마커를 취소했습니다. 새 위치를 선택해 배치하세요.`
          )
        );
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
    setActionBanner(
      tx(
        '已恢复至挑战前的落子状态，请重新补齐落单标记。',
        'Restored to pre-challenge state. Re-place all singleton mates.',
        '도전 직전 상태로 복원했습니다. 단일 마커를 다시 배치해 주세요.'
      )
    );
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
      .join(', ');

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
      tx(
        `${activePlayer === 'P1' ? p1Name : p2Name} 已落子 ${placedText}。轮到 ${nextName}。`,
        `${activePlayer === 'P1' ? p1Name : p2Name} placed ${placedText}. ${nextName}'s turn.`,
        `${activePlayer === 'P1' ? p1Name : p2Name} 착수: ${placedText}. ${nextName}의 차례입니다.`
      )
    );
  };

  const handleDeclareImpossible = () => {
    if (phase !== 'PLAYING' || turnCount === 0) return;
    clearAITimer();
    sound.challenge();
    triggerShake('HEAVY');
    setChallengeFlashTrigger((n) => n + 1);
    triggerBurst('#F43F5E', 26);
    pushCallout(
      tx('不可能！', 'IMPOSSIBLE!', '불가능!'),
      'CRIMSON',
      tx('5 分钟证明开始', '5-Min Proof Begins', '5분 증명 시작')
    );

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
      setActionBanner(
        tx(
          `${challengerName} 宣布“不可能”！${proverName} 正在进行现场路径证明...`,
          `${challengerName} called "Impossible!" ${proverName} is constructing a live proof...`,
          `${challengerName}님이 "불가능!"을 선언했습니다! ${proverName}가 현장 증명을 진행 중입니다...`
        )
      );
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
            tx(
              `${proverName} 成功补全落单标记并画出全套 ≥6 格无交叉连线，证明有效！`,
              `${proverName} paired all singletons and linked every color (≥6 cells) without crossing — proof valid!`,
              `${proverName}가 모든 단일 마커를 보완하고 6칸 이상 비중첩 경로를 완성해 증명에 성공했습니다!`
            )
          );
        } else {
          finishRound(
            'P1',
            tx(
              `${proverName} 无法在盘面上给出合法连通方案，${challengerName} 挑战成功得 1 分！`,
              `${proverName} could not find a valid solution — ${challengerName}'s challenge succeeds (+1 pt)!`,
              `${proverName}가 합법 연결 해를 찾지 못했습니다. ${challengerName} 도전 성공 (+1점)!`
            )
          );
        }
      }, 950);
    } else {
      enterProofPhase(
        prover,
        challenger,
        tx(
          `${challengerName} 宣布“不可能”！请 ${proverName} 在 5 分钟内完成证明。`,
          `${challengerName} called "Impossible!" ${proverName} has 5 minutes to prove solvability.`,
          `${challengerName}님이 "불가능!"을 선언했습니다! ${proverName}님은 5분 안에 증명해야 합니다.`
        )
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
        pushCallout(
          tx(`${id} 连通`, `${id} Linked`, `${id} 연결`),
          'EMERALD',
          tx(`${path.length} 格 ✓`, `${path.length} cells ✓`, `${path.length}칸 ✓`)
        );
      } else if (path.length > (prev[id]?.length ?? 0)) {
        sound.step();
      }
      return next;
    });
  };

  const handleSubmitProof = () => {
    if (!proofCheck.allValid) return;
    const proverName = provingPlayer === 'P1' ? p1Name : p2Name;
    finishRound(
      provingPlayer,
      tx(
        `${proverName} 现场证明成功！所有路径 ≥ 6 格且互不相交。`,
        `${proverName} proved the board! All paths ≥ 6 cells and non-intersecting.`,
        `${proverName} 현장 증명 성공! 모든 경로가 6칸 이상이며 서로 교차하지 않습니다.`
      )
    );
  };

  const handleConcedeProof = () => {
    const proverName = provingPlayer === 'P1' ? p1Name : p2Name;
    const challengerName = challengerPlayer === 'P1' ? p1Name : p2Name;
    finishRound(
      challengerPlayer,
      tx(
        `${proverName} 放弃证明，${challengerName} 挑战成功得 1 分！`,
        `${proverName} conceded proof — ${challengerName} wins the challenge (+1 pt)!`,
        `${proverName}님이 증명을 포기하여 ${challengerName}님이 도전 승리로 1점을 획득했습니다!`
      )
    );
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
        const removedId = onlineRoom.markers[k];
        sound.step();
        pendingProofColorsRef.current.delete(removedId);
        const nextLocal = { ...onlineProofPathsRef.current };
        delete nextLocal[removedId];
        onlineProofPathsRef.current = nextLocal;
        setOnlineProofPaths(nextLocal);
        mpClient.send({ type: 'room:proof_remove', pos });
      }
    }
  };

  const handleUpdateOnlineProofPath = useCallback(
    (id: MarkerId, path: Coord[]) => {
      if (!onlineRoom || onlineRoom.provingPlayer !== youAre) return;
      const prevLen = onlineProofPathsRef.current[id]?.length ?? 0;
      const next = { ...onlineProofPathsRef.current, [id]: path };
      onlineProofPathsRef.current = next;
      setOnlineProofPaths(next);

      const endpoints = Object.entries(onlineRoom.markers)
        .filter(([, v]) => v === id)
        .map(([k]) => k);
      const justCompleted =
        endpoints.length === 2 &&
        path.length >= 6 &&
        path.length > prevLen &&
        ((keyOf(path[0]) === endpoints[0] && keyOf(path[path.length - 1]) === endpoints[1]) ||
          (keyOf(path[0]) === endpoints[1] && keyOf(path[path.length - 1]) === endpoints[0]));

      if (justCompleted) {
        sound.pairLinked();
        triggerShake('LIGHT');
        triggerBurst(MARKERS[id].hex, 18);
        pushCallout(
          tx(`${id} 连通`, `${id} Linked`, `${id} 연결`),
          'EMERALD',
          tx(`${path.length} 格 ✓`, `${path.length} cells ✓`, `${path.length}칸 ✓`)
        );
        pendingProofColorsRef.current.delete(id);
        mpClient.send({ type: 'room:proof_path', markerId: id, path });
        return;
      }

      if (path.length === 0) {
        pendingProofColorsRef.current.delete(id);
        mpClient.send({ type: 'room:proof_path', markerId: id, path: [] });
        return;
      }

      if (path.length > prevLen) {
        sound.step();
      }

      // Throttle mid-drag network sync to every 280ms; pointerup flushes immediately
      pendingProofColorsRef.current.add(id);
      if (proofSyncTimerRef.current === null) {
        proofSyncTimerRef.current = window.setTimeout(() => {
          flushOnlineProofPaths();
        }, 280);
      }
    },
    [flushOnlineProofPaths, onlineRoom, pushCallout, triggerBurst, triggerShake, tx, youAre]
  );

  const handleCopyInviteLink = () => {
    if (!onlineRoom || !onlineRoom.roomCode || typeof window === 'undefined') return;
    const url = `${window.location.origin}/?room=${onlineRoom.roomCode}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedInvite(true);
    pushCallout(tx('已复制邀请链接', 'Invite Link Copied', '초대 링크 복사됨'), 'CYAN', onlineRoom.roomCode);
    window.setTimeout(() => setCopiedInvite(false), 2000);
  };

  // Sandbox handlers
  const switchSandboxBoard = (idx: number) => {
    const cloned = cloneBoard(BOARD_PRESETS[idx]);
    setSandboxBoardIdx(idx);
    setCustomRows(cloned.rows);
    setCustomCols(cloned.cols);
    setSandboxBoard(cloned);
    setSandboxBoardName('');
    setSandboxMarkers(buildInitialMarkers(cloned));
    setSandboxPaths({});
    setSandboxAuxPaths({});
    setSandboxReport(null);
  };

  const loadSavedBoardIntoSandbox = (board: BoardPreset) => {
    const cloned = cloneBoard(board);
    setSandboxBoardIdx(-2);
    setCustomRows(cloned.rows);
    setCustomCols(cloned.cols);
    setSandboxBoard(cloned);
    setSandboxBoardName(cloned.name);
    setSandboxMarkers(buildInitialMarkers(cloned));
    setSandboxPaths({});
    setSandboxAuxPaths({});
    setSandboxReport(null);
  };

  const buildCurrentSandboxPreset = (nameOverride?: string): BoardPreset => {
    const initialMarkers = Object.entries(sandboxMarkers).map(([k, id]) => ({
      id,
      pos: parseKey(k),
    }));
    const finalName =
      (nameOverride ?? sandboxBoardName).trim() ||
      tx(
        `自制棋盘 (${sandboxBoard.rows}×${sandboxBoard.cols})`,
        `Custom Board (${sandboxBoard.rows}×${sandboxBoard.cols})`,
        `커스텀 보드 (${sandboxBoard.rows}×${sandboxBoard.cols})`
      );
    return {
      ...cloneBoard(sandboxBoard),
      id: sandboxBoard.id?.startsWith('saved-') ? sandboxBoard.id : `saved-${Date.now()}`,
      roundNumber: 0,
      name: finalName,
      subtitle: tx(
        `${sandboxBoard.rows}×${sandboxBoard.cols} · ${initialMarkers.length} 枚预设标记`,
        `${sandboxBoard.rows}×${sandboxBoard.cols} · ${initialMarkers.length} preset tokens`,
        `${sandboxBoard.rows}×${sandboxBoard.cols} · 기본 마커 ${initialMarkers.length}개`
      ),
      initialMarkers,
      isCustom: true,
    };
  };

  const handleSaveSandboxBoard = (): BoardPreset | null => {
    const toSave = buildCurrentSandboxPreset();
    const updated = saveCustomBoard(toSave);
    setSavedBoards(updated);
    const latest = updated[0] ?? toSave;
    setSandboxBoardIdx(-2);
    setSandboxBoard(cloneBoard(latest));
    setSandboxBoardName(latest.name);
    sound.pairLinked();
    triggerBurst('#10B981', 16);
    pushCallout(tx('已保存棋盘 ✓', 'Board Saved ✓', '보드 저장됨 ✓'), 'EMERALD', latest.name);
    return latest;
  };

  const handleDeleteSavedBoard = (id: string) => {
    sound.step();
    setSavedBoards(deleteCustomBoard(id));
    if (sandboxBoard.id === id) {
      setSandboxBoardIdx(-1);
    }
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
      strategyNote: '可使用障碍墙笔刷自定义地形，随后保存或运行精确求解验证。',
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
      pushCallout(tx('全局可解 ✓', 'Solvable ✓', '해 존재 ✓'), 'EMERALD', tx('已绘制方案', 'Solution drawn', '해답 표시됨'));
    } else if (report.status === 'IMPOSSIBLE') {
      sound.challenge();
      triggerShake('HEAVY');
      setChallengeFlashTrigger((n) => n + 1);
      pushCallout(tx('确定无解！', 'Impossible!', '해 없음!'), 'CRIMSON');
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

  const desiredBgmTrack: BGMTrackId = useMemo(() => {
    if (
      view === 'MENU' ||
      view === 'TUTORIAL' ||
      view === 'GALLERY' ||
      view === 'LEADERBOARD' ||
      view === 'SANDBOX' ||
      view === 'RULES' ||
      view === 'SETTINGS'
    ) {
      return 'LOBBY';
    }
    if (view === 'ONLINE') {
      if (
        !onlineRoom ||
        onlineRoom.phase === 'WAITING' ||
        onlineRoom.phase === 'ROUND_OVER' ||
        onlineRoom.phase === 'MATCH_OVER'
      ) {
        return 'LOBBY';
      }
      const isMyAction =
        (onlineRoom.phase === 'ORDER_SELECT' &&
          ((onlineRoom.previousLoser && onlineRoom.previousLoser === youAre) ||
            (!onlineRoom.previousLoser && youAre === 'P1'))) ||
        (onlineRoom.phase === 'PLAYING' && onlineRoom.activePlayer === youAre) ||
        (onlineRoom.phase === 'PROOF' && onlineRoom.provingPlayer === youAre);
      return isMyAction ? 'YOUR_TURN' : 'OPPONENT_TURN';
    }
    // MATCH view
    if (phase === 'ROUND_OVER' || phase === 'MATCH_OVER') {
      return 'LOBBY';
    }
    if (
      (phase === 'ORDER_SELECT' && previousLoser === 'P2') ||
      (phase === 'PLAYING' && activePlayer === 'P2') ||
      (phase === 'PROOF' && provingPlayer === 'P2')
    ) {
      return 'OPPONENT_TURN';
    }
    return 'YOUR_TURN';
  }, [
    activePlayer,
    onlineRoom,
    phase,
    previousLoser,
    provingPlayer,
    view,
    youAre,
  ]);

  useEffect(() => {
    bgm.setTrack(desiredBgmTrack);
  }, [desiredBgmTrack]);

  // Subscribe to Firebase Auth State
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setFirebaseUser(u);
      setAuthReady(true);
      if (u && u.emailVerified) {
        const localProf = loadPlayerProfile();
        const nick = localProf.nickname.trim() || u.displayName || AVATAR_MAP[localProf.avatarId]?.name || '挑战者';
        ensureVerifiedUserDocuments(u, nick, localProf.avatarId).catch((err) => {
          console.error('Failed ensuring verified user docs:', err);
        });
      }
    });
    return () => unsub();
  }, []);

  // Subscribe to Public Top 50 Leaderboard
  useEffect(() => {
    setLeaderboardLoading(true);
    const unsub = subscribeLeaderboard(
      (list) => {
        setLeaderboardEntries(list);
        setLeaderboardLoading(false);
        setLeaderboardError(null);
      },
      (err) => {
        setLeaderboardLoading(false);
        setLeaderboardError(err.message);
      }
    );
    return () => unsub();
  }, []);

  // Subscribe to Authenticated User's Match History
  useEffect(() => {
    if (!authReady || !firebaseUser || !firebaseUser.emailVerified) {
      setMyMatchRecords([]);
      return;
    }
    const unsub = subscribeMyMatchRecords(
      firebaseUser.uid,
      (records) => setMyMatchRecords(records),
      (err) => console.error('Match records subscription error:', err)
    );
    return () => unsub();
  }, [authReady, firebaseUser]);

  const myLeaderboardEntry = useMemo(
    () => (firebaseUser ? leaderboardEntries.find((e) => e.uid === firebaseUser.uid) ?? null : null),
    [firebaseUser, leaderboardEntries]
  );

  // Automatic Elo settlement on Online BO5 completion (ranked applies to Online BO5 only)
  useEffect(() => {
    if (!onlineRoom || onlineRoom.phase !== 'MATCH_OVER' || !youAre) {
      recordedOnlineMatchKeyRef.current = null;
      setLastOnlineRatingChange(null);
      return;
    }
    if (!firebaseUser || !firebaseUser.emailVerified) return;

    const matchKey = `online_${onlineRoom.roomId}_${onlineRoom.roundHistory.length}_${onlineRoom.scores.P1}_${onlineRoom.scores.P2}`;
    if (recordedOnlineMatchKeyRef.current === matchKey) return;
    recordedOnlineMatchKeyRef.current = matchKey;

    const scoreSelf = youAre === 'P1' ? onlineRoom.scores.P1 : onlineRoom.scores.P2;
    const scoreOpp = youAre === 'P1' ? onlineRoom.scores.P2 : onlineRoom.scores.P1;
    const won = scoreSelf >= 3;
    const oppInfo = youAre === 'P1' ? onlineRoom.players.P2 : onlineRoom.players.P1;
    const oppName = oppInfo?.name ?? '联机对手';
    const nick = profile.nickname.trim() || AVATAR_MAP[playerAvatarId]?.name || '挑战者';

    const ratingLookup = oppInfo?.uid
      ? fetchPlayerRating(oppInfo.uid)
      : Promise.resolve(INITIAL_RATING);

    ratingLookup
      .then((oppRating) =>
        recordRankedMatchResult(firebaseUser, {
          mode: 'ONLINE',
          opponentName: oppName,
          opponentRating: oppRating,
          won,
          scoreSelf,
          scoreOpp,
          nickname: nick,
          avatarId: playerAvatarId,
        })
      )
      .then((res) => {
        if (res) setLastOnlineRatingChange(res);
      })
      .catch((err) => console.error('Failed to record Online ranked match:', err));
  }, [
    firebaseUser,
    onlineRoom,
    playerAvatarId,
    profile.nickname,
    youAre,
  ]);

  const isMobileInGame =
    view === 'MATCH' ||
    view === 'TUTORIAL' ||
    (view === 'ONLINE' && Boolean(onlineRoom && onlineRoom.phase !== 'WAITING')) ||
    view === 'SANDBOX';

  const displayNickname = profile.nickname.trim() || getAvatarInfo(playerAvatarId).name;
  const myHeaderRank = getRankInfo(myLeaderboardEntry?.rating ?? INITIAL_RATING);
  const myHeaderRankName = getRankTierName(myHeaderRank.tier.id, myHeaderRank.tier.name);

  return (
    <div className="h-[100dvh] overflow-hidden bg-[#0D0A09] text-[#F0EAE1] flex flex-col relative">
      {/* Strategy Chamber Obsidian Ambient Backdrop & Architectural Glow */}
      <BalatroAmbientLayer enabled={fxEnabled} intense={view === 'MENU'} />
      <BalatroFXOverlay
        enabled={fxEnabled}
        callouts={callouts}
        burstTrigger={burstTrigger}
        challengeFlashTrigger={challengeFlashTrigger}
      />

      {/* Top Navigation Bar — Hidden on mobile inside active games so core board stays centered in 1 viewport */}
      <header
        className={`${
          isMobileInGame ? 'hidden md:block' : 'block'
        } shrink-0 z-40 bg-[#0D0A09]/92 backdrop-blur-md border-b border-[#2A1F1B]`}
      >
        <div className="max-w-[1580px] w-full mx-auto px-4 sm:px-6 lg:px-8 xl:px-12 h-12 sm:h-13 flex items-center justify-between gap-3 sm:gap-6">
          <button
            type="button"
            onClick={() => navigateTo('MENU')}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 group cursor-pointer"
          >
            <span className="w-8 h-8 rounded-[3px] border border-[#3B2B24] bg-[#16110F] group-hover:border-[#C67B5C] flex items-center justify-center transition-colors">
              <svg viewBox="0 0 24 24" className="w-4 h-4 text-[#C67B5C]" fill="none" stroke="currentColor" strokeWidth="1.6">
                <path d="M12 3L21 12L12 21L3 12Z" />
                <path d="M12 7L17 12L12 17L7 12Z" strokeOpacity="0.65" />
                <circle cx="12" cy="12" r="1.4" fill="currentColor" />
              </svg>
            </span>
            <span className="flex flex-col leading-none">
              <span className="text-sm sm:text-[15px] font-mono-tabular font-bold tracking-[0.14em] text-[#F0EAE1] group-hover:text-[#ECC083] transition-colors">
                COLOR LINK
              </span>
              <span className="text-[10px] text-[#8C7A70] tracking-wider mt-0.5">
                {tx('颜色连线', 'MIND GAME', '컬러 링크')}
              </span>
            </span>
          </button>

          <nav className="hidden md:flex items-center gap-4 lg:gap-5 text-xs font-medium tracking-wide">
            {(
              [
                { id: 'MENU', label: tx('主菜单', 'Menu', '메뉴') },
                { id: 'MATCH', label: tx('竞技对局', 'Match', '대국') },
                { id: 'ONLINE', label: tx('联机对战', 'Online', '온라인') },
                { id: 'LEADERBOARD', label: tx('排行榜', 'Rankings', '랭킹') },
                { id: 'SANDBOX', label: tx('自由摆盘', 'Sandbox', '샌드박스') },
                { id: 'GALLERY', label: tx('棋盘库', 'Boards', '보드') },
              ] as const
            ).map(({ id, label }) => {
              const active = view === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => navigateTo(id)}
                  className={`flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'text-[#F0EAE1] font-semibold'
                      : 'text-[#8C7A70] hover:text-[#EFE7DC]'
                  }`}
                >
                  {active && <span className="text-[9px] text-[#C67B5C]">◆</span>}
                  <span>{label}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={openSettings}
              className={`flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                view === 'SETTINGS'
                  ? 'text-[#F0EAE1] font-semibold'
                  : 'text-[#8C7A70] hover:text-[#EFE7DC]'
              }`}
            >
              {view === 'SETTINGS' && <span className="text-[9px] text-[#C67B5C]">◆</span>}
              <span>{tx('设置', 'Settings', '설정')}</span>
            </button>
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Compact Instant Language Switcher */}
            <div
              className="flex items-center p-0.5 rounded-[3px] bg-[#100C0A] border border-[#32241E]"
              role="group"
              aria-label={tx('切换语言', 'Switch Language', '언어 변경')}
            >
              {LANGUAGE_OPTIONS.map((opt) => (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => handleSwitchLanguage(opt.code)}
                  title={opt.fullLabel}
                  className={`min-h-[28px] px-1.5 py-0.5 rounded-[2px] text-[10px] sm:text-[11px] font-mono-tabular font-bold transition-colors cursor-pointer ${
                    lang === opt.code
                      ? 'bg-[#D49B54] text-[#140E0A]'
                      : 'text-[#8C7A70] hover:text-[#FAF5EE]'
                  }`}
                >
                  {opt.shortLabel}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={toggleBGM}
              title={bgmEnabled ? tx('关闭背景音乐', 'Mute BGM', 'BGM 끄기') : tx('开启背景音乐', 'Enable BGM', 'BGM 켜기')}
              aria-label={bgmEnabled ? tx('关闭背景音乐', 'Mute BGM', 'BGM 끄기') : tx('开启背景音乐', 'Enable BGM', 'BGM 켜기')}
              className={`min-h-[34px] px-2 sm:px-2.5 py-1 rounded-[3px] border text-xs font-mono-tabular flex items-center gap-1.5 transition-colors cursor-pointer ${
                bgmEnabled
                  ? 'bg-[#15100E] border-[#4E9F72]/60 text-[#82D1A3]'
                  : 'bg-[#100C0A] border-[#32241E] text-[#8C7A70] hover:text-[#EFE7DC]'
              }`}
            >
              {bgmEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              <span className="hidden xl:inline">{bgmEnabled ? 'BGM' : tx('静音', 'Mute', '음소거')}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowAuthModal(true)}
              title={tx('排位账号与邮箱验证', 'Ranked Account & Verification', '랭크 계정 및 인증')}
              className={`min-h-[34px] px-2 sm:px-2.5 py-1 rounded-[3px] border text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                firebaseUser?.emailVerified
                  ? `${myHeaderRank.tier.badgeBgClass} ${myHeaderRank.tier.badgeBorderClass} ${myHeaderRank.tier.textClass}`
                  : firebaseUser
                    ? 'bg-[#261910] border-[#D49B54] text-[#ECC083]'
                    : 'bg-[#15100E] border-[#32241E] hover:border-[#C67B5C] text-[#ECC083]'
              }`}
            >
              {firebaseUser?.emailVerified ? (
                <>
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span className="font-mono-tabular">
                    {myHeaderRankName} {myLeaderboardEntry?.rating ?? INITIAL_RATING}
                  </span>
                </>
              ) : firebaseUser ? (
                <span>{tx('待验邮箱', 'Verify', '인증대기')}</span>
              ) : (
                <>
                  <UserPlus className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">{tx('注册/登录', 'Sign In', '로그인')}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={openSettings}
              title={tx('个人资料与系统设置', 'Profile & Settings', '프로필 및 설정')}
              className={`min-h-[34px] pl-1 pr-1.5 sm:pr-2.5 py-1 rounded-[3px] border flex items-center gap-1.5 transition-colors cursor-pointer ${
                view === 'SETTINGS'
                  ? 'bg-[#221712] border-[#D49B54]/70 text-[#ECC083]'
                  : 'bg-[#15100E] border-[#32241E] hover:border-[#6A4C3E] text-[#EFE7DC]'
              }`}
            >
              <PixelAvatar avatarId={playerAvatarId} size="xs" showThinkingBadge={false} />
              <span className="text-xs font-medium max-w-[70px] truncate hidden md:inline">
                {displayNickname}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (view === 'ONLINE' && isSeatedInActiveOnlineMatch) {
                  requestOnlineLeave('MATCH');
                } else {
                  setShowNewMatchModal(true);
                }
              }}
              className="chamber-btn min-h-[34px] px-2.5 sm:px-3.5 py-1.5 rounded-[3px] bg-[#9E3E30] hover:bg-[#B24737] border border-[#C86A59] text-[#FAF5EE] text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              {tx('新对局', 'New Match', '새 대국')}
            </button>
          </div>
        </div>
      </header>

      {/* Main Views */}
      <main className="flex-1 min-h-0 overflow-hidden flex flex-col relative z-10">
        {view === 'MENU' && (
          <TitleMenuView
            playerName={displayNickname}
            avatarId={playerAvatarId}
            fxEnabled={fxEnabled}
            bgmEnabled={bgmEnabled}
            onToggleFX={() => setFxEnabled((v) => !v)}
            onToggleBGM={toggleBGM}
            onOpenSettings={openSettings}
            onStartAI={() => startNewMatch('AI')}
            onStartLocal2P={() => startNewMatch('LOCAL')}
            onOpenOnline={() => navigateTo('ONLINE')}
            onOpenLeaderboard={() => navigateTo('LEADERBOARD')}
            onOpenSandbox={() => navigateTo('SANDBOX')}
            onOpenGallery={() => navigateTo('GALLERY')}
            onOpenRules={() => navigateTo('RULES')}
            onOpenTutorial={() => navigateTo('TUTORIAL')}
          />
        )}

        {view === 'TUTORIAL' && (
          <TutorialView
            fxEnabled={fxEnabled}
            onSkip={() => {
              updateProfile({ tutorialCompleted: true });
              setView('MENU');
            }}
            onCompleteToMenu={() => {
              updateProfile({ tutorialCompleted: true });
              setView('MENU');
            }}
            onCompleteToStory={() => {
              updateProfile({ tutorialCompleted: true });
              startNewMatch('AI');
            }}
          />
        )}

        {view === 'LEADERBOARD' && (
          <LeaderboardView
            user={firebaseUser}
            authReady={authReady}
            entries={leaderboardEntries}
            myEntry={myLeaderboardEntry}
            myRecords={myMatchRecords}
            loading={leaderboardLoading}
            errorMsg={leaderboardError}
            localNickname={displayNickname}
            localAvatarId={playerAvatarId}
            onOpenAuth={() => setShowAuthModal(true)}
            onStartRankedAI={() => startNewMatch('AI')}
            onStartRankedOnline={() => navigateTo('ONLINE')}
          />
        )}

        {view === 'SETTINGS' && (
          <SettingsView
            nickname={profile.nickname}
            avatarId={playerAvatarId}
            bgmEnabled={bgmEnabled}
            bgmVolume={bgmVolume}
            sfxEnabled={sfxEnabled}
            sfxVolume={sfxVolume}
            fxEnabled={fxEnabled}
            activeBgmTrack={desiredBgmTrack}
            onSaveProfile={(nextName, nextAvatarId) => {
              const clean = nextName.trim() || AVATAR_MAP[nextAvatarId]?.name || '挑战者';
              updateProfile({ nickname: clean, avatarId: nextAvatarId });
              if (firebaseUser?.emailVerified) {
                syncVerifiedProfile(firebaseUser, clean, nextAvatarId).catch((err) =>
                  console.error('Failed to sync profile to leaderboard:', err)
                );
              }
              if (onlineRoom) {
                mpClient.send({
                  type: 'room:update_profile',
                  playerName: clean,
                  avatarId: nextAvatarId,
                });
              }
            }}
            onChangeBgmEnabled={(enabled) => {
              bgm.unlock();
              updateProfile({ bgmEnabled: enabled });
            }}
            onChangeBgmVolume={(vol) => {
              bgm.unlock();
              updateProfile({ bgmVolume: vol });
            }}
            onChangeSfxEnabled={(enabled) => updateProfile({ sfxEnabled: enabled })}
            onChangeSfxVolume={(vol) => updateProfile({ sfxVolume: vol })}
            onToggleFX={() => setFxEnabled((v) => !v)}
            onBack={() => setView(lastNonSettingsView)}
          />
        )}

        {view === 'GALLERY' && (
          <BoardGalleryView
            savedBoards={savedBoards}
            onPlayBoardInMatch={(idx) => {
              navigateTo('MATCH');
              startRoundAt(idx, true);
            }}
            onOpenSandbox={(idx) => {
              switchSandboxBoard(idx);
              navigateTo('SANDBOX');
            }}
            onPlayCustomBoard={(board) => startCustomBoardMatch(board, true)}
            onOpenCustomSandbox={(board) => {
              loadSavedBoardIntoSandbox(board);
              navigateTo('SANDBOX');
            }}
            onDeleteCustomBoard={handleDeleteSavedBoard}
          />
        )}

        {view === 'RULES' && (
          <RulesView
            onStartMatch={() => navigateTo('MATCH')}
            onOpenTutorial={() => navigateTo('TUTORIAL')}
          />
        )}

        {/* ONLINE MULTIPLAYER VIEW */}
        {view === 'ONLINE' && !onlineRoom && (
          <OnlineLobbyView
            connected={wsConnected}
            playerName={playerName}
            avatarId={playerAvatarId}
            isRegistered={Boolean(firebaseUser?.emailVerified)}
            isUnverified={Boolean(firebaseUser && !firebaseUser.emailVerified)}
            onOpenAuth={() => setShowAuthModal(true)}
            onChangeName={(name) => {
              updateProfile({ nickname: name });
            }}
            onOpenSettings={openSettings}
            publicRooms={publicRooms}
            savedBoards={savedBoards}
            initialJoinCode={inviteJoinCode}
            preselectedCustomBoardId={preselectedOnlineBoardId}
            errorMsg={onlineError}
            onCreateRoom={(opts) => {
              setOnlineError(null);
              setPreselectedOnlineBoardId(null);
              const isVerified = Boolean(firebaseUser?.emailVerified);
              mpClient.send({
                type: 'lobby:create',
                playerToken: getOrCreatePlayerToken(),
                playerName: playerName.trim() || AVATAR_MAP[playerAvatarId]?.name || '房主',
                avatarId: playerAvatarId,
                isVerifiedUser: isVerified,
                userUid: isVerified && firebaseUser ? firebaseUser.uid : null,
                isPublic: opts.isPublic,
                scenario: opts.scenario,
                timerEnabled: opts.timerEnabled,
                turnSeconds: opts.turnSeconds,
                proofSeconds: opts.proofSeconds,
                startRoundIndex: opts.startRoundIndex,
                customBoard: opts.customBoard ?? null,
              });
            }}
            onJoinRoomByCode={(code) => {
              setOnlineError(null);
              const isVerified = Boolean(firebaseUser?.emailVerified);
              mpClient.send({
                type: 'lobby:join',
                roomCode: code,
                playerToken: getOrCreatePlayerToken(),
                playerName: playerName.trim() || AVATAR_MAP[playerAvatarId]?.name || '挑战者',
                avatarId: playerAvatarId,
                isVerifiedUser: isVerified,
                userUid: isVerified && firebaseUser ? firebaseUser.uid : null,
              });
            }}
            onJoinPublicRoom={(roomId) => {
              setOnlineError(null);
              const isVerified = Boolean(firebaseUser?.emailVerified);
              mpClient.send({
                type: 'lobby:join',
                roomId,
                playerToken: getOrCreatePlayerToken(),
                playerName: playerName.trim() || AVATAR_MAP[playerAvatarId]?.name || '挑战者',
                avatarId: playerAvatarId,
                isVerifiedUser: isVerified,
                userUid: isVerified && firebaseUser ? firebaseUser.uid : null,
              });
            }}
            onSpectateByCode={(code) => {
              setOnlineError(null);
              mpClient.send({
                type: 'lobby:spectate',
                roomCode: code,
              });
            }}
            onSpectatePublicRoom={(roomId) => {
              setOnlineError(null);
              mpClient.send({
                type: 'lobby:spectate',
                roomId,
              });
            }}
            onRefreshLobby={() => mpClient.send({ type: 'lobby:subscribe' })}
            onOpenSandbox={() => navigateTo('SANDBOX')}
          />
        )}

        {view === 'ONLINE' && onlineRoom && onlineRoom.phase === 'WAITING' && (
          <div className="h-full w-full flex items-center justify-center px-4 py-6 overflow-y-auto">
            <motion.div
              initial={{ scale: 0.94, y: 14, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 420, damping: 24 }}
              className="relative w-full max-w-lg p-6 rounded-[4px] chamber-panel space-y-6 text-center"
            >
              <span className="pointer-events-none absolute top-0 left-0 w-3 h-3 border-t border-l border-[#C67B5C]/70" />
              <span className="pointer-events-none absolute top-0 right-0 w-3 h-3 border-t border-r border-[#C67B5C]/70" />
              <span className="pointer-events-none absolute bottom-0 left-0 w-3 h-3 border-b border-l border-[#C67B5C]/70" />
              <span className="pointer-events-none absolute bottom-0 right-0 w-3 h-3 border-b border-r border-[#C67B5C]/70" />

              {isSpectatingOnline ? (
                <>
                  <div className="space-y-2">
                    <div className="text-[11px] font-mono-tabular tracking-[0.18em] text-[#7BC4C2] uppercase flex items-center justify-center gap-1.5">
                      <Eye className="w-3.5 h-3.5" />
                      <span>{tx('SPECTATOR MODE · 等待对局开始', 'SPECTATOR MODE · WAITING TO START', '관전 모드 · 대국 시작 대기 중')}</span>
                    </div>
                    <h2 className="text-2xl font-display font-bold text-[#F0EAE1] pt-1">
                      {tx(
                        `正在观战 ${onlineRoom.players.P1?.name ?? '房主'} 的对局室`,
                        `Spectating ${onlineRoom.players.P1?.name ?? 'Host'}'s Room`,
                        `${onlineRoom.players.P1?.name ?? '방장'}의 대국실 관전 중`
                      )}
                    </h2>
                  </div>

                  <div className="p-4 rounded-[3px] chamber-subpanel text-xs text-[#B8A79B] space-y-2">
                    <div>
                      {tx('房主', 'Host', '방장')}: {onlineRoom.players.P1?.name ?? tx('房主', 'Host', '방장')} ·{' '}
                      {onlineRoom.isPublic
                        ? tx('公开排位房间', 'Public Ranked Room', '공개 랭크방')
                        : tx('私密房间', 'Private Room', '비공개 방')}
                    </div>
                    <div className="text-[#8C7A70]">
                      {tx(
                        `挑战者加入后将自动进入实时观战画面（当前 ${onlineRoom.spectatorCount} 人观战）。`,
                        `Live spectating begins automatically once a challenger joins (${onlineRoom.spectatorCount} watching).`,
                        `도전자가 입장하면 실시간 관전이 자동으로 시작됩니다 (현재 ${onlineRoom.spectatorCount}명 관전 중).`
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => void executeOnlineLeave('LEAVE_ROOM', false)}
                    className="chamber-btn w-full py-2.5 px-4 rounded-[3px] bg-[#16110F] hover:bg-[#1E1613] border border-[#3B2B24] text-[#EFE7DC] text-sm font-semibold cursor-pointer"
                  >
                    {tx('退出观战', 'Leave Spectating', '관전 나가기')}
                  </button>
                </>
              ) : (
                <>
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-mono-tabular tracking-[0.18em] text-[#C67B5C] uppercase">
                      ◇ {onlineRoom.isPublic ? 'PUBLIC LOBBY' : 'PRIVATE ROOM'} · WAITING
                    </div>
                    {onlineRoom.roomCode ? (
                      <div className="text-4xl font-mono-tabular font-bold tracking-[0.22em] text-[#F0EAE1] pt-2">
                        {onlineRoom.roomCode}
                      </div>
                    ) : (
                      <div className="text-2xl font-display font-bold text-[#F0EAE1] pt-2">
                        {tx('公开对局室等待中', 'Waiting for Challenger...', '공개 대국실 대기 중')}
                      </div>
                    )}
                  </div>

                  <div className="p-4 rounded-[3px] chamber-subpanel text-xs text-[#B8A79B] space-y-2">
                    <div>
                      {tx('房主', 'Host', '방장')}: {onlineRoom.players.P1?.name ?? tx('你', 'You', '나')}
                      {onlineRoom.spectatorCount > 0 && (
                        <span className="ml-2 text-[#7BC4C2] font-mono-tabular">
                          · {tx(`${onlineRoom.spectatorCount} 人观战中`, `${onlineRoom.spectatorCount} watching`, `${onlineRoom.spectatorCount}명 관전 중`)}
                        </span>
                      )}
                    </div>
                    <div className="text-[#8C7A70]">
                      {onlineRoom.isPublic
                        ? tx(
                            '已公开展示在大厅供已注册玩家加入（其他玩家不会看到你的 6 位邀请码）。',
                            'Listed in the Public Lobby for verified players (your 6-char code stays hidden).',
                            '공개 로비에 게시되어 인증 플레이어가 참가할 수 있습니다 (6자리 코드는 비공개).'
                          )
                        : tx(
                            '将 6 位房间号发给好友，或点击下方一键复制直连邀请链接。',
                            'Share the 6-character code with a friend or copy the direct invite link below.',
                            '친구에게 6자리 방 코드를 공유하거나 아래 초대 링크를 복사해 보내세요.'
                          )}
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    {onlineRoom.roomCode && (
                      <button
                        type="button"
                        onClick={handleCopyInviteLink}
                        className="chamber-btn flex-1 py-2.5 px-4 rounded-[3px] bg-[#9E3E30] hover:bg-[#B24737] border border-[#C86A59] text-[#FAF5EE] font-semibold text-sm cursor-pointer"
                      >
                        {copiedInvite
                          ? tx('已复制链接 ✓', 'Link Copied ✓', '링크 복사됨 ✓')
                          : tx('复制邀请链接', 'Copy Invite Link', '초대 링크 복사')}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void executeOnlineLeave('LEAVE_ROOM', false)}
                      className={`chamber-btn ${
                        onlineRoom.roomCode ? 'px-4' : 'flex-1'
                      } py-2.5 rounded-[3px] bg-[#16110F] hover:bg-[#1E1613] border border-[#3B2B24] text-[#EFE7DC] text-sm font-semibold cursor-pointer`}
                    >
                      {tx('取消房间', 'Cancel Room', '방 취소')}
                    </button>
                  </div>
                </>
              )}
            </motion.div>
          </div>
        )}

        {view === 'ONLINE' && onlineRoom && onlineRoom.phase !== 'WAITING' && (() => {
          const op1Name = onlineRoom.players.P1?.name ?? '玩家 1';
          const op2Name = onlineRoom.players.P2?.name ?? '玩家 2';
          const op1Avatar: AvatarId =
            onlineRoom.players.P1?.avatarId ??
            (youAre === 'P1' ? playerAvatarId : DEFAULT_AVATAR_ID);
          const op2Avatar: AvatarId =
            onlineRoom.players.P2?.avatarId ??
            (youAre === 'P2' ? playerAvatarId : STORY_AI_AVATAR_ID);
          const op1Conn = onlineRoom.players.P1?.connected ?? false;
          const op2Conn = onlineRoom.players.P2?.connected ?? false;
          const p1Thinking =
            (onlineRoom.phase === 'PLAYING' && onlineRoom.activePlayer === 'P1') ||
            (onlineRoom.phase === 'PROOF' && onlineRoom.provingPlayer === 'P1') ||
            (onlineRoom.phase === 'ORDER_SELECT' &&
              (onlineRoom.previousLoser === 'P1' || !onlineRoom.previousLoser));
          const p2Thinking =
            (onlineRoom.phase === 'PLAYING' && onlineRoom.activePlayer === 'P2') ||
            (onlineRoom.phase === 'PROOF' && onlineRoom.provingPlayer === 'P2') ||
            (onlineRoom.phase === 'ORDER_SELECT' && onlineRoom.previousLoser === 'P2');
          const isMyTurnPlaying =
            onlineRoom.phase === 'PLAYING' && onlineRoom.activePlayer === youAre;
          const isMyProving =
            onlineRoom.phase === 'PROOF' && onlineRoom.provingPlayer === youAre;
          const onlineSingletons = getSingletons(onlineRoom.markers);
          const onlineReq = onlineRoom.turnCount === 0 ? 1 : 2;
          const onlineBoardMode: 'PLACE' | 'DRAW_PATH' | 'DRAW_AUX' | 'READONLY' =
            isSpectatingOnline
              ? onlineRoom.phase === 'PLAYING' && onlineAuxMode
                ? 'DRAW_AUX'
                : 'READONLY'
              : onlineRoom.phase === 'PLAYING'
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
            <div className="w-full max-w-[1580px] mx-auto h-full min-h-0 overflow-hidden flex flex-col gap-1.5 md:gap-2 px-2 py-1.5 sm:px-5 sm:py-2">
              {/* Mobile Compact Online HUD */}
              <div className="md:hidden shrink-0 flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-[4px] chamber-panel">
                <button
                  type="button"
                  onClick={() =>
                    isSpectatingOnline
                      ? void executeOnlineLeave('LEAVE_ROOM', false)
                      : requestOnlineLeave('MENU')
                  }
                  className={`min-h-[34px] px-2 rounded-[3px] border text-[11px] font-medium flex items-center gap-1 whitespace-nowrap shrink-0 ${
                    isSpectatingOnline
                      ? 'bg-[#102020] border-[#4E9F9E]/60 text-[#7BC4C2]'
                      : 'bg-[#16110F] border-[#32241E] text-[#EFE7DC]'
                  }`}
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  {isSpectatingOnline ? tx('退出观战', 'Leave', '나가기') : tx('菜单', 'Menu', '메뉴')}
                </button>

                <div className="flex items-center gap-1 min-w-0 font-mono-tabular">
                  <div
                    className={`flex items-center gap-1 px-1.5 py-0.5 rounded-[3px] border transition-colors min-w-0 ${
                      p1Thinking
                        ? 'bg-[#241812] border-[#D49B54] text-[#ECC083]'
                        : 'border-transparent text-[#A8998F]'
                    }`}
                  >
                    <PixelAvatar
                      avatarId={op1Avatar}
                      size="xs"
                      thinking={p1Thinking}
                      showThinkingBadge={false}
                    />
                    <span className="hidden min-[410px]:inline text-[11px] font-bold truncate max-w-[46px]">
                      {op1Name}
                    </span>
                  </div>
                  <span className="px-1.5 py-0.5 rounded-[2px] bg-[#0D0A09] border border-[#32241E] text-xs font-bold text-[#F0EAE1] whitespace-nowrap shrink-0">
                    {onlineRoom.scores.P1}:{onlineRoom.scores.P2}
                  </span>
                  <div
                    className={`flex items-center gap-1 px-1.5 py-0.5 rounded-[3px] border transition-colors min-w-0 ${
                      p2Thinking
                        ? 'bg-[#102020] border-[#53B6B2] text-[#7BC4C2]'
                        : 'border-transparent text-[#A8998F]'
                    }`}
                  >
                    <span className="hidden min-[410px]:inline text-[11px] font-bold truncate max-w-[46px]">
                      {op2Name}
                    </span>
                    <PixelAvatar
                      avatarId={op2Avatar}
                      size="xs"
                      thinking={p2Thinking}
                      showThinkingBadge={false}
                    />
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {(isSpectatingOnline || onlineRoom.spectatorCount > 0) && (
                    <div
                      title={tx(`当前 ${onlineRoom.spectatorCount} 人观战`, `${onlineRoom.spectatorCount} spectators`, `${onlineRoom.spectatorCount}명 관전 중`)}
                      className="px-1.5 py-1 rounded-[3px] bg-[#102020] border border-[#4E9F9E]/50 text-[#7BC4C2] font-mono-tabular text-[10px] font-bold flex items-center gap-0.5 whitespace-nowrap"
                    >
                      <Eye className="w-3 h-3" />
                      <span>{onlineRoom.spectatorCount}</span>
                    </div>
                  )}
                  <div
                    className={`px-1.5 py-1 rounded-[3px] border font-mono-tabular text-[11px] font-bold whitespace-nowrap ${
                      onlineRoom.phase === 'PROOF'
                        ? 'bg-[#2B1210] border-[#9E3E30] text-[#F1A396]'
                        : onlineRoom.remainingSeconds <= 30 && onlineRoom.timerEnabled
                          ? 'bg-[#261910] border-[#D49B54] text-[#ECC083]'
                          : 'bg-[#0D0A09] border-[#32241E] text-[#F0EAE1]'
                    }`}
                  >
                    {!onlineRoom.timerEnabled
                      ? '∞'
                      : onlineRoom.phase === 'PROOF'
                        ? `${tx('证', 'P', '증')} ${formatClock(onlineRoom.remainingSeconds)}`
                        : onlineRoom.phase === 'ORDER_SELECT' && onlineRoom.previousLoser
                          ? `${tx('选', 'O', '선')} ${formatClock(onlineRoom.remainingSeconds)}`
                          : formatClock(onlineRoom.remainingSeconds)}
                  </div>
                  <button
                    type="button"
                    onClick={toggleBGM}
                    aria-label={bgmEnabled ? tx('关闭音乐', 'Mute BGM', 'BGM 끄기') : tx('开启音乐', 'Enable BGM', 'BGM 켜기')}
                    className={`min-h-[34px] w-[32px] rounded-[3px] border flex items-center justify-center ${
                      bgmEnabled
                        ? 'bg-[#16110F] border-[#4E9F72]/60 text-[#82D1A3]'
                        : 'bg-[#0D0A09] border-[#32241E] text-[#8C7A70]'
                    }`}
                  >
                    {bgmEnabled ? (
                      <Volume2 className="w-3.5 h-3.5" />
                    ) : (
                      <VolumeX className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowMobileMenuSheet(true)}
                    aria-label={tx('对局菜单', 'Match Menu', '대국 메뉴')}
                    className="min-h-[34px] w-[32px] rounded-[3px] bg-[#16110F] border border-[#32241E] text-[#EFE7DC] flex items-center justify-center"
                  >
                    <Settings className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Desktop Online Top Arena Strip */}
              <div className="hidden md:flex shrink-0 items-center justify-between gap-2 px-3 py-1.5 rounded-[4px] chamber-panel">
                <div className="flex items-center gap-2 min-w-0">
                  <div
                    className={`flex items-center gap-2 px-2 py-0.5 rounded-[3px] border transition-all ${
                      p1Thinking
                        ? 'border-[#D49B54] bg-[#221712]'
                        : 'border-transparent bg-transparent'
                    }`}
                  >
                    <PixelAvatar avatarId={op1Avatar} size="md" thinking={p1Thinking} />
                    <div className="text-right">
                      <div className="flex items-center justify-end gap-1 text-xs">
                        {p1Thinking && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded-[2px] bg-[#D49B54] text-[#140E0A] font-mono-tabular text-[10px] font-bold">
                            {youAre === 'P1' ? tx('轮到你', 'YOUR TURN', '내 차례') : tx('行动中', 'ACTING', '진행 중')}
                          </span>
                        )}
                        <span className={p1Thinking ? 'text-[#ECC083] font-bold' : 'text-[#A8998F]'}>
                          {youAre === 'P1' ? tx('（你）', '(You) ', '(나) ') : ''}
                          {op1Name}
                          {!op1Conn && tx(' · 离线', ' · Offline', ' · 오프라인')}
                        </span>
                      </div>
                      <div className="text-lg font-mono-tabular font-bold text-[#F0EAE1] leading-tight">
                        {onlineRoom.scores.P1}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col items-center px-2.5 border-x border-[#2A1F1B] shrink-0">
                    <span className="text-[11px] text-[#8C7A70] font-mono-tabular whitespace-nowrap">
                      {onlineRoom.roomCode || tx('公开房', 'PUBLIC', '공개방')} ·{' '}
                      {onlineRoom.board.isCustom
                        ? `${tx('自制', 'Custom', '커스텀')}·R${onlineRoom.board.roundNumber}`
                        : `R${onlineRoom.board.roundNumber}/5`}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-mono-tabular font-semibold text-[#C67B5C]">
                        {onlineRoom.board.rows}×{onlineRoom.board.cols}
                      </span>
                      {(isSpectatingOnline || onlineRoom.spectatorCount > 0) && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-mono-tabular text-[#7BC4C2]">
                          <Eye className="w-3 h-3" />
                          {onlineRoom.spectatorCount}
                        </span>
                      )}
                    </div>
                  </div>

                  <div
                    className={`flex items-center gap-2 px-2 py-0.5 rounded-[3px] border transition-all ${
                      p2Thinking
                        ? 'border-[#53B6B2] bg-[#102020]'
                        : 'border-transparent bg-transparent'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-1 text-xs">
                        <span className={p2Thinking ? 'text-[#7BC4C2] font-bold' : 'text-[#A8998F]'}>
                          {op2Name}
                          {youAre === 'P2' ? tx('（你）', ' (You)', ' (나)') : ''}
                          {!op2Conn && tx(' · 离线', ' · Offline', ' · 오프라인')}
                        </span>
                        {p2Thinking && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded-[2px] bg-[#4E9F9E] text-[#0B1C1C] font-mono-tabular text-[10px] font-bold">
                            {youAre === 'P2' ? tx('轮到你', 'YOUR TURN', '내 차례') : tx('行动中', 'ACTING', '진행 중')}
                          </span>
                        )}
                      </div>
                      <div className="text-lg font-mono-tabular font-bold text-[#F0EAE1] leading-tight">
                        {onlineRoom.scores.P2}
                      </div>
                    </div>
                    <PixelAvatar avatarId={op2Avatar} size="md" thinking={p2Thinking} />
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {isSpectatingOnline && (
                    <span className="inline-flex items-center gap-1 px-2 py-1 rounded-[3px] bg-[#102020] border border-[#4E9F9E]/60 text-[#7BC4C2] text-[11px] font-semibold whitespace-nowrap">
                      <Eye className="w-3.5 h-3.5" />
                      {tx('观战模式', 'Spectating', '관전 모드')}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={toggleBGM}
                    className={`px-2 py-1 rounded-[3px] border text-[11px] font-medium flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer ${
                      bgmEnabled
                        ? 'bg-[#16110F] border-[#4E9F72]/60 text-[#82D1A3]'
                        : 'bg-[#0D0A09] border-[#2C201B] text-[#8C7A70] hover:text-[#EFE7DC]'
                    }`}
                  >
                    {bgmEnabled ? (
                      <Volume2 className="w-3.5 h-3.5" />
                    ) : (
                      <VolumeX className="w-3.5 h-3.5" />
                    )}
                    <span className="hidden lg:inline">{bgmEnabled ? tx('BGM开', 'BGM On', 'BGM 켜짐') : tx('BGM关', 'BGM Off', 'BGM 꺼짐')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFxEnabled((v) => !v)}
                    className={`px-2 py-1 rounded-[3px] border text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      fxEnabled
                        ? 'bg-[#16110F] border-[#C67B5C]/55 text-[#ECC083]'
                        : 'bg-[#0D0A09] border-[#2C201B] text-[#8C7A70]'
                    }`}
                  >
                    {fxEnabled ? tx('特效:开', 'FX:On', '효과:켬') : tx('特效:关', 'FX:Off', '효과:끔')}
                  </button>
                  {Boolean(onlineRoom.roomCode) && (
                    <button
                      type="button"
                      onClick={handleCopyInviteLink}
                      className="px-2 py-1 rounded-[3px] bg-[#16110F] border border-[#32241E] hover:border-[#6A4C3E] text-[11px] text-[#EFE7DC] whitespace-nowrap cursor-pointer"
                    >
                      {copiedInvite ? tx('已复制 ✓', 'Copied ✓', '복사됨 ✓') : tx('复制', 'Copy', '복사')}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      isSpectatingOnline
                        ? void executeOnlineLeave('LEAVE_ROOM', false)
                        : requestOnlineLeave('LEAVE_ROOM')
                    }
                    className={`px-2 py-1 rounded-[3px] border text-[11px] whitespace-nowrap cursor-pointer ${
                      isSpectatingOnline
                        ? 'bg-[#16110F] border-[#4E9F9E]/60 hover:bg-[#102020] text-[#7BC4C2]'
                        : 'bg-[#2B1210] border-[#8F3B30] hover:bg-[#3A1815] text-[#F1A396]'
                    }`}
                  >
                    {isSpectatingOnline ? tx('退出观战', 'Leave', '관전 종료') : tx('退出', 'Leave', '나가기')}
                  </button>

                  <div
                    className={`px-2.5 py-1 rounded-[3px] border font-mono-tabular text-sm font-bold whitespace-nowrap ${
                      onlineRoom.phase === 'PROOF'
                        ? 'bg-[#2B1210] border-[#9E3E30] text-[#F1A396]'
                        : onlineRoom.remainingSeconds <= 30 && onlineRoom.timerEnabled
                          ? 'bg-[#261910] border-[#D49B54] text-[#ECC083]'
                          : 'bg-[#0D0A09] border-[#32241E] text-[#F0EAE1]'
                    }`}
                  >
                    {!onlineRoom.timerEnabled
                      ? tx('无限时', 'No Limit', '무제한')
                      : onlineRoom.phase === 'PROOF'
                        ? `${tx('证明', 'Proof', '증명')} ${formatClock(onlineRoom.remainingSeconds)}`
                        : onlineRoom.phase === 'ORDER_SELECT' && onlineRoom.previousLoser
                          ? `${tx('选边', 'Order', '선택')} ${formatClock(onlineRoom.remainingSeconds)}`
                          : formatClock(onlineRoom.remainingSeconds)}
                  </div>
                </div>
              </div>

              {onlineError && (
                <div className="px-3 py-1.5 rounded-[3px] bg-[#2B1210] border border-[#8F3B30] text-xs text-[#F1A396] shrink-0">
                  {onlineError}
                </div>
              )}

              <div className="flex-1 min-h-0 flex flex-col md:grid md:grid-cols-12 gap-1.5 sm:gap-4 md:items-stretch overflow-hidden">
                {/* Online Board Centered */}
                <div className="flex-1 min-h-0 w-full md:h-full md:col-span-7 xl:col-span-8 flex flex-col items-center justify-center overflow-hidden">
                  {(() => {
                    const isMyOnlineAction =
                      !isSpectatingOnline &&
                      (isMyTurnPlaying ||
                        isMyProving ||
                        (onlineRoom.phase === 'ORDER_SELECT' &&
                          ((onlineRoom.previousLoser && onlineRoom.previousLoser === youAre) ||
                            (!onlineRoom.previousLoser && youAre === 'P1'))));
                    const oppDisplayName = youAre === 'P1' ? op2Name : op1Name;
                    const activeTurnPlayerName =
                      onlineRoom.activePlayer === 'P1' ? op1Name : op2Name;
                    const provingPlayerName =
                      onlineRoom.provingPlayer === 'P1' ? op1Name : op2Name;
                    const orderChooserName =
                      onlineRoom.previousLoser === 'P1'
                        ? op1Name
                        : onlineRoom.previousLoser === 'P2'
                          ? op2Name
                          : op1Name;
                    const spotlightSlot = (
                      <div
                        className={`w-full flex items-center justify-between gap-2 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-[3px] border transition-colors ${
                          onlineRoom.phase === 'ROUND_OVER' || onlineRoom.phase === 'MATCH_OVER'
                            ? 'bg-[#120E0C]/95 border-[#32241E] text-[#EFE7DC]'
                            : isSpectatingOnline
                              ? 'bg-[#102020]/90 border-[#4E9F9E]/60 text-[#E6F4F3]'
                              : isMyOnlineAction
                                ? 'bg-[#221712] border-[#D49B54] text-[#FAF5EE]'
                                : 'bg-[#120E0C]/95 border-[#2C201B] text-[#B8A79B]'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          {isSpectatingOnline ? (
                            <Eye className="w-3.5 h-3.5 text-[#7BC4C2] shrink-0" />
                          ) : (
                            onlineRoom.phase !== 'ROUND_OVER' &&
                            onlineRoom.phase !== 'MATCH_OVER' && (
                              <span
                                className={`text-[10px] shrink-0 ${
                                  isMyOnlineAction ? 'text-[#D49B54]' : 'text-[#53B6B2]'
                                }`}
                                aria-hidden="true"
                              >
                                ◆
                              </span>
                            )
                          )}
                          <span className="text-xs sm:text-sm font-semibold truncate">
                            {isSpectatingOnline
                              ? onlineRoom.phase === 'MATCH_OVER'
                                ? tx('观战 · 对局已结束', 'Spectating · Match Over', '관전 · 경기 종료')
                                : onlineRoom.phase === 'ROUND_OVER'
                                  ? tx(`观战 · 第 ${onlineRoom.board.roundNumber} 局结束`, `Spectating · Round ${onlineRoom.board.roundNumber} Over`, `관전 · ${onlineRoom.board.roundNumber}라운드 종료`)
                                  : onlineRoom.phase === 'PROOF'
                                    ? tx(`观战 · ${provingPlayerName} 正在现场证明...`, `Spectating · ${provingPlayerName} proving...`, `관전 · ${provingPlayerName} 증명 중...`)
                                    : onlineRoom.phase === 'ORDER_SELECT'
                                      ? onlineRoom.previousLoser
                                        ? tx(`观战 · 等待 ${orderChooserName} 选择先后手...`, `Spectating · ${orderChooserName} picking order...`, `관전 · ${orderChooserName} 선후공 선택 대기...`)
                                        : tx(`观战 · 等待 ${op1Name} 抛硬币决定先手...`, `Spectating · ${op1Name} flipping coin...`, `관전 · ${op1Name} 동전 던지기 대기...`)
                                      : tx(`观战 · 轮到 ${activeTurnPlayerName} 落子（需放 ${onlineReq} 枚）`, `Spectating · ${activeTurnPlayerName}'s turn (place ${onlineReq})`, `관전 · ${activeTurnPlayerName} 차례 (${onlineReq}개 배치)`)
                              : onlineRoom.phase === 'MATCH_OVER'
                                ? tx('对局已结束', 'Match Over', '경기 종료')
                                : onlineRoom.phase === 'ROUND_OVER'
                                  ? tx(`第 ${onlineRoom.board.roundNumber} 局结束`, `Round ${onlineRoom.board.roundNumber} Over`, `${onlineRoom.board.roundNumber}라운드 종료`)
                                  : isMyProving
                                    ? tx('轮到你现场证明', 'Your Turn to Prove', '현장 증명 차례')
                                    : onlineRoom.phase === 'PROOF'
                                      ? tx(`对方 (${oppDisplayName}) 正在证明中...`, `${oppDisplayName} is proving...`, `${oppDisplayName} 증명 중...`)
                                      : onlineRoom.phase === 'ORDER_SELECT'
                                        ? isMyOnlineAction
                                          ? tx('轮到你决定本局先后手', 'Choose Turn Order', '선후공을 선택하세요')
                                          : tx(`等待 ${oppDisplayName} 决定先后手...`, `Waiting for ${oppDisplayName} to pick order...`, `${oppDisplayName} 선후공 선택 대기 중...`)
                                        : isMyTurnPlaying
                                          ? tx(`轮到你落子（需放 ${onlineReq} 枚）`, `Your Turn (Place ${onlineReq})`, `내 차례 (${onlineReq}개 배치)`)
                                          : tx(`等待 ${oppDisplayName} 思考落子...`, `Waiting for ${oppDisplayName}...`, `${oppDisplayName} 생각 중...`)}
                          </span>
                        </div>
                        <span className="text-[11px] font-mono-tabular text-[#8C7A70] shrink-0">
                          {getBoardInfo(onlineRoom.board).name}
                        </span>
                      </div>
                    );
                    const ringCls =
                      isMyOnlineAction &&
                      onlineRoom.phase !== 'ROUND_OVER' &&
                      onlineRoom.phase !== 'MATCH_OVER'
                        ? 'ring-1 ring-[#D49B54]/80'
                        : '';
                    return (
                      <GameBoard
                        board={onlineRoom.board}
                        markers={onlineRoom.markers}
                        stagedPlacements={isSpectatingOnline ? [] : onlineStaged}
                        paths={
                          onlineRoom.phase === 'PROOF'
                            ? isMyProving
                              ? onlineProofPaths
                              : onlineRoom.proofPaths
                            : onlineRoom.phase === 'ROUND_OVER' ||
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
                          handleUpdateOnlineProofPath(id, path);
                        }}
                        onUpdateAuxPath={(id, path) =>
                          setOnlineAuxPaths((prev) => ({ ...prev, [id]: path }))
                        }
                        highlightLastMoves={onlineRoom.lastMovedCoords}
                        removableKeys={isSpectatingOnline ? undefined : onlineRemovableKeys}
                        fxEnabled={fxEnabled}
                        shakeEvent={shakeEvent}
                        mobileCompact={true}
                        desktopHeightOffsetPx={170}
                        topSlot={spotlightSlot}
                        boardRingClassName={ringCls}
                      />
                    );
                  })()}
                </div>

                {/* Online Controls Dock */}
                <div className="shrink-0 max-h-[45dvh] md:max-h-full overflow-y-auto md:self-center md:col-span-5 xl:col-span-4 pr-0.5 space-y-1.5 sm:space-y-2.5">
                  {/* Mobile 1-line Status Ticker */}
                  <div className="md:hidden px-2.5 py-1.5 rounded-[3px] chamber-panel flex items-center justify-between gap-2 text-[11px]">
                    <span className="truncate text-[#F0EAE1] font-medium">
                      {isSpectatingOnline
                        ? `${tx('观战实况', 'Live', '관전')} · ${onlineRoom.banner}`
                        : onlineRoom.phase === 'ORDER_SELECT' && onlineRoom.previousLoser
                          ? tx(
                              `请 ${onlineRoom.previousLoser === 'P1' ? op1Name : op2Name} 看盘选先后手`,
                              `${onlineRoom.previousLoser === 'P1' ? op1Name : op2Name} choosing order`,
                              `${onlineRoom.previousLoser === 'P1' ? op1Name : op2Name} 선후공 선택 중`
                            )
                          : onlineRoom.phase === 'PROOF'
                            ? onlineRoom.provingPlayer === youAre
                              ? tx('你正在证明', 'Proving...', '증명 중')
                              : tx('观战对方证明', 'Opponent proving', '상대 증명 중')
                            : `${isMyTurnPlaying ? tx('你的回合', 'Your turn', '내 차례') : tx('等待对手', 'Waiting', '대기 중')} · ${onlineRoom.banner}`}
                    </span>
                    {showMathHelper && onlineStats && (
                      <span className="shrink-0 font-mono-tabular text-[10px] text-[#A8998F]">
                        {tx('空', 'E', '빈')}:{onlineStats.emptyCount} {tx('需', 'N', '필')}:
                        <span
                          className={
                            onlineStats.minEmptyNeeded > onlineStats.emptyCount
                              ? 'text-[#E27B68] font-bold'
                              : 'text-[#ECC083]'
                          }
                        >
                          {onlineStats.minEmptyNeeded}
                        </span>
                      </span>
                    )}
                  </div>

                  {/* Desktop Status Banner */}
                  <div className="hidden md:block p-3 rounded-[4px] chamber-panel space-y-1.5">
                    <div className="flex items-center justify-between text-xs text-[#8C7A70]">
                      <span>
                        {isSpectatingOnline
                          ? onlineRoom.phase === 'PROOF'
                            ? tx(`观战实况 · ${onlineRoom.provingPlayer === 'P1' ? op1Name : op2Name} 正在证明`, `Spectating · ${onlineRoom.provingPlayer === 'P1' ? op1Name : op2Name} proving`, `관전 · ${onlineRoom.provingPlayer === 'P1' ? op1Name : op2Name} 증명 중`)
                            : onlineRoom.phase === 'ORDER_SELECT'
                              ? tx('观战实况 · 先后手决定阶段', 'Spectating · Order Selection', '관전 · 선후공 결정')
                              : tx(
                                  `观战实况 · 第 ${onlineRoom.turnCount + 1} 手 · ${onlineRoom.activePlayer === 'P1' ? op1Name : op2Name} 回合`,
                                  `Spectating · Turn ${onlineRoom.turnCount + 1} · ${onlineRoom.activePlayer === 'P1' ? op1Name : op2Name}`,
                                  `관전 · ${onlineRoom.turnCount + 1}수 · ${onlineRoom.activePlayer === 'P1' ? op1Name : op2Name}`
                                )
                          : onlineRoom.phase === 'ORDER_SELECT' && onlineRoom.previousLoser
                            ? tx(
                                `先后手决定 · 上一局败者（${onlineRoom.previousLoser === 'P1' ? op1Name : op2Name}）`,
                                `Order Select · ${onlineRoom.previousLoser === 'P1' ? op1Name : op2Name}`,
                                `선후공 결정 · ${onlineRoom.previousLoser === 'P1' ? op1Name : op2Name}`
                              )
                            : onlineRoom.phase === 'PROOF'
                              ? tx(
                                  `证明阶段 · ${onlineRoom.provingPlayer === youAre ? '由你证明' : '对方证明中'}`,
                                  `Proof Phase · ${onlineRoom.provingPlayer === youAre ? 'Your Proof' : 'Opponent Proving'}`,
                                  `증명 단계 · ${onlineRoom.provingPlayer === youAre ? '내 증명' : '상대 증명 중'}`
                                )
                              : tx(
                                  `第 ${onlineRoom.turnCount + 1} 手 · ${isMyTurnPlaying ? '你的回合' : '等待对手落子'}`,
                                  `Turn ${onlineRoom.turnCount + 1} · ${isMyTurnPlaying ? 'Your Turn' : 'Opponent Turn'}`,
                                  `${onlineRoom.turnCount + 1}수 · ${isMyTurnPlaying ? '내 차례' : '상대 차례'}`
                                )}
                      </span>
                      <span className={wsConnected ? 'text-[#82D1A3]' : 'text-[#ECC083]'}>
                        {wsConnected ? tx('实时同步中', 'Live Sync', '실시간 동기화') : tx('重连中...', 'Reconnecting...', '재연결 중...')}
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-[#F0EAE1] leading-snug font-medium">
                      {onlineRoom.banner}
                    </p>
                    {showMathHelper && onlineStats && (
                      <div className="pt-1.5 border-t border-[#2A1F1B] flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono-tabular text-[#8C7A70]">
                        <span>{tx('剩余空格：', 'Empty: ', '빈 칸: ')}{onlineStats.emptyCount}</span>
                        <span>{tx('已成对：', 'Pairs: ', '쌍: ')}{onlineStats.totalPairs}</span>
                        <span>{tx('落单：', 'Single: ', '단일: ')}{onlineStats.placedSingletons}</span>
                        <span
                          className={
                            onlineStats.minEmptyNeeded > onlineStats.emptyCount
                              ? 'text-[#E27B68] font-semibold'
                              : 'text-[#B8A79B]'
                          }
                        >
                          {tx('理论最低需格：', 'Min Needed: ', '최소 필요: ')}{onlineStats.minEmptyNeeded}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="p-2.5 sm:p-4 rounded-[4px] chamber-panel space-y-2 sm:space-y-3">
                    {onlineRoom.phase === 'ORDER_SELECT' &&
                      (isSpectatingOnline ? (
                        <div className="space-y-2.5 text-center">
                          <div className="inline-flex items-center gap-1.5 text-xs font-mono-tabular text-[#7BC4C2]">
                            <Eye className="w-3.5 h-3.5" />
                            <span>{tx('观战中 · 等待双方确定先后手', 'Spectating · Waiting for Turn Order', '관전 중 · 선후공 결정 대기')}</span>
                          </div>
                          <p className="text-xs text-[#B8A79B] leading-relaxed">
                            {onlineRoom.previousLoser
                              ? tx(
                                  `上一局败者 ${onlineRoom.previousLoser === 'P1' ? op1Name : op2Name} 正在观察第 ${onlineRoom.board.roundNumber} 局棋盘并选择先手方...`,
                                  `${onlineRoom.previousLoser === 'P1' ? op1Name : op2Name} is inspecting Round ${onlineRoom.board.roundNumber} to pick who goes first...`,
                                  `${onlineRoom.previousLoser === 'P1' ? op1Name : op2Name}님이 ${onlineRoom.board.roundNumber}라운드 보드를 보고 선후공을 고르는 중...`
                                )
                              : tx(
                                  `房主 ${op1Name} 正在通过抛硬币决定首局先手...`,
                                  `${op1Name} is flipping the coin for Round 1...`,
                                  `방장 ${op1Name}님이 1라운드 동전 던지기를 진행 중...`
                                )}
                          </p>
                          <button
                            type="button"
                            onClick={() => void executeOnlineLeave('LEAVE_ROOM', false)}
                            className="w-full py-2 px-3 rounded-[3px] bg-[#16110F] hover:bg-[#1E1613] border border-[#3B2B24] text-xs font-semibold text-[#EFE7DC] cursor-pointer"
                          >
                            {tx('退出观战', 'Leave Spectating', '관전 나가기')}
                          </button>
                        </div>
                      ) : (
                        onlineRoom.previousLoser !== null && (
                          <div className="space-y-2.5">
                            <div className="text-xs sm:text-sm text-[#EFE7DC] leading-relaxed">
                              {tx(
                                `请结合棋盘决定第 ${onlineRoom.board.roundNumber} 局先后手（败者 `,
                                `Inspect Round ${onlineRoom.board.roundNumber} and choose who goes first (`,
                                `${onlineRoom.board.roundNumber}라운드 보드를 확인하고 선공을 선택하세요 (`
                              )}
                              <span className="font-bold text-[#ECC083]">
                                {onlineRoom.previousLoser === 'P1' ? op1Name : op2Name}
                              </span>
                              {tx(' 选择）：', ' chooses):', ' 선택):')}
                            </div>
                            {onlineRoom.previousLoser !== youAre ? (
                              <div className="py-2 text-center text-xs font-mono-tabular text-[#ECC083]">
                                {tx(
                                  `等待 ${onlineRoom.previousLoser === 'P1' ? op1Name : op2Name} 看盘选边...`,
                                  `Waiting for ${onlineRoom.previousLoser === 'P1' ? op1Name : op2Name}...`,
                                  `${onlineRoom.previousLoser === 'P1' ? op1Name : op2Name} 선택 대기 중...`
                                )}
                              </div>
                            ) : (
                              <div className="grid grid-cols-2 gap-2.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    mpClient.send({ type: 'room:select_order', firstPlayer: 'P1' })
                                  }
                                  className="chamber-btn min-h-[42px] py-2.5 px-3 rounded-[3px] bg-[#D49B54] hover:bg-[#DFA965] border border-[#ECC083] text-[#140E0A] font-bold text-xs sm:text-sm cursor-pointer"
                                >
                                  {op1Name} {tx('先手', 'First', '선공')}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    mpClient.send({ type: 'room:select_order', firstPlayer: 'P2' })
                                  }
                                  className="chamber-btn min-h-[42px] py-2.5 px-3 rounded-[3px] bg-[#4E9F9E] hover:bg-[#5BB2B1] border border-[#7BC4C2] text-[#0B1C1C] font-bold text-xs sm:text-sm cursor-pointer"
                                >
                                  {op2Name} {tx('先手', 'First', '선공')}
                                </button>
                              </div>
                            )}
                          </div>
                        )
                      ))}

                    {onlineRoom.phase === 'PLAYING' &&
                      (isSpectatingOnline ? (
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#7BC4C2]">
                              <Eye className="w-3.5 h-3.5" />
                              <span>{tx('实时观战席', 'Live Spectator Seat', '실시간 관전석')}</span>
                            </div>
                            <span className="text-[11px] font-mono-tabular text-[#8C7A70]">
                              {tx(`${onlineRoom.spectatorCount} 人正在观战`, `${onlineRoom.spectatorCount} watching`, `${onlineRoom.spectatorCount}명 관전 중`)}
                            </span>
                          </div>
                          <p className="text-xs text-[#A8998F] leading-relaxed">
                            {tx(
                              '当前为只读观战视角，实时同步双方落子、计时与证明连线。你也可以在本地画草稿线推演（仅自己可见）。',
                              'Read-only live view syncing all moves, clocks, and proof paths. You can draw private local sketch lines to analyze.',
                              '실시간 관전 모드입니다. 나만 보이는 로컬 보조 스케치선으로 직접 수읽기를 해볼 수 있습니다.'
                            )}
                          </p>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setOnlineAuxMode((v) => !v)}
                              className={`px-3 py-1.5 rounded-[3px] border text-xs font-medium transition-colors cursor-pointer ${
                                onlineAuxMode
                                  ? 'bg-[#4E9F9E] border-[#7BC4C2] text-[#0B1C1C] font-semibold'
                                  : 'bg-[#16110F] border-[#32241E] text-[#A8998F] hover:text-[#FAF5EE]'
                              }`}
                            >
                              {onlineAuxMode
                                ? tx('关闭本地草稿线', 'Close Sketch', '스케치 끄기')
                                : tx('开启本地草稿线', 'Sketch Lines', '보조 스케치')}
                            </button>
                            {Object.values(onlineAuxPaths).some((p) => p && p.length > 0) && (
                              <button
                                type="button"
                                onClick={() => setOnlineAuxPaths({})}
                                className="px-2.5 py-1.5 rounded-[3px] bg-[#16110F] border border-[#32241E] hover:border-[#6A4C3E] text-[#A8998F] text-xs cursor-pointer"
                              >
                                {tx('清线', 'Clear', '지우기')}
                              </button>
                            )}
                          </div>
                          {onlineAuxMode && (
                            <MarkerTray
                              mode="SANDBOX_PLACE"
                              markers={onlineRoom.markers}
                              stagedPlacements={[]}
                              selectedColor={onlineActiveAuxColor}
                              onSelectColor={setOnlineActiveAuxColor}
                              isAuxDrawing={true}
                              fxEnabled={fxEnabled}
                            />
                          )}
                          <div className="pt-2 border-t border-[#2A1F1B]">
                            <button
                              type="button"
                              onClick={() => void executeOnlineLeave('LEAVE_ROOM', false)}
                              className="w-full min-h-[38px] py-2 px-3 rounded-[3px] bg-[#16110F] hover:bg-[#1E1613] border border-[#3B2B24] text-xs font-semibold text-[#EFE7DC] cursor-pointer"
                            >
                              {tx('退出观战', 'Leave Spectating', '관전 나가기')}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="flex flex-wrap items-center justify-between gap-1.5 sm:gap-2">
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setOnlineAuxMode(false)}
                                className={`px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-[3px] border text-xs font-medium transition-colors whitespace-nowrap ${
                                  !onlineAuxMode
                                    ? 'bg-[#D49B54] border-[#ECC083] text-[#140E0A] font-semibold'
                                    : 'bg-[#16110F] border-[#32241E] text-[#A8998F] hover:text-[#FAF5EE]'
                                }`}
                              >
                                {tx('落子', 'Place', '배치')} ({onlineStaged.length}/{onlineReq})
                              </button>
                              <button
                                type="button"
                                onClick={() => setOnlineAuxMode(true)}
                                className={`px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-[3px] border text-xs font-medium transition-colors whitespace-nowrap ${
                                  onlineAuxMode
                                    ? 'bg-[#4E9F9E] border-[#7BC4C2] text-[#0B1C1C] font-semibold'
                                    : 'bg-[#16110F] border-[#32241E] text-[#A8998F] hover:text-[#FAF5EE]'
                                }`}
                              >
                                {tx('画私密辅助线', 'Private Sketch', '비밀 보조석')}
                              </button>
                              {Object.values(onlineAuxPaths).some((p) => p && p.length > 0) && (
                                <button
                                  type="button"
                                  onClick={() => setOnlineAuxPaths({})}
                                  className="px-2 py-1 sm:py-1.5 rounded-[3px] bg-[#16110F] border border-[#32241E] hover:border-[#6A4C3E] text-[#A8998F] text-xs whitespace-nowrap"
                                >
                                  {tx('清线', 'Clear', '지우기')}
                                </button>
                              )}
                            </div>
                            <span className="hidden sm:inline text-[11px] text-[#8C7A70]">
                              {onlineAuxMode
                                ? tx('仅自己可见', 'Visible only to you', '나에게만 보임')
                                : tx('左键落子 · 右键取消', 'Click place · Right-click undo', '클릭 배치 · 우클릭 취소')}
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

                          <div className="pt-1.5 sm:pt-3 border-t border-[#2A1F1B] flex sm:flex-col items-center sm:items-stretch gap-1.5 sm:gap-2.5">
                            <div className="flex flex-1 items-center gap-1.5 sm:gap-2">
                              <button
                                type="button"
                                disabled={
                                  onlineStaged.length === 0 || !isMyTurnPlaying || onlineMovePending
                                }
                                onClick={() => setOnlineStaged([])}
                                className="min-h-[38px] sm:min-h-[42px] px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-[3px] bg-[#16110F] hover:bg-[#1E1613] border border-[#32241E] disabled:opacity-40 text-xs font-medium text-[#EFE7DC] transition-colors whitespace-nowrap"
                              >
                                {tx('撤销', 'Undo', '취소')}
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
                                className="chamber-btn flex-1 min-h-[38px] sm:min-h-[42px] py-1.5 sm:py-2.5 px-3 sm:px-4 rounded-[3px] bg-[#9E3E30] hover:bg-[#B24737] border border-[#C86A59] disabled:bg-[#1A1311] disabled:border-[#2C201B] disabled:text-[#6E5F56] text-[#FAF5EE] text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
                              >
                                {onlineMovePending
                                  ? tx('同步中...', 'Syncing...', '동기화 중...')
                                  : isMyTurnPlaying
                                    ? `${tx('确认落子', 'Confirm Move', '착수 확정')} (${onlineStaged.length}/${onlineReq})`
                                    : tx('等待对手', 'Opponent Turn', '상대 차례')}
                              </button>
                            </div>

                            {onlineRoom.turnCount > 0 && isMyTurnPlaying && !onlineMovePending && (
                              <button
                                type="button"
                                onClick={() => mpClient.send({ type: 'room:challenge' })}
                                className="min-h-[38px] sm:min-h-[42px] px-2.5 sm:px-4 py-1.5 sm:py-2.5 sm:w-full rounded-[3px] bg-[#2B1210] hover:bg-[#3A1815] border border-[#8F3B30] text-[#F1A396] text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
                              >
                                <span className="sm:hidden">{tx('不可能!', 'Bluff!', '불가능!')}</span>
                                <span className="hidden sm:inline">
                                  {tx('质疑对手无解：宣布“不可能”', 'Challenge Board: Declare "Impossible!"', '상대 의심: "불가능!" 선언')}
                                </span>
                              </button>
                            )}
                          </div>
                        </>
                      ))}

                    {onlineRoom.phase === 'PROOF' && onlineProofCheck && (
                      <>
                        <div className="flex items-center justify-between">
                          <h2 className="text-xs sm:text-sm font-display font-semibold text-[#F0EAE1]">
                            {isSpectatingOnline
                              ? tx(`正在实时观战 ${onlineRoom.provingPlayer === 'P1' ? op1Name : op2Name} 证明...`, `Watching ${onlineRoom.provingPlayer === 'P1' ? op1Name : op2Name} prove...`, `${onlineRoom.provingPlayer === 'P1' ? op1Name : op2Name} 증명 관전 중...`)
                              : isMyProving
                                ? tx('现场证明面板（≥ 6 格）', 'Live Proof Panel (≥ 6 cells)', '현장 증명 패널 (≥ 6칸)')
                                : tx('正在实时观战对方证明...', 'Watching opponent prove...', '상대 증명 지켜보는 중...')}
                          </h2>
                          <span className="text-xs font-mono-tabular text-[#8C7A70]">
                            {onlineProofCheck.validations.filter((v) => v.valid).length}/
                            {onlineProofCheck.validations.length} {tx('对完成', 'linked', '완료')}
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
                            handleUpdateOnlineProofPath(id, []);
                          }}
                          fxEnabled={fxEnabled}
                        />

                        {isMyProving && !isSpectatingOnline && (
                          <div className="pt-2 border-t border-[#2A1F1B] flex flex-wrap items-center gap-1.5 sm:gap-2">
                            {onlineRoom.proofHadSingletons && (
                              <button
                                type="button"
                                onClick={() => {
                                  const singletons = getSingletons(onlineRoom.proofInitialMarkers);
                                  const nextLocal = { ...onlineProofPathsRef.current };
                                  for (const s of singletons) {
                                    delete nextLocal[s];
                                    pendingProofColorsRef.current.delete(s);
                                  }
                                  onlineProofPathsRef.current = nextLocal;
                                  setOnlineProofPaths(nextLocal);
                                  mpClient.send({ type: 'room:proof_reset_singletons' });
                                }}
                                className="min-h-[38px] sm:min-h-[42px] px-2.5 sm:px-3 py-1.5 rounded-[3px] bg-[#221712] hover:bg-[#2C1E17] border border-[#D49B54]/60 text-xs font-semibold text-[#ECC083] transition-colors whitespace-nowrap"
                              >
                                {tx('重新摆子', 'Reset Mates', '마커 초기화')}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                pendingProofColorsRef.current.clear();
                                if (proofSyncTimerRef.current !== null) {
                                  window.clearTimeout(proofSyncTimerRef.current);
                                  proofSyncTimerRef.current = null;
                                }
                                onlineProofPathsRef.current = {};
                                setOnlineProofPaths({});
                                mpClient.send({ type: 'room:proof_clear_all' });
                              }}
                              className="min-h-[38px] sm:min-h-[42px] px-2.5 sm:px-3 py-1.5 rounded-[3px] bg-[#16110F] hover:bg-[#1E1613] border border-[#32241E] text-xs font-medium text-[#EFE7DC] transition-colors whitespace-nowrap"
                            >
                              {tx('重置连线', 'Clear Paths', '선 초기화')}
                            </button>
                            <button
                              type="button"
                              onClick={() => mpClient.send({ type: 'room:proof_concede' })}
                              className="min-h-[38px] sm:min-h-[42px] px-2.5 sm:px-3 py-1.5 rounded-[3px] bg-[#2B1210] hover:bg-[#3A1815] border border-[#8F3B30] text-xs font-medium text-[#F1A396] transition-colors whitespace-nowrap"
                            >
                              {tx('放弃', 'Concede', '포기')}
                            </button>
                            <button
                              type="button"
                              disabled={!onlineProofCheck.allValid}
                              onClick={() => {
                                flushOnlineProofPaths();
                                mpClient.send({
                                  type: 'room:proof_submit',
                                  proofPaths: onlineProofPathsRef.current,
                                });
                              }}
                              className="chamber-btn flex-1 min-h-[38px] sm:min-h-[44px] py-2 px-3 sm:px-4 rounded-[3px] bg-[#4E9F72] hover:bg-[#5BAF80] border border-[#82D1A3] disabled:bg-[#1A1311] disabled:border-[#2C201B] disabled:text-[#6E5F56] text-[#0B1C12] text-xs sm:text-sm font-bold transition-colors whitespace-nowrap"
                            >
                              {tx('提交证明', 'Submit Proof', '증명 제출')}
                            </button>
                          </div>
                        )}

                        {isSpectatingOnline && (
                          <div className="pt-2 border-t border-[#2A1F1B]">
                            <button
                              type="button"
                              onClick={() => void executeOnlineLeave('LEAVE_ROOM', false)}
                              className="w-full min-h-[38px] py-2 px-3 rounded-[3px] bg-[#16110F] hover:bg-[#1E1613] border border-[#3B2B24] text-xs font-semibold text-[#EFE7DC] cursor-pointer"
                            >
                              {tx('退出观战', 'Leave Spectating', '관전 나가기')}
                            </button>
                          </div>
                        )}
                      </>
                    )}

                    {(onlineRoom.phase === 'ROUND_OVER' || onlineRoom.phase === 'MATCH_OVER') &&
                      onlineRoom.roundResult && (
                        <div className="space-y-3">
                          <div className="p-3 sm:p-4 rounded-[3px] chamber-subpanel space-y-1.5">
                            <div className="text-xs font-mono-tabular text-[#C67B5C]">
                              {onlineRoom.phase === 'MATCH_OVER'
                                ? tx('五局三胜决战终局', 'Best-of-5 Finals Complete', '5판 3선승제 경기 종료')
                                : tx(`第 ${onlineRoom.roundResult.roundNumber} 局结束`, `Round ${onlineRoom.roundResult.roundNumber} Complete`, `${onlineRoom.roundResult.roundNumber}라운드 종료`)}
                            </div>
                            <h3 className="text-base sm:text-lg font-display font-bold text-[#F0EAE1]">
                              {onlineRoom.roundResult.winner === 'P1' ? op1Name : op2Name}{' '}
                              {tx('赢得本局（+1 分）', 'wins the round (+1 pt)', '라운드 승리 (+1점)')}
                            </h3>
                            <p className="text-xs text-[#A8998F] leading-relaxed">
                              {onlineRoom.roundResult.reason}
                            </p>
                          </div>

                          {onlineRoom.phase === 'MATCH_OVER' ? (
                            <div className="space-y-2.5">
                              <div className="p-3 sm:p-4 rounded-[3px] bg-[#221712] border border-[#D49B54]/60 text-center">
                                <div className="text-xs text-[#ECC083]">{tx('最终总冠军', 'Match Champion', '최종 우승자')}</div>
                                <div className="mt-1 text-xl sm:text-2xl font-display font-bold text-[#F0EAE1]">
                                  {onlineRoom.scores.P1 >= 3 ? op1Name : op2Name} ({onlineRoom.scores.P1} : {onlineRoom.scores.P2})
                                </div>
                              </div>
                              {!isSpectatingOnline &&
                                (lastOnlineRatingChange ? (
                                  <div className="p-2.5 rounded-[3px] chamber-subpanel flex items-center justify-between gap-2 text-xs">
                                    <span className="text-[#B8A79B]">
                                      {tx('排位结算', 'Ranked Elo', '랭크 정산')} ·{' '}
                                      {(() => {
                                        const ri = getRankInfo(lastOnlineRatingChange.ratingAfter);
                                        const tn = getRankTierName(ri.tier.id, ri.tier.name);
                                        return ri.division ? `${tn} ${ri.division}` : tn;
                                      })()}
                                    </span>
                                    <span
                                      className={`font-mono-tabular font-bold ${
                                        lastOnlineRatingChange.delta >= 0
                                          ? 'text-[#82D1A3]'
                                          : 'text-[#E27B68]'
                                      }`}
                                    >
                                      {lastOnlineRatingChange.delta >= 0
                                        ? `+${lastOnlineRatingChange.delta}`
                                        : lastOnlineRatingChange.delta}{' '}
                                      ({lastOnlineRatingChange.ratingAfter})
                                    </span>
                                  </div>
                                ) : (
                                  !firebaseUser?.emailVerified && (
                                    <button
                                      type="button"
                                      onClick={() => setShowAuthModal(true)}
                                      className="w-full py-1.5 px-3 rounded-[3px] bg-[#16110F] border border-[#32241E] hover:border-[#C67B5C] text-[11px] text-[#D49B54] cursor-pointer"
                                    >
                                      {tx(
                                        '邮箱验证登录后，联机战绩将自动计入全服排行榜 →',
                                        'Sign in with a verified email to record ranked Elo →',
                                        '이메일 인증 로그인 시 온라인 전적이 글로벌 랭킹에 기록됩니다 →'
                                      )}
                                    </button>
                                  )
                                ))}
                              {isSpectatingOnline ? (
                                <button
                                  type="button"
                                  onClick={() => void executeOnlineLeave('LEAVE_ROOM', false)}
                                  className="chamber-btn w-full py-2.5 px-4 rounded-[3px] bg-[#16110F] hover:bg-[#1E1613] border border-[#3B2B24] text-[#EFE7DC] font-semibold text-sm transition-colors cursor-pointer"
                                >
                                  {tx('退出观战', 'Leave Spectating', '관전 나가기')}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => mpClient.send({ type: 'room:rematch' })}
                                  className="chamber-btn w-full py-2.5 px-4 rounded-[3px] bg-[#9E3E30] hover:bg-[#B24737] border border-[#C86A59] text-[#FAF5EE] font-semibold text-sm transition-colors cursor-pointer"
                                >
                                  {tx('再战一轮五局三胜', 'Rematch (Best of 5)', '다시 대국 (5판 3선승)')}
                                </button>
                              )}
                            </div>
                          ) : isSpectatingOnline ? (
                            <div className="space-y-2">
                              <div className="py-2 text-center text-xs font-mono-tabular text-[#7BC4C2]">
                                {tx(
                                  `等待对局双方揭晓第 ${onlineRoom.roundIndex + 2} 局棋盘...`,
                                  `Waiting for players to reveal Round ${onlineRoom.roundIndex + 2}...`,
                                  `양측의 ${onlineRoom.roundIndex + 2}라운드 보드 공개 대기 중...`
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() => void executeOnlineLeave('LEAVE_ROOM', false)}
                                className="w-full py-2 px-3 rounded-[3px] bg-[#16110F] hover:bg-[#1E1613] border border-[#3B2B24] text-xs font-semibold text-[#EFE7DC] cursor-pointer"
                              >
                                {tx('退出观战', 'Leave Spectating', '관전 나가기')}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => mpClient.send({ type: 'room:next_round' })}
                              className="chamber-btn w-full py-2.5 px-4 rounded-[3px] bg-[#9E3E30] hover:bg-[#B24737] border border-[#C86A59] text-[#FAF5EE] font-semibold text-sm transition-colors cursor-pointer"
                            >
                              {tx(`揭晓第 ${onlineRoom.roundIndex + 2} 局棋盘`, `Reveal Round ${onlineRoom.roundIndex + 2} Board`, `${onlineRoom.roundIndex + 2}라운드 보드 공개`)}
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
          <div className="w-full max-w-[1580px] mx-auto h-full min-h-0 overflow-hidden flex flex-col md:grid md:grid-cols-12 gap-1.5 sm:gap-4 px-2 py-1.5 sm:px-5 sm:py-2 md:items-stretch">
            {/* Mobile Compact Sandbox HUD */}
            <div className="md:hidden shrink-0 flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[4px] chamber-panel">
              <button
                type="button"
                onClick={() => setView('MENU')}
                className="min-h-[34px] px-2 rounded-[3px] bg-[#16110F] border border-[#32241E] text-[11px] font-medium text-[#EFE7DC] flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                {tx('菜单', 'Menu', '메뉴')}
              </button>

              <div className="min-w-0 text-center">
                <div className="text-xs font-semibold text-[#ECC083] truncate">
                  {getBoardInfo(sandboxBoard).name}
                </div>
                <div className="text-[10px] font-mono-tabular text-[#8C7A70]">
                  {sandboxBoard.rows}×{sandboxBoard.cols} · {tx('空', 'E', '빈')}{sandboxStats.playable - sandboxStats.totalMarkers} · {tx('子', 'P', '말')}{sandboxStats.totalMarkers}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowMobileMenuSheet(true)}
                className="min-h-[34px] px-2.5 rounded-[3px] bg-[#16110F] border border-[#32241E] text-[11px] font-medium text-[#EFE7DC] flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <Settings className="w-3.5 h-3.5" />
                {tx('尺寸/盘面', 'Board', '크기/보드')}
              </button>
            </div>

            <div className="flex-1 min-h-0 w-full md:h-full md:col-span-7 xl:col-span-8 flex flex-col items-center gap-1.5 overflow-hidden">
              <div className="hidden md:flex shrink-0 w-full flex-wrap items-center justify-between gap-2">
                <div className="text-xs sm:text-sm font-display font-semibold text-[#ECC083]">
                  {getBoardInfo(sandboxBoard).name}
                </div>
                <div className="text-[11px] font-mono-tabular text-[#A8998F]">
                  {sandboxBoard.rows}×{sandboxBoard.cols} · {tx('可走', 'Cells', '가용')} {sandboxStats.playable} · {tx('筹码', 'Tokens', '마커')}{' '}
                  {sandboxStats.totalMarkers} ({sandboxStats.singletons} {tx('落单', 'single', '단일')})
                </div>
              </div>

              <div className="hidden md:flex shrink-0 flex-wrap items-center justify-center gap-1 p-1 bg-[#100C0A] rounded-[3px] border border-[#2C201B]">
                {BOARD_PRESETS.map((b, idx) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => switchSandboxBoard(idx)}
                    className={`px-2.5 py-1 text-[11px] font-mono-tabular rounded-[2px] transition-colors whitespace-nowrap ${
                      sandboxBoardIdx === idx
                        ? 'bg-[#D49B54] text-[#140E0A] font-semibold'
                        : 'text-[#A8998F] hover:text-[#FAF5EE]'
                    }`}
                  >
                    {tx(`第 ${b.roundNumber} 局`, `Round ${b.roundNumber}`, `${b.roundNumber}라운드`)}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => applySandboxDimensions(customRows, customCols, false)}
                  className={`px-2.5 py-1 text-[11px] font-mono-tabular rounded-[2px] transition-colors whitespace-nowrap ${
                    sandboxBoardIdx === -1
                      ? 'bg-[#4E9F9E] text-[#0B1C1C] font-semibold'
                      : 'text-[#A8998F] hover:text-[#FAF5EE]'
                  }`}
                >
                  {tx('自定义', 'Custom', '커스텀')} ({customRows}×{customCols})
                </button>
              </div>

              {/* Desktop Custom Dimensions Bar (up to 15x15) */}
              <div className="hidden md:flex shrink-0 w-full px-2.5 py-1.5 rounded-[3px] chamber-subpanel flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-mono-tabular text-[11px] tracking-wider text-[#C67B5C]">
                  DIMENSIONS (4–15)
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <label className="flex items-center gap-1 text-[#B8A79B]">
                    <span>{tx('行', 'R', '행')}</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={4}
                      max={15}
                      value={customRows}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setCustomRows(Number.isNaN(v) ? 4 : Math.max(4, Math.min(15, v)));
                      }}
                      className="w-11 min-h-[30px] px-1 py-0.5 rounded-[2px] bg-[#0D0A09] border border-[#32241E] text-center font-mono-tabular text-[#F0EAE1]"
                    />
                  </label>
                  <span className="text-[#7D6E65]">×</span>
                  <label className="flex items-center gap-1 text-[#B8A79B]">
                    <span>{tx('列', 'C', '열')}</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={4}
                      max={15}
                      value={customCols}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setCustomCols(Number.isNaN(v) ? 4 : Math.max(4, Math.min(15, v)));
                      }}
                      className="w-11 min-h-[30px] px-1 py-0.5 rounded-[2px] bg-[#0D0A09] border border-[#32241E] text-center font-mono-tabular text-[#F0EAE1]"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => applySandboxDimensions(customRows, customCols, false)}
                    className="chamber-btn min-h-[30px] px-2.5 py-0.5 rounded-[3px] bg-[#4E9F9E] hover:bg-[#5BB2B1] border border-[#7BC4C2] text-[#0B1C1C] font-bold text-[11px] whitespace-nowrap cursor-pointer"
                  >
                    {tx('应用尺寸', 'Resize', '크기 적용')}
                  </button>
                  <button
                    type="button"
                    onClick={() => applySandboxDimensions(customRows, customCols, true)}
                    className="chamber-btn min-h-[30px] px-2.5 py-0.5 rounded-[3px] bg-[#16110F] hover:bg-[#1E1613] border border-[#3B2B24] text-[#EFE7DC] font-semibold text-[11px] whitespace-nowrap cursor-pointer"
                  >
                    {tx('新建空盘', 'Blank Board', '빈 보드')}
                  </button>
                </div>
              </div>

              <div className="flex-1 min-h-0 w-full flex items-center justify-center overflow-hidden">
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
                  mobileCompact={true}
                  desktopHeightOffsetPx={215}
                />
              </div>
            </div>

            <div className="shrink-0 max-h-[46dvh] md:max-h-full overflow-y-auto md:self-center md:col-span-5 xl:col-span-4 pr-0.5 space-y-2 sm:space-y-2.5">
              <div className="p-2.5 sm:p-4 rounded-[4px] chamber-panel space-y-2 sm:space-y-2.5">
                <div className="hidden md:block text-[11px] text-[#A8998F]">
                  {tx(
                    '手牌笔刷（点击放子 · 长按/右键擦除 · 可切换“画辅助线”拖拽）',
                    'Brush tools (click to place · right-click to erase · switch to Sketch to drag)',
                    '브러시 도구 (클릭 배치 · 우클릭 지우기 · 보조석 모드로 드래그)'
                  )}
                </div>

                <div className="grid grid-cols-6 sm:flex sm:flex-wrap items-center gap-1 sm:gap-2">
                  <button
                    type="button"
                    onClick={() => setSandboxTool('PLACE')}
                    className={`px-1 sm:px-3 py-1 sm:py-1.5 rounded-[3px] border text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap ${
                      sandboxTool === 'PLACE'
                        ? 'bg-[#D49B54] border-[#ECC083] text-[#140E0A] font-semibold'
                        : 'bg-[#16110F] border-[#32241E] text-[#B8A79B] hover:border-[#6A4C3E]'
                    }`}
                  >
                    <span className="sm:hidden">{tx('摆子', 'Put', '배치')}</span>
                    <span className="hidden sm:inline">{tx('摆子模式', 'Place', '배치 모드')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSandboxTool('AUX')}
                    className={`px-1 sm:px-3 py-1 sm:py-1.5 rounded-[3px] border text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap ${
                      sandboxTool === 'AUX'
                        ? 'bg-[#4E9F9E] border-[#7BC4C2] text-[#0B1C1C] font-semibold'
                        : 'bg-[#16110F] border-[#32241E] text-[#B8A79B] hover:border-[#6A4C3E]'
                    }`}
                  >
                    <span className="sm:hidden">{tx('辅助', 'Aux', '보조')}</span>
                    <span className="hidden sm:inline">{tx('画辅助线', 'Sketch', '보조선')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSandboxAuxPaths({})}
                    className="px-1 sm:px-3 py-1 sm:py-1.5 rounded-[3px] bg-[#16110F] border border-[#32241E] hover:border-[#6A4C3E] text-[#B8A79B] text-[11px] sm:text-xs font-medium whitespace-nowrap"
                  >
                    <span className="sm:hidden">{tx('清线', 'Clr', '지움')}</span>
                    <span className="hidden sm:inline">{tx('清辅助线', 'Clear Sketch', '보조선 지우기')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSandboxTool('WALL')}
                    className={`px-1 sm:px-3 py-1 sm:py-1.5 rounded-[3px] border text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap ${
                      sandboxTool === 'WALL'
                        ? 'bg-[#EFE7DC] border-[#FAF5EE] text-[#140E0A] font-semibold'
                        : 'bg-[#16110F] border-[#32241E] text-[#B8A79B] hover:border-[#6A4C3E]'
                    }`}
                  >
                    <span className="sm:hidden">{tx('墙', 'Wall', '벽')}</span>
                    <span className="hidden sm:inline">{tx('障碍墙', 'Wall', '장벽')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSandboxTool('ERASER')}
                    className={`px-1 sm:px-3 py-1 sm:py-1.5 rounded-[3px] border text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap ${
                      sandboxTool === 'ERASER'
                        ? 'bg-[#9E3E30] border-[#C86A59] text-[#FAF5EE] font-semibold'
                        : 'bg-[#16110F] border-[#32241E] text-[#B8A79B] hover:border-[#6A4C3E]'
                    }`}
                  >
                    <span className="sm:hidden">{tx('擦', 'Del', '지우')}</span>
                    <span className="hidden sm:inline">{tx('橡皮擦', 'Eraser', '지우개')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSandboxTool('DRAW')}
                    className={`px-1 sm:px-3 py-1 sm:py-1.5 rounded-[3px] border text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap ${
                      sandboxTool === 'DRAW'
                        ? 'bg-[#4E9F72] border-[#82D1A3] text-[#0B1C12] font-semibold'
                        : 'bg-[#16110F] border-[#32241E] text-[#B8A79B] hover:border-[#6A4C3E]'
                    }`}
                  >
                    <span className="sm:hidden">{tx('连线', 'Link', '연결')}</span>
                    <span className="hidden sm:inline">{tx('正式连线', 'Draw Link', '공식 연결')}</span>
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

                <div className="flex flex-wrap items-center gap-2 pt-1.5 sm:pt-2 border-t border-[#2A1F1B]">
                  <button
                    type="button"
                    onClick={handleRunSandboxSolver}
                    className="chamber-btn flex-1 min-h-[38px] sm:min-h-[42px] py-2 px-3 sm:px-4 rounded-[3px] bg-[#9E3E30] hover:bg-[#B24737] border border-[#C86A59] text-[#FAF5EE] text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {tx('运行精确求解验证', 'Run Exact Solver', '정밀 해법 검증 실행')}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSaveSandboxBoard()}
                    className="md:hidden min-h-[38px] py-2 px-3 rounded-[3px] bg-[#4E9F72] hover:bg-[#5BAF80] border border-[#82D1A3] text-[#0B1C12] text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {tx('保存棋盘', 'Save', '저장')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (sandboxBoardIdx === -1) {
                        applySandboxDimensions(customRows, customCols, true);
                      } else if (sandboxBoardIdx === -2) {
                        const existing = savedBoards.find((b) => b.id === sandboxBoard.id);
                        if (existing) loadSavedBoardIntoSandbox(existing);
                        else applySandboxDimensions(customRows, customCols, true);
                      } else {
                        switchSandboxBoard(sandboxBoardIdx);
                      }
                    }}
                    className="min-h-[38px] sm:min-h-[42px] py-2 px-3 sm:px-4 rounded-[3px] bg-[#16110F] hover:bg-[#1E1613] border border-[#32241E] text-[#EFE7DC] text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {tx('重置棋盘', 'Reset', '초기화')}
                  </button>
                </div>

                {/* Desktop Save & Saved Custom Boards Manager */}
                <div className="hidden md:block pt-2 border-t border-[#2A1F1B] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono-tabular text-[#82D1A3]">
                      {tx('ARCHIVE · 保存为自制棋盘 (可用于联机/对战)', 'ARCHIVE · SAVE CUSTOM BOARD', 'ARCHIVE · 커스텀 보드 저장')}
                    </span>
                    <span className="text-[11px] font-mono-tabular text-[#8C7A70]">
                      {savedBoards.length}/30
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      maxLength={28}
                      value={sandboxBoardName}
                      onChange={(e) => setSandboxBoardName(e.target.value)}
                      placeholder={tx(
                        `棋盘名称 (默认 ${sandboxBoard.rows}×${sandboxBoard.cols})`,
                        `Board name (default ${sandboxBoard.rows}×${sandboxBoard.cols})`,
                        `보드 이름 (기본 ${sandboxBoard.rows}×${sandboxBoard.cols})`
                      )}
                      className="flex-1 min-w-0 min-h-[34px] px-2.5 py-1 rounded-[3px] bg-[#0D0A09] border border-[#32241E] focus:border-[#C67B5C] focus:outline-none text-xs text-[#F0EAE1] placeholder:text-[#6E5F56]"
                    />
                    <button
                      type="button"
                      onClick={() => handleSaveSandboxBoard()}
                      className="chamber-btn min-h-[34px] px-3 py-1 rounded-[3px] bg-[#4E9F72] hover:bg-[#5BAF80] border border-[#82D1A3] text-[#0B1C12] text-xs font-bold whitespace-nowrap cursor-pointer"
                    >
                      {tx('保存', 'Save', '저장')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const saved = handleSaveSandboxBoard();
                        if (saved) {
                          setPreselectedOnlineBoardId(saved.id);
                          setView('ONLINE');
                        }
                      }}
                      className="chamber-btn min-h-[34px] px-2.5 py-1 rounded-[3px] bg-[#4E9F9E] hover:bg-[#5BB2B1] border border-[#7BC4C2] text-[#0B1C1C] text-xs font-bold whitespace-nowrap cursor-pointer"
                    >
                      {tx('保存并建房', 'Save & Host', '저장 후 방생성')}
                    </button>
                  </div>

                  {savedBoards.length > 0 && (
                    <div className="space-y-1">
                      <div className="max-h-24 overflow-y-auto space-y-1 pr-0.5">
                        {savedBoards.map((b) => {
                          const isCurrent = sandboxBoard.id === b.id && sandboxBoardIdx === -2;
                          return (
                            <div
                              key={b.id}
                              className={`flex items-center justify-between gap-2 px-2 py-1 rounded-[3px] border text-xs ${
                                isCurrent
                                  ? 'bg-[#12241A] border-[#4E9F72]/70 text-[#82D1A3]'
                                  : 'bg-[#0D0A09] border-[#2C201B] text-[#B8A79B]'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => loadSavedBoardIntoSandbox(b)}
                                className="flex-1 min-w-0 text-left flex items-center justify-between gap-2 hover:text-[#FAF5EE] cursor-pointer"
                              >
                                <span className="truncate font-medium">{b.name}</span>
                                <span className="font-mono-tabular text-[11px] text-[#8C7A70] shrink-0">
                                  {b.rows}×{b.cols} · {b.initialMarkers.length}{tx('子', 'p', '개')}
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() => startCustomBoardMatch(b, true)}
                                className="px-2 py-0.5 rounded-[2px] bg-[#221712] hover:bg-[#2F1F18] border border-[#D49B54]/40 text-[#ECC083] text-[11px] font-semibold shrink-0 cursor-pointer"
                              >
                                {tx('对战', 'Play', '대전')}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteSavedBoard(b.id)}
                                className="px-1.5 py-0.5 rounded-[2px] bg-[#2B1210] hover:bg-[#3A1815] border border-[#8F3B30]/60 text-[#F1A396] text-[11px] shrink-0 cursor-pointer"
                              >
                                {tx('删', '×', '삭제')}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {sandboxReport && (
                  <div
                    className={`px-3 py-2 sm:p-3.5 rounded-[3px] border text-xs space-y-1 ${
                      sandboxReport.status === 'SOLVABLE'
                        ? 'bg-[#112219] border-[#4E9F72]/60 text-[#82D1A3]'
                        : sandboxReport.status === 'IMPOSSIBLE'
                          ? 'bg-[#2B1210] border-[#8F3B30] text-[#F1A396]'
                          : 'bg-[#221712] border-[#D49B54]/60 text-[#ECC083]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-xs sm:text-sm truncate">
                        {sandboxReport.status === 'SOLVABLE'
                          ? tx('判定结果：存在合法全局解', 'Verdict: Valid Solution Found', '판정: 합법 전체 해 존재')
                          : sandboxReport.status === 'IMPOSSIBLE'
                            ? tx('判定结果：确定无解（不可能）', 'Verdict: Unsolvable (Impossible)', '판정: 해 없음 (불가능)')
                            : tx('判定结果：搜索超预算', 'Verdict: Search Budget Exceeded', '판정: 탐색 시간 초과')}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSandboxReport(null)}
                        className="md:hidden text-[#A8998F] hover:text-[#FAF5EE] px-1"
                      >
                        ✕
                      </button>
                    </div>
                    <p className="hidden md:block opacity-90 leading-relaxed">{sandboxReport.reason}</p>
                    <div className="font-mono-tabular text-[11px] opacity-80">
                      {tx('空格：', 'Empty: ', '빈 칸: ')}{sandboxReport.emptyCount} · {tx('理论需：', 'Min Required: ', '최소 필요: ')}{sandboxReport.minRequiredEmpty}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* LOCAL / STORY MODE MATCH VIEW */}
        {view === 'MATCH' && (() => {
          const localP1Avatar = playerAvatarId;
          const localP2Avatar: AvatarId =
            opponentType === 'AI'
              ? STORY_AI_AVATAR_ID
              : playerAvatarId === 'ha-seok-jin'
                ? 'jung-hyun-gyu'
                : 'ha-seok-jin';
          const localP1Thinking =
            (phase === 'PLAYING' && activePlayer === 'P1') ||
            (phase === 'PROOF' && provingPlayer === 'P1') ||
            (phase === 'ORDER_SELECT' && previousLoser === 'P1');
          const localP2Thinking =
            (phase === 'PLAYING' && activePlayer === 'P2') ||
            (phase === 'PROOF' && provingPlayer === 'P2') ||
            (phase === 'ORDER_SELECT' && previousLoser === 'P2') ||
            aiThinking;

          return (
          <div className="w-full max-w-[1580px] mx-auto h-full min-h-0 overflow-hidden flex flex-col gap-1.5 md:gap-2 px-2 py-1.5 sm:px-5 sm:py-2">
            {/* Mobile Compact Match HUD */}
            <div className="md:hidden shrink-0 flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-[4px] chamber-panel">
              <button
                type="button"
                onClick={() => navigateTo('MENU')}
                className="min-h-[34px] px-2 rounded-[3px] bg-[#16110F] border border-[#32241E] text-[11px] font-medium text-[#EFE7DC] flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                {tx('菜单', 'Menu', '메뉴')}
              </button>

              <div className="flex items-center gap-1 min-w-0 font-mono-tabular">
                <div
                  className={`flex items-center gap-1 px-1.5 py-0.5 rounded-[3px] border transition-colors min-w-0 ${
                    localP1Thinking
                      ? 'bg-[#241812] border-[#D49B54] text-[#ECC083]'
                      : 'border-transparent text-[#A8998F]'
                  }`}
                >
                  <PixelAvatar
                    avatarId={localP1Avatar}
                    size="xs"
                    thinking={localP1Thinking}
                    showThinkingBadge={false}
                  />
                  <span className="hidden min-[410px]:inline text-[11px] font-bold truncate max-w-[46px]">
                    {p1Name}
                  </span>
                </div>
                <span className="px-1.5 py-0.5 rounded-[2px] bg-[#0D0A09] border border-[#32241E] text-xs font-bold text-[#F0EAE1] whitespace-nowrap shrink-0">
                  {scores.P1}:{scores.P2}
                </span>
                <div
                  className={`flex items-center gap-1 px-1.5 py-0.5 rounded-[3px] border transition-colors min-w-0 ${
                    localP2Thinking
                      ? 'bg-[#102020] border-[#53B6B2] text-[#7BC4C2]'
                      : 'border-transparent text-[#A8998F]'
                  }`}
                >
                  <span className="hidden min-[410px]:inline text-[11px] font-bold truncate max-w-[48px]">
                    {p2Name.replace(' (AI)', '')}
                  </span>
                  <PixelAvatar
                    avatarId={localP2Avatar}
                    size="xs"
                    thinking={localP2Thinking}
                    showThinkingBadge={false}
                  />
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <div
                  className={`px-1.5 py-1 rounded-[3px] border font-mono-tabular text-[11px] font-bold whitespace-nowrap ${
                    phase === 'PROOF'
                      ? 'bg-[#2B1210] border-[#9E3E30] text-[#F1A396]'
                      : (phase === 'ORDER_SELECT' && previousLoser !== null
                            ? orderTimer <= 30
                            : turnTimer <= 30) && timerEnabled
                        ? 'bg-[#261910] border-[#D49B54] text-[#ECC083]'
                        : 'bg-[#0D0A09] border-[#32241E] text-[#F0EAE1]'
                  }`}
                >
                  {!timerEnabled
                    ? '∞'
                    : phase === 'PROOF'
                      ? `${tx('证', 'P', '증')} ${formatClock(proofTimer)}`
                      : phase === 'ORDER_SELECT' && previousLoser !== null
                        ? `${tx('选', 'O', '선')} ${formatClock(orderTimer)}`
                        : formatClock(turnTimer)}
                </div>
                <button
                  type="button"
                  onClick={toggleBGM}
                  aria-label={bgmEnabled ? tx('关闭音乐', 'Mute music', '음악 끄기') : tx('开启音乐', 'Unmute music', '음악 켜기')}
                  className={`min-h-[34px] w-[32px] rounded-[3px] border flex items-center justify-center ${
                    bgmEnabled
                      ? 'bg-[#16110F] border-[#4E9F72]/60 text-[#82D1A3]'
                      : 'bg-[#0D0A09] border-[#32241E] text-[#8C7A70]'
                  }`}
                >
                  {bgmEnabled ? (
                    <Volume2 className="w-3.5 h-3.5" />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setShowMobileMenuSheet(true)}
                  aria-label={tx('对局设置与菜单', 'Match settings & menu', '대국 설정 및 메뉴')}
                  className="min-h-[34px] w-[32px] rounded-[3px] bg-[#16110F] border border-[#32241E] text-[#EFE7DC] flex items-center justify-center"
                >
                  <Settings className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Desktop Top Arena Strip */}
            <div className="hidden md:flex shrink-0 items-center justify-between gap-2 px-3 py-1.5 rounded-[4px] chamber-panel">
              <div className="flex items-center gap-2 min-w-0">
                <div
                  className={`flex items-center gap-2 px-2 py-0.5 rounded-[3px] border transition-all ${
                    localP1Thinking
                      ? 'border-[#D49B54] bg-[#221712]'
                      : 'border-transparent bg-transparent'
                  }`}
                >
                  <PixelAvatar avatarId={localP1Avatar} size="md" thinking={localP1Thinking} />
                  <div className="text-right">
                    <div className="flex items-center justify-end gap-1 text-xs">
                      {localP1Thinking && (
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded-[2px] bg-[#D49B54] text-[#140E0A] font-mono-tabular text-[10px] font-bold">
                          {tx('回合', 'TURN', '차례')}
                        </span>
                      )}
                      <span className={localP1Thinking ? 'text-[#ECC083] font-bold' : 'text-[#A8998F]'}>
                        {p1Name}
                      </span>
                    </div>
                    <div className="text-lg font-mono-tabular font-bold text-[#F0EAE1] leading-tight">
                      {scores.P1}
                    </div>
                  </div>
                </div>

                <div className="flex flex-col items-center px-2.5 border-x border-[#2A1F1B] shrink-0">
                  <span className="text-[11px] text-[#8C7A70] font-mono-tabular whitespace-nowrap">
                    {opponentType === 'AI' ? tx('故事 · ', 'Story · ', '스토리 · ') : ''}
                    {tx(
                      `第 ${currentBoard.roundNumber}/5 局`,
                      `Round ${currentBoard.roundNumber}/5`,
                      `${currentBoard.roundNumber}/5 라운드`
                    )}{' '}
                    ·{' '}
                    <span className="text-[#C67B5C] font-semibold">
                      {currentBoard.rows}×{currentBoard.cols}
                    </span>
                  </span>
                  <div className="hidden lg:flex items-center gap-1 text-[10px] font-mono-tabular text-[#8C7A70] mt-0.5">
                    {BOARD_PRESETS.map((b, i) => {
                      const past = roundHistory.find((h) => h.roundNumber === b.roundNumber);
                      const isCurrent = i === roundIndex;
                      return (
                        <span
                          key={b.id}
                          className={`px-1 py-0.5 rounded-[2px] border whitespace-nowrap ${
                            isCurrent
                              ? 'bg-[#221712] border-[#D49B54]/70 text-[#ECC083] font-semibold'
                              : past
                                ? 'bg-[#16110F] border-[#32241E] text-[#EFE7DC]'
                                : 'bg-[#0D0A09] border-[#251B17] text-[#6E5F56]'
                          }`}
                        >
                          R{b.roundNumber}
                          {past ? (past.winner === 'P1' ? `·${p1Name[0]}` : `·${p2Name[0]}`) : ''}
                        </span>
                      );
                    })}
                  </div>
                </div>

                <div
                  className={`flex items-center gap-2 px-2 py-0.5 rounded-[3px] border transition-all ${
                    localP2Thinking
                      ? 'border-[#53B6B2] bg-[#102020]'
                      : 'border-transparent bg-transparent'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-1 text-xs">
                      <span className={localP2Thinking ? 'text-[#7BC4C2] font-bold' : 'text-[#A8998F]'}>
                        {p2Name}
                      </span>
                      {localP2Thinking && (
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded-[2px] bg-[#4E9F9E] text-[#0B1C1C] font-mono-tabular text-[10px] font-bold">
                          {opponentType === 'AI' ? tx('推演', 'AI', '추론') : tx('回合', 'TURN', '차례')}
                        </span>
                      )}
                    </div>
                    <div className="text-lg font-mono-tabular font-bold text-[#F0EAE1] leading-tight">
                      {scores.P2}
                    </div>
                  </div>
                  <PixelAvatar avatarId={localP2Avatar} size="md" thinking={localP2Thinking} />
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={toggleBGM}
                  className={`px-2 py-1 rounded-[3px] border text-[11px] font-medium flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer ${
                    bgmEnabled
                      ? 'bg-[#16110F] border-[#4E9F72]/60 text-[#82D1A3]'
                      : 'bg-[#0D0A09] border-[#2C201B] text-[#8C7A70] hover:text-[#EFE7DC]'
                  }`}
                >
                  {bgmEnabled ? (
                    <Volume2 className="w-3.5 h-3.5" />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5" />
                  )}
                  <span className="hidden lg:inline">{bgmEnabled ? 'BGM' : tx('静音', 'Mute', '음소거')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFxEnabled((v) => !v)}
                  className={`px-2 py-1 rounded-[3px] border text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    fxEnabled
                      ? 'bg-[#16110F] border-[#C67B5C]/55 text-[#ECC083]'
                      : 'bg-[#0D0A09] border-[#2C201B] text-[#8C7A70] hover:text-[#EFE7DC]'
                  }`}
                >
                  {fxEnabled ? tx('特效:开', 'FX: On', '효과:켜짐') : tx('特效:关', 'FX: Off', '효과:꺼짐')}
                </button>
                <button
                  type="button"
                  onClick={() => setShowMathHelper((v) => !v)}
                  className={`px-2 py-1 rounded-[3px] border text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    showMathHelper
                      ? 'bg-[#16110F] border-[#3B2B24] text-[#EFE7DC]'
                      : 'bg-[#0D0A09] border-[#2C201B] text-[#8C7A70] hover:text-[#EFE7DC]'
                  }`}
                >
                  {showMathHelper ? tx('算术:开', 'Math: On', '계산:켜짐') : tx('算术:关', 'Math: Off', '계산:꺼짐')}
                </button>
                <button
                  type="button"
                  onClick={() => setTimerEnabled((v) => !v)}
                  className={`px-2 py-1 rounded-[3px] border text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    timerEnabled
                      ? 'bg-[#16110F] border-[#3B2B24] text-[#EFE7DC]'
                      : 'bg-[#0D0A09] border-[#2C201B] text-[#8C7A70] hover:text-[#EFE7DC]'
                  }`}
                >
                  {timerEnabled ? tx('计时:开', 'Timer: On', '타이머:켜짐') : tx('计时:关', 'Timer: Off', '타이머:꺼짐')}
                </button>
                <button
                  type="button"
                  onClick={toggleSFX}
                  className="px-2 py-1 rounded-[3px] bg-[#0D0A09] border border-[#2C201B] hover:border-[#4A362D] text-[11px] text-[#B8A79B] whitespace-nowrap cursor-pointer"
                >
                  {muted ? tx('音效:关', 'SFX: Off', '효과음:꺼짐') : tx('音效:开', 'SFX: On', '효과음:켜짐')}
                </button>

                <div
                  className={`px-2.5 py-1 rounded-[3px] border font-mono-tabular text-sm font-bold whitespace-nowrap ${
                    phase === 'PROOF'
                      ? 'bg-[#2B1210] border-[#9E3E30] text-[#F1A396]'
                      : (phase === 'ORDER_SELECT' && previousLoser !== null
                            ? orderTimer <= 30
                            : turnTimer <= 30) && timerEnabled
                        ? 'bg-[#261910] border-[#D49B54] text-[#ECC083]'
                        : 'bg-[#0D0A09] border-[#32241E] text-[#F0EAE1]'
                  }`}
                >
                  {!timerEnabled
                    ? tx('无限时', 'No Limit', '무제한')
                    : phase === 'PROOF'
                      ? `${tx('证明', 'Proof', '증명')} ${formatClock(proofTimer)}`
                      : phase === 'ORDER_SELECT' && previousLoser !== null
                        ? `${tx('选边', 'Order', '선공')} ${formatClock(orderTimer)}`
                        : formatClock(turnTimer)}
                </div>
              </div>
            </div>

            <div className="flex-1 min-h-0 flex flex-col md:grid md:grid-cols-12 gap-1.5 sm:gap-4 md:items-stretch overflow-hidden">
              {/* Centered Core Board */}
              <div className="flex-1 min-h-0 w-full md:h-full md:col-span-7 xl:col-span-8 flex flex-col items-center justify-center overflow-hidden">
                {(() => {
                  const isHumanOrderSelect =
                    phase === 'ORDER_SELECT' &&
                    previousLoser !== null &&
                    !(opponentType === 'AI' && previousLoser === 'P2');
                  const isHumanActive =
                    isHumanTurnPlaying || isHumanProving || isHumanOrderSelect;
                  const activePlayerLabel =
                    phase === 'ORDER_SELECT'
                      ? previousLoser === 'P1'
                        ? p1Name
                        : p2Name
                      : phase === 'PROOF'
                        ? provingPlayer === 'P1'
                          ? p1Name
                          : p2Name
                        : activePlayer === 'P1'
                          ? p1Name
                          : p2Name;

                  const spotlightSlot = (
                    <div
                      className={`w-full flex items-center justify-between gap-2 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-[3px] border transition-colors ${
                        phase === 'ROUND_OVER' || phase === 'MATCH_OVER'
                          ? 'bg-[#120E0C]/95 border-[#32241E] text-[#EFE7DC]'
                          : isHumanActive
                            ? 'bg-[#221712] border-[#D49B54] text-[#FAF5EE]'
                            : 'bg-[#120E0C]/95 border-[#2C201B] text-[#B8A79B]'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        {phase !== 'ROUND_OVER' && phase !== 'MATCH_OVER' && (
                          <span
                            className={`text-[10px] shrink-0 ${
                              isHumanActive ? 'text-[#D49B54]' : 'text-[#53B6B2]'
                            }`}
                            aria-hidden="true"
                          >
                            ◆
                          </span>
                        )}
                        <span className="text-xs sm:text-sm font-semibold truncate">
                          {phase === 'MATCH_OVER'
                            ? tx('比赛已结束', 'Match Over', '경기 종료')
                            : phase === 'ROUND_OVER'
                              ? tx(
                                  `第 ${currentBoard.roundNumber} 局结束`,
                                  `Round ${currentBoard.roundNumber} Over`,
                                  `${currentBoard.roundNumber}라운드 종료`
                                )
                              : phase === 'ORDER_SELECT' && previousLoser !== null
                                ? isHumanOrderSelect
                                  ? tx(
                                      `轮到 ${activePlayerLabel} 选择先后手`,
                                      `${activePlayerLabel} chooses who goes first`,
                                      `${activePlayerLabel} 선공/후공 선택 차례`
                                    )
                                  : tx(
                                      `${p2Name} 正在决策先后手...`,
                                      `${p2Name} is choosing turn order...`,
                                      `${p2Name} 선공/후공 결정 중...`
                                    )
                                : phase === 'PROOF'
                                  ? isHumanProving
                                    ? tx(
                                        `轮到 ${activePlayerLabel} 现场证明`,
                                        `${activePlayerLabel}'s Live Proof`,
                                        `${activePlayerLabel} 현장 증명 차례`
                                      )
                                    : tx(
                                        `${p2Name} 正在证明中...`,
                                        `${p2Name} is proving...`,
                                        `${p2Name} 증명 중...`
                                      )
                                  : isHumanTurnPlaying
                                    ? opponentType === 'AI'
                                      ? tx(
                                          `轮到你落子（需放 ${requiredPlacementsThisTurn} 枚）`,
                                          `Your Turn (Place ${requiredPlacementsThisTurn})`,
                                          `내 차례 (${requiredPlacementsThisTurn}개 배치)`
                                        )
                                      : tx(
                                          `轮到 ${activePlayerLabel} 落子（需放 ${requiredPlacementsThisTurn} 枚）`,
                                          `${activePlayerLabel}'s Turn (Place ${requiredPlacementsThisTurn})`,
                                          `${activePlayerLabel} 차례 (${requiredPlacementsThisTurn}개 배치)`
                                        )
                                    : tx(
                                        `${p2Name} 正在推演落子...`,
                                        `${p2Name} is thinking...`,
                                        `${p2Name} 수 계산 중...`
                                      )}
                        </span>
                      </div>
                      <span className="text-[11px] font-mono-tabular text-[#8C7A70] shrink-0">
                        {getBoardInfo(currentBoard).name}
                      </span>
                    </div>
                  );

                  const ringCls = isHumanActive
                    ? 'ring-1 ring-[#D49B54]/80'
                    : '';

                  return (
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
                      mobileCompact={true}
                      desktopHeightOffsetPx={170}
                      topSlot={spotlightSlot}
                      boardRingClassName={ringCls}
                    />
                  );
                })()}
              </div>

              {/* Action Controls Dock */}
              <div className="shrink-0 max-h-[45dvh] md:max-h-full overflow-y-auto md:self-center md:col-span-5 xl:col-span-4 pr-0.5 space-y-1.5 sm:space-y-2.5">
                {/* Mobile 1-Line Compact Status + Math Bar */}
                <div className="md:hidden px-2.5 py-1.5 rounded-[3px] chamber-panel flex items-center justify-between gap-2 text-[11px]">
                  <span className="truncate text-[#F0EAE1] font-medium">
                    {aiThinking
                      ? tx(`${p2Name} 推演中...`, `${p2Name} thinking...`, `${p2Name} 추론 중...`)
                      : phase === 'ORDER_SELECT' && previousLoser !== null
                        ? tx(
                            `${previousLoser === 'P1' ? p1Name : p2Name} 看盘选先后手`,
                            `${previousLoser === 'P1' ? p1Name : p2Name} choosing order`,
                            `${previousLoser === 'P1' ? p1Name : p2Name} 선공 선택`
                          )
                        : actionBanner}
                  </span>
                  {showMathHelper && (
                    <span className="shrink-0 font-mono-tabular text-[10px] text-[#A8998F]">
                      {tx('空:', 'E:', '빈:')}{boardStats.emptyCount} {tx('需:', 'N:', '필:')}
                      <span
                        className={
                          boardStats.minEmptyNeeded > boardStats.emptyCount
                            ? 'text-[#E27B68] font-bold'
                            : 'text-[#ECC083]'
                        }
                      >
                        {boardStats.minEmptyNeeded}
                      </span>
                    </span>
                  )}
                </div>

                {/* Desktop Full Status Card */}
                <div className="hidden md:block p-3 rounded-[4px] chamber-panel space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-[#8C7A70]">
                    <span>
                      {phase === 'ORDER_SELECT' && previousLoser !== null
                        ? tx(
                            `先后手决定 · 上一局败者（${previousLoser === 'P1' ? p1Name : p2Name}）限时 3 分钟`,
                            `Turn Order · Prev loser (${previousLoser === 'P1' ? p1Name : p2Name}), 3 min limit`,
                            `선공 결정 · 이전 패자(${previousLoser === 'P1' ? p1Name : p2Name}) 제한 3분`
                          )
                        : phase === 'PROOF'
                          ? tx(
                              `挑战证明阶段 · ${provingPlayer === 'P1' ? p1Name : p2Name} 证明中`,
                              `Proof Phase · ${provingPlayer === 'P1' ? p1Name : p2Name} proving`,
                              `증명 단계 · ${provingPlayer === 'P1' ? p1Name : p2Name} 증명 중`
                            )
                          : tx(
                              `第 ${turnCount + 1} 手 · ${activePlayer === 'P1' ? p1Name : p2Name} 回合`,
                              `Turn ${turnCount + 1} · ${activePlayer === 'P1' ? p1Name : p2Name}`,
                              `${turnCount + 1}수 · ${activePlayer === 'P1' ? p1Name : p2Name} 차례`
                            )}
                    </span>
                    {aiThinking && (
                      <span className="text-[#ECC083] font-medium">
                        {tx('对手推演中...', 'Opponent thinking...', '상대 추론 중...')}
                      </span>
                    )}
                  </div>
                  <p className="text-xs sm:text-sm text-[#F0EAE1] leading-snug font-medium">
                    {actionBanner}
                  </p>

                  {showMathHelper && (
                    <div className="pt-1.5 border-t border-[#2A1F1B] flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono-tabular text-[#8C7A70]">
                      <span>{tx('剩余空格：', 'Empty: ', '빈 칸: ')}{boardStats.emptyCount}</span>
                      <span>{tx('已成对：', 'Pairs: ', '쌍: ')}{boardStats.totalPairs}</span>
                      <span>{tx('落单：', 'Singles: ', '단독: ')}{boardStats.placedSingletons}</span>
                      <span
                        className={
                          boardStats.minEmptyNeeded > boardStats.emptyCount
                            ? 'text-[#E27B68] font-semibold'
                            : 'text-[#B8A79B]'
                        }
                      >
                        {tx('理论最低需格：', 'Min Needed: ', '최소 필요: ')}{boardStats.minEmptyNeeded}
                      </span>
                    </div>
                  )}
                </div>

                <div className="p-2.5 sm:p-4 rounded-[4px] chamber-panel space-y-2 sm:space-y-3">
                  {/* Inline Board-Visible Order Select (Round 2+ / Finals 1:0) with 3-min timer */}
                  {phase === 'ORDER_SELECT' && previousLoser !== null && (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-xs sm:text-sm text-[#EFE7DC] font-medium">
                          {tx('上一局败者 ', 'Previous loser ', '이전 라운드 패자 ')}
                          <span className="font-bold text-[#ECC083]">
                            {previousLoser === 'P1' ? p1Name : p2Name}
                          </span>
                          {tx(
                            ' 观察棋盘后决定先后手：',
                            ' inspects the board and chooses turn order:',
                            ' 님이 보드를 보고 선공을 선택합니다:'
                          )}
                        </div>
                        {timerEnabled && (
                          <span className="shrink-0 text-xs font-mono-tabular font-bold text-[#ECC083]">
                            {formatClock(orderTimer)}
                          </span>
                        )}
                      </div>
                      <p className="hidden sm:block text-xs text-[#8C7A70] leading-relaxed">
                        {getBoardInfo(currentBoard).strategyNote}
                      </p>

                      {opponentType === 'AI' && previousLoser === 'P2' ? (
                        <div className="py-2.5 px-3 rounded-[3px] chamber-subpanel text-xs text-[#ECC083] font-medium text-center">
                          {tx(
                            `${p2Name} 正在审视第 ${currentBoard.roundNumber} 局棋盘地形与 X/Y 分布，即将决定先后手...`,
                            `${p2Name} is analyzing Round ${currentBoard.roundNumber} terrain & X/Y layout to choose turn order...`,
                            `${p2Name} 님이 ${currentBoard.roundNumber}라운드 지형과 X/Y 배치를 분석하며 선공을 결정 중입니다...`
                          )}
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 gap-2.5">
                          <button
                            type="button"
                            onClick={() => handleConfirmFirstPlayer('P1')}
                            className="chamber-btn min-h-[42px] py-2.5 px-3 rounded-[3px] bg-[#D49B54] hover:bg-[#DFA965] border border-[#ECC083] text-[#140E0A] font-bold text-xs sm:text-sm cursor-pointer"
                          >
                            {tx(`${p1Name} 先手`, `${p1Name} First`, `${p1Name} 선공`)}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleConfirmFirstPlayer('P2')}
                            className="chamber-btn min-h-[42px] py-2.5 px-3 rounded-[3px] bg-[#4E9F9E] hover:bg-[#5BB2B1] border border-[#7BC4C2] text-[#0B1C1C] font-bold text-xs sm:text-sm cursor-pointer"
                          >
                            {tx(`${p2Name} 先手`, `${p2Name} First`, `${p2Name} 선공`)}
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {phase === 'PLAYING' && (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-1.5 sm:gap-2">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPlayAuxMode(false)}
                            className={`px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-[3px] border text-xs font-medium transition-colors whitespace-nowrap ${
                              !playAuxMode
                                ? 'bg-[#D49B54] border-[#ECC083] text-[#140E0A] font-semibold'
                                : 'bg-[#16110F] border-[#32241E] text-[#A8998F] hover:text-[#FAF5EE]'
                            }`}
                          >
                            {tx('落子', 'Place', '배치')} ({stagedPlacements.length}/{requiredPlacementsThisTurn})
                          </button>
                          <button
                            type="button"
                            onClick={() => setPlayAuxMode(true)}
                            className={`px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-[3px] border text-xs font-medium transition-colors whitespace-nowrap ${
                              playAuxMode
                                ? 'bg-[#4E9F9E] border-[#7BC4C2] text-[#0B1C1C] font-semibold'
                                : 'bg-[#16110F] border-[#32241E] text-[#A8998F] hover:text-[#FAF5EE]'
                            }`}
                          >
                            {tx('画辅助线', 'Sketch', '보조선')}
                          </button>
                          {Object.values(auxPaths).some((p) => p && p.length > 0) && (
                            <button
                              type="button"
                              onClick={() => setAuxPaths({})}
                              className="px-2 py-1 sm:py-1.5 rounded-[3px] bg-[#16110F] border border-[#32241E] hover:border-[#6A4C3E] text-[#A8998F] text-xs whitespace-nowrap"
                            >
                              {tx('清线', 'Clear', '지우기')}
                            </button>
                          )}
                        </div>
                        <span className="hidden sm:inline text-[11px] text-[#8C7A70]">
                          {playAuxMode
                            ? tx('拖拽画草稿线（不消耗棋子）', 'Drag to sketch paths (no markers used)', '드래그해 보조선 그리기 (마커 미소모)')
                            : tx('左键落子 · 右键取消', 'Left-click place · Right-click undo', '좌클릭 배치 · 우클릭 취소')}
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

                      <div className="pt-1.5 sm:pt-3 border-t border-[#2A1F1B] flex sm:flex-col items-center sm:items-stretch gap-1.5 sm:gap-2.5">
                        <div className="flex flex-1 items-center gap-1.5 sm:gap-2">
                          <button
                            type="button"
                            disabled={stagedPlacements.length === 0 || !isHumanTurnPlaying}
                            onClick={() => setStagedPlacements([])}
                            className="min-h-[38px] sm:min-h-[42px] px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-[3px] bg-[#16110F] hover:bg-[#1E1613] border border-[#32241E] disabled:opacity-40 text-xs font-medium text-[#EFE7DC] transition-colors whitespace-nowrap"
                          >
                            {tx('撤销', 'Undo', '취소')}
                          </button>

                          <button
                            type="button"
                            disabled={
                              stagedPlacements.length !== requiredPlacementsThisTurn ||
                              !isHumanTurnPlaying
                            }
                            onClick={handleConfirmTurn}
                            className="chamber-btn flex-1 min-h-[38px] sm:min-h-[42px] py-1.5 sm:py-2.5 px-3 sm:px-4 rounded-[3px] bg-[#9E3E30] hover:bg-[#B24737] border border-[#C86A59] disabled:bg-[#1A1311] disabled:border-[#2C201B] disabled:text-[#6E5F56] text-[#FAF5EE] text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
                          >
                            {tx('确认落子', 'Confirm Move', '배치 확정')} ({stagedPlacements.length}/{requiredPlacementsThisTurn})
                          </button>
                        </div>

                        {turnCount > 0 && isHumanTurnPlaying && (
                          <button
                            type="button"
                            onClick={handleDeclareImpossible}
                            className="min-h-[38px] sm:min-h-[42px] px-2.5 sm:px-4 py-1.5 sm:py-2.5 sm:w-full rounded-[3px] bg-[#2B1210] hover:bg-[#3A1815] border border-[#8F3B30] text-[#F1A396] text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
                          >
                            <span className="sm:hidden">{tx('不可能!', 'Impossible!', '불가능!')}</span>
                            <span className="hidden sm:inline">
                              {tx(
                                '质疑对手无解：宣布“不可能”',
                                'Challenge Opponent: Declare "IMPOSSIBLE"',
                                '상대 해답 없음 이의 제기: "불가능" 선언'
                              )}
                            </span>
                          </button>
                        )}
                      </div>
                    </>
                  )}

                  {phase === 'PROOF' && (
                    <>
                      <div className="flex items-center justify-between">
                        <h2 className="text-xs sm:text-sm font-display font-semibold text-[#F0EAE1]">
                          {tx(
                            '现场证明面板（全部连线须 ≥ 6 格）',
                            'Live Proof Panel (All Paths ≥ 6 Cells)',
                            '현장 증명 패널 (모든 경로 ≥ 6칸)'
                          )}
                        </h2>
                        <span className="text-xs font-mono-tabular text-[#8C7A70]">
                          {proofCheck.validations.filter((v) => v.valid).length}/
                          {proofCheck.validations.length} {tx('对完成', 'pairs', '쌍 완료')}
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
                        <div className="pt-2 border-t border-[#2A1F1B] flex flex-wrap items-center gap-1.5 sm:gap-2">
                          {proofHadSingletons && (
                            <button
                              type="button"
                              onClick={handleResetProofSingletons}
                              className="min-h-[38px] sm:min-h-[42px] px-2.5 sm:px-3 py-1.5 rounded-[3px] bg-[#221712] hover:bg-[#2C1E17] border border-[#D49B54]/60 text-xs font-semibold text-[#ECC083] transition-colors whitespace-nowrap"
                            >
                              {tx('重新摆子', 'Reset Singles', '단독 재배치')}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setProofPaths({})}
                            className="min-h-[38px] sm:min-h-[42px] px-2.5 sm:px-3 py-1.5 rounded-[3px] bg-[#16110F] hover:bg-[#1E1613] border border-[#32241E] text-xs font-medium text-[#EFE7DC] transition-colors whitespace-nowrap"
                          >
                            {tx('重置连线', 'Clear Paths', '경로 초기화')}
                          </button>
                          <button
                            type="button"
                            onClick={handleConcedeProof}
                            className="min-h-[38px] sm:min-h-[42px] px-2.5 sm:px-3 py-1.5 rounded-[3px] bg-[#2B1210] hover:bg-[#3A1815] border border-[#8F3B30] text-xs font-medium text-[#F1A396] transition-colors whitespace-nowrap"
                          >
                            {tx('放弃', 'Concede', '포기')}
                          </button>
                          <button
                            type="button"
                            disabled={!proofCheck.allValid}
                            onClick={handleSubmitProof}
                            className="chamber-btn flex-1 min-h-[38px] sm:min-h-[44px] py-2 px-3 sm:px-4 rounded-[3px] bg-[#4E9F72] hover:bg-[#5BAF80] border border-[#82D1A3] disabled:bg-[#1A1311] disabled:border-[#2C201B] disabled:text-[#6E5F56] text-[#0B1C12] text-xs sm:text-sm font-bold transition-colors whitespace-nowrap"
                          >
                            {tx('提交证明', 'Submit Proof', '증명 제출')}
                          </button>
                        </div>
                      )}
                    </>
                  )}

                  {(phase === 'ROUND_OVER' || phase === 'MATCH_OVER') && roundResult && (
                    <div className="space-y-3">
                      <div className="p-3 sm:p-4 rounded-[3px] chamber-subpanel space-y-1.5">
                        <div className="text-xs font-mono-tabular text-[#C67B5C]">
                          {phase === 'MATCH_OVER'
                            ? tx('五局三胜决战终局', 'BO5 Finals Complete', '5판 3선승 최종 종료')
                            : tx(
                                `第 ${roundResult.roundNumber} 局结束`,
                                `Round ${roundResult.roundNumber} Complete`,
                                `${roundResult.roundNumber}라운드 종료`
                              )}
                        </div>
                        <h3 className="text-base sm:text-lg font-display font-bold text-[#F0EAE1]">
                          {tx(
                            `${roundResult.winner === 'P1' ? p1Name : p2Name} 赢得本局（+1 分）`,
                            `${roundResult.winner === 'P1' ? p1Name : p2Name} wins the round (+1 pt)`,
                            `${roundResult.winner === 'P1' ? p1Name : p2Name} 라운드 승리 (+1점)`
                          )}
                        </h3>
                        <p className="text-xs text-[#A8998F] leading-relaxed">
                          {roundResult.reason}
                        </p>
                      </div>

                      {phase === 'MATCH_OVER' ? (
                        <div className="space-y-2.5">
                          <div className="p-3 sm:p-4 rounded-[3px] bg-[#221712] border border-[#D49B54]/60 text-center">
                            <div className="text-xs text-[#ECC083]">
                              {tx('最终总冠军', 'Grand Champion', '최종 우승자')}
                            </div>
                            <div className="mt-1 text-xl sm:text-2xl font-display font-bold text-[#F0EAE1]">
                              {scores.P1 >= 3 ? p1Name : p2Name}（{scores.P1} : {scores.P2}）
                            </div>
                          </div>
                          {opponentType === 'AI' && (
                            <div className="p-2.5 rounded-[3px] chamber-subpanel text-[11px] text-[#8C7A70] text-center">
                              {tx(
                                '故事模式为单人 AI 挑战，不影响排位积分；前往「联机对战」可参与全服排位结算。',
                                'Story Mode is a solo AI challenge and does not affect ranked RP. Visit Online Arena to play ranked matches.',
                                '스토리 모드는 싱글 AI 도전으로 랭크 점수에 반영되지 않습니다. 온라인 대전에서 랭크전에 참여하세요.'
                              )}
                            </div>
                          )}
                          <button
                            type="button"
                            onClick={() => setShowNewMatchModal(true)}
                            className="chamber-btn w-full py-2.5 px-4 rounded-[3px] bg-[#9E3E30] hover:bg-[#B24737] border border-[#C86A59] text-[#FAF5EE] font-semibold text-sm transition-colors cursor-pointer"
                          >
                            {tx('再开一轮新比赛', 'Start New Match', '새 경기 시작')}
                          </button>
                        </div>
                      ) : customMatchBoard ? (
                        <button
                          type="button"
                          onClick={() => startCustomBoardMatch(customMatchBoard, false)}
                          className="chamber-btn w-full py-2.5 px-4 rounded-[3px] bg-[#9E3E30] hover:bg-[#B24737] border border-[#C86A59] text-[#FAF5EE] font-semibold text-sm transition-colors cursor-pointer"
                        >
                          {tx(
                            `继续下一局（${customMatchBoard.name}）`,
                            `Next Round (${customMatchBoard.name})`,
                            `다음 라운드 (${customMatchBoard.name})`
                          )}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            startRoundAt(Math.min(roundIndex + 1, BOARD_PRESETS.length - 1))
                          }
                          className="chamber-btn w-full py-2.5 px-4 rounded-[3px] bg-[#9E3E30] hover:bg-[#B24737] border border-[#C86A59] text-[#FAF5EE] font-semibold text-sm transition-colors cursor-pointer"
                        >
                          {tx(
                            `揭晓第 ${roundIndex + 2} 局棋盘`,
                            `Reveal Round ${roundIndex + 2} Board`,
                            `${roundIndex + 2}라운드 보드 공개`
                          )}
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
      </main>

      {/* Local First-Player Modal — Round 1 Coin Flip only; Round 2+ is inline beside the visible board */}
      {view === 'MATCH' && phase === 'ORDER_SELECT' && previousLoser === null && (
        <OrderSelectModal
          roundNumber={currentBoard.roundNumber}
          board={currentBoard}
          opponentType={opponentType}
          previousLoser={previousLoser}
          p1Name={p1Name}
          p2Name={p2Name}
          p1AvatarId={playerAvatarId}
          p2AvatarId={
            opponentType === 'AI'
              ? STORY_AI_AVATAR_ID
              : playerAvatarId === 'ha-seok-jin'
                ? 'jung-hyun-gyu'
                : 'ha-seok-jin'
          }
          onConfirmFirstPlayer={handleConfirmFirstPlayer}
          onExit={() => navigateTo('MENU')}
          exitLabel={tx('返回菜单', 'Back to Menu', '메뉴로 돌아가기')}
        />
      )}

      {/* Online First-Player Modal — Round 1 Coin Flip only; hidden for spectators */}
      {view === 'ONLINE' &&
        onlineRoom &&
        !isSpectatingOnline &&
        onlineRoom.phase === 'ORDER_SELECT' &&
        onlineRoom.previousLoser === null && (
          <OrderSelectModal
            roundNumber={onlineRoom.board.roundNumber}
            board={onlineRoom.board}
            opponentType="LOCAL"
            previousLoser={onlineRoom.previousLoser}
            p1Name={onlineRoom.players.P1?.name ?? tx('房主', 'Host', '방장')}
            p2Name={onlineRoom.players.P2?.name ?? tx('挑战者', 'Challenger', '도전자')}
            p1AvatarId={
              onlineRoom.players.P1?.avatarId ??
              (youAre === 'P1' ? playerAvatarId : DEFAULT_AVATAR_ID)
            }
            p2AvatarId={
              onlineRoom.players.P2?.avatarId ??
              (youAre === 'P2' ? playerAvatarId : STORY_AI_AVATAR_ID)
            }
            isOnline={true}
            youAre={youAre}
            serverCoinResult={onlineRoom.coinResult}
            onOnlineCoinFlip={() => mpClient.send({ type: 'room:coin_flip' })}
            onConfirmFirstPlayer={(first) =>
              mpClient.send({ type: 'room:select_order', firstPlayer: first })
            }
            onExit={() => void executeOnlineLeave('LEAVE_ROOM', false)}
            exitLabel={tx('退出房间', 'Leave Room', '방 나가기')}
          />
        )}

      {/* Online Victory / Forfeit Settlement Popup Modal */}
      {view === 'ONLINE' &&
        onlineRoom &&
        onlineRoom.phase === 'MATCH_OVER' &&
        onlineRoom.roundResult &&
        dismissedMatchOverKey !== `${onlineRoom.roomId}-${onlineRoom.roundHistory.length}` && (() => {
          const winnerSide: PlayerSide =
            onlineRoom.scores.P1 >= 3
              ? 'P1'
              : onlineRoom.scores.P2 >= 3
                ? 'P2'
                : onlineRoom.roundResult.winner;
          const winnerName =
            winnerSide === 'P1'
              ? onlineRoom.players.P1?.name ?? tx('玩家 1', 'Player 1', '플레이어 1')
              : onlineRoom.players.P2?.name ?? tx('玩家 2', 'Player 2', '플레이어 2');
          const winnerAvatar: AvatarId =
            winnerSide === 'P1'
              ? onlineRoom.players.P1?.avatarId ?? DEFAULT_AVATAR_ID
              : onlineRoom.players.P2?.avatarId ?? STORY_AI_AVATAR_ID;
          const iWon = !isSpectatingOnline && youAre === winnerSide;
          const isForfeit =
            onlineRoom.roundResult.reason.includes('主动退出') ||
            onlineRoom.roundResult.reason.includes('主动认输') ||
            onlineRoom.roundResult.reason.includes('自动判负') ||
            !(onlineRoom.players.P1?.connected && onlineRoom.players.P2?.connected);
          const modalKey = `${onlineRoom.roomId}-${onlineRoom.roundHistory.length}`;

          return (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#060403]/85 backdrop-blur-sm p-4">
              <motion.div
                initial={{ scale: 0.9, y: 16, opacity: 0 }}
                animate={{ scale: 1, y: 0, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                className="relative w-full max-w-md rounded-[4px] chamber-panel p-5 sm:p-6 space-y-5 text-center"
              >
                <span className="pointer-events-none absolute top-0 left-0 w-3 h-3 border-t border-l border-[#C67B5C]/70" />
                <span className="pointer-events-none absolute top-0 right-0 w-3 h-3 border-t border-r border-[#C67B5C]/70" />
                <span className="pointer-events-none absolute bottom-0 left-0 w-3 h-3 border-b border-l border-[#C67B5C]/70" />
                <span className="pointer-events-none absolute bottom-0 right-0 w-3 h-3 border-b border-r border-[#C67B5C]/70" />

                <div className="space-y-1">
                  <div className="text-[11px] font-mono-tabular tracking-[0.16em] text-[#C67B5C] uppercase">
                    ◇{' '}
                    {isForfeit
                      ? tx('OPPONENT FORFEIT · 自动结算', 'OPPONENT FORFEIT · AUTO SETTLED', '상대 기권 · 자동 정산')
                      : tx('MATCH COMPLETE · 五局三胜终局', 'MATCH COMPLETE · BO5 FINALS', '경기 종료 · 5판 3선승 최종')}
                  </div>
                  <h2 className="text-2xl font-display font-bold text-[#F0EAE1]">
                    {iWon
                      ? tx('恭喜你获得最终胜利！', 'Victory! You Won the Match!', '축하합니다! 최종 승리!')
                      : tx(`${winnerName} 获得最终胜利`, `${winnerName} Wins the Match`, `${winnerName} 최종 승리`)}
                  </h2>
                </div>

                <div className="p-4 rounded-[3px] chamber-subpanel flex flex-col items-center gap-3">
                  <PixelAvatar avatarId={winnerAvatar} size="xl" thinking={false} />
                  <div className="space-y-1">
                    <div className="text-base font-bold text-[#ECC083]">{winnerName}</div>
                    <div className="text-2xl font-mono-tabular font-bold text-[#F0EAE1]">
                      {onlineRoom.scores.P1} : {onlineRoom.scores.P2}
                    </div>
                  </div>
                  <p className="text-xs text-[#A8998F] leading-relaxed">
                    {onlineRoom.roundResult.reason}
                  </p>
                </div>

                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={() => void executeOnlineLeave('LEAVE_ROOM', false)}
                    className="chamber-btn w-full py-3 px-4 rounded-[3px] bg-[#9E3E30] hover:bg-[#B24737] border border-[#C86A59] text-[#FAF5EE] font-semibold text-sm cursor-pointer"
                  >
                    {isSpectatingOnline
                      ? tx('退出观战', 'Exit Spectate', '관전 종료')
                      : tx('确认结算并退出房间', 'Confirm & Leave Room', '정산 확인 및 방 나가기')}
                  </button>

                  <div className="grid grid-cols-2 gap-2">
                    {!isForfeit && !isSpectatingOnline && (
                      <button
                        type="button"
                        onClick={() => mpClient.send({ type: 'room:rematch' })}
                        className="chamber-btn py-2.5 px-3 rounded-[3px] bg-[#4E9F72] hover:bg-[#5BAF80] border border-[#82D1A3] text-[#0B1C12] font-bold text-xs cursor-pointer"
                      >
                        {tx('再战一轮', 'Rematch', '재대결')}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setDismissedMatchOverKey(modalKey)}
                      className={`${
                        isForfeit || isSpectatingOnline ? 'col-span-2' : ''
                      } chamber-btn py-2.5 px-3 rounded-[3px] bg-[#16110F] hover:bg-[#1E1613] border border-[#3B2B24] text-[#EFE7DC] font-semibold text-xs cursor-pointer`}
                    >
                      {tx('查看最终棋盘', 'Inspect Final Board', '최종 보드 보기')}
                    </button>
                  </div>
                </div>
              </motion.div>
            </div>
          );
        })()}

      {/* Mobile In-Game Quick Settings / Board Sheet */}
      {showMobileMenuSheet && isMobileInGame && (
        <div
          className="md:hidden fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#060403]/80 backdrop-blur-sm p-3"
          onClick={() => setShowMobileMenuSheet(false)}
        >
          <motion.div
            initial={{ y: 24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 420, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-md rounded-[4px] chamber-panel p-4 space-y-3.5 max-h-[85dvh] overflow-y-auto"
          >
            <span className="pointer-events-none absolute top-0 left-0 w-2.5 h-2.5 border-t border-l border-[#C67B5C]/70" />
            <span className="pointer-events-none absolute top-0 right-0 w-2.5 h-2.5 border-t border-r border-[#C67B5C]/70" />

            <div className="flex items-center justify-between">
              <div className="text-sm font-display font-bold text-[#F0EAE1]">
                {view === 'SANDBOX'
                  ? tx('自由摆盘 · 盘面与尺寸', 'Sandbox · Board & Size', '샌드박스 · 보드 및 크기')
                  : tx('对局设置与功能', 'Match Settings & Menu', '대국 설정 및 메뉴')}
              </div>
              <button
                type="button"
                onClick={() => setShowMobileMenuSheet(false)}
                className="w-8 h-8 rounded-[3px] bg-[#16110F] border border-[#32241E] text-[#A8998F] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {view === 'SANDBOX' ? (
              <div className="space-y-3">
                <div className="grid grid-cols-3 gap-1.5">
                  {BOARD_PRESETS.map((b, idx) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => {
                        switchSandboxBoard(idx);
                        setShowMobileMenuSheet(false);
                      }}
                      className={`min-h-[38px] px-2 py-1.5 rounded-[3px] text-xs font-mono-tabular border ${
                        sandboxBoardIdx === idx
                          ? 'bg-[#D49B54] border-[#ECC083] text-[#140E0A] font-bold'
                          : 'bg-[#16110F] border-[#32241E] text-[#EFE7DC]'
                      }`}
                    >
                      {tx(`第 ${b.roundNumber} 局`, `Round ${b.roundNumber}`, `${b.roundNumber}라운드`)}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      applySandboxDimensions(customRows, customCols, false);
                      setShowMobileMenuSheet(false);
                    }}
                    className={`min-h-[38px] px-2 py-1.5 rounded-[3px] text-xs font-mono-tabular border ${
                      sandboxBoardIdx === -1
                        ? 'bg-[#4E9F9E] border-[#7BC4C2] text-[#0B1C1C] font-bold'
                        : 'bg-[#16110F] border-[#32241E] text-[#EFE7DC]'
                    }`}
                  >
                    {customRows}×{customCols}
                  </button>
                </div>

                <div className="p-3 rounded-[3px] chamber-subpanel space-y-2.5 text-xs">
                  <div className="font-mono-tabular text-[11px] text-[#C67B5C]">
                    {tx('自定义尺寸 (4–15)', 'Custom Size (4–15)', '사용자 지정 크기 (4–15)')}
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="flex items-center gap-1.5 text-[#B8A79B]">
                      <span>{tx('行', 'R', '행')}</span>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={4}
                        max={15}
                        value={customRows}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setCustomRows(Number.isNaN(v) ? 4 : Math.max(4, Math.min(15, v)));
                        }}
                        className="w-14 min-h-[38px] px-2 py-1 rounded-[2px] bg-[#0D0A09] border border-[#32241E] text-center font-mono-tabular text-[#F0EAE1]"
                      />
                    </label>
                    <span className="text-[#7D6E65]">×</span>
                    <label className="flex items-center gap-1.5 text-[#B8A79B]">
                      <span>{tx('列', 'C', '열')}</span>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={4}
                        max={15}
                        value={customCols}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setCustomCols(Number.isNaN(v) ? 4 : Math.max(4, Math.min(15, v)));
                        }}
                        className="w-14 min-h-[38px] px-2 py-1 rounded-[2px] bg-[#0D0A09] border border-[#32241E] text-center font-mono-tabular text-[#F0EAE1]"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        applySandboxDimensions(customRows, customCols, false);
                        setShowMobileMenuSheet(false);
                      }}
                      className="flex-1 min-h-[38px] px-3 rounded-[3px] bg-[#4E9F9E] border border-[#7BC4C2] text-[#0B1C1C] font-bold text-xs"
                    >
                      {tx('应用尺寸', 'Apply Size', '크기 적용')}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      applySandboxDimensions(customRows, customCols, true);
                      setShowMobileMenuSheet(false);
                    }}
                    className="w-full min-h-[38px] rounded-[3px] bg-[#16110F] border border-[#32241E] text-[#EFE7DC] font-semibold text-xs"
                  >
                    {tx(
                      `新建 ${customRows}×${customCols} 空盘`,
                      `New ${customRows}×${customCols} Blank`,
                      `새 ${customRows}×${customCols} 빈 보드`
                    )}
                  </button>
                </div>

                {/* Mobile Save & Saved Boards */}
                <div className="p-3 rounded-[3px] chamber-subpanel space-y-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-mono-tabular text-[11px] text-[#82D1A3]">
                      {tx('保存与自制棋盘库', 'Save & Custom Boards', '저장 및 커스텀 보드')}
                    </span>
                    <span className="text-[11px] text-[#8C7A70] font-mono-tabular">
                      {savedBoards.length}/30
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      maxLength={28}
                      value={sandboxBoardName}
                      onChange={(e) => setSandboxBoardName(e.target.value)}
                      placeholder={tx(
                        `名称 (默认 ${sandboxBoard.rows}×${sandboxBoard.cols})`,
                        `Name (default ${sandboxBoard.rows}×${sandboxBoard.cols})`,
                        `이름 (기본 ${sandboxBoard.rows}×${sandboxBoard.cols})`
                      )}
                      className="flex-1 min-w-0 min-h-[38px] px-2.5 py-1 rounded-[2px] bg-[#0D0A09] border border-[#32241E] text-xs text-[#F0EAE1] placeholder:text-[#6E5F56]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        handleSaveSandboxBoard();
                        setShowMobileMenuSheet(false);
                      }}
                      className="min-h-[38px] px-3 rounded-[3px] bg-[#4E9F72] border border-[#82D1A3] text-[#0B1C12] font-bold text-xs whitespace-nowrap"
                    >
                      {tx('保存', 'Save', '저장')}
                    </button>
                  </div>
                  {savedBoards.length > 0 && (
                    <div className="max-h-36 overflow-y-auto space-y-1.5 pt-1">
                      {savedBoards.map((b) => (
                        <div
                          key={b.id}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[3px] bg-[#0D0A09] border border-[#2C201B]"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              loadSavedBoardIntoSandbox(b);
                              setShowMobileMenuSheet(false);
                            }}
                            className="flex-1 min-w-0 text-left truncate text-[#EFE7DC]"
                          >
                            {b.name} ({b.rows}×{b.cols})
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setShowMobileMenuSheet(false);
                              setPreselectedOnlineBoardId(b.id);
                              setView('ONLINE');
                            }}
                            className="px-2 py-1 rounded-[2px] bg-[#102020] border border-[#4E9F9E]/40 text-[#7BC4C2] text-[11px] font-semibold shrink-0"
                          >
                            {tx('联机', 'Online', '온라인')}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteSavedBoard(b.id)}
                            className="px-2 py-1 rounded-[2px] bg-[#2B1210] border border-[#8F3B30]/60 text-[#F1A396] text-[11px] shrink-0"
                          >
                            {tx('删', '×', '삭제')}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={toggleBGM}
                  className={`min-h-[40px] px-3 py-2 rounded-[3px] border text-xs font-medium flex items-center justify-center gap-1.5 ${
                    bgmEnabled
                      ? 'bg-[#16110F] border-[#4E9F72]/60 text-[#82D1A3]'
                      : 'bg-[#0D0A09] border-[#32241E] text-[#8C7A70]'
                  }`}
                >
                  <Music className="w-3.5 h-3.5" />
                  {bgmEnabled ? tx('背景音乐：开', 'BGM: On', '배경음악: 켜짐') : tx('背景音乐：关', 'BGM: Off', '배경음악: 꺼짐')}
                </button>
                <button
                  type="button"
                  onClick={toggleSFX}
                  className="min-h-[40px] px-3 py-2 rounded-[3px] bg-[#16110F] border border-[#32241E] text-xs font-medium text-[#EFE7DC]"
                >
                  {muted ? tx('音效：关', 'SFX: Off', '효과음: 꺼짐') : tx('音效：开', 'SFX: On', '효과음: 켜짐')}
                </button>
                <button
                  type="button"
                  onClick={() => setFxEnabled((v) => !v)}
                  className="min-h-[40px] px-3 py-2 rounded-[3px] bg-[#16110F] border border-[#32241E] text-xs font-medium text-[#EFE7DC]"
                >
                  {fxEnabled ? tx('氛围特效：开', 'Visual FX: On', '비주얼 효과: 켜짐') : tx('氛围特效：关', 'Visual FX: Off', '비주얼 효과: 꺼짐')}
                </button>
                <button
                  type="button"
                  onClick={() => setShowMathHelper((v) => !v)}
                  className="min-h-[40px] px-3 py-2 rounded-[3px] bg-[#16110F] border border-[#32241E] text-xs font-medium text-[#EFE7DC]"
                >
                  {showMathHelper ? tx('算术辅助：开', 'Math Helper: On', '계산 보조: 켜짐') : tx('算术辅助：关', 'Math Helper: Off', '계산 보조: 꺼짐')}
                </button>
                {view === 'MATCH' && (
                  <button
                    type="button"
                    onClick={() => setTimerEnabled((v) => !v)}
                    className="col-span-2 min-h-[40px] px-3 py-2 rounded-[3px] bg-[#16110F] border border-[#32241E] text-xs font-medium text-[#EFE7DC]"
                  >
                    {timerEnabled ? tx('对局倒计时：开', 'Match Timer: On', '대국 타이머: 켜짐') : tx('对局倒计时：关', 'Match Timer: Off', '대국 타이머: 꺼짐')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={openSettings}
                  className="col-span-2 min-h-[40px] px-3 py-2 rounded-[3px] bg-[#221712] border border-[#D49B54]/50 text-xs font-semibold text-[#ECC083]"
                >
                  {tx('打开系统设置（头像 / 昵称 / 音量调节）', 'System Settings (Avatar / Name / Volume)', '시스템 설정 열기 (아바타 / 닉네임 / 음량)')}
                </button>
                {view === 'ONLINE' && onlineRoom && (
                  <>
                    {Boolean(onlineRoom.roomCode) && (
                      <button
                        type="button"
                        onClick={() => {
                          handleCopyInviteLink();
                          setShowMobileMenuSheet(false);
                        }}
                        className="min-h-[40px] px-3 py-2 rounded-[3px] bg-[#16110F] border border-[#32241E] text-xs font-medium text-[#ECC083]"
                      >
                        {copiedInvite ? tx('已复制 ✓', 'Copied ✓', '복사됨 ✓') : tx('复制房号链接', 'Copy Invite', '초대 링크 복사')}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setShowMobileMenuSheet(false);
                        if (isSpectatingOnline) {
                          void executeOnlineLeave('LEAVE_ROOM', false);
                        } else {
                          requestOnlineLeave('LEAVE_ROOM');
                        }
                      }}
                      className={`${
                        !onlineRoom.roomCode ? 'col-span-2' : ''
                      } min-h-[40px] px-3 py-2 rounded-[3px] border text-xs font-medium ${
                        isSpectatingOnline
                          ? 'bg-[#102020] border-[#4E9F9E]/60 text-[#7BC4C2]'
                          : 'bg-[#2B1210] border-[#8F3B30] text-[#F1A396]'
                      }`}
                    >
                      {isSpectatingOnline
                        ? tx('退出观战', 'Exit Spectate', '관전 종료')
                        : isSeatedInActiveOnlineMatch
                          ? tx('认输并退出房间', 'Forfeit & Leave', '기권 및 나가기')
                          : tx('退出房间', 'Leave Room', '방 나가기')}
                    </button>
                  </>
                )}
              </div>
            )}

            {/* Quick Language Switcher */}
            <div className="pt-2 border-t border-[#2A1F1B] space-y-1.5">
              <div className="text-[11px] font-mono-tabular text-[#8C7A70] uppercase tracking-wider">
                {tx('界面语言 · LANGUAGE', 'LANGUAGE', '언어 설정 · LANGUAGE')}
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {LANGUAGE_OPTIONS.map((opt) => {
                  const active = lang === opt.code;
                  return (
                    <button
                      key={opt.code}
                      type="button"
                      onClick={() => handleSwitchLanguage(opt.code)}
                      className={`min-h-[36px] px-2 py-1.5 rounded-[3px] border text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-[#221712] border-[#D49B54] text-[#ECC083]'
                          : 'bg-[#0D0A09] border-[#2C201B] text-[#A8998F]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-2 border-t border-[#2A1F1B] flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowMobileMenuSheet(false);
                  if (view === 'ONLINE' && isSeatedInActiveOnlineMatch) {
                    requestOnlineLeave('MATCH');
                  } else {
                    setShowNewMatchModal(true);
                  }
                }}
                className="flex-1 min-h-[42px] py-2 px-3 rounded-[3px] bg-[#9E3E30] border border-[#C86A59] text-[#FAF5EE] text-xs font-bold"
              >
                {tx('开启新比赛', 'New Match', '새 경기')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowMobileMenuSheet(false);
                  navigateTo('MENU');
                }}
                className="min-h-[42px] py-2 px-4 rounded-[3px] bg-[#16110F] border border-[#3B2B24] text-[#EFE7DC] text-xs font-semibold"
              >
                {tx('回主菜单', 'Main Menu', '메인 메뉴')}
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {/* New Match Modal — Strategy Chamber Style */}
      {showNewMatchModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#060403]/80 backdrop-blur-sm p-4">
          <motion.div
            initial={{ scale: 0.92, y: 14, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 420, damping: 24 }}
            className="relative w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-[4px] chamber-panel p-5 sm:p-6 space-y-5"
          >
            <span className="pointer-events-none absolute top-0 left-0 w-3 h-3 border-t border-l border-[#C67B5C]/70" />
            <span className="pointer-events-none absolute top-0 right-0 w-3 h-3 border-t border-r border-[#C67B5C]/70" />
            <span className="pointer-events-none absolute bottom-0 left-0 w-3 h-3 border-b border-l border-[#C67B5C]/70" />
            <span className="pointer-events-none absolute bottom-0 right-0 w-3 h-3 border-b border-r border-[#C67B5C]/70" />

            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="text-[11px] font-mono-tabular tracking-[0.18em] text-[#C67B5C]">
                  ◇ NEW MATCH · BO5
                </div>
                <h2 className="text-xl font-display font-bold text-[#F0EAE1] tracking-wide">
                  {tx('开启新比赛（五局三胜）', 'New Match (Best of 5)', '새 경기 시작 (5판 3선승)')}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowNewMatchModal(false)}
                className="chamber-btn min-h-[34px] px-3 py-1 rounded-[3px] bg-[#16110F] hover:bg-[#1E1613] border border-[#3B2B24] text-xs font-semibold text-[#EFE7DC] cursor-pointer"
              >
                {tx('关闭', 'Close', '닫기')}
              </button>
            </div>

            <div className="p-4 rounded-[3px] chamber-subpanel space-y-2.5">
              <div className="text-[11px] font-mono-tabular tracking-wider text-[#A8998F]">
                {tx(
                  `STORY MODE · 故事模式（${displayNickname} vs ${getAvatarInfo(STORY_AI_AVATAR_ID).name}）`,
                  `STORY MODE (${displayNickname} vs ${getAvatarInfo(STORY_AI_AVATAR_ID).name})`,
                  `스토리 모드 (${displayNickname} vs ${getAvatarInfo(STORY_AI_AVATAR_ID).name})`
                )}
              </div>
              <button
                type="button"
                onClick={() => startNewMatch('AI')}
                className="chamber-btn w-full min-h-[46px] py-3 px-4 rounded-[3px] bg-[#9E3E30] hover:bg-[#B24737] border border-[#C86A59] text-[#FAF5EE] font-semibold text-sm text-left flex items-center justify-between cursor-pointer"
              >
                <span>
                  {tx(
                    '故事模式 · 从第 1 局 (0:0) 开始',
                    'Story Mode · Start Round 1 (0:0)',
                    '스토리 모드 · 1라운드 (0:0)부터 시작'
                  )}
                </span>
                <span className="text-xs font-mono-tabular opacity-90">COIN</span>
              </button>
            </div>

            <div className="p-4 rounded-[3px] chamber-subpanel space-y-2.5">
              <div className="text-[11px] font-mono-tabular tracking-wider text-[#A8998F]">
                {tx('VERSUS MODE · 双人对战', 'VERSUS MODE · 2-PLAYER', '대전 모드 · 2인 대전')}
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowNewMatchModal(false);
                  navigateTo('ONLINE');
                }}
                className="chamber-btn w-full min-h-[46px] py-3 px-4 rounded-[3px] bg-[#4E9F9E] hover:bg-[#5BB2B1] border border-[#7BC4C2] text-[#0B1C1C] font-bold text-sm cursor-pointer"
              >
                {tx(
                  '进入实时联机大厅（双人在线对战）',
                  'Enter Online Arena (Real-time 1v1)',
                  '실시간 온라인 로비 입장 (1:1 온라인 대전)'
                )}
              </button>
              <button
                type="button"
                onClick={() => startNewMatch('LOCAL')}
                className="chamber-btn w-full min-h-[46px] py-3 px-4 rounded-[3px] bg-[#4E9F72] hover:bg-[#5BAF80] border border-[#82D1A3] text-[#0B1C12] font-bold text-sm cursor-pointer"
              >
                {tx(
                  '本地同屏双人对战 · 从第 1 局开始',
                  'Local Pass & Play · Start Round 1',
                  '로컬 2인 대전 · 1라운드부터 시작'
                )}
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {/* First-Time Onboarding Modal */}
      {showOnboarding && (
        <OnboardingModal
          initialNickname={profile.nickname}
          initialAvatarId={playerAvatarId}
          onComplete={(chosenNickname, chosenAvatarId, chosenLanguage: Language) => {
            bgm.unlock();
            setLang(chosenLanguage);
            const shouldAutoPlayTutorial = !profile.tutorialCompleted && !onlineRoom;
            updateProfile({
              nickname: chosenNickname,
              avatarId: chosenAvatarId,
              language: chosenLanguage,
              onboarded: true,
            });
            setShowOnboarding(false);
            if (shouldAutoPlayTutorial) {
              setView('TUTORIAL');
            }
            if (onlineRoom) {
              mpClient.send({
                type: 'room:update_profile',
                playerName: chosenNickname,
                avatarId: chosenAvatarId,
              });
            }
          }}
        />
      )}

      {/* Online Active Match Forfeit Confirmation Modal */}
      {pendingOnlineLeaveTarget !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#060403]/85 backdrop-blur-sm p-4"
          onClick={() => {
            if (!forfeitingOnline) setPendingOnlineLeaveTarget(null);
          }}
        >
          <motion.div
            initial={{ scale: 0.92, y: 12, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 420, damping: 26 }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-sm rounded-[4px] chamber-panel p-5 sm:p-6 space-y-4 text-center"
          >
            <span className="pointer-events-none absolute top-0 left-0 w-3 h-3 border-t border-l border-[#C86A59]/80" />
            <span className="pointer-events-none absolute top-0 right-0 w-3 h-3 border-t border-r border-[#C86A59]/80" />
            <span className="pointer-events-none absolute bottom-0 left-0 w-3 h-3 border-b border-l border-[#C86A59]/80" />
            <span className="pointer-events-none absolute bottom-0 right-0 w-3 h-3 border-b border-r border-[#C86A59]/80" />

            <div className="mx-auto w-11 h-11 rounded-[3px] bg-[#2B1210] border border-[#8F3B30] text-[#F1A396] flex items-center justify-center">
              <AlertTriangle className="w-5 h-5" />
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-mono-tabular tracking-[0.16em] text-[#E27B68] uppercase">
                ◇ {tx('FORFEIT WARNING · 认输确认', 'FORFEIT WARNING', '기권 경고 · 확인')}
              </div>
              <h2 className="text-lg font-display font-bold text-[#F0EAE1]">
                {tx('确认认输并退出当前对局？', 'Forfeit and Leave Match?', '기권하고 현재 경기를 나가시겠습니까?')}
              </h2>
              <p className="text-xs text-[#B8A79B] leading-relaxed">
                {tx(
                  '联机对战正在进行中，现在退出将视为主动认输并',
                  'An online match is in progress. Leaving now counts as a ',
                  '온라인 대국이 진행 중입니다. 지금 나가면 자진 기권으로 '
                )}
                <span className="text-[#F1A396] font-semibold">
                  {tx('自动判负', 'forfeit loss', '자동 패배 처리')}
                </span>
                {tx(
                  '，对手将直接获得本场胜利。',
                  ', awarding the win to your opponent.',
                  '되며 상대가 즉시 승리합니다.'
                )}
              </p>
              {firebaseUser?.emailVerified && (
                <p className="text-[11px] text-[#D49B54]">
                  {tx(
                    '本场认输将作为联机排位败场结算并扣除相应积分。',
                    'This forfeit will be recorded as a ranked loss and deduct RP.',
                    '이번 기권은 온라인 랭크 패배로 기록되어 점수가 차감됩니다.'
                  )}
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                disabled={forfeitingOnline}
                onClick={() => setPendingOnlineLeaveTarget(null)}
                className="chamber-btn min-h-[42px] py-2.5 px-3 rounded-[3px] bg-[#16110F] hover:bg-[#1E1613] border border-[#3B2B24] text-[#EFE7DC] text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {tx('继续对局', 'Resume Match', '대국 계속')}
              </button>
              <button
                type="button"
                disabled={forfeitingOnline}
                onClick={() => void executeOnlineLeave(pendingOnlineLeaveTarget, true)}
                className="chamber-btn min-h-[42px] py-2.5 px-3 rounded-[3px] bg-[#9E3E30] hover:bg-[#B24737] border border-[#C86A59] text-[#FAF5EE] text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {forfeitingOnline
                  ? tx('结算中...', 'Settling...', '정산 중...')
                  : tx('确认认输退出', 'Confirm Forfeit', '기권 후 나가기')}
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {/* Email Verification Registration & Ranked Account Modal */}
      <AuthModal
        open={showAuthModal}
        user={firebaseUser}
        myLeaderboard={myLeaderboardEntry}
        defaultNickname={displayNickname}
        avatarId={playerAvatarId}
        onClose={() => setShowAuthModal(false)}
        onVerifiedSuccess={(entry, verifiedNick) => {
          if (verifiedNick && verifiedNick.trim()) {
            updateProfile({ nickname: verifiedNick.trim().slice(0, 16) });
          }
          if (entry) {
            setFirebaseUser(auth.currentUser);
          }
        }}
      />

      {/* Mobile Thumb-Zone Bottom Tab Bar (Inside flex column, hidden in active games so core board gets 100% height) */}
      {!isMobileInGame && (
        <nav
          aria-label={tx('移动端主导航', 'Mobile navigation', '모바일 내비게이션')}
          className="md:hidden shrink-0 z-40 bg-[#0D0A09]/95 backdrop-blur-md border-t border-[#2A1F1B] pb-safe"
        >
          <div className="grid grid-cols-5 items-center h-14 px-1">
            {(
              [
                { id: 'MENU', label: tx('主菜单', 'Menu', '메뉴'), Icon: Home },
                { id: 'MATCH', label: tx('竞技', 'Play', '대전'), Icon: Swords },
                { id: 'ONLINE', label: tx('联机', 'Online', '온라인'), Icon: Globe },
                { id: 'LEADERBOARD', label: tx('排行榜', 'Rank', '랭킹'), Icon: Trophy },
                { id: 'GALLERY', label: tx('棋盘库', 'Boards', '보드'), Icon: LayoutGrid },
              ] as const
            ).map(({ id, label, Icon }) => {
              const active = view === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => navigateTo(id)}
                  className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-[3px] transition-colors whitespace-nowrap ${
                    active ? 'text-[#D49B54] font-bold' : 'text-[#8C7A70] hover:text-[#EFE7DC]'
                  }`}
                >
                  <Icon className="w-5 h-5" strokeWidth={active ? 2.2 : 1.8} />
                  <span className="text-[10px] leading-none">{label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}
