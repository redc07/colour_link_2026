import {
  BoardPreset,
  Coord,
  MarkerId,
  PlayerColorId,
  PlayerSide,
  RoundOutcome,
  RoundPhase,
  StagedPlacement,
} from './game';

export interface OnlinePlayerInfo {
  side: PlayerSide;
  name: string;
  connected: boolean;
}

export interface PublicRoomSummary {
  roomCode: string;
  hostName: string;
  playerCount: number;
  maxPlayers: number;
  roundNumber: number;
  phase: RoundPhase | 'WAITING';
  scores: { P1: number; P2: number };
  createdAt: number;
}

export interface OnlineRoomState {
  roomCode: string;
  isPublic: boolean;
  timerEnabled: boolean;
  phase: RoundPhase | 'WAITING';
  players: {
    P1: OnlinePlayerInfo | null;
    P2: OnlinePlayerInfo | null;
  };
  scores: { P1: number; P2: number };
  roundIndex: number;
  board: BoardPreset;
  previousLoser: PlayerSide | null;
  roundHistory: RoundOutcome[];
  activePlayer: PlayerSide;
  turnCount: number;
  markers: Record<string, MarkerId>;
  lastMovedCoords: Coord[];
  provingPlayer: PlayerSide;
  challengerPlayer: PlayerSide;
  proofInitialMarkers: Record<string, MarkerId>;
  proofHadSingletons: boolean;
  proofPaths: Record<string, Coord[]>;
  remainingSeconds: number;
  coinResult: PlayerSide | null;
  banner: string;
  roundResult: RoundOutcome | null;
}

export type FXEventType = 'PLACE' | 'PAIR_LINKED' | 'CHALLENGE' | 'WIN' | 'LOSE';

export interface RoomFXPayload {
  type: FXEventType;
  actor: PlayerSide;
  colorHex?: string;
  label?: string;
  coords?: Coord[];
}

export type ClientWSMessage =
  | { type: 'lobby:subscribe' }
  | { type: 'lobby:create'; playerToken: string; playerName: string; isPublic: boolean; scenario: 'FRESH' | 'FINALS_1_0'; timerEnabled: boolean }
  | { type: 'lobby:join'; roomCode: string; playerToken: string; playerName: string }
  | { type: 'room:reconnect'; roomCode: string; playerToken: string; playerName: string }
  | { type: 'room:leave' }
  | { type: 'room:coin_flip' }
  | { type: 'room:select_order'; firstPlayer: PlayerSide }
  | { type: 'room:place'; placements: StagedPlacement[] }
  | { type: 'room:challenge' }
  | { type: 'room:proof_place'; markerId: PlayerColorId; pos: Coord }
  | { type: 'room:proof_remove'; pos: Coord }
  | { type: 'room:proof_reset_singletons' }
  | { type: 'room:proof_path'; markerId: MarkerId; path: Coord[] }
  | { type: 'room:proof_clear_all' }
  | { type: 'room:proof_submit' }
  | { type: 'room:proof_concede' }
  | { type: 'room:next_round' }
  | { type: 'room:rematch' };

export type ServerWSMessage =
  | { type: 'lobby:list'; rooms: PublicRoomSummary[] }
  | { type: 'room:state'; room: OnlineRoomState; youAre: PlayerSide | null }
  | { type: 'room:tick'; remainingSeconds: number; phase: RoundPhase | 'WAITING' }
  | { type: 'room:fx'; fx: RoomFXPayload }
  | { type: 'room:error'; message: string; code?: string };
