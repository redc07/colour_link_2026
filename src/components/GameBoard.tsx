import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { MARKERS } from '../data/boards';
import { keyOf, MarkerMap } from '../engine/solver';
import { BoardPreset, Coord, MarkerId, StagedPlacement } from '../types/game';

interface GameBoardProps {
  board: BoardPreset;
  markers: MarkerMap;
  stagedPlacements?: StagedPlacement[];
  paths?: Record<string, Coord[]>;
  auxPaths?: Record<string, Coord[]>;
  interactiveMode: 'PLACE' | 'DRAW_PATH' | 'DRAW_AUX' | 'READONLY';
  activeDrawColor: MarkerId | null;
  onSelectDrawColor?: (id: MarkerId) => void;
  onCellClickPlace?: (pos: Coord) => void;
  onRightClickCell?: (pos: Coord) => void;
  onUpdatePath?: (id: MarkerId, path: Coord[]) => void;
  onUpdateAuxPath?: (id: MarkerId, path: Coord[]) => void;
  highlightLastMoves?: Coord[];
  removableKeys?: Set<string>;
  fxEnabled?: boolean;
  shakeEvent?: { id: number; intensity: 'LIGHT' | 'HEAVY' } | null;
}

export const GameBoard: React.FC<GameBoardProps> = ({
  board,
  markers,
  stagedPlacements = [],
  paths = {},
  auxPaths = {},
  interactiveMode,
  activeDrawColor,
  onSelectDrawColor,
  onCellClickPlace,
  onRightClickCell,
  onUpdatePath,
  onUpdateAuxPath,
  highlightLastMoves = [],
  removableKeys,
  fxEnabled = true,
  shakeEvent = null,
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const [dragColor, setDragColor] = useState<MarkerId | null>(null);
  const [dragTarget, setDragTarget] = useState<'PROOF' | 'AUX'>('PROOF');
  const [shaking, setShaking] = useState<'NONE' | 'LIGHT' | 'HEAVY'>('NONE');
  const gridRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!fxEnabled || !shakeEvent) return;
    setShaking(shakeEvent.intensity);
    const t = window.setTimeout(() => setShaking('NONE'), 280);
    return () => window.clearTimeout(t);
  }, [fxEnabled, shakeEvent]);

  const stagedMap = new Map<string, StagedPlacement>();
  for (const s of stagedPlacements) {
    stagedMap.set(keyOf(s.pos), s);
  }

  // Unified marker lookup (confirmed markers + staged markers) so aux lines drawn from staged tokens use their true color!
  const getEffectiveMarker = useCallback(
    (pk: string): MarkerId | undefined => {
      return stagedMap.get(pk)?.markerId ?? markers[pk];
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [markers, stagedPlacements]
  );

  const lastMoveSet = new Set(highlightLastMoves.map(keyOf));

  const pathOwnerAtCell = new Map<string, MarkerId>();
  for (const [mId, pts] of Object.entries(paths)) {
    for (const pt of pts) {
      pathOwnerAtCell.set(keyOf(pt), mId as MarkerId);
    }
  }

  const auxOwnerAtCell = new Map<string, MarkerId>();
  for (const [mId, pts] of Object.entries(auxPaths)) {
    for (const pt of pts) {
      auxOwnerAtCell.set(keyOf(pt), mId as MarkerId);
    }
  }

  const stopDragging = useCallback(() => {
    setIsDragging(false);
    setDragColor(null);
  }, []);

  useEffect(() => {
    window.addEventListener('pointerup', stopDragging);
    return () => window.removeEventListener('pointerup', stopDragging);
  }, [stopDragging]);

  const extendOrBacktrackPath = useCallback(
    (color: MarkerId, pos: Coord, target: 'PROOF' | 'AUX') => {
      const updater = target === 'AUX' ? onUpdateAuxPath : onUpdatePath;
      const sourcePaths = target === 'AUX' ? auxPaths : paths;
      const ownerMap = target === 'AUX' ? auxOwnerAtCell : pathOwnerAtCell;

      if (!updater) return;
      const cellKind = board.layout[pos.r]?.[pos.c];
      if (cellKind !== 'EMPTY') return;

      const currentPath = sourcePaths[color] ?? [];
      const pk = keyOf(pos);
      const markerHere = target === 'AUX' ? getEffectiveMarker(pk) : markers[pk];

      if (currentPath.length === 0) {
        if (target === 'AUX') {
          if (!markerHere || markerHere === color) {
            updater(color, [pos]);
          }
        } else if (markerHere === color) {
          updater(color, [pos]);
        }
        return;
      }

      const last = currentPath[currentPath.length - 1];
      if (last.r === pos.r && last.c === pos.c) return;

      if (currentPath.length >= 2) {
        const prev = currentPath[currentPath.length - 2];
        if (prev.r === pos.r && prev.c === pos.c) {
          updater(color, currentPath.slice(0, -1));
          return;
        }
      }

      const first = currentPath[0];
      const firstMarker = target === 'AUX' ? getEffectiveMarker(keyOf(first)) : markers[keyOf(first)];
      const lastMarker = target === 'AUX' ? getEffectiveMarker(keyOf(last)) : markers[keyOf(last)];
      const alreadyClosed =
        currentPath.length >= 2 && firstMarker === color && lastMarker === color;
      if (alreadyClosed) return;

      const dist = Math.abs(last.r - pos.r) + Math.abs(last.c - pos.c);
      if (dist !== 1) return;

      if (currentPath.some((p) => p.r === pos.r && p.c === pos.c)) return;

      if (markerHere && markerHere !== color) return;

      const owner = ownerMap.get(pk);
      if (owner && owner !== color) return;

      updater(color, [...currentPath, pos]);
    },
    [auxOwnerAtCell, auxPaths, board.layout, getEffectiveMarker, markers, onUpdateAuxPath, onUpdatePath, pathOwnerAtCell, paths]
  );

  const startPathDrag = (
    pos: Coord,
    target: 'PROOF' | 'AUX',
    markerHere: MarkerId | undefined
  ) => {
    const sourcePaths = target === 'AUX' ? auxPaths : paths;
    const ownerMap = target === 'AUX' ? auxOwnerAtCell : pathOwnerAtCell;
    const updater = target === 'AUX' ? onUpdateAuxPath : onUpdatePath;
    const pk = keyOf(pos);

    if (markerHere) {
      onSelectDrawColor?.(markerHere);
      const existing = sourcePaths[markerHere] ?? [];
      const head = existing[existing.length - 1];
      if (head && head.r === pos.r && head.c === pos.c) {
        setDragColor(markerHere);
        setDragTarget(target);
        setIsDragging(true);
      } else if (
        existing.length >= 1 &&
        head &&
        Math.abs(head.r - pos.r) + Math.abs(head.c - pos.c) === 1
      ) {
        extendOrBacktrackPath(markerHere, pos, target);
        setDragColor(markerHere);
        setDragTarget(target);
        setIsDragging(true);
      } else {
        updater?.(markerHere, [pos]);
        setDragColor(markerHere);
        setDragTarget(target);
        setIsDragging(true);
      }
      return;
    }

    const owner = ownerMap.get(pk);
    if (owner) {
      const cur = sourcePaths[owner] ?? [];
      const idx = cur.findIndex((p) => p.r === pos.r && p.c === pos.c);
      if (idx !== -1) {
        onSelectDrawColor?.(owner);
        updater?.(owner, cur.slice(0, idx + 1));
        setDragColor(owner);
        setDragTarget(target);
        setIsDragging(true);
        return;
      }
    }

    if (activeDrawColor) {
      const existing = sourcePaths[activeDrawColor] ?? [];
      if (existing.length === 0 && target === 'AUX') {
        updater?.(activeDrawColor, [pos]);
      } else {
        extendOrBacktrackPath(activeDrawColor, pos, target);
      }
      setDragColor(activeDrawColor);
      setDragTarget(target);
      setIsDragging(true);
    }
  };

  const handleCellPointerDown = (pos: Coord, e: React.PointerEvent) => {
    const kind = board.layout[pos.r][pos.c];
    const pk = keyOf(pos);
    const confirmedMarker = markers[pk];
    const effectiveMarker = getEffectiveMarker(pk);

    if (e.button === 2) {
      e.preventDefault();
      const auxOwner = auxOwnerAtCell.get(pk);
      if (
        (interactiveMode === 'DRAW_AUX' || (interactiveMode === 'PLACE' && e.shiftKey)) &&
        auxOwner &&
        onUpdateAuxPath
      ) {
        onUpdateAuxPath(auxOwner, []);
        return;
      }

      if (interactiveMode === 'DRAW_PATH') {
        if (removableKeys?.has(pk) && onRightClickCell) {
          onRightClickCell(pos);
          return;
        }
        const targetColor = confirmedMarker ?? pathOwnerAtCell.get(pk);
        if (targetColor && onUpdatePath) {
          onUpdatePath(targetColor, []);
          return;
        }
      }

      if (onRightClickCell) {
        onRightClickCell(pos);
        return;
      }

      if (auxOwner && onUpdateAuxPath) {
        onUpdateAuxPath(auxOwner, []);
      }
      return;
    }

    if (interactiveMode === 'READONLY') return;
    if (kind !== 'EMPTY') return;

    if (e.shiftKey || interactiveMode === 'DRAW_AUX') {
      e.preventDefault();
      // Pass effectiveMarker (includes staged markers like B!) so dragging from B uses B's color!
      startPathDrag(pos, 'AUX', effectiveMarker);
      return;
    }

    if (interactiveMode === 'PLACE') {
      onCellClickPlace?.(pos);
      return;
    }

    if (interactiveMode === 'DRAW_PATH') {
      e.preventDefault();
      startPathDrag(pos, 'PROOF', confirmedMarker);
    }
  };

  const handleCellPointerEnter = (pos: Coord) => {
    if (!isDragging || !dragColor) return;
    if (interactiveMode !== 'DRAW_PATH' && interactiveMode !== 'DRAW_AUX' && dragTarget !== 'AUX') {
      return;
    }
    extendOrBacktrackPath(dragColor, pos, dragTarget);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!isDragging || !dragColor) return;
    const touch = e.touches[0];
    if (!touch) return;
    const el = document.elementFromPoint(touch.clientX, touch.clientY) as HTMLElement | null;
    const rAttr = el?.closest('[data-cell-r]')?.getAttribute('data-cell-r');
    const cAttr = el?.closest('[data-cell-c]')?.getAttribute('data-cell-c');
    if (rAttr !== null && cAttr !== null && rAttr !== undefined && cAttr !== undefined) {
      extendOrBacktrackPath(dragColor, { r: Number(rAttr), c: Number(cAttr) }, dragTarget);
    }
  };

  const colLabels = Array.from({ length: board.cols }, (_, i) => String(i));
  const maxWidthClass =
    board.cols >= 12 || board.rows >= 12
      ? 'max-w-[560px]'
      : board.rows >= 10
        ? 'max-w-[460px]'
        : 'max-w-[500px]';

  const renderPathLayer = (pathMap: Record<string, Coord[]>, isAux: boolean) =>
    Object.entries(pathMap).map(([id, pts]) => {
      if (!pts || pts.length < 2) return null;
      const info = MARKERS[id as MarkerId];
      const strokeColor =
        id === 'X' ? '#2B313C' : id === 'Y' ? '#FFFFFF' : info?.hex ?? '#F59E0B';
      const d = pts
        .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.c * 100 + 50} ${p.r * 100 + 50}`)
        .join(' ');

      const head = pts[pts.length - 1];
      const first = pts[0];
      const firstMarker = isAux ? getEffectiveMarker(keyOf(first)) : markers[keyOf(first)];
      const headMarker = isAux ? getEffectiveMarker(keyOf(head)) : markers[keyOf(head)];
      const isCompleted = pts.length >= 2 && firstMarker === id && headMarker === id;
      const validLen = pts.length >= 6;

      return (
        <g key={`${isAux ? 'aux' : 'proof'}-${id}`} opacity={isAux ? 0.85 : 1}>
          <path
            d={d}
            fill="none"
            stroke="#0F172A"
            strokeWidth={isAux ? 30 : 38}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={isAux ? '16 10' : undefined}
          />
          <path
            d={d}
            fill="none"
            stroke={strokeColor}
            strokeWidth={isAux ? 20 : 28}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={isAux ? '16 10' : undefined}
          />
          {!isAux && isCompleted && validLen && (
            <path
              d={d}
              fill="none"
              stroke={id === 'Y' ? '#94A3B8' : '#FFFFFF'}
              strokeWidth={4}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeOpacity={0.35}
            />
          )}
          {(interactiveMode === 'DRAW_PATH' || isAux) && (
            <g transform={`translate(${head.c * 100 + 72}, ${head.r * 100 + 22})`}>
              <rect
                x={-22}
                y={-13}
                width={44}
                height={24}
                rx={6}
                fill="#0F172A"
                stroke={validLen ? '#10B981' : '#F59E0B'}
                strokeWidth={2.5}
              />
              <text
                x={0}
                y={4}
                textAnchor="middle"
                fontSize={15}
                fontWeight={700}
                fontFamily="Silkscreen, JetBrains Mono, monospace"
                fill={validLen ? '#34D399' : '#FBBF24'}
              >
                {pts.length}
              </text>
            </g>
          )}
        </g>
      );
    });

  const shakeAnimate =
    shaking === 'HEAVY'
      ? { x: [0, -7, 7, -5, 5, -2, 0], rotate: [0, -0.8, 0.8, -0.4, 0] }
      : shaking === 'LIGHT'
        ? { x: [0, -3, 3, -1, 0], scale: [1, 1.01, 1] }
        : { x: 0, rotate: 0, scale: 1 };

  const tokenTextSize =
    board.cols >= 13 || board.rows >= 13
      ? 'text-[9px] sm:text-[11px]'
      : board.cols >= 10 || board.rows >= 10
        ? 'text-xs sm:text-sm'
        : 'text-sm sm:text-base';

  return (
    <motion.div
      animate={shakeAnimate}
      transition={{ duration: 0.24, ease: 'easeOut' }}
      className="w-full flex flex-col items-center select-none"
    >
      <div
        className={`w-full ${maxWidthClass} rounded-2xl p-3 sm:p-4 shadow-2xl border-2 border-slate-400/80`}
        style={{
          backgroundColor: '#EFECE6',
          backgroundImage:
            'repeating-linear-gradient(0deg, rgba(15,23,42,0.03) 0px, rgba(15,23,42,0.03) 1px, transparent 1px, transparent 4px)',
        }}
      >
        <div className="flex items-center pl-6 mb-1">
          <div
            className="grid w-full"
            style={{ gridTemplateColumns: `repeat(${board.cols}, minmax(0, 1fr))` }}
          >
            {colLabels.map((lbl) => (
              <div
                key={lbl}
                className="text-center text-[10px] sm:text-[11px] font-mono-tabular text-slate-600 font-semibold"
              >
                {lbl}
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-stretch gap-1.5">
          <div
            className="grid w-5 shrink-0"
            style={{ gridTemplateRows: `repeat(${board.rows}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: board.rows }, (_, r) => (
              <div
                key={r}
                className="flex items-center justify-end pr-0.5 text-[10px] sm:text-[11px] font-mono-tabular text-slate-600 font-semibold"
              >
                {r}
              </div>
            ))}
          </div>

          <div
            ref={gridRef}
            onContextMenu={(e) => e.preventDefault()}
            onTouchMove={handleTouchMove}
            style={{ aspectRatio: `${board.cols} / ${board.rows}` }}
            className="relative flex-1 bg-[#CBD5E1] border-2 border-slate-900 shadow-inner touch-none overflow-hidden"
          >
            <div
              className="grid w-full h-full gap-[1px] bg-slate-400/80"
              style={{
                gridTemplateColumns: `repeat(${board.cols}, minmax(0, 1fr))`,
                gridTemplateRows: `repeat(${board.rows}, minmax(0, 1fr))`,
              }}
            >
              {board.layout.map((row, r) =>
                row.map((kind, c) => {
                  const pos = { r, c };
                  const k = keyOf(pos);
                  const markerId = markers[k];
                  const staged = stagedMap.get(k);
                  const displayId = staged?.markerId ?? markerId;
                  const info = displayId ? MARKERS[displayId] : null;
                  const isLastMove = lastMoveSet.has(k);
                  const isRemovable = removableKeys?.has(k) || Boolean(staged);

                  if (kind === 'VOID') {
                    return (
                      <div key={k} className="w-full h-full bg-[#EFECE6] pointer-events-none" />
                    );
                  }

                  if (kind === 'WALL') {
                    return (
                      <button
                        key={k}
                        type="button"
                        onPointerDown={(e) => handleCellPointerDown(pos, e)}
                        className="w-full h-full bg-[#1C2026] p-[2px] sm:p-[3px] relative cursor-default focus-visible:outline-none"
                        aria-label="障碍墙"
                      >
                        <div className="w-full h-full rounded-[2px] bg-[#13161B] border border-slate-700/60 shadow-inner" />
                      </button>
                    );
                  }

                  const isInteractiveEmpty =
                    interactiveMode === 'PLACE' && !markerId && !staged;

                  return (
                    <button
                      key={k}
                      type="button"
                      data-cell-r={r}
                      data-cell-c={c}
                      onPointerDown={(e) => handleCellPointerDown(pos, e)}
                      onPointerEnter={() => handleCellPointerEnter(pos)}
                      className={`relative w-full h-full flex items-center justify-center transition-colors duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                        staged
                          ? 'bg-[#D0DAE8] ring-2 ring-inset ring-amber-500'
                          : 'bg-[#DFE6F0]'
                      } ${
                        isInteractiveEmpty
                          ? 'hover:bg-[#CFD9E8] cursor-pointer'
                          : interactiveMode === 'DRAW_PATH' || interactiveMode === 'DRAW_AUX'
                            ? 'cursor-crosshair'
                            : 'cursor-default'
                      }`}
                    >
                      {isLastMove && !staged && (
                        <span className="pointer-events-none absolute inset-0.5 ring-2 ring-amber-500/80 rounded-[2px]" />
                      )}

                      {info && (
                        <motion.span
                          key={`${k}-${displayId}`}
                          initial={fxEnabled ? { scale: 0.45, rotate: -12 } : false}
                          animate={{
                            scale:
                              activeDrawColor === displayId &&
                              (interactiveMode === 'DRAW_PATH' || interactiveMode === 'DRAW_AUX')
                                ? 1.07
                                : staged
                                  ? 1.05
                                  : 1,
                            rotate: 0,
                          }}
                          transition={{ type: 'spring', stiffness: 520, damping: 22 }}
                          className={`relative z-20 w-[82%] h-[82%] rounded-full flex items-center justify-center font-display font-bold shadow-md border-2 border-slate-900 ${tokenTextSize} ${info.bgClass} ${info.textClass} ${
                            staged ? 'ring-2 ring-amber-400' : ''
                          } ${
                            activeDrawColor === displayId &&
                            (interactiveMode === 'DRAW_PATH' || interactiveMode === 'DRAW_AUX')
                              ? 'ring-2 ring-amber-400'
                              : ''
                          }`}
                        >
                          <span
                            className={`pointer-events-none absolute inset-[1.5px] rounded-full border border-dashed ${
                              displayId === 'Y' || displayId === 'C' || displayId === 'D'
                                ? 'border-slate-900/35'
                                : 'border-white/45'
                            }`}
                          />
                          <span className="relative z-10">{info.label}</span>
                          {isRemovable && (
                            <span
                              title="右键可取消此落子"
                              className="pointer-events-none absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-amber-400 border border-slate-900"
                            />
                          )}
                        </motion.span>
                      )}
                    </button>
                  );
                })
              )}
            </div>

            <svg
              viewBox={`0 0 ${board.cols * 100} ${board.rows * 100}`}
              className="pointer-events-none absolute inset-0 w-full h-full z-10"
              preserveAspectRatio="none"
            >
              {renderPathLayer(auxPaths, true)}
              {renderPathLayer(paths, false)}
            </svg>
          </div>
        </div>
      </div>
    </motion.div>
  );
};
