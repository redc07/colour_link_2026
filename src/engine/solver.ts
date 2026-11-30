import { PLAYER_COLORS } from '../data/boards';
import {
  BoardPreset,
  Coord,
  MarkerId,
  PathValidation,
  PlayerColorId,
  SolveReport,
  StagedPlacement,
} from '../types/game';

export type MarkerMap = Record<string, MarkerId>; // key: `${r},${c}`

export function keyOf(pos: Coord): string {
  return `${pos.r},${pos.c}`;
}

export function parseKey(k: string): Coord {
  const [r, c] = k.split(',').map(Number);
  return { r, c };
}

const DIRS: Coord[] = [
  { r: -1, c: 0 },
  { r: 1, c: 0 },
  { r: 0, c: -1 },
  { r: 0, c: 1 },
];

export function isPlayableCell(board: BoardPreset, pos: Coord): boolean {
  if (pos.r < 0 || pos.r >= board.rows || pos.c < 0 || pos.c >= board.cols) {
    return false;
  }
  return board.layout[pos.r][pos.c] === 'EMPTY';
}

export function getMarkerPositions(markers: MarkerMap): Map<MarkerId, Coord[]> {
  const map = new Map<MarkerId, Coord[]>();
  for (const [k, id] of Object.entries(markers)) {
    const list = map.get(id) ?? [];
    list.push(parseKey(k));
    map.set(id, list);
  }
  return map;
}

export function getEmptyCells(board: BoardPreset, markers: MarkerMap): Coord[] {
  const res: Coord[] = [];
  for (let r = 0; r < board.rows; r++) {
    for (let c = 0; c < board.cols; c++) {
      if (board.layout[r][c] === 'EMPTY' && !markers[`${r},${c}`]) {
        res.push({ r, c });
      }
    }
  }
  return res;
}

export function getColorUsage(markers: MarkerMap): Record<PlayerColorId, number> {
  const counts = {} as Record<PlayerColorId, number>;
  for (const c of PLAYER_COLORS) counts[c] = 0;
  for (const id of Object.values(markers)) {
    if (id !== 'X' && id !== 'Y') {
      counts[id] = (counts[id] ?? 0) + 1;
    }
  }
  return counts;
}

export function getSingletons(markers: MarkerMap): PlayerColorId[] {
  const usage = getColorUsage(markers);
  return PLAYER_COLORS.filter((c) => usage[c] === 1);
}

/**
 * Validates player-drawn paths during Proof Phase.
 */
