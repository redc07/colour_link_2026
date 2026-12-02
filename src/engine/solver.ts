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
 * When minAllowedEdges > 1 (e.g. direct jump would be < 6 cells), forbid dist === 0 -> goalKey.
 */
function bfsShortestEdges(
  board: BoardPreset,
  blocked: Set<string>,
  start: Coord,
  goal: Coord,
  minAllowedEdges = 1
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
      if (nk === goalKey) {
        if (dist + 1 >= minAllowedEdges) return dist + 1;
        continue;
      }
      if (blocked.has(nk) || visited.has(nk)) continue;
      visited.add(nk);
      queue.push({ pos: { r: nr, c: nc }, dist: dist + 1 });
    }
  }
  return Infinity;
}

/**
 * Sound degree-1 forced propagation + mandatory cut-vertex (articulation) fixpoint propagation
 * + component-local capacity & reachability + global arithmetic checks.
 * Every check here is a 100% mathematically necessary condition (zero false IMPOSSIBLEs).
 */
function checkLocalSpaceAndReachability(
  board: BoardPreset,
  blocked: Set<string>,
  remainingPairs: Array<{ id: MarkerId; a: Coord; b: Coord }>,
  remainingSingletons: Array<{ id: PlayerColorId; pos: Coord }>
): {
  ok: boolean;
  reason?: string;
  minNeededForPairs: Map<MarkerId, number>;
  mandatoryKeysByPair: Map<MarkerId, Set<string>>;
} {
  const rows = board.rows;
  const cols = board.cols;
  const totalCells = rows * cols;
  const minNeededForPairs = new Map<MarkerId, number>();
  const mandatoryKeysByPair = new Map<MarkerId, Set<string>>();
  const forcedBlocked = new Set<string>(blocked);

  interface PairState {
    id: MarkerId;
    tipA: Coord;
    tipB: Coord;
    lenA: number;
    lenB: number;
    closed: boolean;
  }

  interface SingState {
    id: PlayerColorId;
    tip: Coord;
    len: number;
  }

  const pairStates: PairState[] = remainingPairs.map((p) => ({
    id: p.id,
    tipA: p.a,
    tipB: p.b,
    lenA: 1,
    lenB: 1,
    closed: false,
  }));

  const singStates: SingState[] = remainingSingletons.map((s) => ({
    id: s.id,
    tip: s.pos,
    len: 1,
  }));

  // 0. Sound degree-1 forced chain propagation (catches choke-point deadlocks in < 0.05ms)
  let changed = true;
  let propSteps = 0;
  while (changed && propSteps < 140) {
    changed = false;
    propSteps++;

    for (const ps of pairStates) {
      if (ps.closed) continue;

      for (const side of ['A', 'B'] as const) {
        if (ps.closed) break;
        const tip = side === 'A' ? ps.tipA : ps.tipB;
        const other = side === 'A' ? ps.tipB : ps.tipA;
        const otherKey = keyOf(other);
        const totalLen = ps.lenA + ps.lenB;

        const validExits: Array<{ pos: Coord; isClose: boolean }> = [];
        for (const d of DIRS) {
          const nr = tip.r + d.r;
          const nc = tip.c + d.c;
          if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
          if (board.layout[nr][nc] !== 'EMPTY') continue;
          const nk = `${nr},${nc}`;
          if (nk === otherKey) {
            if (totalLen >= 6) {
              validExits.push({ pos: { r: nr, c: nc }, isClose: true });
            }
            continue;
          }
          if (forcedBlocked.has(nk)) continue;
          validExits.push({ pos: { r: nr, c: nc }, isClose: false });
        }

        if (validExits.length === 0) {
          return {
            ok: false,
            reason: `标记 ${ps.id} 陷入死路，被迫在不足 6 格时相接或通道被彻底封死`,
            minNeededForPairs,
            mandatoryKeysByPair,
          };
        }

        if (validExits.length === 1) {
          const only = validExits[0];
          if (only.isClose) {
            ps.closed = true;
          } else {
            forcedBlocked.add(keyOf(only.pos));
            if (side === 'A') {
              ps.tipA = only.pos;
              ps.lenA++;
            } else {
              ps.tipB = only.pos;
              ps.lenB++;
            }
          }
          changed = true;
        }
      }
    }

    for (const ss of singStates) {
      if (ss.len >= 6) continue;
      const validExits: Coord[] = [];
      for (const d of DIRS) {
        const nr = ss.tip.r + d.r;
        const nc = ss.tip.c + d.c;
        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
        if (board.layout[nr][nc] !== 'EMPTY') continue;
        const nk = `${nr},${nc}`;
        if (forcedBlocked.has(nk)) continue;
        validExits.push({ r: nr, c: nc });
      }
      if (validExits.length === 0) {
        return {
          ok: false,
          reason: `落单标记 ${ss.id} 通道被完全封死，无法延伸至 6 格`,
          minNeededForPairs,
          mandatoryKeysByPair,
        };
      }
      if (validExits.length === 1) {
        const only = validExits[0];
        forcedBlocked.add(keyOf(only));
        ss.tip = only;
        ss.len++;
        changed = true;
      }
    }
  }

  // Flat grid masks for fast integer BFS
  const emptyGrid = new Uint8Array(totalCells);
  const forcedMask = new Uint8Array(totalCells);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      if (board.layout[r][c] === 'EMPTY') {
        emptyGrid[idx] = 1;
        if (forcedBlocked.has(`${r},${c}`)) {
          forcedMask[idx] = 1;
        }
      }
    }
  }

  const parentBuf = new Int16Array(totalCells);
  const bfsQueue = new Int16Array(totalCells);
  const visStamp = new Uint16Array(totalCells);
  let curStamp = 0;

  function findShortestPathIdx(
    startIdx: number,
    goalIdx: number,
    mandatoryOwner: Int16Array,
    pairIndex: number,
    forbidDirectEdge: boolean
  ): number[] | null {
    curStamp++;
    if (curStamp === 65535) {
      visStamp.fill(0);
      curStamp = 1;
    }
    let head = 0;
    let tail = 0;
    bfsQueue[tail++] = startIdx;
    visStamp[startIdx] = curStamp;
    parentBuf[startIdx] = -1;

    while (head < tail) {
      const cur = bfsQueue[head++];
      const cr = Math.floor(cur / cols);
      const cc = cur - cr * cols;

      for (const d of DIRS) {
        const nr = cr + d.r;
        const nc = cc + d.c;
        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
        const nIdx = nr * cols + nc;
        if (!emptyGrid[nIdx]) continue;
        if (nIdx === goalIdx) {
          if (forbidDirectEdge && cur === startIdx) continue;
          const rev: number[] = [goalIdx];
          let p = cur;
          while (p !== -1) {
            rev.push(p);
            p = parentBuf[p];
          }
          rev.reverse();
          return rev;
        }
        if (visStamp[nIdx] === curStamp) continue;
        if (forcedMask[nIdx]) continue;
        const owner = mandatoryOwner[nIdx];
        if (owner !== -1 && owner !== pairIndex) continue;
        visStamp[nIdx] = curStamp;
        parentBuf[nIdx] = cur;
        bfsQueue[tail++] = nIdx;
      }
    }
    return null;
  }

  function canReachWithoutCell(
    startIdx: number,
    goalIdx: number,
    mandatoryOwner: Int16Array,
    pairIndex: number,
    forbiddenIdx: number,
    forbidDirectEdge: boolean
  ): boolean {
    curStamp++;
    if (curStamp === 65535) {
      visStamp.fill(0);
      curStamp = 1;
    }
    let head = 0;
    let tail = 0;
    bfsQueue[tail++] = startIdx;
    visStamp[startIdx] = curStamp;

    while (head < tail) {
      const cur = bfsQueue[head++];
      const cr = Math.floor(cur / cols);
      const cc = cur - cr * cols;

      for (const d of DIRS) {
        const nr = cr + d.r;
        const nc = cc + d.c;
        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
        const nIdx = nr * cols + nc;
        if (!emptyGrid[nIdx]) continue;
        if (nIdx === goalIdx) {
          if (forbidDirectEdge && cur === startIdx) continue;
          return true;
        }
        if (nIdx === forbiddenIdx || visStamp[nIdx] === curStamp) continue;
        if (forcedMask[nIdx]) continue;
        const owner = mandatoryOwner[nIdx];
        if (owner !== -1 && owner !== pairIndex) continue;
        visStamp[nIdx] = curStamp;
        bfsQueue[tail++] = nIdx;
      }
    }
    return false;
  }

  // 1. Mandatory Cut-Vertex (Articulation) Fixpoint Propagation across all open pairs
  // Any interior vertex v on a shortest path for pair i whose removal disconnects tipA from tipB
  // MUST be visited by pair i in EVERY valid global solution -> no other pair or singleton may use v!
  const mandatoryOwner = new Int16Array(totalCells).fill(-1);
  const mandatoryCounts = new Int16Array(pairStates.length);
  const pairShortestEdges = new Int16Array(pairStates.length).fill(-1);

  for (let round = 0; round < 6; round++) {
    let discoveredAny = false;
    for (let i = 0; i < pairStates.length; i++) {
      const ps = pairStates[i];
      if (ps.closed) continue;

      const startIdx = ps.tipA.r * cols + ps.tipA.c;
      const goalIdx = ps.tipB.r * cols + ps.tipB.c;
      const forbidDirect = ps.lenA + ps.lenB < 6;

      const sp = findShortestPathIdx(startIdx, goalIdx, mandatoryOwner, i, forbidDirect);
      if (!sp) {
        return {
          ok: false,
          reason: `标记 ${ps.id} 的两个端点被必经通道或障碍完全隔断，无法合法连通（需 ≥ 6 格）`,
          minNeededForPairs,
          mandatoryKeysByPair,
        };
      }
      pairShortestEdges[i] = sp.length - 1;

      for (let k = 1; k < sp.length - 1; k++) {
        const v = sp[k];
        if (mandatoryOwner[v] === i) continue;
        if (!canReachWithoutCell(startIdx, goalIdx, mandatoryOwner, i, v, forbidDirect)) {
          if (mandatoryOwner[v] !== -1 && mandatoryOwner[v] !== i) {
            const otherId = pairStates[mandatoryOwner[v]].id;
            return {
              ok: false,
              reason: `标记 ${ps.id} 与标记 ${otherId} 争夺同一处必经单格通道，必然交叉无解`,
              minNeededForPairs,
              mandatoryKeysByPair,
            };
          }
          mandatoryOwner[v] = i;
          mandatoryCounts[i]++;
          discoveredAny = true;
        }
      }
    }
    if (!discoveredAny) break;
  }

  // Materialize mandatory key sets per pair for solver acceleration
  for (let i = 0; i < pairStates.length; i++) {
    mandatoryKeysByPair.set(pairStates[i].id, new Set<string>());
  }
  for (let idx = 0; idx < totalCells; idx++) {
    const owner = mandatoryOwner[idx];
    if (owner !== -1) {
      const r = Math.floor(idx / cols);
      const c = idx - r * cols;
      mandatoryKeysByPair.get(pairStates[owner].id)!.add(`${r},${c}`);
    }
  }

  // 2. Pair shortest distance & parity-adjusted internal requirements (incorporating mandatory cells)
  let totalInternalNeeded = 0;
  const pairRemInternal = new Int16Array(pairStates.length);
  for (let i = 0; i < pairStates.length; i++) {
    const ps = pairStates[i];
    const orig = remainingPairs[i];
    if (ps.closed) {
      const forcedInternal = ps.lenA + ps.lenB - 2;
      minNeededForPairs.set(orig.id, forcedInternal);
      pairRemInternal[i] = 0;
      continue;
    }

    const edges = pairShortestEdges[i];
    if (edges < 1) {
      return {
        ok: false,
        reason: `标记 ${orig.id} 的两个端点被完全隔断，无法合法连通（需 ≥ 6 格）`,
        minNeededForPairs,
        mandatoryKeysByPair,
      };
    }

    const usedSoFar = ps.lenA + ps.lenB;
    const minEdgesToReach6 = Math.max(1, 7 - usedSoFar);
    const sameParityMin =
      minEdgesToReach6 % 2 === edges % 2 ? minEdgesToReach6 : minEdgesToReach6 + 1;
    const remEdgesNeeded = Math.max(edges, sameParityMin);
    const remInternalNeeded = Math.max(remEdgesNeeded - 1, mandatoryCounts[i]);
    const forcedExtraInternal = usedSoFar - 2;

    pairRemInternal[i] = remInternalNeeded;
    minNeededForPairs.set(orig.id, forcedExtraInternal + remInternalNeeded);
    totalInternalNeeded += remInternalNeeded;
  }

  // 3. Singleton single-branch component reachability & local capacity check
  // Excluding ALL mandatory pair cells (which singletons can NEVER enter).
  // Because a singleton's open tip is a path endpoint (degree 1), its remaining (6 - len) cells
  // MUST all lie inside ONE connected component adjacent to the tip!
  let totalSingletonRemainingNeeded = 0;
  if (singStates.length > 0) {
    const singCompId = new Int16Array(totalCells).fill(-1);
    const singCompSize: number[] = [];

    for (let idx = 0; idx < totalCells; idx++) {
      if (!emptyGrid[idx] || forcedMask[idx] || mandatoryOwner[idx] !== -1) continue;
      if (singCompId[idx] !== -1) continue;
      const cid = singCompSize.length;
      let head = 0;
      let tail = 0;
      bfsQueue[tail++] = idx;
      singCompId[idx] = cid;
      while (head < tail) {
        const cur = bfsQueue[head++];
        const cr = Math.floor(cur / cols);
        const cc = cur - cr * cols;
        for (const d of DIRS) {
          const nr = cr + d.r;
          const nc = cc + d.c;
          if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
          const nIdx = nr * cols + nc;
          if (!emptyGrid[nIdx] || forcedMask[nIdx] || mandatoryOwner[nIdx] !== -1) continue;
          if (singCompId[nIdx] !== -1) continue;
          singCompId[nIdx] = cid;
          bfsQueue[tail++] = nIdx;
        }
      }
      singCompSize.push(tail);
    }

    const forcedSingDemand = new Int16Array(singCompSize.length);

    for (const ss of singStates) {
      const stillNeeded = Math.max(0, 6 - ss.len);
      totalSingletonRemainingNeeded += stillNeeded;
      if (stillNeeded === 0) continue;

      const validAdjComps: number[] = [];
      for (const d of DIRS) {
        const nr = ss.tip.r + d.r;
        const nc = ss.tip.c + d.c;
        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
        const cid = singCompId[nr * cols + nc];
        if (cid !== -1 && singCompSize[cid] >= stillNeeded && !validAdjComps.includes(cid)) {
          validAdjComps.push(cid);
        }
      }

      if (validAdjComps.length === 0) {
        return {
          ok: false,
          reason: `落单标记 ${ss.id} 受必经通道挤压，周围单侧连通空格不足，无法凑齐 6 格路径`,
          minNeededForPairs,
          mandatoryKeysByPair,
        };
      }

      if (validAdjComps.length === 1) {
        const cid = validAdjComps[0];
        forcedSingDemand[cid] += stillNeeded;
        if (forcedSingDemand[cid] > singCompSize[cid]) {
          return {
            ok: false,
            reason: `局部通道空格不足：多个落单标记争抢同一连通区域，无法全部凑齐 6 格`,
            minNeededForPairs,
            mandatoryKeysByPair,
          };
        }
      }
    }
  }

  // 4. Connected-component capacity check on EMPTY \ forcedMask (pairs + singletons combined)
  const freeCompId = new Int16Array(totalCells).fill(-1);
  const freeCompSize: number[] = [];
  let totalFree = 0;

  for (let idx = 0; idx < totalCells; idx++) {
    if (!emptyGrid[idx] || forcedMask[idx]) continue;
    totalFree++;
    if (freeCompId[idx] !== -1) continue;
    const cid = freeCompSize.length;
    let head = 0;
    let tail = 0;
    bfsQueue[tail++] = idx;
    freeCompId[idx] = cid;
    while (head < tail) {
      const cur = bfsQueue[head++];
      const cr = Math.floor(cur / cols);
      const cc = cur - cr * cols;
      for (const d of DIRS) {
        const nr = cr + d.r;
        const nc = cc + d.c;
        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
        const nIdx = nr * cols + nc;
        if (!emptyGrid[nIdx] || forcedMask[nIdx] || freeCompId[nIdx] !== -1) continue;
        freeCompId[nIdx] = cid;
        bfsQueue[tail++] = nIdx;
      }
    }
    freeCompSize.push(tail);
  }

  if (freeCompSize.length > 1) {
    const compDemand = new Int16Array(freeCompSize.length);

    for (let i = 0; i < pairStates.length; i++) {
      const ps = pairStates[i];
      if (ps.closed || pairRemInternal[i] <= 0) continue;
      const compsA: number[] = [];
      for (const d of DIRS) {
        const nr = ps.tipA.r + d.r;
        const nc = ps.tipA.c + d.c;
        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
        const cid = freeCompId[nr * cols + nc];
        if (cid !== -1 && !compsA.includes(cid)) compsA.push(cid);
      }
      const sharedComps: number[] = [];
      for (const d of DIRS) {
        const nr = ps.tipB.r + d.r;
        const nc = ps.tipB.c + d.c;
        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
        const cid = freeCompId[nr * cols + nc];
        if (cid !== -1 && compsA.includes(cid) && !sharedComps.includes(cid)) {
          sharedComps.push(cid);
        }
      }
      if (sharedComps.length === 0) {
        return {
          ok: false,
          reason: `标记 ${ps.id} 处于不同连通分区，无法连通`,
          minNeededForPairs,
          mandatoryKeysByPair,
        };
      }
      if (sharedComps.length === 1) {
        const cid = sharedComps[0];
        compDemand[cid] += pairRemInternal[i];
        if (compDemand[cid] > freeCompSize[cid]) {
          return {
            ok: false,
            reason: `局部封闭区域剩余空格（${freeCompSize[cid]} 格）不足以容纳区域内必经连线`,
            minNeededForPairs,
            mandatoryKeysByPair,
          };
        }
      }
    }

    for (const ss of singStates) {
      const stillNeeded = Math.max(0, 6 - ss.len);
      if (stillNeeded === 0) continue;
      const validComps: number[] = [];
      for (const d of DIRS) {
        const nr = ss.tip.r + d.r;
        const nc = ss.tip.c + d.c;
        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
        const cid = freeCompId[nr * cols + nc];
        if (cid !== -1 && freeCompSize[cid] >= stillNeeded && !validComps.includes(cid)) {
          validComps.push(cid);
        }
      }
      if (validComps.length === 1) {
        const cid = validComps[0];
        compDemand[cid] += stillNeeded;
        if (compDemand[cid] > freeCompSize[cid]) {
          return {
            ok: false,
            reason: `局部封闭区域剩余空格（${freeCompSize[cid]} 格）不足以容纳区域内所有路径`,
            minNeededForPairs,
            mandatoryKeysByPair,
          };
        }
      }
    }
  }

  // 5. Global free cell count check (after accounting for forced chains already in forcedBlocked)
  const totalNeeded = totalInternalNeeded + totalSingletonRemainingNeeded;
  if (totalNeeded > totalFree) {
    return {
      ok: false,
      reason: `格子算术不足：剩余 ${totalFree} 个空格，但至少需要 ${totalNeeded} 个空格`,
      minNeededForPairs,
      mandatoryKeysByPair,
    };
  }

  return { ok: true, minNeededForPairs, mandatoryKeysByPair };
}

