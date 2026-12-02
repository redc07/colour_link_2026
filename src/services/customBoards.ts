import { BoardPreset, CellKind, MarkerId } from '../types/game';

const STORAGE_KEY = 'colorlink_custom_boards_v1';
let memoryFallback: BoardPreset[] = [];

function safeGetRaw(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function safeSetRaw(value: string) {
  try {
    window.localStorage.setItem(STORAGE_KEY, value);
  } catch {
    // Ignore storage errors (e.g., iOS private mode)
  }
}

export function sanitizeCustomBoard(raw: BoardPreset): BoardPreset | null {
  if (!raw || typeof raw !== 'object') return null;
  const rows = Math.max(4, Math.min(15, Math.floor(Number(raw.rows) || 8)));
  const cols = Math.max(4, Math.min(15, Math.floor(Number(raw.cols) || 8)));
  if (!Array.isArray(raw.layout) || raw.layout.length !== rows) return null;

  const layout: CellKind[][] = [];
  for (let r = 0; r < rows; r++) {
    const row = raw.layout[r];
    if (!Array.isArray(row) || row.length !== cols) return null;
    layout.push(
      row.map((cell) => (cell === 'WALL' || cell === 'VOID' ? cell : 'EMPTY'))
    );
  }

  const initialMarkers: Array<{ id: MarkerId; pos: { r: number; c: number } }> = [];
  if (Array.isArray(raw.initialMarkers)) {
    const seen = new Set<string>();
    for (const m of raw.initialMarkers) {
      if (!m || !m.pos) continue;
      const r = Math.floor(Number(m.pos.r));
      const c = Math.floor(Number(m.pos.c));
      if (r < 0 || r >= rows || c < 0 || c >= cols) continue;
      if (layout[r][c] !== 'EMPTY') continue;
      const k = `${r},${c}`;
      if (seen.has(k)) continue;
      seen.add(k);
      initialMarkers.push({ id: m.id, pos: { r, c } });
    }
  }

  return {
    id: String(raw.id || `custom-${Date.now()}`),
    roundNumber: 0,
    name: String(raw.name || `自定义棋盘 (${rows}×${cols})`).slice(0, 32),
    subtitle: String(raw.subtitle || `${rows}×${cols} 自制棋盘`).slice(0, 48),
    rows,
    cols,
    layout,
    initialMarkers,
    strategyNote: String(raw.strategyNote || '玩家自制拓扑棋盘，支持本地与联机对战。').slice(0, 140),
    isCustom: true,
    createdAt: Number(raw.createdAt) || Date.now(),
  };
}

export function loadCustomBoards(): BoardPreset[] {
  try {
    const raw = safeGetRaw();
    if (!raw) return memoryFallback;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return memoryFallback;
    const valid = parsed
      .map((item) => sanitizeCustomBoard(item as BoardPreset))
      .filter((b): b is BoardPreset => b !== null);
    memoryFallback = valid;
    return valid;
  } catch {
    return memoryFallback;
  }
}

export function saveCustomBoard(board: BoardPreset): BoardPreset[] {
  const clean = sanitizeCustomBoard({
    ...board,
    id:
      board.id && board.id.startsWith('saved-')
        ? board.id
        : `saved-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    isCustom: true,
    createdAt: Date.now(),
  });
  if (!clean) return loadCustomBoards();

  const existing = loadCustomBoards().filter((b) => b.id !== clean.id);
  const next = [clean, ...existing].slice(0, 30);
  memoryFallback = next;
  safeSetRaw(JSON.stringify(next));
  return next;
}

export function deleteCustomBoard(id: string): BoardPreset[] {
  const next = loadCustomBoards().filter((b) => b.id !== id);
  memoryFallback = next;
  safeSetRaw(JSON.stringify(next));
  return next;
}