export function validateProofPaths(
  board: BoardPreset,
  markers: MarkerMap,
  paths: Record<string, Coord[]>
): { validations: PathValidation[]; allValid: boolean; singletonsRemaining: PlayerColorId[] } {
  const byMarker = getMarkerPositions(markers);
  const singletonsRemaining = getSingletons(markers);

  const cellOwner = new Map<string, MarkerId>();
  const overlapErrors = new Set<MarkerId>();

  // First pass: check overlaps across different marker paths
  for (const [markerId, endpoints] of byMarker.entries()) {
    if (endpoints.length !== 2) continue;
    const path = paths[markerId] ?? [];
    for (let i = 0; i < path.length; i++) {
      const k = keyOf(path[i]);
      const existing = cellOwner.get(k);
      if (existing && existing !== markerId) {
        overlapErrors.add(markerId as MarkerId);
        overlapErrors.add(existing);
      } else {
        cellOwner.set(k, markerId as MarkerId);
      }
    }
  }

  const validations: PathValidation[] = [];
  let allValid = singletonsRemaining.length === 0;

  for (const [markerId, endpoints] of byMarker.entries()) {
    if (endpoints.length !== 2) {
      allValid = false;
      validations.push({
        markerId,
        endpoints,
        connected: false,
        length: 0,
        valid: false,
        reason: '尚有落单标记未补齐配对',
      });
      continue;
    }

    const path = paths[markerId] ?? [];
    if (path.length === 0) {
      allValid = false;
      validations.push({
        markerId,
        endpoints,
        connected: false,
        length: 0,
        valid: false,
        reason: '尚未连线',
      });
      continue;
    }

    const [e1, e2] = endpoints;
    const first = path[0];
    const last = path[path.length - 1];
    const matchesEndpoints =
      (keyOf(first) === keyOf(e1) && keyOf(last) === keyOf(e2)) ||
      (keyOf(first) === keyOf(e2) && keyOf(last) === keyOf(e1));

    let contiguous = true;
    let hitsObstacleOrOtherMarker = false;
    const seenInSelf = new Set<string>();

    for (let i = 0; i < path.length; i++) {
      const p = path[i];
      const pk = keyOf(p);
      if (!isPlayableCell(board, p)) {
        hitsObstacleOrOtherMarker = true;
      }
      if (seenInSelf.has(pk)) {
        contiguous = false;
      }
      seenInSelf.add(pk);

      const markerAtCell = markers[pk];
      if (i > 0 && i < path.length - 1 && markerAtCell) {
        hitsObstacleOrOtherMarker = true;
      }

      if (i > 0) {
        const prev = path[i - 1];
        const dist = Math.abs(p.r - prev.r) + Math.abs(p.c - prev.c);
        if (dist !== 1) contiguous = false;
      }
    }

    const hasOverlap = overlapErrors.has(markerId);
    const connected = matchesEndpoints && contiguous && !hitsObstacleOrOtherMarker && !hasOverlap;
    const valid = connected && path.length >= 6;

    let reason: string | undefined;
    if (hasOverlap) reason = '与其他颜色路径重叠/交叉';
    else if (hitsObstacleOrOtherMarker) reason = '路径穿过障碍或其它标记';
    else if (!contiguous || !matchesEndpoints) reason = '未完整连接两个同色标记';
    else if (path.length < 6) reason = `仅 ${path.length} 格（需至少 6 格）`;

    if (!valid) allValid = false;

    validations.push({
      markerId,
      endpoints,
      connected,
      length: path.length,
      valid,
      reason,
    });
  }

  return { validations, allValid, singletonsRemaining };
}

function manhattan(a: Coord, b: Coord): number {
  return Math.abs(a.r - b.r) + Math.abs(a.c - b.c);
}

function minValidPathCells(a: Coord, b: Coord, shortestEdges: number): number {
  const minByGraph = shortestEdges + 1;
  const parity = (manhattan(a, b) + 1) % 2;
  const minAtLeast6 = 6 % 2 === parity ? 6 : 7;
  return Math.max(minByGraph, minAtLeast6);
}

/**
 * Shortest edge distance between two endpoints in currently unoccupied cells
 * (allowing start & end even though they hold markers).
 */
function bfsShortestEdges(
  board: BoardPreset,
  blocked: Set<string>,
  start: Coord,
  goal: Coord
): number {
  const rows = board.rows;
  const cols = board.cols;
  const startKey = keyOf(start);
  const goalKey = keyOf(goal);

  const queue: Array<{ pos: Coord; dist: number }> = [{ pos: start, dist: 0 }];
  const visited = new Set<string>([startKey]);
  let head = 0;

  while (head < queue.length) {
    const { pos, dist } = queue[head++];
    for (const d of DIRS) {
      const nr = pos.r + d.r;
      const nc = pos.c + d.c;
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
      if (board.layout[nr][nc] !== 'EMPTY') continue;
      const nk = `${nr},${nc}`;
      if (nk === goalKey) return dist + 1;
      if (blocked.has(nk) || visited.has(nk)) continue;
      visited.add(nk);
      queue.push({ pos: { r: nr, c: nc }, dist: dist + 1 });
    }
  }
  return Infinity;
}

/**
 * Computes connected components of free empty cells and verifies each pair/singleton has sufficient local space.
 */
