import React, { useEffect, useRef, useState } from 'react';
import { LogOut } from 'lucide-react';
import { motion } from 'motion/react';
import { DEFAULT_AVATAR_ID, STORY_AI_AVATAR_ID } from '../data/avatars';
import { sound } from '../engine/sound';
import { useI18n } from '../i18n';
import { AvatarId, BoardPreset, OpponentType, PlayerSide } from '../types/game';
import { PixelAvatar } from './PixelAvatar';

interface OrderSelectModalProps {
  roundNumber: number;
  board: BoardPreset;
  opponentType: OpponentType;
  previousLoser: PlayerSide | null;
  p1Name: string;
  p2Name: string;
  p1AvatarId?: AvatarId;
  p2AvatarId?: AvatarId;
  onConfirmFirstPlayer: (first: PlayerSide) => void;
  isOnline?: boolean;
  youAre?: PlayerSide | null;
  serverCoinResult?: PlayerSide | null;
  onOnlineCoinFlip?: () => void;
  onExit?: () => void;
  exitLabel?: string;
}

const FLIP_DURATION_MS = 1150;

export const OrderSelectModal: React.FC<OrderSelectModalProps> = ({
  roundNumber,
  board,
  opponentType,
  previousLoser,
  p1Name,
  p2Name,
  p1AvatarId = DEFAULT_AVATAR_ID,
  p2AvatarId = STORY_AI_AVATAR_ID,
  onConfirmFirstPlayer,
  isOnline = false,
  youAre = 'P1',
  serverCoinResult = null,
  onOnlineCoinFlip,
  onExit,
  exitLabel,
}) => {
  const { tx, getBoardInfo } = useI18n();
  const boardInfo = getBoardInfo(board);
  const [localCoinResult, setLocalCoinResult] = useState<PlayerSide | null>(null);
  const [flipTarget, setFlipTarget] = useState<PlayerSide | null>(null);
  const [flipping, setFlipping] = useState(false);
  const [flipKey, setFlipKey] = useState(0);

  const prevServerResultRef = useRef<PlayerSide | null>(serverCoinResult);
  const timersRef = useRef<number[]>([]);

  const clearTimers = () => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  };

  useEffect(() => {
    return () => clearTimers();
  }, []);

  const triggerCoinFlipAnimation = (target: PlayerSide, onLanded?: () => void) => {
    clearTimers();
    setFlipTarget(target);
    setFlipping(true);
    setFlipKey((k) => k + 1);

    // Subtle mechanical coin ticks during spin
    const tickTimes = [40, 210, 410, 650, 900];
    for (const t of tickTimes) {
      timersRef.current.push(window.setTimeout(() => sound.step(), t));
    }

    timersRef.current.push(
      window.setTimeout(() => {
        setFlipping(false);
        sound.pairLinked();
        onLanded?.();
      }, FLIP_DURATION_MS)
    );
  };

  // Trigger 3D flip animation for BOTH host & guest when server broadcasts coinResult
  useEffect(() => {
    if (isOnline && serverCoinResult && prevServerResultRef.current !== serverCoinResult) {
      prevServerResultRef.current = serverCoinResult;
      triggerCoinFlipAnimation(serverCoinResult);
    } else if (!serverCoinResult) {
      prevServerResultRef.current = null;
    }
  }, [isOnline, serverCoinResult]);

  const rawCoinResult = isOnline ? serverCoinResult : localCoinResult;
  const revealedResult = flipping ? null : rawCoinResult;

  const handleCoinFlip = () => {
    if (flipping) return;
    if (isOnline && onOnlineCoinFlip) {
      // Start spin visually immediately while server resolves
      setFlipping(true);
      setFlipKey((k) => k + 1);
      onOnlineCoinFlip();
      return;
    }
    const winner: PlayerSide = Math.random() < 0.5 ? 'P1' : 'P2';
    setLocalCoinResult(null);
    triggerCoinFlipAnimation(winner, () => {
      setLocalCoinResult(winner);
    });
  };

  const isAIAutoPick = !isOnline && opponentType === 'AI' && previousLoser === 'P2';
  const canOnlinePick = !isOnline || !previousLoser || previousLoser === youAre;

  const spinTargetSide: PlayerSide = flipTarget ?? rawCoinResult ?? 'P1';
  const finalRotateY = spinTargetSide === 'P1' ? 1800 : 1980; // 1800 = front (P1), 1980 = back (P2)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 backdrop-blur-sm p-4">
      <motion.div
        initial={{ scale: 0.94, y: 14, opacity: 0 }}
        animate={{ scale: 1, y: 0, opacity: 1 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        className="relative w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-[4px] chamber-panel p-5 sm:p-6 space-y-5"
      >
        <span className="pointer-events-none absolute top-0 left-0 w-3 h-3 border-t-2 border-l-2 border-[#C67B5C]" />
        <span className="pointer-events-none absolute top-0 right-0 w-3 h-3 border-t-2 border-r-2 border-[#C67B5C]" />

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="text-[11px] font-mono-tabular tracking-[0.16em] text-[#C67B5C]">
              ◆ ROUND {roundNumber} · {board.rows}×{board.cols}
            </div>
            {onExit && (
              <button
                type="button"
                onClick={onExit}
                className="chamber-btn inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[3px] bg-[#16110F] hover:bg-[#241915] border border-[#3B2B24] hover:border-[#8C4E3E] text-[11px] font-medium text-[#C8B9AE] hover:text-[#F5EAE0] cursor-pointer shrink-0"
              >
                <LogOut className="w-3 h-3" />
                <span>
                  {exitLabel ?? (isOnline ? tx('退出房间', 'Leave Room', '방 나가기') : tx('返回菜单', 'Main Menu', '메인 메뉴'))}
                </span>
              </button>
            )}
          </div>
          <h2 className="text-xl font-display font-bold text-[#F0EAE1] tracking-wide">
            {boardInfo.name}
          </h2>
          <p className="text-xs text-[#9B8B80] leading-relaxed">{boardInfo.strategyNote}</p>
        </div>

        {/* VS Strip */}
        <div className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-[3px] chamber-subpanel">
          <div className="flex items-center gap-2.5 min-w-0">
            <PixelAvatar avatarId={p1AvatarId} size="md" thinking={revealedResult === 'P1'} />
            <span className="text-xs sm:text-sm font-bold text-[#ECC083] truncate max-w-[110px]">{p1Name}</span>
          </div>
          <span className="text-[11px] font-mono-tabular text-[#7D6E65] shrink-0">VS</span>
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="text-xs sm:text-sm font-bold text-[#7BC4C2] truncate max-w-[110px]">{p2Name}</span>
            <PixelAvatar avatarId={p2AvatarId} size="md" thinking={revealedResult === 'P2'} />
          </div>
        </div>

        {roundNumber === 1 && !previousLoser ? (
          <div className="p-4 rounded-[3px] chamber-subpanel space-y-4 text-center">
            <div className="text-xs sm:text-sm text-[#DED2C6] leading-relaxed">
              {tx(
                '第一局规则：抛硬币决定先手（先手首回合仅放 1 枚标记）',
                'Round 1 Rule: Flip a coin for first turn (only 1 marker placed on Turn 1).',
                '1라운드 규칙: 동전 던지기로 선공 결정 (선공 첫 턴은 1개만 배치).'
              )}
            </div>

            {/* 3D Animated Coin Stage */}
            <div
              className="relative h-28 flex flex-col items-center justify-center select-none overflow-visible"
              style={{ perspective: 900 }}
            >
              {/* Ground Shadow */}
              <motion.div
                key={`shadow-${flipKey}`}
                animate={
                  flipping
                    ? { scale: [1, 0.45, 0.35, 0.55, 1.08, 1], opacity: [0.45, 0.15, 0.12, 0.2, 0.55, 0.45] }
                    : { scale: 1, opacity: 0.45 }
                }
                transition={{ duration: FLIP_DURATION_MS / 1000, ease: 'easeInOut' }}
                className="absolute bottom-1 w-16 h-3 rounded-full bg-black/75 blur-[2px]"
              />

              {/* Landing Shockwave Ring */}
              {!flipping && revealedResult && (
                <motion.div
                  key={`ring-${flipKey}`}
                  initial={{ scale: 0.7, opacity: 0.9 }}
                  animate={{ scale: 1.75, opacity: 0 }}
                  transition={{ duration: 0.55, ease: 'easeOut' }}
                  className={`absolute w-20 h-20 rounded-full border-2 pointer-events-none ${
                    revealedResult === 'P1' ? 'border-[#D49B54]' : 'border-[#53B6B2]'
                  }`}
                />
              )}

              {/* 3D Spinning Coin */}
              <motion.div
                key={`coin-${flipKey}`}
                initial={
                  flipping
                    ? { y: 0, scale: 1, rotateY: 0, rotateX: 0 }
                    : { y: 0, scale: 1, rotateY: rawCoinResult === 'P2' ? 180 : 0, rotateX: 0 }
                }
                animate={
                  flipping
                    ? {
                        y: [0, -56, -70, -40, 6, 0],
                        scale: [1, 1.24, 1.32, 1.18, 0.94, 1],
                        rotateY: [0, 360, 720, 1080, 1440, finalRotateY],
                        rotateX: [0, 18, -14, 12, -8, 0],
                      }
                    : revealedResult
                      ? {
                          y: 0,
                          scale: 1,
                          rotateY: revealedResult === 'P2' ? 180 : 0,
                          rotateX: 0,
                        }
                      : {
                          y: [0, -4, 0],
                          rotateY: [-12, 12, -12],
                        }
                }
                transition={
                  flipping
                    ? {
                        duration: FLIP_DURATION_MS / 1000,
                        times: [0, 0.22, 0.46, 0.72, 0.92, 1],
                        ease: 'easeInOut',
                      }
                    : revealedResult
                      ? { type: 'spring', stiffness: 320, damping: 18 }
                      : { repeat: Infinity, duration: 2.6, ease: 'easeInOut' }
                }
                style={{ transformStyle: 'preserve-3d' }}
                className="relative w-20 h-20 cursor-default"
              >
                {/* Front Face: P1 Antique Copper-Gold Coin */}
                <div
                  style={{ backfaceVisibility: 'hidden' }}
                  className="absolute inset-0 rounded-full bg-gradient-to-b from-[#F2D19B] via-[#D49B54] to-[#8C5A2B] border-4 border-[#F9E7C9] shadow-[0_6px_0_#4F2E14,0_10px_20px_rgba(0,0,0,0.55)] flex flex-col items-center justify-center"
                >
                  <div className="w-14 h-14 rounded-full border border-dashed border-[#4F2E14]/65 flex flex-col items-center justify-center bg-[#D49B54]/45">
                    <span className="font-mono-tabular font-bold text-base text-[#2D1807] leading-none">
                      P1
                    </span>
                    <span className="text-[9px] font-bold text-[#2D1807] mt-0.5 truncate max-w-[46px]">
                      {p1Name}
                    </span>
                  </div>
                </div>

                {/* Back Face: P2 Mineral Teal Coin */}
                <div
                  style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}
                  className="absolute inset-0 rounded-full bg-gradient-to-b from-[#A7E2DF] via-[#53B6B2] to-[#286E6C] border-4 border-[#DAF4F3] shadow-[0_6px_0_#154140,0_10px_20px_rgba(0,0,0,0.55)] flex flex-col items-center justify-center"
                >
                  <div className="w-14 h-14 rounded-full border border-dashed border-[#103332]/60 flex flex-col items-center justify-center bg-[#53B6B2]/40">
                    <span className="font-mono-tabular font-bold text-base text-[#0B2625] leading-none">
                      P2
                    </span>
                    <span className="text-[9px] font-bold text-[#0B2625] mt-0.5 truncate max-w-[46px]">
                      {p2Name}
                    </span>
                  </div>
                </div>
              </motion.div>
            </div>

            {flipping ? (
              <div className="py-2.5 text-xs font-mono-tabular text-[#D49B54] animate-pulse">
                {tx('COIN FLIPPING · 硬币高速旋转中...', 'COIN FLIPPING...', '동전 회전 중...')}
              </div>
            ) : !revealedResult ? (
              isOnline && youAre !== 'P1' ? (
                <div className="space-y-2.5 py-1">
                  <div className="text-xs font-mono-tabular text-[#D49B54]">
                    {tx(
                      `等待房主 (${p1Name}) 抛硬币...`,
                      `Waiting for host (${p1Name}) to flip...`,
                      `방장 (${p1Name})의 동전 던지기를 기다리는 중...`
                    )}
                  </div>
                  {onExit && (
                    <button
                      type="button"
                      onClick={onExit}
                      className="chamber-btn w-full py-2.5 px-4 rounded-[3px] bg-[#16110F] hover:bg-[#231915] border border-[#3B2B24] hover:border-[#8C4E3E] text-[#DED2C6] font-semibold text-xs cursor-pointer inline-flex items-center justify-center gap-1.5"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>{exitLabel ?? tx('退出房间', 'Leave Room', '방 나가기')}</span>
                    </button>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  disabled={flipping}
                  onClick={handleCoinFlip}
                  className="chamber-btn w-full py-3 px-4 rounded-[3px] bg-[#9E3E30] hover:bg-[#B24737] border border-[#C86A59] disabled:opacity-60 text-[#FAF5EE] font-bold text-sm cursor-pointer"
                >
                  {tx('抛硬币决定先手', 'Flip Coin for First Turn', '동전 던지기로 선공 결정')}
                </button>
              )
            ) : (
              <motion.div
                initial={{ scale: 0.94, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.22 }}
                className="space-y-3"
              >
                <div
                  className={`py-2.5 px-3 rounded-[3px] border text-sm sm:text-base font-bold text-[#FAF5EE] flex items-center justify-center gap-2 ${
                    revealedResult === 'P1'
                      ? 'bg-[#221712] border-[#D49B54]/70'
                      : 'bg-[#111E1E] border-[#53B6B2]/70'
                  }`}
                >
                  <PixelAvatar
                    avatarId={revealedResult === 'P1' ? p1AvatarId : p2AvatarId}
                    size="xs"
                    thinking={true}
                  />
                  <span>
                    {tx('硬币落地：', 'Result: ', '결과: ')}
                    <span
                      className={`ml-1 ${
                        revealedResult === 'P1' ? 'text-[#ECC083]' : 'text-[#7BC4C2]'
                      }`}
                    >
                      {revealedResult === 'P1' ? p1Name : p2Name}
                    </span>{' '}
                    {tx('先手', 'goes first', '선공')}
                  </span>
                </div>
                {isOnline && youAre !== 'P1' ? (
                  <div className="space-y-2.5">
                    <div className="text-xs text-[#8C7A70] font-mono-tabular">
                      {tx('等待房主开启对局...', 'Waiting for host to start...', '방장의 대국 시작을 기다리는 중...')}
                    </div>
                    {onExit && (
                      <button
                        type="button"
                        onClick={onExit}
                        className="chamber-btn w-full py-2.5 px-4 rounded-[3px] bg-[#16110F] hover:bg-[#231915] border border-[#3B2B24] hover:border-[#8C4E3E] text-[#DED2C6] font-semibold text-xs cursor-pointer inline-flex items-center justify-center gap-1.5"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>{exitLabel ?? tx('退出房间', 'Leave Room', '방 나가기')}</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => onConfirmFirstPlayer(revealedResult)}
                    className="chamber-btn w-full py-3 px-4 rounded-[3px] bg-[#9E3E30] hover:bg-[#B24737] border border-[#C86A59] text-[#FAF5EE] font-bold text-sm cursor-pointer"
                  >
                    {tx(`开始第 ${roundNumber} 局`, `Start Round ${roundNumber}`, `${roundNumber}라운드 시작`)}
                  </button>
                )}
              </motion.div>
            )}
          </div>
        ) : (
          <div className="p-4 rounded-[3px] chamber-subpanel space-y-4">
            <div className="text-sm text-[#DED2C6] leading-relaxed">
              {tx('上一局败者（', 'Previous round loser (', '이전 라운드 패자(')}
              <span className="font-bold text-[#ECC083]">
                {previousLoser === 'P1' ? p1Name : p2Name}
              </span>
              {tx('）拥有本局先后手选择权：', ') chooses turn order:', ')가 선·후공을 선택합니다:')}
            </div>

            {isAIAutoPick ? (
              <div className="space-y-3">
                <div className="text-xs text-[#A8998F]">
                  {tx(
                    `${p2Name} 选择本局由 ${roundNumber % 2 === 0 ? p2Name : p1Name} 先手。`,
                    `${p2Name} chose ${roundNumber % 2 === 0 ? p2Name : p1Name} to go first.`,
                    `${p2Name}이(가) ${roundNumber % 2 === 0 ? p2Name : p1Name} 선공을 선택했습니다.`
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onConfirmFirstPlayer(roundNumber % 2 === 0 ? 'P2' : 'P1')}
                  className="chamber-btn w-full py-3 px-4 rounded-[3px] bg-[#9E3E30] hover:bg-[#B24737] border border-[#C86A59] text-[#FAF5EE] font-bold text-sm cursor-pointer"
                >
                  {tx('确认并开局', 'Confirm & Start', '확인 및 시작')}
                </button>
              </div>
            ) : !canOnlinePick ? (
              <div className="space-y-2.5 py-1 text-center">
                <div className="text-xs font-mono-tabular text-[#D49B54]">
                  {tx(
                    `等待 ${previousLoser === 'P1' ? p1Name : p2Name} 选择先后手...`,
                    `Waiting for ${previousLoser === 'P1' ? p1Name : p2Name} to pick turn order...`,
                    `${previousLoser === 'P1' ? p1Name : p2Name}의 선·후공 선택 대기 중...`
                  )}
                </div>
                {onExit && (
                  <button
                    type="button"
                    onClick={onExit}
                    className="chamber-btn w-full py-2.5 px-4 rounded-[3px] bg-[#16110F] hover:bg-[#231915] border border-[#3B2B24] hover:border-[#8C4E3E] text-[#DED2C6] font-semibold text-xs cursor-pointer inline-flex items-center justify-center gap-1.5"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>{exitLabel ?? tx('退出房间', 'Leave Room', '방 나가기')}</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => onConfirmFirstPlayer('P1')}
                  className="chamber-btn py-3 px-3 rounded-[3px] bg-[#D49B54] hover:bg-[#E1AE6A] border border-[#ECC083] text-[#140E0A] font-bold text-xs sm:text-sm cursor-pointer"
                >
                  {tx(`${p1Name} 先手`, `${p1Name} First`, `${p1Name} 선공`)}
                </button>
                <button
                  type="button"
                  onClick={() => onConfirmFirstPlayer('P2')}
                  className="chamber-btn py-3 px-3 rounded-[3px] bg-[#4E9F9E] hover:bg-[#5FB4B3] border border-[#7BC4C2] text-[#0B1C1C] font-bold text-xs sm:text-sm cursor-pointer"
                >
                  {tx(`${p2Name} 先手`, `${p2Name} First`, `${p2Name} 선공`)}
                </button>
              </div>
            )}
          </div>
        )}
      </motion.div>
    </div>
  );
};
