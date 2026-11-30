import React, { useState } from 'react';
import { MARKERS, PLAYER_COLORS } from '../data/boards';
import { getColorUsage, MarkerMap } from '../engine/solver';
import { MarkerId, PathValidation, PlayerColorId, StagedPlacement } from '../types/game';

interface MarkerTrayProps {
  mode: 'PLACE' | 'PROOF' | 'SANDBOX_PLACE';
  markers: MarkerMap;
  stagedPlacements: StagedPlacement[];
  selectedColor: MarkerId | null;
  onSelectColor: (color: MarkerId) => void;
  validations?: PathValidation[];
  activeDrawColor?: MarkerId | null;
  onSelectDrawColor?: (id: MarkerId) => void;
  onClearPath?: (id: MarkerId) => void;
  isAuxDrawing?: boolean;
  fxEnabled?: boolean;
}

interface TiltCardTileProps {
  color: MarkerId;
  totalPlaced: number;
  disabled: boolean;
  isSelected: boolean;
  fxEnabled: boolean;
  title: string;
  onClick: () => void;
}

const TiltCardTile: React.FC<TiltCardTileProps> = ({
  color,
  totalPlaced,
  disabled,
  isSelected,
  fxEnabled,
  title,
  onClick,
}) => {
  const info = MARKERS[color];
  const [tilt, setTilt] = useState<{ rx: number; ry: number; sx: number; sy: number } | null>(
    null
  );

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!fxEnabled || disabled) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const ry = (px - 0.5) * 18;
    const rx = (0.5 - py) * 18;
    setTilt({ rx, ry, sx: px * 100, sy: py * 100 });
  };

  const resetTilt = () => setTilt(null);

  const transformStyle =
    fxEnabled && tilt && !disabled
      ? `perspective(420px) rotateX(${tilt.rx.toFixed(1)}deg) rotateY(${tilt.ry.toFixed(1)}deg) translateY(-3px) scale(1.04)`
      : isSelected
        ? 'translateY(-3px) scale(1.03)'
        : undefined;

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      onPointerMove={handlePointerMove}
      onPointerLeave={resetTilt}
      title={title}
      style={{ transform: transformStyle }}
      className={`relative overflow-hidden flex flex-col items-center justify-center py-1.5 px-1 rounded-lg border-b-[3px] transition-[transform,box-shadow,background-color] duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
        isSelected
          ? 'bg-[#FFFDF7] border-2 border-amber-400 border-b-[3px] border-b-amber-500 shadow-[0_6px_18px_rgba(245,158,11,0.42)]'
          : disabled
            ? 'bg-[#CBD5E1]/40 border border-slate-700/60 opacity-40 cursor-not-allowed'
            : 'bg-[#F4F2EC] border border-slate-300 border-b-slate-400 hover:bg-white cursor-pointer shadow-sm'
      }`}
    >
      {/* Balatro holographic foil sheen on hover */}
      {fxEnabled && tilt && !disabled && (
        <span
          className="pointer-events-none absolute inset-0 opacity-45"
          style={{
            background: `radial-gradient(circle at ${tilt.sx}% ${tilt.sy}%, rgba(255,255,255,0.9), rgba(245,158,11,0.18) 45%, transparent 72%)`,
          }}
        />
      )}

      <span
        className={`relative z-10 w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center text-xs font-pixel font-bold border border-slate-900 shadow-sm ${info.bgClass} ${info.textClass}`}
      >
        <span
          className={`pointer-events-none absolute inset-[1.5px] rounded-full border border-dashed ${
            color === 'Y' || color === 'C' || color === 'D'
              ? 'border-slate-900/35'
              : 'border-white/40'
          }`}
        />
        <span className="relative z-10">{info.label}</span>
      </span>
      <span className="relative z-10 mt-1 text-[10px] font-pixel font-bold text-slate-800 whitespace-nowrap">
        {totalPlaced}/2
      </span>
    </button>
  );
};