/**
 * Exact Backtracking Solver with MRV + Mandatory Cut-Vertex Pruning + Dynamic Exact Slack Bounds.
 * Soundness guarantee: only returns 'IMPOSSIBLE' if necessary checks fail OR complete untruncated search fails.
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

  let playableCount = 0;
  for (let r = 0; r < board.rows; r++) {
    for (let c = 0; c < board.cols; c++) {
      if (board.layout[r][c] === 'EMPTY') playableCount++;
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

  // Sort pairs by most constrained first: pairs with mandatory corridor cells first,
  // then shortest minimum internal length first so bottlenecks collapse the search tree immediately.
  pairs.sort((p1, p2) => {
    const m1 = initCheck.mandatoryKeysByPair.get(p1.id)?.size ?? 0;
    const m2 = initCheck.mandatoryKeysByPair.get(p2.id)?.size ?? 0;
    if (m1 !== m2) return m2 - m1;
    const n1 = initCheck.minNeededForPairs.get(p1.id) ?? 4;
    const n2 = initCheck.minNeededForPairs.get(p2.id) ?? 4;
    return n1 - n2;
  });

  let timedOut = false;
  let searchTruncated = false;
  let statesVisited = 0;
  const MAX_STATES = 95000;

  const solvedPaths: Record<string, Coord[]> = {};
  const singletonCompletions: Array<{ markerId: PlayerColorId; pos: Coord }> = [];

  function findCandidatePathsForPair(
    pair: { id: MarkerId; a: Coord; b: Coord },
    curBlocked: Set<string>,
    exactMaxLen: number,
    maxPathsToCollect = 30
  ): Coord[][] {
    const minEdgesCheck = manhattan(pair.a, pair.b) === 1 ? 2 : 1;
    const shortestEdges = bfsShortestEdges(board, curBlocked, pair.a, pair.b, minEdgesCheck);
    if (!Number.isFinite(shortestEdges)) {
      return [];
    }

    const targetMinLen = minValidPathCells(pair.a, pair.b, shortestEdges);
    if (targetMinLen > exactMaxLen) {
      return [];
    }

    // Reverse BFS from pair.b gives exact graph distance-to-goal (admissible lower bound & maze guidance)
    const rows = board.rows;
    const cols = board.cols;
    const distToGoal = new Int16Array(rows * cols).fill(-1);
    const goalIdx = pair.b.r * cols + pair.b.c;
    distToGoal[goalIdx] = 0;
    const rQueue: Coord[] = [pair.b];
    let rHead = 0;
    while (rHead < rQueue.length) {
      const cur = rQueue[rHead++];
      const curDist = distToGoal[cur.r * cols + cur.c];
      for (const d of DIRS) {
        const nr = cur.r + d.r;
        const nc = cur.c + d.c;
        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
        if (board.layout[nr][nc] !== 'EMPTY') continue;
        const nIdx = nr * cols + nc;
        if (distToGoal[nIdx] !== -1) continue;
        if (curBlocked.has(`${nr},${nc}`)) continue;
        distToGoal[nIdx] = curDist + 1;
        rQueue.push({ r: nr, c: nc });
      }
    }

    const boundedExactMax = Math.min(playableCount, exactMaxLen);
    const maxSearchLen = Math.min(boundedExactMax, targetMinLen + 14);
    if (maxSearchLen < boundedExactMax) {
      searchTruncated = true;
    }

    const results: Coord[][] = [];
    const startKey = keyOf(pair.a);
    const goalKey = keyOf(pair.b);

    const path: Coord[] = [pair.a];
    const inPath = new Set<string>([startKey]);

    function dfs(cur: Coord, maxLen: number, iterState: { added: number; cap: number }) {
      if (
        results.length >= maxPathsToCollect ||
        iterState.added >= iterState.cap ||
        timedOut
      ) {
        if (iterState.added >= iterState.cap || results.length >= maxPathsToCollect) {
          searchTruncated = true;
        }
        return;
      }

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

      const neighbors: Array<{ pos: Coord; score: number }> = [];
      for (const d of DIRS) {
        const nr = cur.r + d.r;
        const nc = cur.c + d.c;
        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
        if (board.layout[nr][nc] !== 'EMPTY') continue;
        const nk = `${nr},${nc}`;
        if (nk === goalKey) {
          if (len + 1 >= 6) {
            results.push([...path, pair.b]);
            iterState.added++;
          }
          continue;
        }
        if (curBlocked.has(nk) || inPath.has(nk)) continue;

        const dGoal = distToGoal[nr * cols + nc];
        if (dGoal < 0 || len + 1 + dGoal > maxLen) continue;

        let blockedAdj = 0;
        for (const d2 of DIRS) {
          const ar = nr + d2.r;
          const ac = nc + d2.c;
          if (
            ar < 0 ||
            ar >= rows ||
            ac < 0 ||
            ac >= cols ||
            board.layout[ar][ac] !== 'EMPTY' ||
            curBlocked.has(`${ar},${ac}`)
          ) {
            blockedAdj++;
          }
        }
        const needSlack = len + 1 + dGoal < targetMinLen;
        const score = needSlack
          ? -blockedAdj * 2 - dGoal * 0.35
          : dGoal * 2.2 - blockedAdj * 0.6;
        neighbors.push({ pos: { r: nr, c: nc }, score });
      }

      neighbors.sort((x, y) => x.score - y.score);

      for (const nb of neighbors) {
        if (
          results.length >= maxPathsToCollect ||
          iterState.added >= iterState.cap ||
          timedOut
        ) {
          if (iterState.added >= iterState.cap || results.length >= maxPathsToCollect) {
            searchTruncated = true;
          }
          break;
        }
        const nk = keyOf(nb.pos);
        inPath.add(nk);
        path.push(nb.pos);
        dfs(nb.pos, maxLen, iterState);
        path.pop();
        inPath.delete(nk);
      }
    }

    const perLimitCap = 10;
    for (
      let limit = targetMinLen;
      limit <= maxSearchLen && results.length < maxPathsToCollect && !timedOut;
      limit += 2
    ) {
      dfs(pair.a, limit, { added: 0, cap: perLimitCap });
    }

    return results;
  }

  function findCandidatePathsForSingleton(
    s: { id: PlayerColorId; pos: Coord },
    curBlocked: Set<string>,
    maxPathsToCollect = 18
  ): Coord[][] {
    const results: Coord[][] = [];
    const path: Coord[] = [s.pos];
    const inPath = new Set<string>([keyOf(s.pos)]);

    function dfs(cur: Coord) {
      if (results.length >= maxPathsToCollect || timedOut) {
        if (results.length >= maxPathsToCollect) searchTruncated = true;
        return;
      }
      statesVisited++;
      if (statesVisited % 512 === 0 && performance.now() - startTime > timeBudgetMs) {
        timedOut = true;
        return;
      }
      if (statesVisited > MAX_STATES) {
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
      neighbors.sort((a, b) => a.deg - b.deg);

      for (const nb of neighbors) {
        if (results.length >= maxPathsToCollect || timedOut) {
          if (results.length >= maxPathsToCollect) searchTruncated = true;
          break;
        }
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

  function solveRec(
    pairIdx: number,
    singIdx: number,
    curBlocked: Set<string>,
    curCheck: ReturnType<typeof checkLocalSpaceAndReachability>
  ): boolean {
    if (timedOut) return false;

    if (pairIdx === pairs.length && singIdx === singletons.length) {
      return true;
    }

    const remPairs = pairs.slice(pairIdx);
    const remSings = singletons.slice(singIdx);

    if (pairIdx < pairs.length) {
      const pair = pairs[pairIdx];

      // Compute exact sound maximum path length for `pair` from remaining free cells & other minimum demands
      const curFree = playableCount - curBlocked.size;
      let otherMinInternal = remSings.length * 5;
      for (let i = pairIdx + 1; i < pairs.length; i++) {
        otherMinInternal += curCheck.minNeededForPairs.get(pairs[i].id) ?? 4;
      }
      const exactMaxLen = 2 + Math.max(0, curFree - otherMinInternal);

      // Block cells mathematically mandatory for OTHER remaining pairs during this pair's path search
      const pairBlocked = new Set<string>(curBlocked);
      for (let i = pairIdx + 1; i < pairs.length; i++) {
        const mand = curCheck.mandatoryKeysByPair.get(pairs[i].id);
        if (mand) {
          for (const mk of mand) pairBlocked.add(mk);
        }
      }

      const candidates = findCandidatePathsForPair(pair, pairBlocked, exactMaxLen);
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
          if (solveRec(pairIdx + 1, singIdx, curBlocked, nextCheck)) {
            return true;
          }
          delete solvedPaths[pair.id];
        }

        for (const k of addedKeys) curBlocked.delete(k);
      }
      return false;
    } else {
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
          if (solveRec(pairIdx, singIdx + 1, curBlocked, nextCheck)) {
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

  const found = solveRec(0, 0, new Set(blocked), initCheck);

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

  if (timedOut || searchTruncated) {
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
 * Ultra-fast necessary topological & arithmetic feasibility check (< 0.2ms).
 * Includes mandatory cut-vertex propagation & component capacity checks so AI NEVER plays dead/corridor-killing cells.
 */