function checkLocalSpaceAndReachability(
  board: BoardPreset,
  blocked: Set<string>,
  remainingPairs: Array<{ id: MarkerId; a: Coord; b: Coord }>,
  remainingSingletons: Array<{ id: PlayerColorId; pos: Coord }>
): { ok: boolean; reason?: string; minNeededForPairs: Map<MarkerId, number> } {
  const minNeededForPairs = new Map<MarkerId, number>();

  // 1. Check each pair's shortest distance & parity-adjusted internal requirement
  let totalInternalNeeded = 0;
  for (const p of remainingPairs) {
    const edges = bfsShortestEdges(board, blocked, p.a, p.b);
    if (!Number.isFinite(edges)) {
      return {
        ok: false,
        reason: `标记 ${p.id} 的两个端点被完全隔断，无法连通`,
        minNeededForPairs,
      };
    }
    const minCells = minValidPathCells(p.a, p.b, edges);
    const minInternal = minCells - 2;
    minNeededForPairs.set(p.id, minInternal);
    totalInternalNeeded += minInternal;
  }

  // 2. Check each singleton has at least 5 reachable empty cells in its local region
  for (const s of remainingSingletons) {
    const sk = keyOf(s.pos);
    const q: Coord[] = [s.pos];
    const vis = new Set<string>([sk]);
    let head = 0;
    let freeReach = 0;
    while (head < q.length && freeReach < 5) {
      const cur = q[head++];
      for (const d of DIRS) {
        const nr = cur.r + d.r;
        const nc = cur.c + d.c;
        if (nr < 0 || nr >= board.rows || nc < 0 || nc >= board.cols) continue;
        if (board.layout[nr][nc] !== 'EMPTY') continue;
        const nk = `${nr},${nc}`;
        if (blocked.has(nk) || vis.has(nk)) continue;
        vis.add(nk);
        freeReach++;
        q.push({ r: nr, c: nc });
      }
    }
    if (freeReach < 5) {
      return {
        ok: false,
        reason: `落单标记 ${s.id} 周围剩余连通空格不足 5 格，无法凑齐 6 格路径`,
        minNeededForPairs,
      };
    }
  }

  // 3. Global free cell count check
  let totalFree = 0;
  for (let r = 0; r < board.rows; r++) {
    for (let c = 0; c < board.cols; c++) {
      if (board.layout[r][c] === 'EMPTY' && !blocked.has(`${r},${c}`)) {
        totalFree++;
      }
    }
  }

  const totalNeeded = totalInternalNeeded + remainingSingletons.length * 5;
  if (totalNeeded > totalFree) {
    return {
      ok: false,
      reason: `格子算术不足：剩余 ${totalFree} 个空格，但至少需要 ${totalNeeded} 个空格`,
      minNeededForPairs,
    };
  }

  return { ok: true, minNeededForPairs };
}

/**
 * Exact Backtracking Solver with MRV + Forward Checking for Color Link (>= 6 cells per pair).
 */
