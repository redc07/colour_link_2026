import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  RotateCcw,
  SkipForward,
  Swords,
} from 'lucide-react';
import { MARKERS } from '../data/boards';
import { keyOf, MarkerMap, validateProofPaths } from '../engine/solver';
import { sound } from '../engine/sound';
import { useI18n } from '../i18n';
import {
  BoardPreset,
  CellKind,
  Coord,
  MarkerId,
  PlayerColorId,
  StagedPlacement,
} from '../types/game';
import { GameBoard } from './GameBoard';
import { MarkerTray } from './MarkerTray';

interface TutorialViewProps {
  fxEnabled: boolean;
  onSkip: () => void;
  onCompleteToMenu: () => void;
  onCompleteToStory: () => void;
}

type TutorialStep = 1 | 2 | 3 | 4 | 5; // 5 = completed summary

const TUTORIAL_LAYOUT: CellKind[][] = [
  ['EMPTY', 'EMPTY', 'EMPTY', 'EMPTY', 'EMPTY'],
  ['EMPTY', 'EMPTY', 'EMPTY', 'EMPTY', 'EMPTY'],
  ['EMPTY', 'EMPTY', 'WALL', 'EMPTY', 'EMPTY'],
  ['EMPTY', 'EMPTY', 'EMPTY', 'EMPTY', 'EMPTY'],
  ['EMPTY', 'EMPTY', 'EMPTY', 'EMPTY', 'EMPTY'],
];

const TUTORIAL_BOARD: BoardPreset = {
  id: 'tutorial-5x5',
  roundNumber: 1,
  name: '5×5 训练棋盘',
  subtitle: 'Interactive Tutorial',
  rows: 5,
  cols: 5,
  layout: TUTORIAL_LAYOUT,
  initialMarkers: [
    { id: 'X', pos: { r: 0, c: 0 } },
    { id: 'X', pos: { r: 0, c: 4 } },
  ],
  strategyNote: '',
};

const STEP1_MARKERS: MarkerMap = {
  '0,0': 'X',
  '0,4': 'X',
};
const STEP1_GUIDE: Coord[] = [{ r: 1, c: 0 }];

const STEP2_MARKERS: MarkerMap = {
  '0,0': 'X',
  '0,4': 'X',
  '1,0': 'A',
  '4,0': 'A',
};
const STEP2_GUIDE: Coord[] = [
  { r: 1, c: 4 },
  { r: 4, c: 4 },
];

const STEP3_MARKERS: MarkerMap = {
  '0,0': 'X',
  '0,4': 'X',
  '1,0': 'A',
  '4,0': 'A',
  '1,4': 'B',
  '4,4': 'B',
};

const STEP3_HINT_PATHS: Record<string, Coord[]> = {
  X: [
    { r: 0, c: 0 },
    { r: 0, c: 1 },
    { r: 0, c: 2 },
    { r: 1, c: 2 },
    { r: 1, c: 3 },
    { r: 0, c: 3 },
    { r: 0, c: 4 },
  ],
  A: [
    { r: 1, c: 0 },
    { r: 2, c: 0 },
    { r: 2, c: 1 },
    { r: 3, c: 1 },
    { r: 3, c: 0 },
    { r: 4, c: 0 },
  ],
  B: [
    { r: 1, c: 4 },
    { r: 2, c: 4 },
    { r: 2, c: 3 },
    { r: 3, c: 3 },
    { r: 3, c: 4 },
    { r: 4, c: 4 },
  ],
};

const STEP4_MARKERS: MarkerMap = {
  '0,0': 'X',
  '0,4': 'X',
  '1,0': 'A',
  '4,0': 'A',
  '1,4': 'B',
  '4,4': 'B',
  '0,2': 'C',
  '4,2': 'C',
  '3,1': 'D',
  '3,3': 'D',
};

