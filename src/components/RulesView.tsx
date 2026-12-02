import React, { useState } from 'react';
import { useI18n } from '../i18n';

interface RulesViewProps {
  onStartMatch: () => void;
  onOpenTutorial: () => void;
}

export const RulesView: React.FC<RulesViewProps> = ({ onStartMatch, onOpenTutorial }) => {
  const { tx } = useI18n();
  const [mobileTab, setMobileTab] = useState<number>(0);

  const mobileTabs = [
    tx('赛制', 'Format', '형식'),
    tx('落子', 'Turns', '착수'),
    tx('连线', 'Links', '연결'),
    tx('挑战', 'Bluff', '도전'),
    tx('攻略', 'Tips', '공략'),
  ];

  return (
    <div className="max-w-[1580px] w-full mx-auto px-3 sm:px-6 lg:px-8 xl:px-12 py-2.5 sm:py-3 h-full min-h-0 flex flex-col justify-between gap-2.5 sm:gap-3 overflow-hidden">
      <div className="shrink-0 flex items-center justify-between gap-2.5 border-b border-[#2A1F1B] pb-2 sm:pb-2.5">
        <div className="min-w-0">
          <div className="text-[10px] font-mono-tabular tracking-[0.18em] text-[#C67B5C] uppercase">
            {tx('◇ FIELD GUIDE · 规则与博弈精髓', '◇ FIELD GUIDE · RULES & STRATEGY', '◇ FIELD GUIDE · 규칙 및 전략 가이드')}
          </div>
          <h1 className="text-lg sm:text-2xl font-display font-bold text-[#F0EAE1] tracking-tight truncate">
            {tx('颜色连线完整规则与攻略', 'Complete Rules & Strategy Guide', '컬러 링크 전체 규칙 및 전략')}
          </h1>
          <p className="text-xs text-[#8C7A70] truncate hidden sm:block">
            {tx(
              '五局三胜制（Bo5）高阶拓扑心理博弈 · Numberlink 不相交约束 · 最小 6 格限制 · 吹牛现场证明',
              'Best-of-5 topological mind game · Non-intersecting paths · Minimum 6-cell length · Live proof challenge',
              '5판 3선승제(Bo5) 토폴로지 심리전 · 비중첩 경로 제약 · 최소 6칸 규칙 · 현장 증명 챌린지'
            )}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenTutorial}
            className="chamber-btn px-3 sm:px-4 py-1.5 sm:py-2 rounded-[3px] bg-[#16110F] hover:bg-[#1E1613] border border-[#D49B54]/60 text-[#ECC083] text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {tx('新手教程', 'Tutorial', '튜토리얼')}
          </button>
          <button
            type="button"
            onClick={onStartMatch}
            className="chamber-btn px-3 sm:px-4 py-1.5 sm:py-2 rounded-[3px] bg-[#9E3E30] hover:bg-[#B24737] border border-[#C86A59] text-[#FAF5EE] text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {tx('进入竞技对局', 'Play Match', '대국 시작')}
          </button>
        </div>
      </div>

      {/* Mobile 5-Tab Switcher for Zero-Scroll Reading */}
      <div className="md:hidden shrink-0 grid grid-cols-5 gap-1 p-1 rounded-[3px] bg-[#100C0A] border border-[#2A1F1B]">
        {mobileTabs.map((label, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => setMobileTab(idx)}
            className={`py-1.5 rounded-[2px] text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
              mobileTab === idx
                ? 'bg-[#D49B54] text-[#140E0A]'
                : 'text-[#A8998F] hover:text-[#FAF5EE]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div
        className={`${
          mobileTab < 4 ? 'flex' : 'hidden md:grid'
        } md:grid md:grid-cols-2 gap-3 flex-1 min-h-0 flex-col overflow-y-auto md:overflow-visible`}
      >
        <section
          className={`${
            mobileTab === 0 ? 'flex' : 'hidden md:flex'
          } relative p-4 rounded-[4px] chamber-panel space-y-2 flex-1 flex-col justify-center`}
        >
          <span className="pointer-events-none absolute top-0 left-0 w-2 h-2 border-t border-l border-[#C67B5C]/70" />
          <h2 className="text-base font-display font-bold text-[#ECC083]">
            {tx('01. 赛制与先后手', '01. Match Format & Turn Order', '01. 경기 방식 및 선후공')}
          </h2>
          <ul className="space-y-1.5 text-xs sm:text-[13px] text-[#C7B8AC] leading-relaxed">
            <li>
              •{' '}
              {tx(
                '共进行最多 5 局，先取得 3 分者获胜。',
                'Best-of-5 series: first player to reach 3 points wins the match.',
                '최대 5라운드 진행, 먼저 3점을 획득한 플레이어가 승리합니다.'
              )}
            </li>
            <li>
              •{' '}
              {tx(
                '第一局通过抛硬币决定先手玩家。',
                'Round 1 turn order is decided by a coin toss.',
                '1라운드는 동전 던지기로 선공 플레이어를 결정합니다.'
              )}
            </li>
            <li>
              •{' '}
              {tx(
                '从第二局开始，由上一局失利的一方在揭晓新棋盘后决定本局谁先手（限时 3 分钟）。',
                'From Round 2 onward, the loser of the previous round inspects the new board and chooses who goes first (3-minute limit).',
                '2라운드부터는 이전 라운드 패배자가 새 보드를 확인한 뒤 선후공을 선택합니다 (제한 3분).'
              )}
            </li>
            <li>
              •{' '}
              {tx(
                '每局共有 14 对（28 枚）不同颜色字母标记 A–N，外加棋盘预设基础标记 X–X / Y–Y。',
                'Each round provides 14 color pairs (28 tokens, A–N) plus preset board pairs X–X / Y–Y.',
                '매 라운드 14쌍(28개)의 알파벳 마커 A–N과 보드 기본 마커 X–X / Y–Y가 제공됩니다.'
              )}
            </li>
          </ul>
        </section>

        <section
          className={`${
            mobileTab === 1 ? 'flex' : 'hidden md:flex'
          } relative p-4 rounded-[4px] chamber-panel space-y-2 flex-1 flex-col justify-center`}
        >
          <span className="pointer-events-none absolute top-0 left-0 w-2 h-2 border-t border-l border-[#C67B5C]/70" />
          <h2 className="text-base font-display font-bold text-[#7BC4C2]">
            {tx('02. 落子流程与时限', '02. Turn Flow & Time Limit', '02. 착수 순서 및 제한 시간')}
          </h2>
          <ul className="space-y-1.5 text-xs sm:text-[13px] text-[#C7B8AC] leading-relaxed">
            <li>
              •{' '}
              {tx(
                '首手落子：先手玩家在开局第 1 回合仅放置 1 个标记。',
                'Opening move: on Turn 1, the first player places only 1 token.',
                '첫 수: 선공 플레이어는 1번째 턴에 마커를 1개만 배치합니다.'
              )}
            </li>
            <li>
              •{' '}
              {tx(
                '常规回合：此后双方每回合限时 3 分钟，必须在空位放置 2 个不同颜色的标记。',
                'Standard turns: each turn has a 3-minute timer to place 2 tokens of different colors on empty cells.',
                '일반 턴: 이후 매 턴 3분 안에 빈 칸에 서로 다른 색 마커 2개를 배치해야 합니다.'
              )}
            </li>
            <li>
              •{' '}
              {tx(
                '超时判负：未在倒计时内完成落子并确认，立即输掉本局。',
                'Timeout loss: failing to confirm placements before the clock hits zero loses the round immediately.',
                '시간 초과 패배: 제한 시간 내 착수를 확정하지 못하면 즉시 해당 라운드에서 패배합니다.'
              )}
            </li>
            <li>
              •{' '}
              {tx(
                '正常落子期间仅可使用本地辅助线草稿，所有正式拓扑必须靠心算空间想象维护。',
                'During play you may draw private local sketch lines; all official paths exist purely in your mind until challenged.',
                '일반 진행 중에는 나만 보이는 보조 스케치선만 사용할 수 있으며, 공식 경로는 머릿속으로 유지해야 합니다.'
              )}
            </li>
          </ul>
        </section>

        <section
          className={`${
            mobileTab === 2 ? 'flex' : 'hidden md:flex'
          } relative p-4 rounded-[4px] chamber-panel space-y-2 flex-1 flex-col justify-center`}
        >
          <span className="pointer-events-none absolute top-0 left-0 w-2 h-2 border-t border-l border-[#C67B5C]/70" />
          <h2 className="text-base font-display font-bold text-[#82D1A3]">
            {tx('03. 三大合法连线条件', '03. Three Linking Conditions', '03. 세 가지 합법 연결 조건')}
          </h2>
          <ul className="space-y-1.5 text-xs sm:text-[13px] text-[#C7B8AC] leading-relaxed">
            <li>
              •{' '}
              {tx(
                '不相交不重叠：所有同色标记的上下左右正交路径彼此绝对不能交叉或共享格子，也不能穿过墙体或其他标记。',
                'No intersections or overlap: orthogonal paths connecting matching colors may never cross, share cells, or pass through walls/other tokens.',
                '교차·중첩 금지: 같은 색 마커를 잇는 상하좌우 직교 경로는 서로 교차하거나 칸을 공유할 수 없으며, 벽이나 다른 마커를 통과할 수 없습니다.'
              )}
            </li>
            <li>
              •{' '}
              {tx(
                '最小路径 ≥ 6 格：包含两个端点在内，每对路径总格数必须至少达到 6 格（紧挨放置也必须绕出 ≥ 6 格）。',
                'Minimum length ≥ 6 cells: including both endpoints, every path must cover at least 6 cells (even adjacent pairs must detour).',
                '최소 경로 ≥ 6칸: 양 끝점을 포함해 모든 경로는 최소 6칸 이상이어야 합니다 (인접한 쌍도 우회 필수).'
              )}
            </li>
            <li>
              •{' '}
              {tx(
                '保留可解性：每步落子后，盘面所有已成对标记及补全后的落单标记，必须存在至少一套全局有效连线方案。',
                'Global solvability: after every turn, there must exist at least one valid solution linking all pairs and completing every singleton.',
                '해 존재 유지: 매 착수 이후 모든 쌍과 남은 단일 마커를 보완했을 때 유효한 전체 연결 해가 최소 1개 존재해야 합니다.'
              )}
            </li>
          </ul>
        </section>

        <section
          className={`${
            mobileTab === 3 ? 'flex' : 'hidden md:flex'
          } relative p-4 rounded-[4px] chamber-panel space-y-2 flex-1 flex-col justify-center`}
        >
          <span className="pointer-events-none absolute top-0 left-0 w-2 h-2 border-t border-l border-[#C67B5C]/70" />
          <h2 className="text-base font-display font-bold text-[#E27B68]">
            {tx('04. “宣布不可能”与 5 分钟证明', '04. "Impossible!" & 5-Min Proof', '04. "불가능!" 선언과 5분 증명')}
          </h2>
          <ul className="space-y-1.5 text-xs sm:text-[13px] text-[#C7B8AC] leading-relaxed">
            <li>
              •{' '}
              {tx(
                '对手落子后，若判断当前盘面已无解，可立即点击“宣布不可能”。',
                'After your opponent moves, if you believe the board is unsolvable, press "Declare Impossible".',
                '상대가 착수한 뒤 현재 보드에 해가 없다고 판단하면 즉시 "불가능 선언"을 누를 수 있습니다.'
              )}
            </li>
            <li>
              •{' '}
              {tx(
                '挑战触发后，最后落子方进入 5 分钟证明阶段：先补齐所有落单标记配对，再画出全部合法连线。',
                'The last mover enters a 5-minute Proof Phase: first place mates for all singletons, then draw every valid path.',
                '도전이 발동되면 마지막 착수자가 5분 증명 단계에 돌입해 단일 마커 짝을 채우고 모든 합법 경로를 그려야 합니다.'
              )}
            </li>
            <li>
              •{' '}
              {tx(
                '证明成功：全部连通且 ≥ 6 格 → 最后落子方得 1 分。',
                'Proof succeeds (all pairs linked, ≥ 6 cells each) → last mover scores 1 point.',
                '증명 성공 (모두 연결 & 각 ≥ 6칸) → 마지막 착수자가 1점을 획득합니다.'
              )}
            </li>
            <li>
              •{' '}
              {tx(
                '证明失败或超时：挑战方得 1 分！',
                'Proof fails or times out → challenger scores 1 point!',
                '증명 실패 또는 시간 초과 → 도전자에게 1점이 주어집니다!'
              )}
            </li>
          </ul>
        </section>
      </div>

      <section
        className={`${
          mobileTab === 4 ? 'flex flex-1 min-h-0 flex-col justify-center overflow-y-auto' : 'hidden md:block shrink-0'
        } p-4 rounded-[4px] chamber-panel space-y-2.5`}
      >
        <h2 className="text-base font-display font-bold text-[#F0EAE1]">
          {tx('实战高阶博弈精髓', 'Advanced Tactical Principles', '실전 고급 전략 핵심')}
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4 text-xs text-[#C7B8AC] leading-relaxed">
          <div className="space-y-1">
            <h3 className="font-semibold text-[#D49B54]">
              {tx('“压缩棋盘”与拓扑封锁', 'Board Compression & Lockdown', '보드 압축과 토폴로지 봉쇄')}
            </h3>
            <p>
              {tx(
                '将同色标记紧挨着贴边放置，强迫其 6 格路径沿棋盘外圈绕行大回环，能瞬间吞噬可用空格并锁死内区出入口。',
                'Placing matching tokens side-by-side near edges forces a sweeping 6-cell outer loop that swallows space and seals inner corridors.',
                '같은 색 마커를 가장자리 옆에 붙여 두면 6칸 우회 루프가 강제되어 빈 칸을 빠르게 잠식하고 내부 통로를 봉쇄할 수 있습니다.'
              )}
            </p>
          </div>
          <div className="space-y-1">
            <h3 className="font-semibold text-[#D49B54]">
              {tx('“至少 6 格”算术陷阱', 'The 6-Cell Arithmetic Trap', '"최소 6칸" 산술 함정')}
            </h3>
            <p>
              {tx(
                '每对已成对标记至少消耗 4 个中间空格（奇偶不符时需 5 个），落单标记至少需 5 个空格，常在局部只剩 4–5 格时形成绝杀。',
                'Each pair consumes at least 4 empty cells (5 if parity mismatches) and each singleton needs 5—creating lethal traps when pockets shrink to 4–5 cells.',
                '이미 짝지어진 쌍은 최소 4칸(홀짝 불일치 시 5칸), 단일 마커는 최소 5칸이 필요해 국소 영역이 4–5칸 남았을 때 결정타가 됩니다.'
              )}
            </p>
          </div>
          <div className="space-y-1">
            <h3 className="font-semibold text-[#D49B54]">
              {tx('心理诱导与欺诈', 'Psychological Induction & Bluffing', '심리 유도 및 블러핑')}
            </h3>
            <p>
              {tx(
                '故意布置交叉感极强的绕行路径，让对手在高压下算漏格数误喊“不可能”；或敏锐捕捉对手失误果断挑战。',
                'Craft tangled crossings that tempt opponents into calling "Impossible!" on solvable boards—or punish the slightest miscalculation instantly.',
                '일부러 복잡하게 얽힌 우회 구조를 만들어 상대가 압박 속에 "불가능"을 오판하도록 유도하거나, 상대의 실수를 포착해 즉시 도전하세요.'
              )}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