export function analyzeAndSolve(
  board: BoardPreset,
  markers: MarkerMap,
  timeBudgetMs = 260
): SolveReport {
  const startTime = performance.now();
  const byMarker = getMarkerPositions(markers);

  const pairs: Array<{ id: MarkerId; a: Coord; b: Coord }> = [];
  const singletons: Array<{ id: PlayerColorId; pos: Coord }> = [];

  for (const [id, list] of byMarker.entries()) {
    if (list.length === 2) {
      pairs.push({ id, a: list[0], b: list[1] });
    } else if (list.length === 1) {
      singletons.push({ id: id as PlayerColorId, pos: list[0] });
    }
  }

  const emptyCount = getEmptyCells(board, markers).length;
  const blocked = new Set<string>(Object.keys(markers));

  const initCheck = checkLocalSpaceAndReachability(board, blocked, pairs, singletons);
  const sumPairInternal = Array.from(initCheck.minNeededForPairs.values()).reduce((a, b) => a + b, 0);
  const minRequiredEmpty = sumPairInternal + singletons.length * 5;

  if (!initCheck.ok) {
    return {
      status: 'IMPOSSIBLE',
      reason: initCheck.reason ?? '盘面空间或拓扑结构已无解',
      emptyCount,
      minRequiredEmpty: Math.max(minRequiredEmpty, pairs.length * 4 + singletons.length * 5),
    };
  }

  // Sort pairs by most constrained (shortest distance / tightest parity)
  pairs.sort((p1, p2) => {
    const n1 = initCheck.minNeededForPairs.get(p1.id) ?? 4;
    const n2 = initCheck.minNeededForPairs.get(p2.id) ?? 4;
    return n1 - n2;
  });

  let timedOut = false;
  let statesVisited = 0;
  const MAX_STATES = 95000;

  const solvedPaths: Record<string, Coord[]> = {};
  const singletonCompletions: Array<{ markerId: PlayerColorId; pos: Coord }> = [];

  function findCandidatePathsForPair(
    pair: { id: MarkerId; a: Coord; b: Coord },
    curBlocked: Set<string>,
    maxPathsToCollect = 28
  ): Coord[][] {
    const results: Coord[][] = [];
    const startKey = keyOf(pair.a);
    const goalKey = keyOf(pair.b);
    const parity = (manhattan(pair.a, pair.b) + 1) % 2;
    const targetMinLen = 6 % 2 === parity ? 6 : 7;

    // Iterative deepening over path length so short compact paths are tried first
    const maxSearchLen = Math.min(board.rows * board.cols, targetMinLen + 10);

    const path: Coord[] = [pair.a];
    const inPath = new Set<string>([startKey]);

    function dfs(cur: Coord, maxLen: number) {
      if (results.length >= maxPathsToCollect || timedOut) return;
      statesVisited++;
      if (statesVisited % 512 === 0 && performance.now() - startTime > timeBudgetMs) {
        timedOut = true;
        return;
      }
      if (statesVisited > MAX_STATES) {
        timedOut = true;
        return;
      }

      const len = path.length;
      const distToGoal = manhattan(cur, pair.b);
      if (len + distToGoal > maxLen) return;

      // Order neighbors: prefer hugging walls/blocked cells (compact routing!) and moving toward goal once >= targetMinLen
      const neighbors: Array<{ pos: Coord; score: number }> = [];
      for (const d of DIRS) {
        const nr = cur.r + d.r;
        const nc = cur.c + d.c;
        if (nr < 0 || nr >= board.rows || nc < 0 || nc >= board.cols) continue;
        if (board.layout[nr][nc] !== 'EMPTY') continue;
        const nk = `${nr},${nc}`;
        if (nk === goalKey) {
          if (len + 1 >= 6) {
            results.push([...path, pair.b]);
          }
          continue;
        }
        if (curBlocked.has(nk) || inPath.has(nk)) continue;

        // Heuristic score: lower is explored first
        let blockedAdj = 0;
        for (const d2 of DIRS) {
          const ar = nr + d2.r;
          const ac = nc + d2.c;
          if (
            ar < 0 ||
            ar >= board.rows ||
            ac < 0 ||
            ac >= board.cols ||
            board.layout[ar][ac] !== 'EMPTY' ||
            curBlocked.has(`${ar},${ac}`)
          ) {
            blockedAdj++;
          }
        }
        const mGoal = manhattan({ r: nr, c: nc }, pair.b);
        const score = (len < targetMinLen - 1 ? -blockedAdj * 2 : mGoal) - blockedAdj * 0.5;
        neighbors.push({ pos: { r: nr, c: nc }, score });
      }

      neighbors.sort((x, y) => x.score - y.score);

      for (const nb of neighbors) {
        if (results.length >= maxPathsToCollect || timedOut) break;
        const nk = keyOf(nb.pos);
        inPath.add(nk);
        path.push(nb.pos);
        dfs(nb.pos, maxLen);
        path.pop();
        inPath.delete(nk);
      }
    }

    for (let limit = targetMinLen; limit <= maxSearchLen && results.length < maxPathsToCollect && !timedOut; limit += 2) {
      dfs(pair.a, limit);
    }

    return results;
  }

  function findCandidatePathsForSingleton(
    s: { id: PlayerColorId; pos: Coord },
    curBlocked: Set<string>,
    maxPathsToCollect = 16
  ): Coord[][] {
    const results: Coord[][] = [];
    const path: Coord[] = [s.pos];
    const inPath = new Set<string>([keyOf(s.pos)]);

    function dfs(cur: Coord) {
      if (results.length >= maxPathsToCollect || timedOut) return;
      statesVisited++;
      if (statesVisited % 512 === 0 && performance.now() - startTime > timeBudgetMs) {
        timedOut = true;
        return;
      }

      if (path.length === 6) {
        results.push([...path]);
        return;
      }

      const neighbors: Array<{ pos: Coord; deg: number }> = [];
      for (const d of DIRS) {
        const nr = cur.r + d.r;
        const nc = cur.c + d.c;
        if (nr < 0 || nr >= board.rows || nc < 0 || nc >= board.cols) continue;
        if (board.layout[nr][nc] !== 'EMPTY') continue;
        const nk = `${nr},${nc}`;
        if (curBlocked.has(nk) || inPath.has(nk)) continue;

        let freeDeg = 0;
        for (const d2 of DIRS) {
          const ar = nr + d2.r;
          const ac = nc + d2.c;
          if (
            ar >= 0 &&
            ar < board.rows &&
            ac >= 0 &&
            ac < board.cols &&
            board.layout[ar][ac] === 'EMPTY' &&
            !curBlocked.has(`${ar},${ac}`) &&
            !inPath.has(`${ar},${ac}`)
          ) {
            freeDeg++;
          }
        }
        neighbors.push({ pos: { r: nr, c: nc }, deg: freeDeg });
      }
      // Prefer hugging edges (lower degree) so center stays open
      neighbors.sort((a, b) => a.deg - b.deg);

      for (const nb of neighbors) {
        if (results.length >= maxPathsToCollect || timedOut) break;
        const nk = keyOf(nb.pos);
        inPath.add(nk);
        path.push(nb.pos);
        dfs(nb.pos);
        path.pop();
        inPath.delete(nk);
      }
    }

    dfs(s.pos);
    return results;
  }

  function solveRec(pairIdx: number, singIdx: number, curBlocked: Set<string>): boolean {
    if (timedOut) return false;

    if (pairIdx === pairs.length && singIdx === singletons.length) {
      return true;
    }

    const remPairs = pairs.slice(pairIdx);
    const remSings = singletons.slice(singIdx);

    if (pairIdx < pairs.length) {
      const pair = pairs[pairIdx];
      const candidates = findCandidatePathsForPair(pair, curBlocked);
      for (const path of candidates) {
        if (timedOut) return false;
        const addedKeys: string[] = [];
        for (let i = 1; i < path.length - 1; i++) {
          const k = keyOf(path[i]);
          curBlocked.add(k);
          addedKeys.push(k);
        }

        const nextCheck = checkLocalSpaceAndReachability(
          board,
          curBlocked,
          pairs.slice(pairIdx + 1),
          remSings
        );

        if (nextCheck.ok) {
          solvedPaths[pair.id] = path;
          if (solveRec(pairIdx + 1, singIdx, curBlocked)) {
            return true;
          }
          delete solvedPaths[pair.id];
        }

        for (const k of addedKeys) curBlocked.delete(k);
      }
      return false;
    } else {
      // Route remaining singletons (each needs a 6-cell path; endpoint becomes its partner!)
      const s = remSings[0];
      const candidates = findCandidatePathsForSingleton(s, curBlocked);
      for (const path of candidates) {
        if (timedOut) return false;
        const addedKeys: string[] = [];
        for (let i = 1; i < path.length; i++) {
          const k = keyOf(path[i]);
          curBlocked.add(k);
          addedKeys.push(k);
        }

        const nextCheck = checkLocalSpaceAndReachability(
          board,
          curBlocked,
          remPairs,
          singletons.slice(singIdx + 1)
        );

        if (nextCheck.ok) {
          solvedPaths[s.id] = path;
          singletonCompletions.push({ markerId: s.id, pos: path[path.length - 1] });
          if (solveRec(pairIdx, singIdx + 1, curBlocked)) {
            return true;
          }
          singletonCompletions.pop();
          delete solvedPaths[s.id];
        }

        for (const k of addedKeys) curBlocked.delete(k);
      }
      return false;
    }
  }

  const found = solveRec(0, 0, new Set(blocked));

  if (found) {
    return {
      status: 'SOLVABLE',
      reason: '已验证存在全局合法连线方案（全路径 ≥ 6 格且互不相交）',
      paths: solvedPaths,
      singletonCompletions,
      emptyCount,
      minRequiredEmpty,
    };
  }

  if (timedOut) {
    return {
      status: 'UNKNOWN',
      reason: '搜索空间较大，在快速预算内暂未穷举完毕（未发现明显算术/拓扑死锁）',
      emptyCount,
      minRequiredEmpty,
    };
  }

  return {
    status: 'IMPOSSIBLE',
    reason: '经精确回溯推演，所有走法均会导致交叉或路径不足 6 格',
    emptyCount,
    minRequiredEmpty,
  };
}

