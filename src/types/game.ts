export type CellKind = 'EMPTY' | 'WALL' | 'VOID';

export type PresetId = 'X' | 'Y';
export type PlayerColorId =
  | 'A'
  | 'B'
  | 'C'
  | 'D'
  | 'E'
  | 'F'
  | 'G'
  | 'H'
  | 'I'
  | 'J'
  | 'K'
  | 'L'
  | 'M'
  | 'N';

export type MarkerId = PresetId | PlayerColorId;

export interface Coord {
  r: number;
  c: number;
}

export interface MarkerInfo {
  id: MarkerId;
  label: string;
  hex: string;
  bgClass: string;
  textClass: string;
  borderClass: string;
  isPreset?: boolean;
}

export interface BoardPreset {
  id: string;
  roundNumber: number;
  name: string;
  subtitle: string;
  rows: number;
  cols: number;
  layout: CellKind[][];
  initialMarkers: Array<{ id: MarkerId; pos: Coord }>;
  strategyNote: string;
  isCustom?: boolean;
  createdAt?: number;
}

export type AvatarId =
  | 'jang-dong-min'
  | 'ha-seok-jin'
  | 'jung-hyun-gyu'
  | 'hong-jin-ho'
  | 'oh-hyun-min'
  | 'kim-dong-jae'
  | 'hyun-kyung-ryeol'
  | 'john-park'
  | 'yurisa'
  | 'xitsuh'
  | 'jung-won-young'
  | 'shindong'
  | 'jaejae'
  | 'nucksal'
  | 'lee-do'
  | 'stella-jang';

export type PlayerSide = 'P1' | 'P2';

export type OpponentType = 'AI' | 'LOCAL';

export type GameModeView =
  | 'MENU'
  | 'TUTORIAL'
  | 'MATCH'
  | 'ONLINE'
  | 'LEADERBOARD'
  | 'SANDBOX'
  | 'GALLERY'
  | 'RULES'
  | 'SETTINGS';

export type RoundPhase =
  | 'ORDER_SELECT'
  | 'PLAYING'
  | 'PROOF'
  | 'ROUND_OVER'
  | 'MATCH_OVER';

export interface StagedPlacement {
  markerId: PlayerColorId;
  pos: Coord;
}

export interface PathValidation {
  markerId: MarkerId;
  endpoints: Coord[];
  connected: boolean;
  length: number;
  valid: boolean;
  reason?: string;
}

export interface SolveReport {
  status: 'SOLVABLE' | 'IMPOSSIBLE' | 'UNKNOWN';
  reason: string;
  paths?: Record<string, Coord[]>;
  singletonCompletions?: Array<{ markerId: PlayerColorId; pos: Coord }>;
  emptyCount: number;
  minRequiredEmpty: number;
}

export interface RoundOutcome {
  roundNumber: number;
  boardName: string;
  winner: PlayerSide;
  reason: string;
}