function quickFeasibilityCheck(board: BoardPreset, markers: MarkerMap): boolean {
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

  const blocked = new Set<string>(Object.keys(markers));
  return checkLocalSpaceAndReachability(board, blocked, pairs, singletons).ok;
}

/**
 * BFS graph distances from `origin` to all reachable unoccupied cells (respecting walls & blocked set).
 */
function bfsReachableEmpty(
  board: BoardPreset,
  blocked: Set<string>,
  origin: Coord
): Array<{ pos: Coord; dist: number }> {
  const rows = board.rows;
  const cols = board.cols;
  const startKey = keyOf(origin);
  const queue: Array<{ pos: Coord; dist: number }> = [{ pos: origin, dist: 0 }];
  const visited = new Set<string>([startKey]);
  const reachable: Array<{ pos: Coord; dist: number }> = [];
  let head = 0;

  while (head < queue.length) {
    const { pos, dist } = queue[head++];
    for (const d of DIRS) {
      const nr = pos.r + d.r;
      const nc = pos.c + d.c;
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
      if (board.layout[nr][nc] !== 'EMPTY') continue;
      const nk = `${nr},${nc}`;
      if (blocked.has(nk) || visited.has(nk)) continue;
      visited.add(nk);
      const next = { pos: { r: nr, c: nc }, dist: dist + 1 };
      reachable.push(next);
      queue.push(next);
    }
  }
  return reachable;
}