export const MarkerTray: React.FC<MarkerTrayProps> = ({
  mode,
  markers,
  stagedPlacements,
  selectedColor,
  onSelectColor,
  validations = [],
  activeDrawColor,
  onSelectDrawColor,
  onClearPath,
  isAuxDrawing = false,
  fxEnabled = true,
}) => {
  const usage = getColorUsage(markers);
  const stagedCounts: Partial<Record<PlayerColorId, number>> = {};
  for (const s of stagedPlacements) {
    stagedCounts[s.markerId] = (stagedCounts[s.markerId] ?? 0) + 1;
  }

  if (mode === 'PROOF') {
    const singletons = PLAYER_COLORS.filter((c) => usage[c] === 1);

    return (
      <div className="space-y-3">
        {singletons.length > 0 && (
          <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/35">
            <div className="text-xs font-semibold text-amber-300 mb-2">
              第一步：先为落单标记补齐配对（左键落子 · 右键可取消）
            </div>
            <div className="flex flex-wrap gap-2">
              {singletons.map((c) => {
                const info = MARKERS[c];
                const isSel = selectedColor === c;
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => onSelectColor(c)}
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap transition-all ${
                      isSel
                        ? 'bg-[#F4F2EC] border-amber-400 text-slate-950 ring-2 ring-amber-400/50'
                        : 'bg-[#131E33] border-slate-700 text-slate-200 hover:border-slate-500'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold border border-slate-900 ${info.bgClass} ${info.textClass}`}
                    >
                      {info.label}
                    </span>
                    <span>补齐 {c}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="text-xs font-medium text-slate-300">
          第二步：左键拖拽或点击画线（每对 ≥ 6 格）；右键棋盘可取消落子或清除连线
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[290px] overflow-y-auto pr-1">
          {validations.map((v) => {
            const info = MARKERS[v.markerId];
            const isActive = activeDrawColor === v.markerId;
            return (
              <div
                key={v.markerId}
                className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border transition-colors ${
                  isActive
                    ? 'bg-[#1B2B47] border-amber-400/90'
                    : v.valid
                      ? 'bg-emerald-950/30 border-emerald-700/60'
                      : 'bg-[#0E182B] border-slate-700/70'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectDrawColor?.(v.markerId)}
                  className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                >
                  <span
                    className={`w-6 h-6 rounded-full shrink-0 flex items-center justify-center text-xs font-bold border border-slate-900 ${info.bgClass} ${info.textClass}`}
                  >
                    {info.label}
                  </span>
                  <div className="min-w-0">
                    <div
                      className={`text-xs font-medium truncate ${
                        v.valid ? 'text-emerald-300' : 'text-slate-100'
                      }`}
                    >
                      {v.valid
                        ? `${v.length} 格 · 合法`
                        : v.connected
                          ? `${v.length} 格 · 不足6格`
                          : v.length > 0
                            ? `连线中 (${v.length}格)`
                            : '未连线'}
                    </div>
                    {v.reason && !v.valid && (
                      <div className="text-[11px] text-slate-400 truncate">{v.reason}</div>
                    )}
                  </div>
                </button>
                {v.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onClearPath?.(v.markerId)}
                    className="px-2 py-1 text-[11px] text-slate-400 hover:text-white rounded hover:bg-slate-800 whitespace-nowrap shrink-0"
                  >
                    清除
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  const tileList: MarkerId[] =
    mode === 'SANDBOX_PLACE' ? ['X', 'Y', ...PLAYER_COLORS] : PLAYER_COLORS;

  const stagedFirstColor = stagedPlacements[0]?.markerId;

  const countMarkerOnBoard = (id: MarkerId) =>
    Object.values(markers).filter((v) => v === id).length;

  return (
    <div className={`grid ${mode === 'SANDBOX_PLACE' ? 'grid-cols-8' : 'grid-cols-7'} gap-1.5`}>
      {tileList.map((color) => {
        const onBoardCount =
          color === 'X' || color === 'Y'
            ? countMarkerOnBoard(color)
            : usage[color as PlayerColorId];
        const stagedCount =
          color === 'X' || color === 'Y' ? 0 : stagedCounts[color as PlayerColorId] ?? 0;
        const totalPlaced = onBoardCount + stagedCount;
        const blockedSameTurn = mode === 'PLACE' && stagedFirstColor === color;

        const disabled =
          !isAuxDrawing &&
          (totalPlaced >= 2 || blockedSameTurn) &&
          !(mode === 'SANDBOX_PLACE' && (color === 'X' || color === 'Y') && totalPlaced < 2);

        const isSelected = selectedColor === color && !disabled;
        const title = isAuxDrawing
          ? `选择 ${color} 绘制辅助线`
          : blockedSameTurn
            ? '同回合需放置 2 个不同颜色的标记'
            : totalPlaced >= 2
              ? `${color} 已放置 2/2`
              : `${color} 已放 ${totalPlaced}/2`;

        return (
          <TiltCardTile
            key={color}
            color={color}
            totalPlaced={totalPlaced}
            disabled={disabled}
            isSelected={isSelected}
            fxEnabled={fxEnabled}
            title={title}
            onClick={() => onSelectColor(color)}
          />
        );
      })}
    </div>
  );
};
