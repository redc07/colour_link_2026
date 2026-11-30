import React from 'react';
import { BOARD_PRESETS, MARKERS } from '../data/boards';
import { BoardPreset, PresetId } from '../types/game';

interface BoardGalleryViewProps {
  onPlayBoardInMatch: (boardIndex: number) => void;
  onOpenSandbox: (boardIndex: number) => void;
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

export const BoardGalleryView: React.FC<BoardGalleryViewProps> = ({
  onPlayBoardInMatch,
  onOpenSandbox,
}) => {
  return (
    <div className="max-w-6xl mx-auto px-6 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-800/80 pb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-display font-bold text-white tracking-tight">
            五局专属棋盘档案
          </h1>
          <p className="mt-2 text-sm text-slate-400 max-w-2xl leading-relaxed">
            《魔鬼的计谋》决赛五局三胜制中，每局开局才会揭晓全新拓扑棋盘与预设标记，彻底杜绝背板套路。
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {BOARD_PRESETS.map((board, idx) => {
          const playable = countPlayableCells(board);
          const presetMap = new Map<string, PresetId>();
          for (const m of board.initialMarkers) {
            presetMap.set(`${m.pos.r},${m.pos.c}`, m.id);
          }

          return (
            <div
              key={board.id}
              className="flex flex-col justify-between p-5 rounded-xl bg-[#0E182B] border border-slate-700/70 space-y-5"
            >
              <div className="space-y-4">
                <div>
                  <div className="flex items-center gap-2 text-xs text-slate-400 font-mono-tabular">
                    <span>第 {board.roundNumber} 局</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {board.rows}×{board.cols}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{playable} 个可用格</span>
                  </div>
                  <h2 className="mt-1.5 text-lg font-display font-semibold text-white">
                    {board.name}
                  </h2>
                  <p className="mt-1 text-xs text-slate-400">{board.subtitle}</p>
                </div>

                {/* Mini Board Preview matching Cream Physical Board */}
                <div className="p-3 rounded-lg bg-[#EFECE6] border border-slate-300/80 flex justify-center">
                  <div
                    className="grid gap-[1px] w-full max-w-[210px] bg-slate-400 border border-slate-900"
                    style={{
                      aspectRatio: `${board.cols} / ${board.rows}`,
                      gridTemplateColumns: `repeat(${board.cols}, minmax(0, 1fr))`,
                      gridTemplateRows: `repeat(${board.rows}, minmax(0, 1fr))`,
                    }}
                  >
                    {board.layout.map((row, r) =>
                      row.map((kind, c) => {
                        const preset = presetMap.get(`${r},${c}`);
                        if (kind === 'VOID') {
                          return <div key={`${r},${c}`} className="w-full h-full bg-[#EFECE6]" />;
                        }
                        if (kind === 'WALL') {
                          return (
                            <div
                              key={`${r},${c}`}
                              className="w-full h-full bg-[#1C2026]"
                            />
                          );
                        }
                        const info = preset ? MARKERS[preset] : null;
                        return (
                          <div
                            key={`${r},${c}`}
                            className="w-full h-full bg-[#DFE6F0] flex items-center justify-center"
                          >
                            {info && (
                              <span
                                className={`w-[80%] h-[80%] rounded-full border border-slate-900 flex items-center justify-center text-[9px] font-bold ${info.bgClass} ${info.textClass}`}
                              >
                                {info.label}
                              </span>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                <p className="text-xs text-slate-300 leading-relaxed">{board.strategyNote}</p>
              </div>

              <div className="flex items-center gap-2 pt-2 border-t border-slate-800/70">
                <button
                  type="button"
                  onClick={() => onPlayBoardInMatch(idx)}
                  className="flex-1 py-2 px-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap"
                >
                  从此局开战
                </button>
                <button
                  type="button"
                  onClick={() => onOpenSandbox(idx)}
                  className="py-2 px-3 rounded-lg bg-[#152238] hover:bg-[#1E304F] border border-slate-700 text-slate-200 text-xs font-medium transition-colors whitespace-nowrap"
                >
                  沙盘推演
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