/**
 * Strategic AI Decision Engine:
 * 1. Checks if current board is IMPOSSIBLE -> calls "不可能" Challenge!
 * 2. Uses exact solution-guided + graph-reachable candidate generation with fast topological pre-screening.
 * 3. Strictly refuses to fall back to any move already proven IMPOSSIBLE.
 */
export interface ChooseAIMoveOptions {
  /** Allow psychological bluff-challenge in complex Zugzwang positions (default: true). */
  allowPsychChallenge?: boolean;
  /** Optional RNG injection for deterministic testing (default: Math.random). */
  rng?: () => number;
}

export function chooseAIMove(
  board: BoardPreset,
  markers: MarkerMap,
  isFirstTurn: boolean,
  options?: ChooseAIMoveOptions
): AIDecision {
  const emptyCells = getEmptyCells(board, markers);
  const usage = getColorUsage(markers);

  const availableColors = PLAYER_COLORS.filter((c) => usage[c] < 2);
  const singletons = PLAYER_COLORS.filter((c) => usage[c] === 1);

  function freeNeighborsCount(pos: Coord, markerMap: MarkerMap): number {
    let free = 0;
    for (const d of DIRS) {
      const nr = pos.r + d.r;
      const nc = pos.c + d.c;
      if (
        nr >= 0 &&
        nr < board.rows &&
        nc >= 0 &&
        nc < board.cols &&
        board.layout[nr][nc] === 'EMPTY' &&
        !markerMap[`${nr},${nc}`]
      ) {
        free++;
      }
    }
    return free;
  }

  // Safe tactical score: prefers open interior/wall-adjacent spots with >= 3 exits,
  // avoids cutting 1-cell-wide corridors (wallOrEdgeAdj === 2 && freeAdj === 2) and 1-exit dead ends.
  function safeSpotScore(pos: Coord): number {
    let wallOrEdgeAdj = 0;
    let markerAdj = 0;
    let freeAdj = 0;
    for (const d of DIRS) {
      const nr = pos.r + d.r;
      const nc = pos.c + d.c;
      if (nr < 0 || nr >= board.rows || nc < 0 || nc >= board.cols || board.layout[nr][nc] !== 'EMPTY') {
        wallOrEdgeAdj++;
      } else if (markers[`${nr},${nc}`]) {
        markerAdj++;
      } else {
        freeAdj++;
      }
    }
    let score = 0;
    if (freeAdj >= 3) score += 5.5;
    else if (freeAdj === 2) score += wallOrEdgeAdj >= 2 ? 2.0 : 4.0;
    else score -= 6.5;

    if (wallOrEdgeAdj === 1) score += 2.0;
    else if (wallOrEdgeAdj === 2) score -= 0.5;
    // Penalize crowding existing markers directly (prevents corridor suffocation!)
    score -= markerAdj * 2.5;
    return score;
  }

  if (isFirstTurn) {
    const color = availableColors[0] ?? 'A';
    const sorted = [...emptyCells].sort((a, b) => {
      const sa =
        safeSpotScore(a) * 1.5 -
        (Math.abs(a.r - Math.floor(board.rows / 2)) + Math.abs(a.c - Math.floor(board.cols / 2))) * 0.4;
      const sb =
        safeSpotScore(b) * 1.5 -
        (Math.abs(b.r - Math.floor(board.rows / 2)) + Math.abs(b.c - Math.floor(board.cols / 2))) * 0.4;
      return sb - sa;
    });
    for (const pick of sorted) {
      const nextMarkers = { ...markers, [keyOf(pick)]: color };
      if (!quickFeasibilityCheck(board, nextMarkers)) continue;
      const testRes = analyzeAndSolve(board, nextMarkers, 80);
      if (testRes.status === 'SOLVABLE') {
        return {
          action: 'PLACE',
          placements: [{ markerId: color, pos: pick }],
          reason: `首手落子 ${color} 占据要道`,
        };
      }
    }
    const pick = sorted[0] ?? emptyCells[0];
    return {
      action: 'PLACE',
      placements: [{ markerId: color, pos: pick }],
      reason: `首手落子 ${color} 占据要道`,
    };
  }

  const check = analyzeAndSolve(board, markers, 380);
  if (check.status === 'IMPOSSIBLE') {
    return {
      action: 'CHALLENGE',
      reason: check.reason,
    };
  }

  if (emptyCells.length < 2 || availableColors.length < 2) {
    return {
      action: 'CHALLENGE',
      reason: '棋盘空位或可用不同颜色标记不足，宣布当前局面无解！',
    };
  }

  const byMarker = getMarkerPositions(markers);
  const freshColors = PLAYER_COLORS.filter((c) => usage[c] === 0);
  const blockedBase = new Set<string>(Object.keys(markers));

  const candidateMap = new Map<string, { placements: StagedPlacement[]; heuristic: number }>();

  function addCandidate(p1: StagedPlacement, p2: StagedPlacement, heuristic: number) {
    if (p1.markerId === p2.markerId) return;
    const k1 = keyOf(p1.pos);
    const k2 = keyOf(p2.pos);
    if (k1 === k2) return;
    const sig =
      p1.markerId < p2.markerId
        ? `${p1.markerId}:${k1}|${p2.markerId}:${k2}`
        : `${p2.markerId}:${k2}|${p1.markerId}:${k1}`;
    const prev = candidateMap.get(sig);
    if (!prev || heuristic > prev.heuristic) {
      candidateMap.set(sig, { placements: [p1, p2], heuristic });
    }
  }

  // === POOL 1: Solution-Guided Guaranteed-Safe Tactical Candidates ===
  // Leverages check.paths & check.singletonCompletions so AI navigates mazes & 1-cell doorways cleanly!
  if (check.status === 'SOLVABLE' && check.paths) {
    const usedByPairs = new Set<string>(Object.keys(markers));
    for (const [mId, path] of Object.entries(check.paths)) {
      if (byMarker.get(mId as MarkerId)?.length === 2) {
        for (const pt of path) usedByPairs.add(keyOf(pt));
      }
    }

    const freeOutsidePairs = emptyCells.filter((p) => !usedByPairs.has(keyOf(p)));
    const freeOutsideAll = emptyCells.filter((p) => {
      const k = keyOf(p);
      if (usedByPairs.has(k)) return false;
      for (const path of Object.values(check.paths ?? {})) {
        if (path.some((pt) => keyOf(pt) === k)) return false;
      }
      return true;
    });

    const safeFreshSpots: Coord[] = [];
    const seenComp = new Set<string>();
    const freeAllSet = new Set(freeOutsideAll.map(keyOf));
    for (const cell of freeOutsideAll) {
      const ck = keyOf(cell);
      if (seenComp.has(ck)) continue;
      const comp: Coord[] = [cell];
      seenComp.add(ck);
      let head = 0;
      while (head < comp.length) {
        const cur = comp[head++];
        for (const d of DIRS) {
          const nk = `${cur.r + d.r},${cur.c + d.c}`;
          if (freeAllSet.has(nk) && !seenComp.has(nk)) {
            seenComp.add(nk);
            comp.push({ r: cur.r + d.r, c: cur.c + d.c });
          }
        }
      }
      if (comp.length >= 6) {
        safeFreshSpots.push(...comp);
      }
    }
    safeFreshSpots.sort((a, b) => safeSpotScore(b) - safeSpotScore(a));

    const guidedFresh = [
      ...safeFreshSpots.slice(0, 5),
      safeFreshSpots[Math.floor(safeFreshSpots.length * 0.45)],
      safeFreshSpots[Math.floor(safeFreshSpots.length * 0.8)],
    ].filter((x): x is Coord => Boolean(x));

    // 1A: Complete an existing singleton along its verified solution / reachable outside-pair space + place 2nd marker
    if (singletons.length > 0 && check.singletonCompletions && check.singletonCompletions.length > 0) {
      for (const comp of check.singletonCompletions.slice(0, 2)) {
        const sc = comp.markerId;
        const sPos = byMarker.get(sc)?.[0];
        const compSpots: Coord[] = [comp.pos];
        if (sPos) {
          const reach = bfsReachableEmpty(board, usedByPairs, sPos).filter((x) => x.dist >= 5);
          if (reach.length > 0) {
            compSpots.push(
              reach[0].pos,
              reach[Math.floor(reach.length * 0.4)].pos,
              reach[Math.floor(reach.length * 0.75)].pos
            );
          }
        }

        const otherColors = availableColors.filter((c) => c !== sc);
        const secondColor = otherColors.find((c) => usage[c] === 1) ?? otherColors[0];
        if (!secondColor) continue;

        const secondPool =
          usage[secondColor] === 1
            ? [
                ...(check.singletonCompletions
                  .filter((x) => x.markerId === secondColor)
                  .map((x) => x.pos)),
                ...freeOutsidePairs.slice(0, 4),
              ]
            : guidedFresh.length > 0
              ? guidedFresh
              : freeOutsidePairs.slice(0, 6);

        for (const p1 of compSpots) {
          for (const p2 of secondPool.slice(0, 5)) {
            addCandidate(
              { markerId: sc, pos: p1 },
              { markerId: secondColor, pos: p2 },
              22 + safeSpotScore(p1) + safeSpotScore(p2)
            );
          }
        }
      }
    }

    // 1B: Place two fresh colors cleanly in safe free components
    if (freshColors.length >= 2 && guidedFresh.length >= 2) {
      for (let i = 0; i < Math.min(4, guidedFresh.length); i++) {
        for (let j = i + 1; j < Math.min(6, guidedFresh.length); j++) {
          addCandidate(
            { markerId: freshColors[0], pos: guidedFresh[i] },
            { markerId: freshColors[1], pos: guidedFresh[j] },
            16 + safeSpotScore(guidedFresh[i]) + safeSpotScore(guidedFresh[j])
          );
        }
      }
    }
  }

  // === POOL 2: Graph-Reachable Singleton Completions & Safe Tactical Candidates ===
  const sortedSafeEmpty = [...emptyCells].sort((a, b) => safeSpotScore(b) - safeSpotScore(a));
  const diverseSafeSpots: Coord[] = [
    ...sortedSafeEmpty.slice(0, 6),
    sortedSafeEmpty[Math.floor(sortedSafeEmpty.length * 0.25)],
    sortedSafeEmpty[Math.floor(sortedSafeEmpty.length * 0.5)],
    sortedSafeEmpty[Math.floor(sortedSafeEmpty.length * 0.75)],
    sortedSafeEmpty[Math.floor(sortedSafeEmpty.length * 0.9)],
  ].filter((x): x is Coord => Boolean(x));

  for (const sc of singletons.slice(0, 2)) {
    const sPos = byMarker.get(sc)?.[0];
    if (!sPos) continue;
    const reachable = bfsReachableEmpty(board, blockedBase, sPos);
    const preferredDist = reachable.filter((x) => x.dist >= 5 && x.dist <= 13);
    const pool = preferredDist.length > 0 ? preferredDist : reachable.filter((x) => x.dist >= 3);
    const picked = [
      ...pool.slice(0, 3),
      pool[Math.floor(pool.length * 0.35)],
      pool[Math.floor(pool.length * 0.65)],
      pool[pool.length - 1],
    ]
      .filter((x): x is { pos: Coord; dist: number } => Boolean(x))
      .map((x) => x.pos);

    const otherColors = availableColors.filter((c) => c !== sc);
    const secondColor = otherColors.find((c) => usage[c] === 1) ?? otherColors[0];
    if (!secondColor) continue;

    for (const p1 of picked) {
      for (const p2 of diverseSafeSpots.slice(0, 5)) {
        addCandidate(
          { markerId: sc, pos: p1 },
          { markerId: secondColor, pos: p2 },
          14 + safeSpotScore(p1) + safeSpotScore(p2)
        );
      }
    }
  }

  if (freshColors.length >= 2) {
    const c1 = freshColors[0];
    const c2 = freshColors[1];
    for (let i = 0; i < Math.min(5, diverseSafeSpots.length); i++) {
      for (let j = i + 1; j < Math.min(7, diverseSafeSpots.length); j++) {
        addCandidate(
          { markerId: c1, pos: diverseSafeSpots[i] },
          { markerId: c2, pos: diverseSafeSpots[j] },
          10 + safeSpotScore(diverseSafeSpots[i]) + safeSpotScore(diverseSafeSpots[j])
        );
      }
    }
  }

  // Pre-screen ALL candidates with mandatory cut-vertex + component capacity feasibility check!
  const feasibleCandidates = Array.from(candidateMap.values())
    .sort((a, b) => b.heuristic - a.heuristic)
    .filter((cand) => {
      const testMarkers: MarkerMap = { ...markers };
      for (const pl of cand.placements) testMarkers[keyOf(pl.pos)] = pl.markerId;
      return quickFeasibilityCheck(board, testMarkers);
    });

  const aiStart = performance.now();
  let bestSolvable: { placements: StagedPlacement[]; score: number } | null = null;
  let bestUnknown: { placements: StagedPlacement[]; score: number } | null = null;

  for (const cand of feasibleCandidates.slice(0, 32)) {
    if (performance.now() - aiStart > 420 && (bestSolvable || bestUnknown)) break;

    const testMarkers: MarkerMap = { ...markers };
    for (const pl of cand.placements) {
      testMarkers[keyOf(pl.pos)] = pl.markerId;
    }

    const res = analyzeAndSolve(board, testMarkers, 80);
    if (res.status === 'SOLVABLE') {
      const compressionRatio = res.emptyCount > 0 ? res.minRequiredEmpty / res.emptyCount : 0;
      const openBonus =
        freeNeighborsCount(cand.placements[0].pos, testMarkers) +
        freeNeighborsCount(cand.placements[1].pos, testMarkers);
      const tacticalScore = compressionRatio * 45 + cand.heuristic * 0.45 + openBonus * 0.8;
      if (!bestSolvable || tacticalScore > bestSolvable.score) {
        bestSolvable = { placements: cand.placements, score: tacticalScore };
      }
      if (performance.now() - aiStart > 220) break;
    } else if (res.status === 'UNKNOWN') {
      if (!bestUnknown || cand.heuristic > bestUnknown.score) {
        bestUnknown = { placements: cand.placements, score: cand.heuristic };
      }
    }
  }

  if (bestSolvable) {
    return {
      action: 'PLACE',
      placements: bestSolvable.placements,
      reason: `压缩棋盘空间并保留可行全局解`,
    };
  }

  // If current board wasn't proven SOLVABLE yet AND our curated pool found no SOLVABLE continuation,
  // run a deeper exact verification on the CURRENT board before trying fallback placements!
  if (check.status === 'UNKNOWN') {
    const deepCheck = analyzeAndSolve(board, markers, 750);
    if (deepCheck.status === 'IMPOSSIBLE') {
      return {
        action: 'CHALLENGE',
        reason: deepCheck.reason,
      };
    }
  }

  // === FALLBACK BOARD-WIDE FEASIBLE SWEEP ===
  // Scan distributed empty cells across the board; NEVER save a move already proven IMPOSSIBLE!
  const fallbackColorPairs: Array<[PlayerColorId, PlayerColorId]> = [];
  if (singletons.length > 0 && availableColors.length >= 2) {
    const s0 = singletons[0];
    const other = availableColors.find((c) => c !== s0)!;
    fallbackColorPairs.push([s0, other]);
  }
  if (freshColors.length >= 2) {
    fallbackColorPairs.push([freshColors[0], freshColors[1]]);
  }
  if (fallbackColorPairs.length === 0) {
    fallbackColorPairs.push([availableColors[0], availableColors[1]]);
  }

  let firstUnrefutedFeasible: StagedPlacement[] | null = null;
  const sweepStep = Math.max(1, Math.floor(sortedSafeEmpty.length / 10));

  for (const [fc1, fc2] of fallbackColorPairs) {
    for (let i = 0; i < sortedSafeEmpty.length; i += sweepStep) {
      if (performance.now() - aiStart > 680) break;
      for (let j = i + 1; j < sortedSafeEmpty.length; j += sweepStep) {
        if (performance.now() - aiStart > 680) break;
        const orders: Array<[Coord, Coord]> =
          usage[fc1] === 1 || usage[fc2] === 1
            ? [
                [sortedSafeEmpty[i], sortedSafeEmpty[j]],
                [sortedSafeEmpty[j], sortedSafeEmpty[i]],
              ]
            : [[sortedSafeEmpty[i], sortedSafeEmpty[j]]];

        for (const [pos1, pos2] of orders) {
          const placements: StagedPlacement[] = [
            { markerId: fc1, pos: pos1 },
            { markerId: fc2, pos: pos2 },
          ];
          const testMarkers: MarkerMap = { ...markers };
          testMarkers[keyOf(pos1)] = fc1;
          testMarkers[keyOf(pos2)] = fc2;

          if (!quickFeasibilityCheck(board, testMarkers)) continue;

          const res = analyzeAndSolve(board, testMarkers, 65);
          if (res.status === 'SOLVABLE') {
            return {
              action: 'PLACE',
              placements,
              reason: `稳健拓展全局连通布局`,
            };
          }
          if (res.status === 'UNKNOWN') {
            if (!bestUnknown) bestUnknown = { placements, score: 0 };
            if (!firstUnrefutedFeasible) firstUnrefutedFeasible = placements;
          }
        }
      }
    }
  }

  if (bestUnknown) {
    return {
      action: 'PLACE',
      placements: bestUnknown.placements,
      reason: `布置复杂拓扑布局`,
    };
  }

  if (firstUnrefutedFeasible) {
    return {
      action: 'PLACE',
      placements: firstUnrefutedFeasible,
      reason: `稳健落子推进局势`,
    };
  }

  // If NO continuation survived feasibility/solver checks AND current board was never proven SOLVABLE,
  // challenge the opponent instead of dumping an obviously impossible move!
  if (check.status !== 'SOLVABLE') {
    return {
      action: 'CHALLENGE',
      reason: '经深度拓扑推演，当前盘面已无法容纳合法连线，宣布无解！',
    };
  }

  // === ZUGZWANG GRANDMASTER BLUFF EVALUATOR ===
  // Reached ONLY when the current board IS genuinely SOLVABLE (so challenging loses Proof Phase),
  // yet NO 2-marker placement leaves the board solvable (true mathematical Zugzwang).
  // Choose the most subtle, plausible move: keep all existing pairs + newly completed singletons
  // validly connectable (>= 6 cells) and maximize remaining singletons' contiguous free space.
  const usedByPairs = new Set<string>(Object.keys(markers));
  if (check.paths) {
    for (const [mId, path] of Object.entries(check.paths)) {
      if (byMarker.get(mId as MarkerId)?.length === 2) {
        for (const pt of path) usedByPairs.add(keyOf(pt));
      }
    }
  }
  const freeOutsidePairs = emptyCells.filter((p) => !usedByPairs.has(keyOf(p)));
  const bluffSpots = freeOutsidePairs.length >= 2 ? freeOutsidePairs : sortedSafeEmpty.slice(0, 18);

  const bluffCandidates: StagedPlacement[][] = [];
  const bluffSeen = new Set<string>();
  const pushBluff = (p1: StagedPlacement, p2: StagedPlacement) => {
    if (p1.markerId === p2.markerId) return;
    const k1 = keyOf(p1.pos);
    const k2 = keyOf(p2.pos);
    if (k1 === k2) return;
    const sig =
      p1.markerId < p2.markerId
        ? `${p1.markerId}:${k1}|${p2.markerId}:${k2}`
        : `${p2.markerId}:${k2}|${p1.markerId}:${k1}`;
    if (bluffSeen.has(sig)) return;
    bluffSeen.add(sig);
    bluffCandidates.push([p1, p2]);
  };

  // Priority A: Complete an existing singleton cleanly at BFS dist >= 5 outside usedByPairs + place 2nd marker
  for (const sc of singletons.slice(0, 2)) {
    const sPos = byMarker.get(sc)?.[0];
    if (!sPos) continue;
    const reachOutside = bfsReachableEmpty(board, usedByPairs, sPos);
    const validTargets = reachOutside.filter((x) => x.dist >= 5).map((x) => x.pos);
    const fallbackTargets =
      validTargets.length > 0
        ? validTargets
        : bfsReachableEmpty(board, blockedBase, sPos)
            .filter((x) => x.dist >= 5)
            .map((x) => x.pos);

    const otherColors = availableColors.filter((c) => c !== sc);
    const secondColor = otherColors.find((c) => usage[c] === 1) ?? otherColors[0];
    if (!secondColor) continue;

    for (const t1 of fallbackTargets.slice(0, 12)) {
      for (const t2 of bluffSpots.slice(0, 16)) {
        pushBluff({ markerId: sc, pos: t1 }, { markerId: secondColor, pos: t2 });
      }
    }
  }

  // Priority B: Place two fresh/available colors in freeOutsidePairs
  if (availableColors.length >= 2) {
    const [c1, c2] = freshColors.length >= 2 ? [freshColors[0], freshColors[1]] : [availableColors[0], availableColors[1]];
    for (let i = 0; i < Math.min(12, bluffSpots.length); i++) {
      for (let j = i + 1; j < Math.min(12, bluffSpots.length); j++) {
        pushBluff({ markerId: c1, pos: bluffSpots[i] }, { markerId: c2, pos: bluffSpots[j] });
      }
    }
  }

  function scoreZugzwangBluff(placements: StagedPlacement[]): number {
    const testMarkers: MarkerMap = { ...markers };
    const k1 = keyOf(placements[0].pos);
    const k2 = keyOf(placements[1].pos);
    testMarkers[k1] = placements[0].markerId;
    testMarkers[k2] = placements[1].markerId;

    let score = safeSpotScore(placements[0].pos) + safeSpotScore(placements[1].pos);

    // Strongly avoid stepping onto any existing pair's solution path
    if (usedByPairs.has(k1)) score -= 700;
    if (usedByPairs.has(k2)) score -= 700;

    // Evaluate all pairs & singletons in testMarkers
    const testByMarker = getMarkerPositions(testMarkers);
    const blockedWithPairs = new Set<string>(usedByPairs);
    blockedWithPairs.add(k1);
    blockedWithPairs.add(k2);

    // Check newly completed pairs (e.g. completing a singleton)
    for (const [mId, list] of testByMarker.entries()) {
      if (list.length !== 2) continue;
      const wasAlreadyPair = byMarker.get(mId)?.length === 2;
      if (wasAlreadyPair) continue;

      const [a, b] = list;
      const minEdges = manhattan(a, b) === 1 ? 2 : 1;
      const edgesOutside = bfsShortestEdges(board, blockedWithPairs, a, b, minEdges);
      if (Number.isFinite(edgesOutside) && edgesOutside >= 5) {
        score += 550;
        // Reserve one shortest path for this newly completed pair when measuring leftover singleton space
        const rows = board.rows;
        const cols = board.cols;
        const q: Coord[] = [a];
        const parent = new Map<string, string | null>([[keyOf(a), null]]);
        let head = 0;
        const goalK = keyOf(b);
        while (head < q.length) {
          const cur = q[head++];
          const ck = keyOf(cur);
          let foundGoal = false;
          for (const d of DIRS) {
            const nr = cur.r + d.r;
            const nc = cur.c + d.c;
            if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
            if (board.layout[nr][nc] !== 'EMPTY') continue;
            const nk = `${nr},${nc}`;
            if (nk === goalK) {
              if (minEdges === 1 || ck !== keyOf(a)) {
                parent.set(goalK, ck);
                foundGoal = true;
                break;
              }
              continue;
            }
            if (blockedWithPairs.has(nk) || parent.has(nk)) continue;
            parent.set(nk, ck);
            q.push({ r: nr, c: nc });
          }
          if (foundGoal) break;
        }
        let walk = parent.get(goalK) ?? null;
        while (walk && walk !== keyOf(a)) {
          blockedWithPairs.add(walk);
          walk = parent.get(walk) ?? null;
        }
      } else if (Number.isFinite(edgesOutside)) {
        // Short distance (< 5 edges, i.e., < 6 cells) in a corridor -> blatantly illegal!
        score -= 1600;
      } else {
        score -= 2200;
      }
    }

    // Score remaining singletons by their largest single-branch reachable space outside pair paths,
    // while strictly penalizing total cell deficit (so 1-cell-short bluffs always beat multi-singleton overcrowding!).
    let singletonCount = 0;
    const unionReachableForSingletons = new Set<string>();
    for (const [, list] of testByMarker.entries()) {
      if (list.length !== 1) continue;
      singletonCount++;
      const sPos = list[0];
      let bestBranch: Set<string> = new Set();
      for (const d of DIRS) {
        const nr = sPos.r + d.r;
        const nc = sPos.c + d.c;
        if (nr < 0 || nr >= board.rows || nc < 0 || nc >= board.cols) continue;
        if (board.layout[nr][nc] !== 'EMPTY') continue;
        const startK = `${nr},${nc}`;
        if (blockedWithPairs.has(startK)) continue;
        const vis = new Set<string>([startK]);
        const q: Coord[] = [{ r: nr, c: nc }];
        let head = 0;
        while (head < q.length && vis.size < 12) {
          const cur = q[head++];
          for (const d2 of DIRS) {
            const rr = cur.r + d2.r;
            const cc = cur.c + d2.c;
            if (rr < 0 || rr >= board.rows || cc < 0 || cc >= board.cols) continue;
            if (board.layout[rr][cc] !== 'EMPTY') continue;
            const nk = `${rr},${cc}`;
            if (blockedWithPairs.has(nk) || vis.has(nk)) continue;
            vis.add(nk);
            q.push({ r: rr, c: cc });
          }
        }
        if (vis.size > bestBranch.size) bestBranch = vis;
      }
      for (const ck of bestBranch) unionReachableForSingletons.add(ck);
      if (bestBranch.size === 0) {
        score -= 1200;
      } else {
        score += Math.min(5, bestBranch.size) * 90;
      }
    }

    // Penalize exact remaining space deficit for singletons (5 cells required per singleton)
    const singletonDeficit = Math.max(0, singletonCount * 5 - unionReachableForSingletons.size);
    score -= singletonDeficit * 320;
    score -= singletonCount * 140;

    return score;
  }

  let bestBluff: StagedPlacement[] | null = null;
  let bestBluffScore = -Infinity;
  for (const cand of bluffCandidates) {
    const sc = scoreZugzwangBluff(cand);
    if (sc > bestBluffScore) {
      bestBluffScore = sc;
      bestBluff = cand;
    }
  }

  // === PSYCHOLOGICAL BLUFF-CHALLENGE IN COMPLEX ZUGZWANG ===
  // When the board IS mathematically solvable yet every 2-marker move destroys solvability,
  // a human grandmaster (like in The Devil's Plan) will sometimes proactively call "不可能"
  // on a sufficiently tangled board, gambling that the opponent will misroute or run out of time
  // during the 5-minute Proof Phase — especially when no subtle 2-marker bluff exists.
  if (options?.allowPsychChallenge !== false) {
    let pairCount = 0;
    let currentSingletonCount = 0;
    let pairPathCells = 0;
    let longPairs = 0;
    let windingPairs = 0;

    for (const [mId, list] of byMarker.entries()) {
      if (list.length === 2) {
        pairCount++;
        const solPath = check.paths?.[mId];
        if (solPath) {
          pairPathCells += solPath.length;
          if (solPath.length >= 10) longPairs++;
          const detour = solPath.length - 1 - manhattan(list[0], list[1]);
          if (detour >= 4) windingPairs++;
        }
      } else if (list.length === 1) {
        currentSingletonCount++;
      }
    }

    const activeColorCount = pairCount + currentSingletonCount;
    const slack = Math.max(0, check.emptyCount - check.minRequiredEmpty);

    // Only attempt psychological bluff-challenges on genuinely intricate boards so AI never
    // embarrassingly challenges a trivial 2-pair layout.
    const isBoardComplexEnough =
      activeColorCount >= 4 &&
      pairCount >= 3 &&
      (pairPathCells >= 30 || pairCount >= 5 || longPairs >= 2 || windingPairs >= 2);

    if (isBoardComplexEnough) {
      let psychChallengeChance = 0.18;
      // More pairs, longer routes, winding detours, and tighter slack all raise human proof error rate
      psychChallengeChance += Math.min(0.20, Math.max(0, pairCount - 3) * 0.06);
      psychChallengeChance += Math.min(0.14, Math.max(0, pairPathCells - 28) * 0.005);
      psychChallengeChance += Math.min(0.12, windingPairs * 0.045);
      if (slack <= 10) psychChallengeChance += 0.08;
      else if (slack <= 18) psychChallengeChance += 0.04;

      // Game-theoretic trade-off: if our best 2-marker bluff is blatantly weak, challenging right now
      // is far stronger than handing the opponent an obvious winning challenge next turn.
      if (bestBluffScore < -1200) psychChallengeChance += 0.25;
      else if (bestBluffScore < -500) psychChallengeChance += 0.18;
      else if (bestBluffScore >= 400) psychChallengeChance -= 0.08;

      psychChallengeChance = Math.max(0.15, Math.min(0.72, psychChallengeChance));

      const roll = (options?.rng ?? Math.random)();
      if (roll < psychChallengeChance) {
        return {
          action: 'CHALLENGE',
          reason: `心理博弈施压：盘面已高度复杂（${pairCount}对 / ${pairPathCells}格路线），主动质疑迫使对手在 5 分钟内完整自证！`,
        };
      }
    }
  }

  return {
    action: 'PLACE',
    placements: bestBluff ?? [
      { markerId: availableColors[0], pos: bluffSpots[0] ?? emptyCells[0] },
      { markerId: availableColors[1], pos: bluffSpots[1] ?? emptyCells[1] },
    ],
    reason: `终局极限博弈落子`,
  };
}
