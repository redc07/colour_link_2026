import React, { useState } from 'react';
import { BOARD_PRESETS } from '../data/boards';
import { useI18n } from '../i18n';
import { BoardPreset, MarkerId } from '../types/game';
import { GamePiece } from './GamePiece';

interface BoardGalleryViewProps {
  savedBoards?: BoardPreset[];
  onPlayBoardInMatch: (boardIndex: number) => void;
  onOpenSandbox: (boardIndex: number) => void;
  onPlayCustomBoard?: (board: BoardPreset) => void;
  onOpenCustomSandbox?: (board: BoardPreset) => void;
  onDeleteCustomBoard?: (id: string) => void;
}

function countPlayableCells(board: BoardPreset): number {
  let n = 0;
  for (const row of board.layout) {
    for (const c of row) {
      if (c === 'EMPTY') n++;
    }
  }
  return n;
}

function renderBoardPreview(board: BoardPreset, maxSizePx = 220) {
  const presetMap = new Map<string, MarkerId>();
  for (const m of board.initialMarkers) {
    presetMap.set(`${m.pos.r},${m.pos.c}`, m.id);
  }
  const isWiderOrSquare = board.cols >= board.rows;

  return (
    <div className="p-2.5 sm:p-3 rounded-[3px] bg-[#140E0C] border border-[#3B2B24] flex items-center justify-center">
      <div
        className="w-full aspect-square flex items-center justify-center"
        style={{ maxWidth: `${maxSizePx}px` }}
      >
        <div
          className="grid gap-[1px] bg-[#261B17] border border-[#4A362D]"
          style={{
            width: isWiderOrSquare ? '100%' : 'auto',
            height: isWiderOrSquare ? 'auto' : '100%',
            maxWidth: '100%',
            maxHeight: '100%',
            aspectRatio: `${board.cols} / ${board.rows}`,
            gridTemplateColumns: `repeat(${board.cols}, minmax(0, 1fr))`,
            gridTemplateRows: `repeat(${board.rows}, minmax(0, 1fr))`,
          }}
        >
          {board.layout.map((row, r) =>
            row.map((kind, c) => {
              const preset = presetMap.get(`${r},${c}`);
              if (kind === 'VOID') {
                return <div key={`${r},${c}`} className="w-full h-full bg-[#140E0C]" />;
              }
              if (kind === 'WALL') {
                return (
                  <div
                    key={`${r},${c}`}
                    className="w-full h-full bg-[#3A251D] border border-[#7A4B3A] relative overflow-hidden"
                    style={{
                      backgroundImage:
                        'repeating-linear-gradient(135deg, rgba(212,155,84,0.48) 0px, rgba(212,155,84,0.48) 1px, transparent 1px, transparent 4px)',
                    }}
                  />
                );
              }
              return (
                <div
                  key={`${r},${c}`}
                  className="w-full h-full bg-[#110C0A] flex items-center justify-center"
                >
                  {preset ? (
                    <GamePiece id={preset} size="mini" />
                  ) : (
                    <span className="w-[2px] h-[2px] rounded-full bg-[#3A2B24]" />
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

export const BoardGalleryView: React.FC<BoardGalleryViewProps> = ({
  savedBoards = [],
  onPlayBoardInMatch,
  onOpenSandbox,
  onPlayCustomBoard,
  onOpenCustomSandbox,
  onDeleteCustomBoard,
}) => {
  const { tx, getBoardInfo } = useI18n();
  const [tab, setTab] = useState<'OFFICIAL' | 'CUSTOM'>('OFFICIAL');
  const [mobileRoundIdx, setMobileRoundIdx] = useState(0);

  const mobileActiveBoard = BOARD_PRESETS[mobileRoundIdx] ?? BOARD_PRESETS[0];
  const mobileActiveInfo = getBoardInfo(mobileActiveBoard);
  const mobileActivePlayable = countPlayableCells(mobileActiveBoard);

  return (
    <div className="max-w-[1580px] w-full mx-auto px-3 sm:px-6 lg:px-8 xl:px-12 py-2.5 sm:py-3 h-full min-h-0 flex flex-col gap-2.5 sm:gap-3 overflow-hidden">
      {/* Compact Header & Tab Switcher */}
      <div className="shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#2A1F1B] pb-2 sm:pb-2.5">
        <div className="min-w-0">
          <div className="text-[10px] font-mono-tabular tracking-[0.18em] text-[#C67B5C] uppercase">
            {tx('◇ ARCHIVE · 棋盘图鉴', '◇ ARCHIVE · BOARD GALLERY', '◇ ARCHIVE · 보드 아카이브')}
          </div>
          <h1 className="text-lg sm:text-2xl font-display font-bold text-[#F0EAE1] tracking-tight">
            {tx('五局专属棋盘档案与自制盘库', '5-Round Official & Custom Boards', '5라운드 공식 보드 & 커스텀 보드')}
          </h1>
          <p className="text-xs text-[#8C7A70] truncate hidden sm:block">
            {tx(
              '《魔鬼的计谋》决赛五局三胜制官方拓扑图鉴 · 自制棋盘可直接开战或联机',
              'Official Best-of-5 finals topologies · Launch any official or custom board into play',
              '결승전 5판 3선승제 공식 토폴로지 도감 · 커스텀 보드도 즉시 대국 및 온라인 대전 가능'
            )}
          </p>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
          <div className="flex items-center p-0.5 rounded-[3px] bg-[#100C0A] border border-[#2C201B]">
            <button
              type="button"
              onClick={() => setTab('OFFICIAL')}
              className={`px-2.5 sm:px-3 py-1.5 rounded-[2px] text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                tab === 'OFFICIAL'
                  ? 'bg-[#D49B54] text-[#140E0A]'
                  : 'text-[#A8998F] hover:text-[#FAF5EE]'
              }`}
            >
              {tx('官方五局 (5)', 'Official (5)', '공식 5라운드 (5)')}
            </button>
            <button
              type="button"
              onClick={() => setTab('CUSTOM')}
              className={`px-2.5 sm:px-3 py-1.5 rounded-[2px] text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                tab === 'CUSTOM'
                  ? 'bg-[#4E9F9E] text-[#0B1C1C]'
                  : 'text-[#A8998F] hover:text-[#FAF5EE]'
              }`}
            >
              {tx(`我的自制盘 (${savedBoards.length})`, `Custom (${savedBoards.length})`, `내 커스텀 (${savedBoards.length})`)}
            </button>
          </div>

          <button
            type="button"
            onClick={() => onOpenSandbox(0)}
            className="chamber-btn px-2.5 sm:px-3 py-1.5 rounded-[3px] bg-[#16110F] hover:bg-[#1E1613] border border-[#3B2B24] text-[#ECC083] text-xs font-bold whitespace-nowrap cursor-pointer"
          >
            {tx('自由摆盘', 'Sandbox', '자유 샌드박스')}
          </button>
        </div>
      </div>

      {tab === 'OFFICIAL' ? (
        <>
          {/* Mobile: Zero-Scroll 5-Round Selector + Single Featured Card */}
          <div className="md:hidden flex-1 min-h-0 flex flex-col gap-2 overflow-hidden">
            <div className="shrink-0 grid grid-cols-5 gap-1 p-1 rounded-[3px] bg-[#100C0A] border border-[#2A1F1B]">
              {BOARD_PRESETS.map((b, idx) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setMobileRoundIdx(idx)}
                  className={`py-1.5 rounded-[2px] text-[11px] font-mono-tabular font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    mobileRoundIdx === idx
                      ? 'bg-[#D49B54] text-[#140E0A]'
                      : 'text-[#A8998F] hover:text-[#FAF5EE]'
                  }`}
                >
                  {tx(`第${b.roundNumber}局`, `R${b.roundNumber}`, `R${b.roundNumber}`)}
                </button>
              ))}
            </div>

            <div className="relative flex-1 min-h-0 flex flex-col justify-between p-3 rounded-[4px] chamber-panel gap-2 overflow-y-auto">
              <span className="pointer-events-none absolute top-0 left-0 w-2 h-2 border-t border-l border-[#C67B5C]/70" />
              <span className="pointer-events-none absolute top-0 right-0 w-2 h-2 border-t border-r border-[#C67B5C]/70" />

              <div className="space-y-2">
                <div>
                  <div className="flex items-center gap-1.5 text-[11px] text-[#C67B5C] font-mono-tabular">
                    <span>
                      {tx(
                        `第 ${mobileActiveBoard.roundNumber} 局`,
                        `Round ${mobileActiveBoard.roundNumber}`,
                        `${mobileActiveBoard.roundNumber}라운드`
                      )}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {mobileActiveBoard.rows}×{mobileActiveBoard.cols}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {tx(`${mobileActivePlayable} 格`, `${mobileActivePlayable} cells`, `${mobileActivePlayable}칸`)}
                    </span>
                  </div>
                  <h2 className="mt-0.5 text-base font-display font-bold text-[#F0EAE1]">
                    {mobileActiveInfo.name}
                  </h2>
                  <p className="text-[11px] text-[#8C7A70]">{mobileActiveInfo.subtitle}</p>
                </div>

                {renderBoardPreview(mobileActiveBoard, 200)}

                <p className="text-xs text-[#C4B5A9] leading-relaxed">
                  {mobileActiveInfo.strategyNote}
                </p>
              </div>

              <div className="shrink-0 flex items-center gap-2 pt-2 border-t border-[#261B17]">
                <button
                  type="button"
                  onClick={() => onPlayBoardInMatch(mobileRoundIdx)}
                  className="chamber-btn flex-1 py-2 px-3 rounded-[3px] bg-[#9E3E30] hover:bg-[#B24737] border border-[#C86A59] text-[#FAF5EE] text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
                >
                  {tx('从此局开战', 'Play Round', '이 보드로 대전')}
                </button>
                <button
                  type="button"
                  onClick={() => onOpenSandbox(mobileRoundIdx)}
                  className="chamber-btn py-2 px-3.5 rounded-[3px] bg-[#16110F] hover:bg-[#1E1613] border border-[#32241E] text-[#DED2C6] text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
                >
                  {tx('沙盘推演', 'Sandbox', '샌드박스')}
                </button>
              </div>
            </div>
          </div>

          {/* Desktop: Balanced 5-Column Gallery Centered at Natural Proportions */}
          <div className="hidden md:flex flex-1 min-h-0 flex-col justify-center overflow-y-auto pr-0.5">
            <div className="grid grid-cols-5 gap-3 lg:gap-4 items-stretch my-auto py-1">
              {BOARD_PRESETS.map((board, idx) => {
                const playable = countPlayableCells(board);
                const info = getBoardInfo(board);
                return (
                  <div
                    key={board.id}
                    className="relative flex flex-col justify-between p-3.5 lg:p-4 rounded-[4px] chamber-panel gap-3"
                  >
                    <span className="pointer-events-none absolute top-0 left-0 w-2 h-2 border-t border-l border-[#C67B5C]/70" />
                    <span className="pointer-events-none absolute top-0 right-0 w-2 h-2 border-t border-r border-[#C67B5C]/70" />

                    <div className="space-y-3">
                      <div>
                        <div className="flex items-center gap-1 text-[11px] text-[#C67B5C] font-mono-tabular">
                          <span>{tx(`第 ${board.roundNumber} 局`, `R${board.roundNumber}`, `R${board.roundNumber}`)}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {board.rows}×{board.cols}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{tx(`${playable}格`, `${playable}c`, `${playable}칸`)}</span>
                        </div>
                        <h2 className="mt-0.5 text-sm lg:text-base font-display font-bold text-[#F0EAE1] truncate">
                          {info.name}
                        </h2>
                        <p className="text-[11px] text-[#8C7A70] truncate">{info.subtitle}</p>
                      </div>

                      {renderBoardPreview(board, 230)}

                      <p className="text-xs text-[#C4B5A9] leading-relaxed">
                        {info.strategyNote}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 pt-2.5 border-t border-[#261B17]">
                      <button
                        type="button"
                        onClick={() => onPlayBoardInMatch(idx)}
                        className="chamber-btn flex-1 py-2 px-2.5 rounded-[3px] bg-[#9E3E30] hover:bg-[#B24737] border border-[#C86A59] text-[#FAF5EE] text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
                      >
                        {tx('从此局开战', 'Play', '대국 시작')}
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenSandbox(idx)}
                        className="chamber-btn py-2 px-3 rounded-[3px] bg-[#16110F] hover:bg-[#1E1613] border border-[#32241E] text-[#DED2C6] text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
                      >
                        {tx('推演', 'Lab', '분석')}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      ) : savedBoards.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center p-8 rounded-[4px] chamber-panel text-center space-y-3">
          <div className="text-sm text-[#B8A79B]">
            {tx(
              '暂未保存自制棋盘，可在「自由摆盘」调整尺寸、画墙摆子后点击保存。',
              'No custom boards saved yet. Resize, draw walls, and place pieces in Sandbox, then save.',
              '저장된 커스텀 보드가 없습니다. 샌드박스에서 크기·장벽·마커를 편집한 뒤 저장해 보세요.'
            )}
          </div>
          <button
            type="button"
            onClick={() => onOpenSandbox(0)}
            className="chamber-btn px-4 py-2 rounded-[3px] bg-[#9E3E30] hover:bg-[#B24737] border border-[#C86A59] text-[#FAF5EE] text-xs font-bold cursor-pointer"
          >
            {tx('立即绘制新棋盘', 'Create Custom Board', '새 보드 만들기')}
          </button>
        </div>
      ) : (
        <div className="flex-1 min-h-0 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 items-start content-start pr-0.5">
          {savedBoards.map((board) => {
            const playable = countPlayableCells(board);
            return (
              <div
                key={board.id}
                className="flex flex-col justify-between p-3.5 rounded-[4px] chamber-panel space-y-3"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[11px] text-[#7BC4C2] font-mono-tabular">
                        <span>{tx('自制盘', 'Custom', '커스텀')}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {board.rows}×{board.cols}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{tx(`${playable} 格`, `${playable} cells`, `${playable}칸`)}</span>
                      </div>
                      <h3 className="mt-0.5 text-sm font-display font-semibold text-[#F0EAE1] truncate">
                        {board.name}
                      </h3>
                    </div>
                    {onDeleteCustomBoard && (
                      <button
                        type="button"
                        onClick={() => onDeleteCustomBoard(board.id)}
                        className="px-2 py-0.5 rounded-[2px] bg-[#291310] hover:bg-[#3A1A15] border border-[#7A2F24] text-[11px] text-[#F2BEB5] shrink-0 cursor-pointer"
                      >
                        {tx('删除', 'Delete', '삭제')}
                      </button>
                    )}
                  </div>

                  {renderBoardPreview(board, 200)}
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-[#261B17]">
                  {onPlayCustomBoard && (
                    <button
                      type="button"
                      onClick={() => onPlayCustomBoard(board)}
                      className="chamber-btn flex-1 py-1.5 px-2.5 rounded-[3px] bg-[#9E3E30] hover:bg-[#B24737] border border-[#C86A59] text-[#FAF5EE] text-[11px] font-bold whitespace-nowrap cursor-pointer"
                    >
                      {tx('本地双人对战', 'Local 2P Match', '로컬 2인 대전')}
                    </button>
                  )}
                  {onOpenCustomSandbox && (
                    <button
                      type="button"
                      onClick={() => onOpenCustomSandbox(board)}
                      className="chamber-btn py-1.5 px-2.5 rounded-[3px] bg-[#16110F] hover:bg-[#1E1613] border border-[#32241E] text-[#DED2C6] text-[11px] font-medium whitespace-nowrap cursor-pointer"
                    >
                      {tx('载入编辑', 'Edit', '편집')}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
