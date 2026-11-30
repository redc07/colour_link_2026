import React, { useState } from 'react';
import { motion } from 'motion/react';
import { BoardPreset, OpponentType, PlayerSide } from '../types/game';

interface OrderSelectModalProps {
  roundNumber: number;
  board: BoardPreset;
  opponentType: OpponentType;
  previousLoser: PlayerSide | null;
  p1Name: string;
  p2Name: string;
  onConfirmFirstPlayer: (first: PlayerSide) => void;
  isOnline?: boolean;
  youAre?: PlayerSide | null;
  serverCoinResult?: PlayerSide | null;
  onOnlineCoinFlip?: () => void;
}

export const OrderSelectModal: React.FC<OrderSelectModalProps> = ({
  roundNumber,
  board,
  opponentType,
  previousLoser,
  p1Name,
  p2Name,
  onConfirmFirstPlayer,
  isOnline = false,
  youAre = 'P1',
  serverCoinResult = null,
  onOnlineCoinFlip,
}) => {
  const [localCoinResult, setLocalCoinResult] = useState<PlayerSide | null>(null);
  const [flipping, setFlipping] = useState(false);

  const effectiveCoinResult = isOnline ? serverCoinResult : localCoinResult;

  const handleCoinFlip = () => {
    if (isOnline && onOnlineCoinFlip) {
      setFlipping(true);
      onOnlineCoinFlip();
      window.setTimeout(() => setFlipping(false), 350);
      return;
    }
    setFlipping(true);
    setTimeout(() => {
      const winner: PlayerSide = Math.random() < 0.5 ? 'P1' : 'P2';
      setLocalCoinResult(winner);
      setFlipping(false);
    }, 550);
  };

  const isAIAutoPick = !isOnline && opponentType === 'AI' && previousLoser === 'P2';
  const canOnlinePick = !isOnline || !previousLoser || previousLoser === youAre;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <motion.div
        initial={{ scale: 0.9, y: 16, opacity: 0 }}
        animate={{ scale: 1, y: 0, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 420, damping: 24 }}
        className="w-full max-w-md rounded-2xl balatro-panel p-6 space-y-5"
      >
        <div className="space-y-1.5">
          <div className="text-xs font-pixel text-[#FFAA00]">
            ROUND {roundNumber} · {board.rows}×{board.cols}
          </div>
          <h2 className="text-xl font-display font-bold text-white tracking-wide">
            {board.name}
          </h2>
          <p className="text-xs text-slate-300 leading-relaxed">{board.strategyNote}</p>
        </div>

        {roundNumber === 1 && !previousLoser ? (
          <div className="p-4 rounded-xl balatro-subpanel space-y-4 text-center">
            <div className="text-xs sm:text-sm text-slate-200 leading-relaxed">
              第一局规则：抛硬币决定先手（先手首回合仅放 1 枚标记）
            </div>
            {!effectiveCoinResult ? (
              isOnline && youAre !== 'P1' ? (
                <div className="text-xs font-pixel text-amber-300 py-2">
                  等待房主 ({p1Name}) 抛硬币...
                </div>
              ) : (
                <button
                  type="button"
                  disabled={flipping}
                  onClick={handleCoinFlip}
                  className="balatro-btn w-full py-3 px-4 rounded-xl bg-[#FFAA00] hover:bg-[#ffb92e] border-2 border-[#ffd479] border-b-[#92400e] disabled:opacity-60 text-slate-950 font-bold text-sm cursor-pointer"
                >
                  {flipping ? '硬币抛掷中...' : '抛硬币决定先手'}
                </button>
              )
            ) : (
              <div className="space-y-3">
                <div className="py-2 px-3 rounded-lg bg-[#1A2538] border border-slate-700 text-sm sm:text-base font-bold text-white">
                  硬币结果：
                  <span className="text-[#FFAA00] ml-1">
                    {effectiveCoinResult === 'P1' ? p1Name : p2Name}
                  </span>{' '}
                  先手
                </div>
                {isOnline && youAre !== 'P1' ? (
                  <div className="text-xs text-slate-400 font-pixel">等待房主开启对局...</div>
                ) : (
                  <button
                    type="button"
                    onClick={() => onConfirmFirstPlayer(effectiveCoinResult)}
                    className="balatro-btn w-full py-3 px-4 rounded-xl bg-[#35A86E] hover:bg-[#41be7f] border-2 border-[#86e3b3] border-b-[#065f46] text-slate-950 font-bold text-sm cursor-pointer"
                  >
                    开始第 {roundNumber} 局
                  </button>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="p-4 rounded-xl balatro-subpanel space-y-4">
            <div className="text-sm text-slate-200 leading-relaxed">
              上一局败者（
              <span className="font-bold text-[#FFAA00]">
                {previousLoser === 'P1' ? p1Name : p2Name}
              </span>
              ）拥有本局先后手选择权：
            </div>

            {isAIAutoPick ? (
              <div className="space-y-3">
                <div className="text-xs text-slate-300">
                  {p2Name} 选择本局由{' '}
                  <span className="text-white font-bold">
                    {roundNumber % 2 === 0 ? p2Name : p1Name}
                  </span>{' '}
                  先手。
                </div>
                <button
                  type="button"
                  onClick={() => onConfirmFirstPlayer(roundNumber % 2 === 0 ? 'P2' : 'P1')}
                  className="balatro-btn w-full py-3 px-4 rounded-xl bg-[#FFAA00] hover:bg-[#ffb92e] border-2 border-[#ffd479] border-b-[#92400e] text-slate-950 font-bold text-sm cursor-pointer"
                >
                  确认并开局
                </button>
              </div>
            ) : !canOnlinePick ? (
              <div className="text-xs font-pixel text-amber-300 text-center py-2">
                等待 {previousLoser === 'P1' ? p1Name : p2Name} 选择先后手...
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => onConfirmFirstPlayer('P1')}
                  className="balatro-btn py-3 px-3 rounded-xl bg-[#FFAA00] hover:bg-[#ffb92e] border-2 border-[#ffd479] border-b-[#92400e] text-slate-950 font-bold text-xs sm:text-sm cursor-pointer"
                >
                  {p1Name} 先手
                </button>
                <button
                  type="button"
                  onClick={() => onConfirmFirstPlayer('P2')}
                  className="balatro-btn py-3 px-3 rounded-xl bg-[#009DFF] hover:bg-[#24adff] border-2 border-[#7cd0ff] border-b-[#075985] text-slate-950 font-bold text-xs sm:text-sm cursor-pointer"
                >
                  {p2Name} 先手
                </button>
              </div>
            )}
          </div>
        )}
      </motion.div>
    </div>
  );
};