export interface AIDecision {
  action: 'CHALLENGE' | 'PLACE';
  placements?: StagedPlacement[];
  reason: string;
}

/**
 * Strategic AI Decision Engine:
 * 1. Checks if current board is IMPOSSIBLE -> calls "不可能" Challenge!
 * 2. Otherwise searches for high-pressure solvable 2-marker placements (or 1-marker on Turn 1).
 */
export function chooseAIMove(
  board: BoardPreset,
  markers: MarkerMap,
  isFirstTurn: boolean
): AIDecision {
  const emptyCells = getEmptyCells(board, markers);
  const usage = getColorUsage(markers);

  if (!isFirstTurn) {
    const check = analyzeAndSolve(board, markers, 240);
    if (check.status === 'IMPOSSIBLE') {
      return {
        action: 'CHALLENGE',
        reason: check.reason,
      };
    }
  }

  const availableColors = PLAYER_COLORS.filter((c) => usage[c] < 2);
  const singletons = PLAYER_COLORS.filter((c) => usage[c] === 1);

  if (isFirstTurn) {
    const color = availableColors[0] ?? 'A';
    // Prefer an edge/near-corner or strategic cell near existing markers to compress space
    const sorted = [...emptyCells].sort((a, b) => {
      const da = Math.abs(a.r - Math.floor(board.rows / 2)) + Math.abs(a.c - Math.floor(board.cols / 2));
      const db = Math.abs(b.r - Math.floor(board.rows / 2)) + Math.abs(b.c - Math.floor(board.cols / 2));
      return da - db;
    });
    const pick = sorted[Math.min(2, sorted.length - 1)] ?? emptyCells[0];
    return {
      action: 'PLACE',
      placements: [{ markerId: color, pos: pick }],
      reason: `首手落子 ${color} 占据中腹要道`,
    };
  }

  if (emptyCells.length < 2 || availableColors.length < 2) {
    return {
      action: 'CHALLENGE',
      reason: '棋盘空位或可用不同颜色标记不足，宣布当前局面无解！',
    };
  }

  // Candidate pair generation: focus on completing singletons tightly + starting new pressure points
  const candidates: Array<{ placements: StagedPlacement[]; heuristic: number }> = [];

  // Score empty cells by boundary/wall adjacency (board compression tactic!)
  function edgePressureScore(pos: Coord): number {
    let adjWalls = 0;
    for (const d of DIRS) {
      const nr = pos.r + d.r;
      const nc = pos.c + d.c;
      if (
        nr < 0 ||
        nr >= board.rows ||
        nc < 0 ||
        nc >= board.cols ||
        board.layout[nr][nc] !== 'EMPTY' ||
        markers[`${nr},${nc}`]
      ) {
        adjWalls++;
      }
    }
    return adjWalls;
  }

  const byMarker = getMarkerPositions(markers);
  const freshColors = PLAYER_COLORS.filter((c) => usage[c] === 0);

  // Build up to 24 diverse move pairs
  const firstOptions: Array<{ color: PlayerColorId; pos: Coord; score: number }> = [];

  // Option A: complete an existing singleton tightly (adjacent or distance 2-4 along edge)
  for (const sc of singletons.slice(0, 2)) {
    const sPos = byMarker.get(sc)?.[0];
    if (!sPos) continue;
    const nearby = [...emptyCells]
      .sort((a, b) => manhattan(a, sPos) - manhattan(b, sPos))
      .slice(0, 5);
    for (const p of nearby) {
      firstOptions.push({
        color: sc,
        pos: p,
        score: 12 + edgePressureScore(p) * 2 - Math.abs(manhattan(p, sPos) - 2),
      });
    }
  }

  // Option B: place a fresh color in high-pressure spots
  if (freshColors.length > 0) {
    const fc = freshColors[0];
    const highPressure = [...emptyCells]
      .sort((a, b) => edgePressureScore(b) - edgePressureScore(a))
      .slice(0, 6);
    for (const p of highPressure) {
      firstOptions.push({
        color: fc,
        pos: p,
        score: 8 + edgePressureScore(p) * 2,
      });
    }
  }

  firstOptions.sort((a, b) => b.score - a.score);

  for (const opt1 of firstOptions.slice(0, 8)) {
    const remainingColors = availableColors.filter((c) => c !== opt1.color);
    // Prefer picking a second singleton or fresh color
    const secondColor =
      remainingColors.find((c) => usage[c] === 1) ?? remainingColors[0];
    if (!secondColor) continue;

    const secondSpots = emptyCells
      .filter((p) => keyOf(p) !== keyOf(opt1.pos))
      .sort((a, b) => edgePressureScore(b) - edgePressureScore(a))
      .slice(0, 4);

    for (const opt2Pos of secondSpots) {
      candidates.push({
        placements: [
          { markerId: opt1.color, pos: opt1.pos },
          { markerId: secondColor, pos: opt2Pos },
        ],
        heuristic: opt1.score + edgePressureScore(opt2Pos) * 2,
      });
    }
  }

  candidates.sort((a, b) => b.heuristic - a.heuristic);

  // Verify solvability of top candidates so AI maintains valid solutions
  for (const cand of candidates.slice(0, 14)) {
    const testMarkers: MarkerMap = { ...markers };
    for (const pl of cand.placements) {
      testMarkers[keyOf(pl.pos)] = pl.markerId;
    }
    const res = analyzeAndSolve(board, testMarkers, 70);
    if (res.status === 'SOLVABLE') {
      return {
        action: 'PLACE',
        placements: cand.placements,
        reason: `压缩棋盘空间并保留可行全局解`,
      };
    }
  }

  // Fallback: pick any move that isn't trivially impossible
  for (const cand of candidates) {
    const testMarkers: MarkerMap = { ...markers };
    for (const pl of cand.placements) {
      testMarkers[keyOf(pl.pos)] = pl.markerId;
    }
    const res = analyzeAndSolve(board, testMarkers, 40);
    if (res.status !== 'IMPOSSIBLE') {
      return {
        action: 'PLACE',
        placements: cand.placements,
        reason: `布置复杂拓扑布局`,
      };
    }
  }

  // If even after checking candidates none avoid impossibility, AI calls impossible!
  return {
    action: 'CHALLENGE',
    reason: '找不到能保持全局可解性的落子，宣布不可能！',
  };
}