export const TutorialView: React.FC<TutorialViewProps> = ({
  fxEnabled,
  onSkip,
  onCompleteToMenu,
  onCompleteToStory,
}) => {
  const { tx } = useI18n();
  const [step, setStep] = useState<TutorialStep>(1);
  const [stagedPlacements, setStagedPlacements] = useState<StagedPlacement[]>([]);
  const [selectedColor, setSelectedColor] = useState<MarkerId | null>('A');
  const [proofPaths, setProofPaths] = useState<Record<string, Coord[]>>({});
  const [activeDrawColor, setActiveDrawColor] = useState<MarkerId | null>('X');
  const [showHint, setShowHint] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [step4Challenged, setStep4Challenged] = useState<boolean>(false);

  const activeMarkers: MarkerMap = useMemo(() => {
    if (step === 1) return STEP1_MARKERS;
    if (step === 2) return STEP2_MARKERS;
    if (step === 3) return STEP3_MARKERS;
    return STEP4_MARKERS;
  }, [step]);

  const guideCells: Coord[] = useMemo(() => {
    if (step === 1) return STEP1_GUIDE;
    if (step === 2) return STEP2_GUIDE;
    return [];
  }, [step]);

  const requiredPlacements = step === 1 ? 1 : step === 2 ? 2 : 0;

  const proofCheck = useMemo(() => {
    if (step !== 3) return { allValid: false, validations: [] };
    return validateProofPaths(TUTORIAL_BOARD, STEP3_MARKERS, proofPaths);
  }, [step, proofPaths]);

  const goToStep = (next: TutorialStep) => {
    setStep(next);
    setStagedPlacements([]);
    setProofPaths({});
    setShowHint(false);
    setFeedback(null);
    setStep4Challenged(false);
    if (next === 1) setSelectedColor('A');
    else if (next === 2) setSelectedColor('B');
    else if (next === 3) setActiveDrawColor('X');
  };

  const handleCellClickPlace = (pos: Coord) => {
    if (step !== 1 && step !== 2) return;
    const k = keyOf(pos);
    if (activeMarkers[k]) return;

    // Toggle off if already staged
    const existingIdx = stagedPlacements.findIndex((p) => keyOf(p.pos) === k);
    if (existingIdx >= 0) {
      sound.step();
      setStagedPlacements((prev) => prev.filter((_, i) => i !== existingIdx));
      setFeedback(null);
      return;
    }

    if (stagedPlacements.length >= requiredPlacements) {
      sound.lose();
      setFeedback(
        tx(
          `本回合只需放置 ${requiredPlacements} 枚棋子，点击「确认落子」即可继续。`,
          `This turn only needs ${requiredPlacements} marker(s). Click Confirm Move to continue.`,
          `이번 차례에는 ${requiredPlacements}개만 배치합니다. 배치 확정을 눌러 진행하세요.`
        )
      );
      return;
    }

    const expectedColor: PlayerColorId = step === 1 ? 'A' : 'B';
    const isTargetCell = guideCells.some((g) => g.r === pos.r && g.c === pos.c);

    if (!isTargetCell) {
      sound.lose();
      setFeedback(
        tx(
          '请点击棋盘上金色闪烁的推荐方格完成练习。',
          'Tap the glowing gold target cell on the board to complete this step.',
          '보드에서 금빛으로 반짝이는 안내 칸을 클릭해 연습을 완료하세요.'
        )
      );
      return;
    }

    const chosenColor = (selectedColor === expectedColor ? expectedColor : expectedColor) as PlayerColorId;
    setSelectedColor(expectedColor);
    sound.place();
    setStagedPlacements((prev) => [...prev, { markerId: chosenColor, pos }]);
    setFeedback(null);
  };

  const handleRightClickCell = (pos: Coord) => {
    if (step !== 1 && step !== 2) return;
    const k = keyOf(pos);
    if (stagedPlacements.some((p) => keyOf(p.pos) === k)) {
      sound.step();
      setStagedPlacements((prev) => prev.filter((p) => keyOf(p.pos) !== k));
      setFeedback(null);
    }
  };

  const handleConfirmPlacement = () => {
    if (stagedPlacements.length !== requiredPlacements) return;
    sound.pairLinked();
    if (step === 1) {
      goToStep(2);
    } else if (step === 2) {
      goToStep(3);
    }
  };

  const handleUpdatePath = (id: MarkerId, path: Coord[]) => {
    setProofPaths((prev) => ({ ...prev, [id]: path }));
    setFeedback(null);
  };

  const handleSubmitProof = () => {
    if (!proofCheck.allValid) {
      sound.lose();
      setFeedback(
        tx(
          '请确保 X、A、B 三对颜色都已连通，且每条连线长度 ≥ 6 格。',
          'Make sure X, A, and B are all connected and every path has at least 6 cells.',
          'X, A, B 세 쌍을 모두 연결하고 각 경로가 최소 6칸 이상인지 확인하세요.'
        )
      );
      return;
    }
    sound.win();
    goToStep(4);
  };

  const handleDeclareImpossible = () => {
    sound.challenge();
    setStep4Challenged(true);
    window.setTimeout(() => {
      sound.win();
      setStep(5);
    }, 900);
  };

  const stepTitles = [
    tx('01. 首回合落子（1 枚）', '01. Turn 1 Move (1 Marker)', '01. 첫 턴 착수 (1개)'),
    tx('02. 常规回合（2 枚）', '02. Normal Turn (2 Markers)', '02. 일반 턴 (2개)'),
    tx('03. 现场连线证明（≥ 6 格）', '03. Live Proof (≥ 6 Cells)', '03. 현장 증명 (≥ 6칸)'),
    tx('04. 识破死局（宣布不可能）', '04. Call the Bluff (Impossible)', '04. 불가능 선언 (도전)'),
  ];

  const currentLessonIndex = Math.min(4, step);

  const spotlightSlot = (
    <div className="w-full flex items-center justify-between gap-2 px-2.5 sm:px-3 py-1.5 rounded-[3px] border bg-[#221712] border-[#D49B54] text-[#FAF5EE]">
      <div className="flex items-center gap-1.5 min-w-0">
        <span className="text-[10px] text-[#D49B54] shrink-0" aria-hidden="true">
          ◆
        </span>
        <span className="text-xs sm:text-sm font-semibold truncate">
          {step === 1 &&
            tx(
              '点击金色高亮格 A2，放置 1 枚赤色棋子 A',
              'Click the glowing cell A2 to place 1 Crimson marker (A)',
              '금빛 안내 칸 A2를 클릭해 적색 마커 A를 1개 놓으세요'
            )}
          {step === 2 &&
            tx(
              '点击两个金色高亮格 E2、E5，放置 2 枚青色棋子 B',
              'Click both glowing cells E2 & E5 to place 2 Cyan markers (B)',
              '두 금빛 칸 E2, E5를 클릭해 청색 마커 B를 2개 놓으세요'
            )}
          {step === 3 &&
            tx(
              '拖拽连线连通 X / A / B 三对棋子（每条须 ≥ 6 格）',
              'Drag non-crossing paths for X, A & B (each ≥ 6 cells)',
              '드래그로 X / A / B 세 쌍을 연결하세요 (각 6칸 이상)'
            )}
          {step === 4 &&
            tx(
              '空格 14 < 最低需格 20！立刻宣布「不可能」',
              'Empty 14 < Min Required 20! Declare "IMPOSSIBLE"',
              '빈 칸 14 < 최소 필요 20! 지금 "불가능"을 선언하세요'
            )}
          {step === 5 &&
            tx(
              '新手教程全部完成！已掌握全部核心规则',
              'Tutorial Complete! You mastered all core rules',
              '튜토리얼 완료! 핵심 규칙을 모두 익혔습니다'
            )}
        </span>
      </div>
      <span className="text-[11px] font-mono-tabular text-[#ECC083] shrink-0">
        {step <= 4 ? `${step}/4` : '4/4 ✓'}
      </span>
    </div>
  );

  return (
    <div className="w-full max-w-[1580px] mx-auto h-full min-h-0 overflow-hidden flex flex-col gap-1.5 sm:gap-2.5 px-2.5 py-2 sm:px-6 lg:px-8">
      {/* Top Tutorial Header Bar */}
      <div className="shrink-0 flex items-center justify-between gap-2 px-3 py-2 rounded-[4px] chamber-panel">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="text-[11px] font-mono-tabular tracking-[0.16em] text-[#C67B5C] uppercase shrink-0">
            ◇ {tx('新手教程', 'TUTORIAL', '튜토리얼')}
          </span>
          <span className="hidden sm:inline text-[#3B2B24]">|</span>
          <div className="flex items-center gap-1">
            {[1, 2, 3, 4].map((num) => {
              const idx = num as TutorialStep;
              const done = step > idx;
              const active = step === idx;
              return (
                <button
                  key={num}
                  type="button"
                  onClick={() => goToStep(idx)}
                  className={`min-h-[28px] px-2 py-0.5 rounded-[2px] border text-[11px] font-mono-tabular transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#D49B54] border-[#ECC083] text-[#140E0A] font-bold'
                      : done
                        ? 'bg-[#12241A] border-[#4E9F72]/60 text-[#82D1A3]'
                        : 'bg-[#0D0A09] border-[#2C201B] text-[#8C7A70] hover:text-[#EFE7DC]'
                  }`}
                >
                  {done ? `${num}✓` : `0${num}`}
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={onSkip}
          className="min-h-[34px] px-3 py-1 rounded-[3px] bg-[#16110F] hover:bg-[#221916] border border-[#3B2B24] hover:border-[#C67B5C] text-xs font-semibold text-[#EFE7DC] flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>{tx('跳过教程', 'Skip Tutorial', '튜토리얼 건너뛰기')}</span>
          <SkipForward className="w-3.5 h-3.5 text-[#D49B54]" />
        </button>
      </div>

      {/* Main 2-Column Split: Board Left + Interactive Lesson Dock Right */}
      <div className="flex-1 min-h-0 flex flex-col md:grid md:grid-cols-12 gap-2 sm:gap-4 md:items-stretch overflow-hidden">
        {/* Left: Real Interactive 5x5 Training Board */}
        <div className="flex-1 min-h-0 w-full md:h-full md:col-span-7 xl:col-span-7 flex flex-col items-center justify-center overflow-hidden">
          <GameBoard
            board={TUTORIAL_BOARD}
            markers={activeMarkers}
            stagedPlacements={stagedPlacements}
            paths={step === 3 ? proofPaths : {}}
            auxPaths={step === 3 && showHint ? STEP3_HINT_PATHS : {}}
            interactiveMode={
              step === 1 || step === 2
                ? 'PLACE'
                : step === 3
                  ? 'DRAW_PATH'
                  : 'READONLY'
            }
            activeDrawColor={activeDrawColor}
            onSelectDrawColor={setActiveDrawColor}
            onCellClickPlace={handleCellClickPlace}
            onRightClickCell={handleRightClickCell}
            onUpdatePath={handleUpdatePath}
            guideCells={guideCells}
            highlightLastMoves={
              step === 4
                ? [
                    { r: 3, c: 1 },
                    { r: 3, c: 3 },
                  ]
                : []
            }
            fxEnabled={fxEnabled}
            mobileCompact={true}
            desktopHeightOffsetPx={160}
            topSlot={spotlightSlot}
            boardRingClassName="ring-1 ring-[#D49B54]/75"
          />
        </div>

        {/* Right: Lesson Instructions & Controls */}
        <div className="shrink-0 max-h-[46dvh] md:max-h-full overflow-y-auto md:self-center md:col-span-5 xl:col-span-5 pr-0.5 space-y-2.5">
          {step < 5 ? (
            <motion.div
              key={step}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18 }}
              className="p-3 sm:p-5 rounded-[4px] chamber-panel space-y-3"
            >
              <div className="space-y-1">
                <div className="text-[11px] font-mono-tabular text-[#C67B5C]">
                  {tx(`第 ${currentLessonIndex} 步 / 共 4 步`, `STEP ${currentLessonIndex} OF 4`, `단계 ${currentLessonIndex} / 4`)}
                </div>
                <h2 className="text-base sm:text-xl font-display font-bold text-[#F0EAE1]">
                  {stepTitles[currentLessonIndex - 1]}
                </h2>
              </div>

              {/* Lesson Copy */}
              {step === 1 && (
                <div className="space-y-2 text-xs sm:text-sm text-[#C7B8AC] leading-relaxed">
                  <p>
                    {tx(
                      '《颜色连线》中，平时回合只需放棋子，不需要画线！但每一手放完后，整个棋盘必须仍然「存在合法连线方案」。',
                      'During normal turns in Color Link, you only place markers — never draw lines yet. However, the board must remain solvable after every turn.',
                      '컬러 링크의 일반 턴에는 선을 긋지 않고 마커만 배치합니다! 단, 매 턴이 끝난 뒤에도 모든 색을 규칙대로 연결할 수 있는 해답이 남아 있어야 합니다.'
                    )}
                  </p>
                  <p className="text-[#ECC083] font-medium">
                    {tx(
                      '规则 1：先手第 1 回合只能放 1 枚棋子。请点击棋盘上金色高亮格 A2，再点击「确认落子」。',
                      'Rule 1: The first player places exactly 1 marker on Turn 1. Click glowing cell A2, then click Confirm Move.',
                      '규칙 1: 선공 첫 턴에는 마커를 1개만 놓습니다. 금빛 칸 A2를 클릭한 뒤 배치 확정을 누르세요.'
                    )}
                  </p>
                </div>
              )}

              {step === 2 && (
                <div className="space-y-2 text-xs sm:text-sm text-[#C7B8AC] leading-relaxed">
                  <p>
                    {tx(
                      '干得漂亮！对手刚刚补齐了另一枚赤色棋子 A（A5）。从第 2 回合起，双方每回合都必须放置 2 枚棋子（可同色也可不同色，每种颜色最多 2 枚）。',
                      'Nice move! Your opponent completed pair A at A5. From Turn 2 onward, each player must place 2 markers per turn (same or different colors, max 2 per color).',
                      '좋습니다! 상대가 적색 A(A5) 쌍을 완성했습니다. 2턴부터는 매 턴 마커 2개를 배치합니다 (같은 색·다른 색 모두 가능, 색당 최대 2개).'
                    )}
                  </p>
                  <p className="text-[#ECC083] font-medium">
                    {tx(
                      '规则 2：请点击两个金色高亮格 E2 与 E5 放置 2 枚青色棋子 B，再点击「确认落子」。',
                      'Rule 2: Click both glowing cells E2 and E5 to place 2 Cyan markers (B), then click Confirm Move.',
                      '규칙 2: 금빛 칸 E2와 E5를 눌러 청색 마커 B를 2개 배치하고 배치 확정을 누르세요.'
                    )}
                  </p>
                </div>
              )}

              {step === 3 && (
                <div className="space-y-2 text-xs sm:text-sm text-[#C7B8AC] leading-relaxed">
                  <p>
                    {tx(
                      '对手质疑你的局面无解，喊出了「不可能」！现在进入现场证明：按住起点拖拽到同色终点，连线必须上下左右连通、互不交叉，且每条路径至少经过 6 个方格（含起点和终点）！',
                      'Your rival challenged you with "IMPOSSIBLE!" Time for Live Proof: drag orthogonal, non-crossing lines between every matching pair — each path MUST span at least 6 cells (including both endpoints)!',
                      '상대가 "불가능"을 외치며 이의를 제기했습니다! 이제 현장 증명 시간입니다. 같은 색끼리 교차하지 않게 상하좌우로 연결하세요 — 단, 모든 경로는 양 끝을 포함해 최소 6칸 이상이어야 합니다!'
                    )}
                  </p>
                  <p className="text-[#82D1A3] text-xs font-medium">
                    {tx(
                      '小提示：A1 到 E1 直线只有 5 格会判短，稍微向下绕 1 格即可达到 7 格！也可以点下方「参考路线」查看示范。',
                      'Tip: Straight from A1 to E1 is only 5 cells (too short!). Detour 1 cell down to reach 7 cells, or tap Show Hint below.',
                      '팁: A1에서 E1 직선은 5칸뿐이라 짧습니다! 아래로 1칸 우회하면 7칸이 됩니다. 아래 힌트 보기도 활용해 보세요.'
                    )}
                  </p>
                </div>
              )}

              {step === 4 && (
                <div className="space-y-2.5 text-xs sm:text-sm text-[#C7B8AC] leading-relaxed">
                  <p>
                    {tx(
                      '现在轮到你反击！对手刚才贪心放下了第 5 对颜色 D（B4、D4）。看看算术提示：',
                      'Now it is your turn to strike back! Your rival greedily placed a 5th color pair D (B4 & D4). Check the math helper:',
                      '이제 반격할 차례입니다! 상대가 욕심을 내어 5번째 색 쌍 D(B4, D4)를 놓았습니다. 계산 보조를 확인해 보세요:'
                    )}
                  </p>
                  <div className="p-2.5 sm:p-3 rounded-[3px] bg-[#2B1210] border border-[#8F3B30] font-mono-tabular text-xs space-y-1">
                    <div className="flex items-center justify-between text-[#EFE7DC]">
                      <span>{tx('当前剩余空格', 'Empty Cells Left', '남은 빈 칸')}</span>
                      <span className="font-bold">14</span>
                    </div>
                    <div className="flex items-center justify-between text-[#F1A396]">
                      <span>{tx('5 对色最低需空（5 × 4 格）', 'Min Empty Needed (5 × 4)', '5쌍 최소 필요 칸 (5 × 4)')}</span>
                      <span className="font-bold">20</span>
                    </div>
                    <div className="pt-1 border-t border-[#8F3B30]/60 text-[11px] text-[#ECC083]">
                      {tx(
                        '14 < 20 → 必然无解！不要继续落子，直接质疑对手！',
                        '14 < 20 → Mathematically Impossible! Challenge your rival now!',
                        '14 < 20 → 수학적으로 해답 없음! 지금 바로 이의를 제기하세요!'
                      )}
                    </div>
                  </div>
                </div>
              )}

              {feedback && (
                <div className="px-3 py-2 rounded-[3px] bg-[#261910] border border-[#D49B54]/70 text-xs text-[#ECC083]">
                  {feedback}
                </div>
              )}

              {/* Step 1 & 2 Controls */}
              {(step === 1 || step === 2) && (
                <div className="space-y-2.5 pt-1 border-t border-[#2A1F1B]">
                  <div className="flex items-center justify-between text-xs text-[#8C7A70]">
                    <span>
                      {tx('当前选中颜色：', 'Selected Color: ', '선택된 색상: ')}
                      <span className="font-bold text-[#F0EAE1]">
                        {step === 1 ? MARKERS.A.id : MARKERS.B.id}
                      </span>
                    </span>
                    <span className="font-mono-tabular">
                      {stagedPlacements.length}/{requiredPlacements}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={stagedPlacements.length === 0}
                      onClick={() => {
                        sound.step();
                        setStagedPlacements([]);
                      }}
                      className="min-h-[42px] px-3 py-2 rounded-[3px] bg-[#16110F] hover:bg-[#1E1613] border border-[#32241E] disabled:opacity-40 text-xs font-medium text-[#EFE7DC] whitespace-nowrap cursor-pointer"
                    >
                      {tx('撤销', 'Undo', '취소')}
                    </button>
                    <button
                      type="button"
                      disabled={stagedPlacements.length !== requiredPlacements}
                      onClick={handleConfirmPlacement}
                      className="chamber-btn flex-1 min-h-[42px] py-2.5 px-4 rounded-[3px] bg-[#9E3E30] hover:bg-[#B24737] border border-[#C86A59] disabled:bg-[#1A1311] disabled:border-[#2C201B] disabled:text-[#6E5F56] text-[#FAF5EE] text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer"
                    >
                      {tx('确认落子', 'Confirm Move', '배치 확정')} ({stagedPlacements.length}/{requiredPlacements})
                    </button>
                  </div>
                </div>
              )}

              {/* Step 3 Proof Controls */}
              {step === 3 && (
                <div className="space-y-2.5 pt-1 border-t border-[#2A1F1B]">
                  <MarkerTray
                    mode="PROOF"
                    markers={STEP3_MARKERS}
                    stagedPlacements={[]}
                    selectedColor={null}
                    onSelectColor={() => {}}
                    validations={proofCheck.validations}
                    activeDrawColor={activeDrawColor}
                    onSelectDrawColor={setActiveDrawColor}
                    onClearPath={(id) => handleUpdatePath(id, [])}
                    fxEnabled={fxEnabled}
                  />

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowHint((v) => !v)}
                      className={`min-h-[40px] px-3 py-2 rounded-[3px] border text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                        showHint
                          ? 'bg-[#102020] border-[#4E9F9E] text-[#7BC4C2]'
                          : 'bg-[#16110F] border-[#32241E] text-[#EFE7DC] hover:border-[#6A4A3D]'
                      }`}
                    >
                      {showHint ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      {showHint
                        ? tx('隐藏参考路线', 'Hide Hint', '힌트 숨기기')
                        : tx('参考路线', 'Show Hint', '힌트 보기')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        sound.step();
                        setProofPaths({});
                      }}
                      className="min-h-[40px] px-3 py-2 rounded-[3px] bg-[#16110F] hover:bg-[#1E1613] border border-[#32241E] text-xs font-medium text-[#EFE7DC] flex items-center gap-1 whitespace-nowrap cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      {tx('重置', 'Reset', '초기화')}
                    </button>
                    <button
                      type="button"
                      disabled={!proofCheck.allValid}
                      onClick={handleSubmitProof}
                      className="chamber-btn flex-1 min-h-[42px] py-2 px-4 rounded-[3px] bg-[#4E9F72] hover:bg-[#5BAF80] border border-[#82D1A3] disabled:bg-[#1A1311] disabled:border-[#2C201B] disabled:text-[#6E5F56] text-[#0B1C12] text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer"
                    >
                      {tx('提交证明', 'Submit Proof', '증명 제출')} (
                      {proofCheck.validations.filter((v) => v.valid).length}/3)
                    </button>
                  </div>
                </div>
              )}

              {/* Step 4 Challenge Controls */}
              {step === 4 && (
                <div className="pt-1 border-t border-[#2A1F1B]">
                  {step4Challenged ? (
                    <div className="p-3 rounded-[3px] bg-[#12241A] border border-[#4E9F72]/70 text-xs sm:text-sm text-[#82D1A3] font-semibold text-center">
                      {tx(
                        '质疑成功！对手无法完成证明，你直接拿下本局！',
                        'Challenge Succeeded! Opponent cannot prove it — you win the round!',
                        '도전 성공! 상대가 증명하지 못해 즉시 승리했습니다!'
                      )}
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={handleDeclareImpossible}
                      className="chamber-btn w-full min-h-[46px] py-3 px-4 rounded-[3px] bg-[#9E3E30] hover:bg-[#B24737] border border-[#C86A59] text-[#FAF5EE] text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <AlertTriangle className="w-4 h-4 text-[#ECC083]" />
                      <span>
                        {tx(
                          '质疑对手无解：宣布「不可能」！',
                          'Challenge Opponent: Declare "IMPOSSIBLE!"',
                          '상대에게 도전: "불가능" 선언!'
                        )}
                      </span>
                    </button>
                  )}
                </div>
              )}
            </motion.div>
          ) : (
            /* Step 5: Completed Celebration Panel */
            <motion.div
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 420, damping: 26 }}
              className="p-4 sm:p-6 rounded-[4px] chamber-panel space-y-4 text-center"
            >
              <div className="mx-auto w-12 h-12 rounded-[3px] bg-[#12241A] border border-[#4E9F72]/70 text-[#82D1A3] flex items-center justify-center">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <div className="text-[11px] font-mono-tabular tracking-[0.18em] text-[#82D1A3] uppercase">
                  ◇ {tx('TRAINING COMPLETE', 'TRAINING COMPLETE', '튜토리얼 완료')}
                </div>
                <h2 className="text-xl sm:text-2xl font-display font-bold text-[#F0EAE1]">
                  {tx('恭喜！你已掌握《颜色连线》', 'Ready to Play Color Link!', '축하합니다! 규칙을 모두 익혔습니다')}
                </h2>
                <p className="text-xs sm:text-sm text-[#B8A79B] leading-relaxed">
                  {tx(
                    '记住四大核心：首回合放 1 枚、常规回合放 2 枚、连线互不交叉且 ≥ 6 格、识破死局就大胆喊出「不可能」！',
                    'Remember the 4 pillars: 1 marker on Turn 1, 2 markers after, non-crossing ≥ 6-cell paths, and call "IMPOSSIBLE" when your rival overreaches!',
                    '핵심 4가지만 기억하세요: 첫 턴 1개, 이후 2개 배치, 교차 없는 6칸 이상 경로, 그리고 해답이 없을 땐 과감하게 "불가능" 선언!'
                  )}
                </p>
              </div>
              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  onClick={onCompleteToStory}
                  className="chamber-btn w-full min-h-[46px] py-3 px-4 rounded-[3px] bg-[#9E3E30] hover:bg-[#B24737] border border-[#C86A59] text-[#FAF5EE] text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Swords className="w-4 h-4" />
                  <span>{tx('立刻挑战故事模式 (AI)', 'Start Story Mode (vs AI)', '스토리 모드(AI) 바로 시작')}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onCompleteToMenu}
                  className="chamber-btn w-full min-h-[42px] py-2.5 px-4 rounded-[3px] bg-[#16110F] hover:bg-[#1E1613] border border-[#3B2B24] text-[#EFE7DC] text-xs sm:text-sm font-semibold cursor-pointer"
                >
                  {tx('返回主菜单', 'Back to Main Menu', '메인 메뉴로 이동')}
                </button>
              </div>
            </motion.div>
          )}
        </div>
      </div>
    </div>
  );
};
