import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { MARKERS } from '../data/boards';
import { keyOf, MarkerMap } from '../engine/solver';
import { BoardPreset, Coord, MarkerId, StagedPlacement } from '../types/game';
import { GamePiece } from './GamePiece';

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
  guideCells?: Coord[];
  removableKeys?: Set<string>;
  fxEnabled?: boolean;
  shakeEvent?: { id: number; intensity: 'LIGHT' | 'HEAVY' } | null;
  mobileCompact?: boolean;
  desktopHeightOffsetPx?: number;
  topSlot?: React.ReactNode;
  boardRingClassName?: string;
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
  guideCells = [],
  removableKeys,
  fxEnabled = true,
  shakeEvent = null,
  mobileCompact = false,
  desktopHeightOffsetPx = 175,
  topSlot,
  boardRingClassName = '',
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const [dragColor, setDragColor] = useState<MarkerId | null>(null);
  const [dragTarget, setDragTarget] = useState<'PROOF' | 'AUX'>('PROOF');
  const [shaking, setShaking] = useState<'NONE' | 'LIGHT' | 'HEAVY'>('NONE');
  const [frameWidth, setFrameWidth] = useState<number | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const topSlotRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressOriginRef = useRef<Coord | null>(null);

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
  const guideCellSet = new Set(guideCells.map(keyOf));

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

  const clearLongPress = useCallback(() => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    longPressOriginRef.current = null;
  }, []);

  const stopDragging = useCallback(() => {
    clearLongPress();
    setIsDragging(false);
    setDragColor(null);
  }, [clearLongPress]);

  useEffect(() => {
    window.addEventListener('pointerup', stopDragging);
    window.addEventListener('pointercancel', stopDragging);
    return () => {
      window.removeEventListener('pointerup', stopDragging);
      window.removeEventListener('pointercancel', stopDragging);
      clearLongPress();
    };
  }, [clearLongPress, stopDragging]);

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

  const triggerContextAction = useCallback(
    (pos: Coord, isShift = false) => {
      const pk = keyOf(pos);
      const confirmedMarker = markers[pk];
      const auxOwner = auxOwnerAtCell.get(pk);

      if (
        (interactiveMode === 'DRAW_AUX' || (interactiveMode === 'PLACE' && isShift)) &&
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
    },
    [
      auxOwnerAtCell,
      interactiveMode,
      markers,
      onRightClickCell,
      onUpdateAuxPath,
      onUpdatePath,
      pathOwnerAtCell,
      removableKeys,
    ]
  );

  const handleCellPointerDown = (pos: Coord, e: React.PointerEvent) => {
    const kind = board.layout[pos.r][pos.c];
    const pk = keyOf(pos);
    const confirmedMarker = markers[pk];
    const effectiveMarker = getEffectiveMarker(pk);

    if (e.button === 2) {
      e.preventDefault();
      triggerContextAction(pos, e.shiftKey);
      return;
    }

    if (interactiveMode === 'READONLY') return;

    // Mobile long-press (450ms) acts as right-click cancel / clear path / erase wall
    if (e.pointerType !== 'mouse') {
      clearLongPress();
      longPressOriginRef.current = pos;
      longPressTimerRef.current = window.setTimeout(() => {
        longPressTimerRef.current = null;
        longPressOriginRef.current = null;
        setIsDragging(false);
        setDragColor(null);
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate(18);
        }
        triggerContextAction(pos, false);
      }, 450);
    }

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
    if (
      longPressOriginRef.current &&
      (longPressOriginRef.current.r !== pos.r || longPressOriginRef.current.c !== pos.c)
    ) {
      clearLongPress();
    }
    if (!isDragging || !dragColor) return;
    if (interactiveMode !== 'DRAW_PATH' && interactiveMode !== 'DRAW_AUX' && dragTarget !== 'AUX') {
      return;
    }
    extendOrBacktrackPath(dragColor, pos, dragTarget);
  };

  const trackTouchPoint = (clientX: number, clientY: number) => {
    const el = document.elementFromPoint(clientX, clientY) as HTMLElement | null;
    const rAttr = el?.closest('[data-cell-r]')?.getAttribute('data-cell-r');
    const cAttr = el?.closest('[data-cell-c]')?.getAttribute('data-cell-c');
    if (rAttr !== null && cAttr !== null && rAttr !== undefined && cAttr !== undefined) {
      const nextPos = { r: Number(rAttr), c: Number(cAttr) };
      if (
        longPressOriginRef.current &&
        (longPressOriginRef.current.r !== nextPos.r || longPressOriginRef.current.c !== nextPos.c)
      ) {
        clearLongPress();
      }
      if (isDragging && dragColor) {
        extendOrBacktrackPath(dragColor, nextPos, dragTarget);
      }
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    const touch = e.touches[0];
    if (!touch) return;
    trackTouchPoint(touch.clientX, touch.clientY);
  };

  const handleTouchPointerMove = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse') return;
    trackTouchPoint(e.clientX, e.clientY);
  };

  const maxDim = Math.max(board.rows, board.cols);
  const ratio = board.cols / board.rows;
  const maxDesktopW = maxDim >= 13 ? 820 : maxDim >= 10 ? 780 : 720;
  const mobileHeightBudget = mobileCompact ? '44dvh' : '64dvh';
  const mobileMaxW = `calc(min(96vw, 540px, calc(${mobileHeightBudget} * ${ratio.toFixed(4)})))`;
  const desktopMaxW = `calc(min(100%, ${maxDesktopW}px, calc((clamp(260px, calc(100dvh - ${desktopHeightOffsetPx}px), ${maxDesktopW}px)) * ${ratio.toFixed(4)})))`;

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const recalc = () => {
      const availW = container.clientWidth;
      const availH = container.clientHeight;
      if (availW <= 0 || availH <= 0) return;

      const topEl = topSlotRef.current;
      const topH = topEl ? topEl.offsetHeight + 6 : 0;
      const isSm = typeof window !== 'undefined' && window.innerWidth >= 640;
      const chrome = isSm ? 28 : 20; // frame padding + frame border + grid border
      const maxFrameH = Math.max(120, availH - topH - 4);
      const innerH = Math.max(80, maxFrameH - chrome);
      const widthFromH = innerH * ratio + chrome;
      const nextW = Math.max(140, Math.floor(Math.min(availW - 2, maxDesktopW, widthFromH)));
      setFrameWidth((prev) => (prev === nextW ? prev : nextW));
    };

    recalc();
    const ro = new ResizeObserver(recalc);
    ro.observe(container);
    if (topSlotRef.current) ro.observe(topSlotRef.current);
    window.addEventListener('resize', recalc);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', recalc);
    };
  }, [ratio, maxDesktopW, Boolean(topSlot)]);

  const renderPathLayer = (pathMap: Record<string, Coord[]>, isAux: boolean) =>
    Object.entries(pathMap).map(([id, pts]) => {
      if (!pts || pts.length < 2) return null;
      const info = MARKERS[id as MarkerId];
      const isX = id === 'X';
      const isY = id === 'Y';
      const strokeColor =
        isX ? '#CBD5E1' : isY ? '#FFFFFF' : info?.hex ?? '#F59E0B';
      const d = pts
        .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.c * 100 + 50} ${p.r * 100 + 50}`)
        .join(' ');

      const head = pts[pts.length - 1];
      const first = pts[0];
      const firstMarker = isAux ? getEffectiveMarker(keyOf(first)) : markers[keyOf(first)];
      const headMarker = isAux ? getEffectiveMarker(keyOf(head)) : markers[keyOf(head)];
      const isCompleted = pts.length >= 2 && firstMarker === id && headMarker === id;
      const validLen = pts.length >= 6;

      if (isX) {
        return (
          <g key={`${isAux ? 'aux' : 'proof'}-${id}`} opacity={isAux ? 0.9 : 1}>
            {/* High-Contrast Luminous Silver Halo for Black Conduit */}
            <path
              d={d}
              fill="none"
              stroke="#FAF5EE"
              strokeWidth={isAux ? 28 : 38}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeOpacity={isAux ? 0.35 : 0.48}
              strokeDasharray={isAux ? '16 10' : undefined}
            />
            {/* Crisp Platinum Border Casing */}
            <path
              d={d}
              fill="none"
              stroke="#CBD5E1"
              strokeWidth={isAux ? 24 : 32}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={isAux ? '16 10' : undefined}
            />
            {/* Deep Obsidian Black Core Ribbon */}
            <path
              d={d}
              fill="none"
              stroke="#141416"
              strokeWidth={isAux ? 16 : 22}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={isAux ? '16 10' : undefined}
            />
            {/* Center Silver Spinal Line */}
            <path
              d={d}
              fill="none"
              stroke="#F8FAFC"
              strokeWidth={isAux ? 3.5 : 5}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={isAux ? '10 8' : undefined}
            />
            {!isAux && isCompleted && validLen && (
              <path
                d={d}
                fill="none"
                stroke="#D49B54"
                strokeWidth={4}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeOpacity={0.8}
              />
            )}
          </g>
        );
      }

      return (
        <g key={`${isAux ? 'aux' : 'proof'}-${id}`} opacity={isAux ? 0.86 : 1}>
          {/* Ambient Glow Halo */}
          <path
            d={d}
            fill="none"
            stroke={strokeColor}
            strokeWidth={isAux ? 26 : 38}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity={isAux ? 0.16 : 0.28}
            strokeDasharray={isAux ? '16 10' : undefined}
          />
          {/* Obsidian Casing */}
          <path
            d={d}
            fill="none"
            stroke="#0D0A09"
            strokeWidth={isAux ? 24 : 32}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={isAux ? '16 10' : undefined}
          />
          {/* Crisp Colored Core */}
          <path
            d={d}
            fill="none"
            stroke={strokeColor}
            strokeWidth={isAux ? 16 : 22}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={isAux ? '16 10' : undefined}
          />
          {!isAux && isCompleted && validLen && (
            <path
              d={d}
              fill="none"
              stroke={id === 'Y' ? '#A8998F' : '#FAF5EE'}
              strokeWidth={4}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeOpacity={0.45}
            />
          )}
        </g>
      );
    });

  const renderPathBadgesLayer = (pathMap: Record<string, Coord[]>, isAux: boolean) =>
    Object.entries(pathMap).map(([id, pts]) => {
      if (!pts || pts.length < 2) return null;
      const head = pts[pts.length - 1];
      const first = pts[0];
      const firstMarker = isAux ? getEffectiveMarker(keyOf(first)) : markers[keyOf(first)];
      const headMarker = isAux ? getEffectiveMarker(keyOf(head)) : markers[keyOf(head)];
      const isCompleted = pts.length >= 2 && firstMarker === id && headMarker === id;
      const showBadge = interactiveMode === 'DRAW_PATH' || isAux || isCompleted;
      if (!showBadge) return null;

      const validLen = pts.length >= 6;
      let bx: number;
      let by: number;

      if (isCompleted) {
        if (pts.length % 2 === 1) {
          const mid = pts[(pts.length - 1) / 2];
          bx = mid.c * 100 + 50;
          by = mid.r * 100 + 50;
        } else {
          const m1 = pts[pts.length / 2 - 1];
          const m2 = pts[pts.length / 2];
          bx = (m1.c + m2.c) * 50 + 50;
          by = (m1.r + m2.r) * 50 + 50;
        }
      } else {
        bx = Math.max(24, Math.min(board.cols * 100 - 24, head.c * 100 + 72));
        by = Math.max(16, Math.min(board.rows * 100 - 16, head.r * 100 + 22));
      }

      return (
        <g
          key={`${isAux ? 'aux-badge' : 'proof-badge'}-${id}`}
          transform={`translate(${bx}, ${by})`}
        >
          <rect
            x={-20}
            y={-12}
            width={40}
            height={24}
            rx={4}
            fill="#100C0A"
            stroke={validLen ? '#4E9F72' : '#D49B54'}
            strokeWidth={2.5}
          />
          <text
            x={0}
            y={5}
            textAnchor="middle"
            fontSize={15}
            fontWeight={700}
            fontFamily="JetBrains Mono, monospace"
            fill={validLen ? '#82D1A3' : '#ECC083'}
          >
            {pts.length}
          </text>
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

  const computedWidthStyle = frameWidth ? { width: `${frameWidth}px` } : undefined;
  const fallbackWidthClass = frameWidth ? '' : 'w-[var(--gb-m)] md:w-[var(--gb-d)]';

  return (
    <motion.div
      ref={containerRef}
      animate={shakeAnimate}
      transition={{ duration: 0.24, ease: 'easeOut' }}
      className="w-full h-full min-h-0 flex flex-col items-center justify-center select-none overflow-hidden"
      style={
        {
          '--gb-m': mobileMaxW,
          '--gb-d': desktopMaxW,
        } as React.CSSProperties
      }
    >
      {topSlot && (
        <div
          ref={topSlotRef}
          style={computedWidthStyle}
          className={`${fallbackWidthClass} max-w-full shrink-0 mb-1.5`}
        >
          {topSlot}
        </div>
      )}
      <div
        className={`relative ${fallbackWidthClass} max-w-full shrink-0 rounded-[4px] p-2 sm:p-3 shadow-[0_22px_50px_rgba(0,0,0,0.72)] border border-[#423028] transition-colors ${boardRingClassName}`}
        style={{
          ...computedWidthStyle,
          background: 'linear-gradient(145deg, #1E1613 0%, #140F0D 52%, #191210 100%)',
        }}
      >
        {/* Subtle Copper Corner L-Brackets */}
        <span className="pointer-events-none absolute -top-px -left-px w-2.5 h-2.5 border-t-2 border-l-2 border-[#C67B5C]/75" />
        <span className="pointer-events-none absolute -top-px -right-px w-2.5 h-2.5 border-t-2 border-r-2 border-[#C67B5C]/75" />
        <span className="pointer-events-none absolute -bottom-px -left-px w-2.5 h-2.5 border-b-2 border-l-2 border-[#C67B5C]/75" />
        <span className="pointer-events-none absolute -bottom-px -right-px w-2.5 h-2.5 border-b-2 border-r-2 border-[#C67B5C]/75" />

        <div
          ref={gridRef}
          onContextMenu={(e) => e.preventDefault()}
          onTouchMove={handleTouchMove}
          onPointerMove={handleTouchPointerMove}
          style={{ aspectRatio: `${board.cols} / ${board.rows}` }}
          className="relative w-full bg-[#261B17] border border-[#4A362D] shadow-inner touch-none overflow-hidden"
        >
          <div
            className="grid w-full h-full gap-[1px] bg-[#261B17]"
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
                const isGuideTarget = guideCellSet.has(k) && !markerId && !staged;
                const isRemovable = removableKeys?.has(k) || Boolean(staged);

                if (kind === 'VOID') {
                  return (
                    <div key={k} className="w-full h-full bg-[#16100E] pointer-events-none" />
                  );
                }

                if (kind === 'WALL') {
                  return (
                    <button
                      key={k}
                      type="button"
                      onPointerDown={(e) => handleCellPointerDown(pos, e)}
                      className="w-full h-full bg-[#0E0908] p-[1.5px] sm:p-[2px] relative cursor-default focus-visible:outline-none"
                      aria-label="障碍墙"
                    >
                      <div
                        className="w-full h-full rounded-[1px] bg-gradient-to-br from-[#3D2922] via-[#2D1B16] to-[#1C120F] border border-[#7A4B3A] shadow-[inset_0_1px_2px_rgba(255,200,180,0.18),inset_0_-1px_2px_rgba(0,0,0,0.7)] flex items-center justify-center relative overflow-hidden"
                      >
                        <div
                          className="absolute inset-0 pointer-events-none opacity-45"
                          style={{
                            backgroundImage:
                              'repeating-linear-gradient(135deg, rgba(212,155,84,0.45) 0px, rgba(212,155,84,0.45) 1.5px, transparent 1.5px, transparent 6px)',
                          }}
                        />
                        <span className="w-1.5 h-1.5 rounded-[1px] bg-[#8C5846] border border-[#D49B54]/80 rotate-45 shadow-sm relative z-10" />
                      </div>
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
                      className={`relative w-full h-full flex items-center justify-center transition-colors duration-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#D49B54] ${
                        staged
                          ? 'bg-[#211713] ring-1 ring-inset ring-[#D49B54]'
                          : isGuideTarget
                            ? 'bg-[#2A1D12] ring-2 ring-inset ring-[#ECC083]'
                            : 'bg-[#110C0B]'
                      } ${
                        isInteractiveEmpty
                          ? 'hover:bg-[#1C1411] cursor-pointer'
                          : interactiveMode === 'DRAW_PATH' || interactiveMode === 'DRAW_AUX'
                            ? 'cursor-crosshair'
                            : 'cursor-default'
                      }`}
                    >
                      {/* Subtle center matrix dot on empty unoccupied cells */}
                      {!info && !isLastMove && !staged && !isGuideTarget && (
                        <span className="pointer-events-none w-1 h-1 rounded-full bg-[#3A2B24]" />
                      )}

                      {isGuideTarget && (
                        <motion.span
                          aria-hidden="true"
                          animate={{ scale: [0.85, 1.15, 0.85], opacity: [0.65, 1, 0.65] }}
                          transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }}
                          className="pointer-events-none w-3.5 h-3.5 sm:w-4 sm:h-4 border-2 border-[#ECC083] rotate-45"
                        />
                      )}

                      {isLastMove && !staged && (
                        <span className="pointer-events-none absolute inset-0.5 ring-1 ring-[#D49B54]/80 rounded-[1px]" />
                      )}

                      {info && displayId && (
                        <motion.span
                          key={`${k}-${displayId}`}
                          initial={fxEnabled ? { scale: 0.55, opacity: 0.7 } : false}
                          animate={{
                            scale:
                              activeDrawColor === displayId &&
                              (interactiveMode === 'DRAW_PATH' || interactiveMode === 'DRAW_AUX')
                                ? 1.07
                                : staged
                                  ? 1.05
                                  : 1,
                            opacity: 1,
                          }}
                          transition={{ type: 'spring', stiffness: 520, damping: 24 }}
                          className="relative z-20 w-full h-full flex items-center justify-center"
                        >
                          <GamePiece
                            id={displayId}
                            size="board"
                            textClassName={tokenTextSize}
                            highlighted={
                              Boolean(staged) ||
                              (activeDrawColor === displayId &&
                                (interactiveMode === 'DRAW_PATH' || interactiveMode === 'DRAW_AUX'))
                            }
                            removable={isRemovable}
                          />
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
            <svg
              viewBox={`0 0 ${board.cols * 100} ${board.rows * 100}`}
              className="pointer-events-none absolute inset-0 w-full h-full z-30"
              preserveAspectRatio="none"
            >
              {renderPathBadgesLayer(auxPaths, true)}
              {renderPathBadgesLayer(paths, false)}
            </svg>
          </div>
        </div>
    </motion.div>
  );
};
