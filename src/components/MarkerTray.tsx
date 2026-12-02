import React, { useState } from 'react';
import { PLAYER_COLORS } from '../data/boards';
import { getColorUsage, MarkerMap } from '../engine/solver';
import { useI18n } from '../i18n';
import { MarkerId, PathValidation, PlayerColorId, StagedPlacement } from '../types/game';
import { GamePiece } from './GamePiece';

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
  const [tilt, setTilt] = useState<{ rx: number; ry: number; sx: number; sy: number } | null>(
    null
  );

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!fxEnabled || disabled || e.pointerType !== 'mouse') return;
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
      className={`relative overflow-hidden flex flex-col items-center justify-center min-h-[40px] sm:min-h-[48px] py-1 sm:py-1.5 px-0.5 sm:px-1 rounded-[3px] border transition-[transform,box-shadow,background-color,border-color] duration-150 ease-out focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#D49B54] ${
        isSelected
          ? 'bg-[#221814] border-[#D49B54] shadow-[0_0_14px_rgba(212,155,84,0.28)]'
          : disabled
            ? 'bg-[#100C0A]/60 border-[#221815] opacity-35 cursor-not-allowed'
            : 'bg-[#16110F] border-[#32241E] hover:border-[#8C5B47] hover:bg-[#1E1613] cursor-pointer'
      }`}
    >
      {/* Subtle bronze sheen on hover */}
      {fxEnabled && tilt && !disabled && (
        <span
          className="pointer-events-none absolute inset-0 opacity-35"
          style={{
            background: `radial-gradient(circle at ${tilt.sx}% ${tilt.sy}%, rgba(236,192,131,0.35), rgba(198,123,92,0.12) 48%, transparent 72%)`,
          }}
        />
      )}

      <GamePiece id={color} size="tray" highlighted={isSelected} className="z-10" />
      <span
        className={`relative z-10 mt-0.5 sm:mt-1 text-[9px] sm:text-[10px] font-mono-tabular font-semibold whitespace-nowrap leading-none ${
          isSelected ? 'text-[#ECC083]' : 'text-[#A8998F]'
        }`}
      >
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
  const { tx } = useI18n();
  const usage = getColorUsage(markers);
  const stagedCounts: Partial<Record<PlayerColorId, number>> = {};
  for (const s of stagedPlacements) {
    stagedCounts[s.markerId] = (stagedCounts[s.markerId] ?? 0) + 1;
  }

  if (mode === 'PROOF') {
    const singletons = PLAYER_COLORS.filter((c) => usage[c] === 1);

    return (
      <div className="space-y-2.5">
        {singletons.length > 0 && (
          <div className="p-3 rounded-[3px] bg-[#211713] border border-[#8C5B47]/60">
            <div className="text-xs font-semibold text-[#ECC083] mb-2">
              {tx(
                '第一步：先为落单标记补齐配对（右键或长按可取消）',
                'Step 1: Pair all singleton markers first (right-click or long-press to undo)',
                '1단계: 짝이 없는 마커를 먼저 완성하세요 (우클릭/길게 눌러 취소)'
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {singletons.map((c) => {
                const isSel = selectedColor === c;
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => onSelectColor(c)}
                    className={`flex items-center gap-2 min-h-[38px] px-3 py-1.5 rounded-[3px] border text-xs font-medium whitespace-nowrap transition-all cursor-pointer ${
                      isSel
                        ? 'bg-[#9E3E30] border-[#D49B54] text-[#FAF5EE]'
                        : 'bg-[#140F0D] border-[#32241E] text-[#EFE7DC] hover:border-[#6A4A3D]'
                    }`}
                  >
                    <GamePiece id={c} size="xs" highlighted={isSel} />
                    <span>{tx(`补齐 ${c}`, `Pair ${c}`, `${c} 짝 맞추기`)}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="text-xs font-medium text-[#A8998F]">
          {tx(
            '第二步：点击或手指拖拽连线（每对 ≥ 6 格）；右键或长按棋盘可取消落子或清除连线',
            'Step 2: Click or drag to link each pair (≥ 6 cells); right-click or long-press to erase',
            '2단계: 클릭·드래그로 각 쌍을 연결(≥ 6칸); 우클릭/길게 눌러 취소·지우기'
          )}
        </div>

        <div className="grid grid-cols-2 gap-1.5 sm:gap-2 max-h-[140px] sm:max-h-[280px] overflow-y-auto pr-1">
          {validations.map((v) => {
            const isActive = activeDrawColor === v.markerId;
            return (
              <div
                key={v.markerId}
                className={`flex items-center justify-between gap-2 px-3 py-2 rounded-[3px] border transition-colors ${
                  isActive
                    ? 'bg-[#221814] border-[#D49B54]'
                    : v.valid
                      ? 'bg-[#101C17] border-[#4E9F72]/60'
                      : 'bg-[#120D0B] border-[#2C201B]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectDrawColor?.(v.markerId)}
                  className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                >
                  <GamePiece id={v.markerId} size="tray" highlighted={isActive} />
                  <div className="min-w-0">
                    <div
                      className={`text-xs font-medium truncate ${
                        v.valid ? 'text-[#82D1A3]' : 'text-[#EFE7DC]'
                      }`}
                    >
                      {v.valid
                        ? tx(`${v.length} 格 · 合法`, `${v.length} cells · Valid`, `${v.length}칸 · 유효`)
                        : v.connected
                          ? tx(`${v.length} 格 · 不足6格`, `${v.length} cells · < 6`, `${v.length}칸 · 6칸 미만`)
                          : v.length > 0
                            ? tx(`连线中 (${v.length}格)`, `Drawing (${v.length})`, `연결 중 (${v.length}칸)`)
                            : tx('未连线', 'Unlinked', '미연결')}
                    </div>
                  </div>
                </button>
                {v.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onClearPath?.(v.markerId)}
                    className="px-2 py-1 text-[11px] text-[#A8998F] hover:text-[#FAF5EE] rounded-[2px] hover:bg-[#241A16] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {tx('清除', 'Clear', '지우기')}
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
    <div
      className={`grid ${
        mode === 'SANDBOX_PLACE' ? 'grid-cols-8' : 'grid-cols-7'
      } gap-1 sm:gap-1.5`}
    >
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
          ? tx(`选择 ${color} 绘制辅助线`, `Draw guide for ${color}`, `${color} 보조선 그리기`)
          : blockedSameTurn
            ? tx('同回合需放置 2 个不同颜色的标记', 'Must place 2 different colors in one turn', '한 턴에는 서로 다른 2가지 색을 놓아야 합니다')
            : totalPlaced >= 2
              ? tx(`${color} 已放置 2/2`, `${color} placed 2/2`, `${color} 2/2 배치 완료`)
              : tx(`${color} 已放 ${totalPlaced}/2`, `${color} ${totalPlaced}/2 placed`, `${color} ${totalPlaced}/2 배치됨`);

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
