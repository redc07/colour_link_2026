import React from 'react';
import { motion } from 'motion/react';
import { MARKERS } from '../data/boards';
import { MarkerId } from '../types/game';

interface TitleMenuViewProps {
  fxEnabled: boolean;
  onToggleFX: () => void;
  onStartAI: (scenario: 'FRESH' | 'FINALS_1_0') => void;
  onStartLocal2P: () => void;
  onOpenOnline: () => void;
  onOpenSandbox: () => void;
  onOpenGallery: () => void;
  onOpenRules: () => void;
}

const SHOWCASE_TOKENS: Array<{ id: MarkerId; tilt: number; yOffset: number }> = [
  { id: 'X', tilt: -9, yOffset: 6 },
  { id: 'A', tilt: -4, yOffset: -6 },
  { id: 'G', tilt: 4, yOffset: -6 },
  { id: 'Y', tilt: 9, yOffset: 6 },
];

export const TitleMenuView: React.FC<TitleMenuViewProps> = ({
  fxEnabled,
  onToggleFX,
  onStartAI,
  onStartLocal2P,
  onOpenOnline,
  onOpenSandbox,
  onOpenGallery,
  onOpenRules,
}) => {
  return (
    <div className="min-h-[calc(100vh-4rem)] flex flex-col items-center justify-center px-4 py-10 relative z-10">
      <div className="w-full max-w-3xl flex flex-col items-center space-y-8">
        {/* Balatro-style Joker Token Showcase Fan */}
        <div className="flex items-center justify-center gap-3 sm:gap-5">
          {SHOWCASE_TOKENS.map((item, idx) => {
            const info = MARKERS[item.id];
            return (
              <motion.div
                key={item.id}
                initial={fxEnabled ? { y: 24, opacity: 0, rotate: item.tilt * 1.5 } : false}
                animate={
                  fxEnabled
                    ? {
                        y: [item.yOffset, item.yOffset - 6, item.yOffset],
                        opacity: 1,
                        rotate: item.tilt,
                      }
                    : { y: item.yOffset, opacity: 1, rotate: item.tilt }
                }
                transition={{
                  y: {
                    repeat: Infinity,
                    duration: 2.8 + idx * 0.35,
                    ease: 'easeInOut',
                  },
                  opacity: { duration: 0.35, delay: idx * 0.06 },
                }}
                whileHover={fxEnabled ? { scale: 1.12, y: -12, rotate: 0 } : undefined}
                className="w-16 h-22 sm:w-20 sm:h-28 rounded-xl bg-[#F4F2EC] border-2 border-slate-900 shadow-[0_6px_0_#0A0E16] flex flex-col items-center justify-between p-2 cursor-default select-none"
              >
                <span className="self-start text-[10px] font-pixel font-bold text-slate-700">
                  {info.label}
                </span>
                <span
                  className={`relative w-10 h-10 sm:w-12 sm:h-12 rounded-full border-2 border-slate-900 flex items-center justify-center font-pixel font-bold text-base sm:text-lg shadow ${info.bgClass} ${info.textClass}`}
                >
                  <span
                    className={`pointer-events-none absolute inset-[2px] rounded-full border border-dashed ${
                      item.id === 'Y' ? 'border-slate-900/35' : 'border-white/45'
                    }`}
                  />
                  <span className="relative z-10">{info.label}</span>
                </span>
                <span className="self-end text-[10px] font-pixel font-bold text-slate-700">
                  ≥6
                </span>
              </motion.div>
            );
          })}
        </div>

        {/* Pixelated Arcade Title Banner */}
        <div className="text-center space-y-3">
          <h1
            className="text-4xl sm:text-6xl font-pixel font-bold tracking-wider text-white drop-shadow-[0_6px_0_#0A0E16]"
            style={{ textWrap: 'balance' }}
          >
            COLOR LINK
          </h1>
          <div className="text-lg sm:text-2xl font-bold text-amber-400 tracking-widest drop-shadow-[0_3px_0_#0A0E16]">
            颜色连线 · 五局三胜拓扑心理战
          </div>
          <p className="text-xs sm:text-sm text-slate-300 max-w-xl mx-auto leading-relaxed">
            不相交 · 不重叠 · 每对路径至少 6 格 · 随时宣布“不可能”逼迫对手 5 分钟现场证明
          </p>
        </div>

        {/* Balatro Chunky Arcade Menu Deck */}
        <div className="w-full max-w-xl balatro-panel rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => onStartAI('FRESH')}
              className="balatro-btn py-3.5 px-4 rounded-xl bg-[#FE5F55] hover:bg-[#ff736a] border-2 border-[#ff9a93] border-b-[#991b1b] text-white font-bold text-sm sm:text-base shadow-lg cursor-pointer whitespace-nowrap"
            >
              开始人机对决 (0:0)
            </button>
            <button
              type="button"
              onClick={onOpenOnline}
              className="balatro-btn py-3.5 px-4 rounded-xl bg-[#009DFF] hover:bg-[#24adff] border-2 border-[#7cd0ff] border-b-[#075985] text-slate-950 font-bold text-sm sm:text-base shadow-lg cursor-pointer whitespace-nowrap"
            >
              实时联机大厅
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => onStartAI('FINALS_1_0')}
              className="balatro-btn py-3 px-4 rounded-xl bg-[#FFAA00] hover:bg-[#ffb92e] border-2 border-[#ffd479] border-b-[#92400e] text-slate-950 font-bold text-xs sm:text-sm cursor-pointer whitespace-nowrap"
            >
              决赛剧本：1:0 第 2 局开战
            </button>
            <button
              type="button"
              onClick={onStartLocal2P}
              className="balatro-btn py-3 px-4 rounded-xl bg-[#35A86E] hover:bg-[#41be7f] border-2 border-[#86e3b3] border-b-[#065f46] text-slate-950 font-bold text-xs sm:text-sm cursor-pointer whitespace-nowrap"
            >
              本地同屏双人对战
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2.5 pt-2 border-t border-slate-700/70">
            <button
              type="button"
              onClick={onOpenSandbox}
              className="balatro-btn py-2.5 px-3 rounded-xl bg-[#253145] hover:bg-[#31405a] border-2 border-[#475b7c] border-b-[#0f172a] text-slate-100 font-semibold text-xs cursor-pointer whitespace-nowrap"
            >
              自由摆盘
            </button>
            <button
              type="button"
              onClick={onOpenGallery}
              className="balatro-btn py-2.5 px-3 rounded-xl bg-[#253145] hover:bg-[#31405a] border-2 border-[#475b7c] border-b-[#0f172a] text-slate-100 font-semibold text-xs cursor-pointer whitespace-nowrap"
            >
              五局棋盘库
            </button>
            <button
              type="button"
              onClick={onOpenRules}
              className="balatro-btn py-2.5 px-3 rounded-xl bg-[#253145] hover:bg-[#31405a] border-2 border-[#475b7c] border-b-[#0f172a] text-slate-100 font-semibold text-xs cursor-pointer whitespace-nowrap"
            >
              规则与策略
            </button>
          </div>
        </div>

        <div className="flex items-center gap-4 text-xs text-slate-400 font-pixel">
          <button
            type="button"
            onClick={onToggleFX}
            className="hover:text-amber-300 transition-colors cursor-pointer"
          >
            {fxEnabled ? 'CRT & 涡流特效: ON' : 'CRT & 涡流特效: OFF'}
          </button>
        </div>
      </div>
    </div>
  );
};
