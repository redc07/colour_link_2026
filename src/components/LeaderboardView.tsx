import React, { useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import { Award, Flame, ShieldCheck, Swords, Trophy, UserPlus } from 'lucide-react';
import { LeaderboardEntry, MatchRecordEntry } from '../firebase/client';
import {
  getRankInfo,
  INITIAL_RATING,
  RANK_TIERS,
} from '../engine/ranking';
import { useI18n } from '../i18n';
import { AvatarId } from '../types/game';
import { PixelAvatar } from './PixelAvatar';

interface LeaderboardViewProps {
  user: User | null;
  authReady: boolean;
  entries: LeaderboardEntry[];
  myEntry: LeaderboardEntry | null;
  myRecords: MatchRecordEntry[];
  loading: boolean;
  errorMsg: string | null;
  localNickname: string;
  localAvatarId: AvatarId;
  onOpenAuth: () => void;
  onStartRankedAI: () => void;
  onStartRankedOnline: () => void;
}

type BoardTab = 'LADDER' | 'HISTORY' | 'RULES';

export const LeaderboardView: React.FC<LeaderboardViewProps> = ({
  user,
  authReady,
  entries,
  myEntry,
  myRecords,
  loading,
  errorMsg,
  localNickname,
  localAvatarId,
  onOpenAuth,
  onStartRankedAI,
  onStartRankedOnline,
}) => {
  const { tx, getRankTierName, getRankTierSummary } = useI18n();
  const [activeTab, setActiveTab] = useState<BoardTab>('LADDER');

  const isVerified = Boolean(user && user.emailVerified);
  const isUnverified = Boolean(user && !user.emailVerified);

  const formatRecordDate = (record: MatchRecordEntry): string => {
    const dt = record.createdAt?.toDate();
    if (!dt) return tx('刚刚', 'Just now', '방금');
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const d = String(dt.getDate()).padStart(2, '0');
    const hh = String(dt.getHours()).padStart(2, '0');
    const mm = String(dt.getMinutes()).padStart(2, '0');
    return `${m}-${d} ${hh}:${mm}`;
  };

  const formatRankLabel = (rating: number) => {
    const info = getRankInfo(rating);
    const tierName = getRankTierName(info.tier.id, info.tier.name);
    return info.division ? `${tierName} ${info.division}` : tierName;
  };

  const myRankPosition = useMemo(() => {
    if (!user) return null;
    const idx = entries.findIndex((e) => e.uid === user.uid);
    return idx >= 0 ? idx + 1 : null;
  }, [entries, user]);

  const myRating = myEntry?.rating ?? INITIAL_RATING;
  const myRankInfo = getRankInfo(myRating);
  const myRankFullLabel = formatRankLabel(myRating);
  const myWinRate =
    myEntry && myEntry.matchesPlayed > 0
      ? Math.round((myEntry.wins / myEntry.matchesPlayed) * 100)
      : 0;

  return (
    <div className="max-w-[1580px] w-full mx-auto px-3 sm:px-6 lg:px-8 xl:px-12 py-2.5 sm:py-3 h-full min-h-0 flex flex-col gap-2.5 sm:gap-3 overflow-hidden">
      {/* Header Strip */}
      <div className="shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#2A1F1B] pb-2 sm:pb-2.5">
        <div className="min-w-0">
          <div className="text-[10px] font-mono-tabular tracking-[0.18em] text-[#C67B5C] uppercase">
            {tx('◇ RANKED LADDER · 积分与段位排行榜', '◇ RANKED LADDER · ELO & TIERS', '◇ RANKED LADDER · 랭크 순위표')}
          </div>
          <h1 className="text-lg sm:text-2xl font-display font-bold text-[#F0EAE1] tracking-tight truncate">
            {tx('颜色连线全服排位榜', 'Global Ranked Leaderboard', '컬러 링크 글로벌 랭킹')}
          </h1>
          <p className="text-xs text-[#8C7A70] truncate hidden sm:block">
            {tx(
              '标准 Elo 竞技计分 · 7 大段位阶梯 · 排位积分仅对「实时联机 BO5」有效，人机 AI 不影响积分',
              'Standard Elo ratings · 7 competitive tiers · Ranked points apply to Online Bo5 only (AI matches are unrated)',
              '표준 Elo 랭킹 · 7개 티어 · 랭크 점수는 온라인 실시간 Bo5 대전에만 반영됩니다 (AI 대전 미반영)'
            )}
          </p>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
          <div className="flex items-center p-0.5 rounded-[3px] bg-[#100C0A] border border-[#2C201B]">
            {(
              [
                { id: 'LADDER', label: tx('全服总榜', 'Top 50', '전체 순위') },
                { id: 'HISTORY', label: tx('我的战绩', 'History', '내 전적') },
                { id: 'RULES', label: tx('段位规则', 'Tiers', '티어 규칙') },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`px-2.5 sm:px-3 py-1.5 rounded-[2px] text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === t.id
                    ? 'bg-[#D49B54] text-[#140E0A]'
                    : 'text-[#A8998F] hover:text-[#FAF5EE]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onOpenAuth}
            className={`chamber-btn px-2.5 sm:px-3.5 py-1.5 rounded-[3px] border text-xs font-bold whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
              isVerified
                ? 'bg-[#16110F] hover:bg-[#1E1613] border-[#4E9F72]/60 text-[#82D1A3]'
                : 'bg-[#9E3E30] hover:bg-[#B24737] border-[#C86A59] text-[#FAF5EE]'
            }`}
          >
            {isVerified ? (
              <>
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{tx('已认证账号', 'Verified', '인증 완료')}</span>
              </>
            ) : isUnverified ? (
              <span>{tx('待验证邮箱', 'Verify Email', '이메일 인증')}</span>
            ) : (
              <>
                <UserPlus className="w-3.5 h-3.5" />
                <span>{tx('注册上榜', 'Sign Up', '가입하기')}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Mobile Compact Personal Status Banner */}
      <div className="md:hidden shrink-0 px-3 py-2 rounded-[4px] chamber-panel flex items-center justify-between gap-2">
        {isVerified ? (
          <>
            <div className="flex items-center gap-2 min-w-0">
              <PixelAvatar
                avatarId={myEntry?.avatarId ?? localAvatarId}
                size="sm"
                showThinkingBadge={false}
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-[#F0EAE1] truncate">
                    {myEntry?.nickname ?? localNickname}
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded-[2px] border text-[10px] font-bold whitespace-nowrap ${myRankInfo.tier.badgeBgClass} ${myRankInfo.tier.badgeBorderClass} ${myRankInfo.tier.textClass}`}
                  >
                    {myRankFullLabel}
                  </span>
                </div>
                <div className="text-[10px] font-mono-tabular text-[#8C7A70]">
                  {myRankPosition
                    ? tx(`全服 #${myRankPosition}`, `Rank #${myRankPosition}`, `전체 #${myRankPosition}`)
                    : tx('暂未入前50', 'Outside Top 50', 'Top 50 외')}{' '}
                  · {myEntry?.wins ?? 0}W {myEntry?.losses ?? 0}L ({myWinRate}%)
                </div>
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className="text-base font-mono-tabular font-bold text-[#ECC083] leading-none">
                {myRating}
              </div>
              <div className="text-[9px] font-mono-tabular text-[#8C7A70] mt-0.5">RATING</div>
            </div>
          </>
        ) : (
          <div className="w-full flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#F0EAE1]">
                {isUnverified
                  ? tx('邮箱尚未验证，暂不计入排位', 'Email unverified · Unranked', '이메일 미인증 · 랭크 미반영')
                  : tx('游客模式 · 暂未参与排位积分', 'Guest Mode · Unranked', '게스트 모드 · 랭크 미참여')}
              </div>
              <div className="text-[10px] text-[#8C7A70] truncate">
                {isUnverified
                  ? tx('完成邮箱验证后自动激活 1000 分青铜 II 排位资格', 'Verify email to unlock 1000-pt Bronze II ranked play', '이메일 인증 시 1000점 브론즈 II 랭크가 활성화됩니다')
                  : tx('邮箱验证注册即可 1000 分起步冲击魔鬼宗师', 'Sign up with email to start at 1000 Elo and climb', '이메일 가입 후 1000점에서 그랜드마스터에 도전하세요')}
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenAuth}
              className="chamber-btn px-3 py-1.5 rounded-[3px] bg-[#9E3E30] border border-[#C86A59] text-[#FAF5EE] text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isUnverified ? tx('去验证', 'Verify', '인증하기') : tx('立即注册', 'Sign Up', '가입')}
            </button>
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="shrink-0 px-3 py-2 rounded-[3px] bg-[#291310] border border-[#9E3E30] text-xs text-[#F5CFC8]">
          {errorMsg}
        </div>
      )}

      {/* Main Content Split */}
      <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12 gap-3 sm:gap-4 items-stretch overflow-hidden">
        {/* Left Sidebar (Desktop): My Competitive Profile Card */}
        <div className="hidden md:flex md:col-span-4 flex-col gap-3 h-full min-h-0 overflow-y-auto pr-0.5">
          <div className="relative p-4 rounded-[4px] chamber-panel space-y-3.5">
            <span className="pointer-events-none absolute top-0 left-0 w-2.5 h-2.5 border-t-2 border-l-2 border-[#C67B5C]" />
            <span className="pointer-events-none absolute top-0 right-0 w-2.5 h-2.5 border-t-2 border-r-2 border-[#C67B5C]" />

            <div className="flex items-center justify-between">
              <span className="text-[11px] font-mono-tabular tracking-[0.14em] text-[#C67B5C] uppercase">
                MY RANKED PROFILE
              </span>
              {myRankPosition && (
                <span className="text-xs font-mono-tabular font-bold text-[#ECC083]">
                  {tx(`全服第 #${myRankPosition} 名`, `Global #${myRankPosition}`, `글로벌 #${myRankPosition}위`)}
                </span>
              )}
            </div>

            {isVerified ? (
              <>
                <div className="flex items-center gap-3">
                  <PixelAvatar
                    avatarId={myEntry?.avatarId ?? localAvatarId}
                    size="lg"
                    showThinkingBadge={false}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-base font-display font-bold text-[#F0EAE1] truncate">
                      {myEntry?.nickname ?? localNickname}
                    </div>
                    <div className="flex items-center gap-1.5 mt-1">
                      <span
                        className={`px-2 py-0.5 rounded-[2px] border text-xs font-bold ${myRankInfo.tier.badgeBgClass} ${myRankInfo.tier.badgeBorderClass} ${myRankInfo.tier.textClass}`}
                      >
                        {myRankFullLabel}
                      </span>
                      <span className="text-[10px] font-mono-tabular text-[#82D1A3] flex items-center gap-0.5">
                        <ShieldCheck className="w-3 h-3" />
                        {tx('已认证', 'Verified', '인증됨')}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Big Rating & Progress Bar */}
                <div className="p-3 rounded-[3px] chamber-subpanel space-y-2">
                  <div className="flex items-end justify-between">
                    <div>
                      <div className="text-[10px] font-mono-tabular text-[#8C7A70] uppercase">
                        {tx('当前排位积分', 'Current Rating', '현재 랭크 점수')}
                      </div>
                      <div className="text-3xl font-mono-tabular font-bold text-[#FAF5EE] leading-none mt-1">
                        {myRating}
                      </div>
                    </div>
                    <div className="text-right text-[11px] font-mono-tabular text-[#A8998F]">
                      <div>
                        {tx('历史最高', 'Peak', '최고 점수')} {myEntry?.peakRating ?? myRating}
                      </div>
                      {myRankInfo.nextThreshold !== null ? (
                        <div className="text-[#D49B54]">
                          {tx(
                            `距升段还差 ${myRankInfo.pointsToNext} 分`,
                            `${myRankInfo.pointsToNext} pts to promote`,
                            `승급까지 ${myRankInfo.pointsToNext}점`
                          )}
                        </div>
                      ) : (
                        <div className="text-[#E26F5A]">
                          {tx('已达最高殿堂', 'Apex Tier Reached', '최고 티어 달성')}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="h-1.5 w-full rounded-[1px] bg-[#0D0A09] overflow-hidden border border-[#2C201B]">
                    <div
                      className="h-full transition-all duration-300"
                      style={{
                        width: `${myRankInfo.progressPercent}%`,
                        backgroundColor: myRankInfo.tier.accentHex,
                      }}
                    />
                  </div>
                </div>

                {/* Stat Grid */}
                <div className="grid grid-cols-3 gap-2 text-center font-mono-tabular">
                  <div className="p-2 rounded-[3px] bg-[#100C0A] border border-[#261B17]">
                    <div className="text-[10px] text-[#8C7A70]">{tx('总战绩', 'Record', '총 전적')}</div>
                    <div className="text-sm font-bold text-[#F0EAE1] mt-0.5">
                      {myEntry?.wins ?? 0}W / {myEntry?.losses ?? 0}L
                    </div>
                  </div>
                  <div className="p-2 rounded-[3px] bg-[#100C0A] border border-[#261B17]">
                    <div className="text-[10px] text-[#8C7A70]">{tx('胜率', 'Win Rate', '승률')}</div>
                    <div className="text-sm font-bold text-[#7BC4C2] mt-0.5">{myWinRate}%</div>
                  </div>
                  <div className="p-2 rounded-[3px] bg-[#100C0A] border border-[#261B17]">
                    <div className="text-[10px] text-[#8C7A70]">{tx('连胜 / 最高', 'Streak', '연승 / 최고')}</div>
                    <div className="text-sm font-bold text-[#ECC083] mt-0.5">
                      {myEntry?.winStreak ?? 0} / {myEntry?.bestStreak ?? 0}
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <div className="space-y-3 py-2">
                <div className="text-sm font-semibold text-[#F0EAE1]">
                  {!authReady
                    ? tx('正在同步认证状态...', 'Syncing account...', '인증 상태 동기화 중...')
                    : isUnverified
                      ? tx('您的邮箱尚未完成验证', 'Email verification pending', '이메일 인증이 완료되지 않았습니다')
                      : tx('注册并验证邮箱，解锁全服排位', 'Verify email to join Ranked', '이메일 인증으로 글로벌 랭킹 참여')}
                </div>
                <p className="text-xs text-[#9B8B80] leading-relaxed">
                  {isUnverified
                    ? tx(
                        '验证链接已发至您的注册邮箱。完成验证后系统将为您发放 1000 起始排位分（青铜 II）并解锁公开房排位资格。',
                        'A verification link was sent to your inbox. Confirm it to receive 1000 starting Elo (Bronze II) and unlock public ranked rooms.',
                        '가입한 이메일로 인증 링크를 보냈습니다. 인증을 완료하면 1000점(브론즈 II)으로 공개 랭크 대전이 열립니다.'
                      )
                    : tx(
                        '完成简单的邮箱验证注册后，即可参加公开房间「实时联机 BO5」排位对局，角逐黑铁至魔鬼宗师七大段位（人机 AI 对战不影响积分）。',
                        'Register with a verified email to compete in Online Bo5 ranked matches from Iron to Devil Grandmaster (AI matches remain unrated).',
                        '간단한 이메일 인증 가입 후 온라인 실시간 Bo5 랭크전에 참여해 아이언부터 그랜드마스터까지 도전하세요 (AI 대전은 점수 미반영).'
                      )}
                </p>
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="chamber-btn w-full py-2.5 px-4 rounded-[3px] bg-[#9E3E30] hover:bg-[#B24737] border border-[#C86A59] text-[#FAF5EE] text-xs font-bold cursor-pointer"
                >
                  {isUnverified
                    ? tx('查看邮箱验证状态', 'Check Verification', '이메일 인증 확인')
                    : tx('邮箱验证注册 / 登录', 'Sign Up / Sign In', '이메일 가입 / 로그인')}
                </button>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#261B17]">
              <button
                type="button"
                onClick={onStartRankedOnline}
                className="chamber-btn py-2 px-2.5 rounded-[3px] bg-[#9E3E30] hover:bg-[#B24737] border border-[#C86A59] text-[#FAF5EE] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Trophy className="w-3.5 h-3.5" />
                {tx('联机排位冲分', 'Play Ranked', '온라인 랭크전')}
              </button>
              <button
                type="button"
                onClick={onStartRankedAI}
                className="chamber-btn py-2 px-2.5 rounded-[3px] bg-[#16110F] hover:bg-[#1E1613] border border-[#3B2B24] text-[#B8A79B] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Swords className="w-3.5 h-3.5" />
                {tx('AI 练习（不计分）', 'AI Practice', 'AI 연습 (비랭크)')}
              </button>
            </div>
          </div>

          {/* Compact Elo Summary Card */}
          <div className="p-3.5 rounded-[4px] chamber-panel space-y-2 text-xs text-[#B8A79B] leading-relaxed">
            <div className="text-[11px] font-mono-tabular text-[#D49B54] font-semibold">
              {tx('计分要点速览', 'Elo Scoring Highlights', '점수 산정 핵심 요약')}
            </div>
            <ul className="space-y-1 text-[11px]">
              <li>
                •{' '}
                {tx(
                  '仅实时联机 BO5 计入排位积分，AI 与本地双人不影响积分。',
                  'Only Online Bo5 matches affect rating; AI and Local 2P are unrated.',
                  '온라인 실시간 Bo5만 랭크 점수에 반영되며, AI·로컬 대전은 반영되지 않습니다.'
                )}
              </li>
              <li>
                •{' '}
                {tx(
                  '新手 1000 分起步（青铜 II），1200 分以下负场扣分减半。',
                  'Start at 1000 Elo (Bronze II); losses below 1200 suffer 50% reduced penalty.',
                  '1000점(브론즈 II)에서 시작하며, 1200점 미만에서는 패배 시 감점이 절반으로 줄어듭니다.'
                )}
              </li>
              <li>
                •{' '}
                {tx(
                  '联机 BO5 按标准 Elo (K=32) 结算，3:0 完胜额外 +4 分。',
                  'Standard Elo (K=32), plus +4 bonus for a clean 3:0 sweep.',
                  '표준 Elo(K=32) 기준 정산, 3:0 완승 시 추가 +4점 보너스.'
                )}
              </li>
              <li>
                •{' '}
                {tx(
                  '达成 3 连胜起额外奖励连胜分（最高 +9 分/场），中途认输退出判负扣分。',
                  '3+ win streaks grant up to +9 bonus pts; leaving mid-match counts as a forfeit loss.',
                  '3연승 이상부터 연승 보너스(최대 +9점), 중도 퇴장 시 기권패 처리됩니다.'
                )}
              </li>
            </ul>
          </div>
        </div>

        {/* Right Main Panel */}
        <div className="md:col-span-8 relative p-3 sm:p-4 rounded-[4px] chamber-panel flex flex-col h-full min-h-0 overflow-hidden">
          <span className="pointer-events-none absolute top-0 left-0 w-2.5 h-2.5 border-t-2 border-l-2 border-[#C67B5C]/80" />
          <span className="pointer-events-none absolute top-0 right-0 w-2.5 h-2.5 border-t-2 border-r-2 border-[#C67B5C]/80" />

          {/* TAB 1: GLOBAL LADDER */}
          {activeTab === 'LADDER' && (
            <>
              <div className="shrink-0 flex items-center justify-between border-b border-[#2A1F1B] pb-2 mb-2">
                <div className="flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-[#D49B54]" />
                  <h2 className="text-sm sm:text-base font-display font-bold text-[#F0EAE1]">
                    {tx('TOP 50 排位总榜', 'TOP 50 Global Ladder', 'TOP 50 글로벌 순위표')}
                  </h2>
                </div>
                <span className="text-[11px] font-mono-tabular text-[#8C7A70]">
                  {tx(`共 ${entries.length} 位认证选手`, `${entries.length} verified players`, `인증 플레이어 ${entries.length}명`)}
                </span>
              </div>

              {loading ? (
                <div className="flex-1 flex items-center justify-center text-xs text-[#8C7A70] font-mono-tabular">
                  {tx('正在加载实时排行榜数据...', 'Loading live leaderboard...', '실시간 랭킹 불러오는 중...')}
                </div>
              ) : entries.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center space-y-3 p-6">
                  <Award className="w-8 h-8 text-[#C67B5C]" />
                  <div className="text-sm font-semibold text-[#F0EAE1]">
                    {tx('榜单虚位以待，成为首位登榜棋手', 'Claim the #1 spot on the ladder', '아직 등록된 랭커가 없습니다. 첫 번째 랭커가 되어보세요')}
                  </div>
                  <div className="text-xs text-[#8C7A70] max-w-sm">
                    {tx(
                      '完成邮箱验证注册即可立即录入排行榜（1000 分 · 青铜 II 起步），参与实时联机对战抢占榜首！',
                      'Verify your email to join the ladder at 1000 Elo (Bronze II) and compete online!',
                      '이메일 인증 가입 시 1000점(브론즈 II)으로 순위표에 등록되며 실시간 온라인 대전에 참여할 수 있습니다.'
                    )}
                  </div>
                  {!isVerified && (
                    <button
                      type="button"
                      onClick={onOpenAuth}
                      className="chamber-btn px-4 py-2 rounded-[3px] bg-[#9E3E30] hover:bg-[#B24737] border border-[#C86A59] text-[#FAF5EE] text-xs font-bold cursor-pointer"
                    >
                      {tx('立即注册登榜', 'Sign Up Now', '지금 가입하기')}
                    </button>
                  )}
                </div>
              ) : (
                <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5 pr-0.5">
                  {/* Table Header */}
                  <div className="grid grid-cols-12 items-center px-2.5 py-1 text-[10px] font-mono-tabular text-[#8C7A70] uppercase border-b border-[#241A16]">
                    <span className="col-span-2 sm:col-span-1">{tx('排名', 'Rank', '순위')}</span>
                    <span className="col-span-5 sm:col-span-4">{tx('选手', 'Player', '플레이어')}</span>
                    <span className="col-span-3 sm:col-span-2 text-center">{tx('段位', 'Tier', '티어')}</span>
                    <span className="col-span-2 sm:col-span-2 text-right">{tx('积分', 'Elo', '점수')}</span>
                    <span className="hidden sm:block sm:col-span-2 text-right">{tx('胜/负 · 胜率', 'W/L · WR', '승/패 · 승률')}</span>
                    <span className="hidden sm:block sm:col-span-1 text-right">{tx('连胜', 'Stk', '연승')}</span>
                  </div>

                  {entries.map((entry, idx) => {
                    const rank = idx + 1;
                    const info = getRankInfo(entry.rating);
                    const fullLabel = formatRankLabel(entry.rating);
                    const isMe = user?.uid === entry.uid;
                    const winRate =
                      entry.matchesPlayed > 0
                        ? Math.round((entry.wins / entry.matchesPlayed) * 100)
                        : 0;

                    const rankColor =
                      rank === 1
                        ? 'text-[#F6D38A]'
                        : rank === 2
                          ? 'text-[#DCE3EC]'
                          : rank === 3
                            ? 'text-[#E39A77]'
                            : 'text-[#8C7A70]';

                    return (
                      <div
                        key={entry.uid}
                        className={`grid grid-cols-12 items-center px-2.5 py-2 rounded-[3px] border transition-colors ${
                          isMe
                            ? 'bg-[#231712] border-[#D49B54]/80'
                            : rank <= 3
                              ? 'bg-[#17110E] border-[#3A2922]'
                              : 'bg-[#110D0B] border-[#251B17]'
                        }`}
                      >
                        <div className={`col-span-2 sm:col-span-1 font-mono-tabular font-bold text-sm ${rankColor}`}>
                          #{rank}
                        </div>

                        <div className="col-span-5 sm:col-span-4 flex items-center gap-2 min-w-0">
                          <PixelAvatar
                            avatarId={entry.avatarId}
                            size="sm"
                            showThinkingBadge={false}
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1 min-w-0">
                              <span className="text-xs sm:text-sm font-semibold text-[#F0EAE1] truncate">
                                {entry.nickname}
                              </span>
                              {isMe && (
                                <span className="px-1 py-0.2 rounded-[2px] bg-[#D49B54] text-[#140E0A] text-[9px] font-bold shrink-0">
                                  {tx('你', 'YOU', '나')}
                                </span>
                              )}
                            </div>
                            <div className="sm:hidden text-[10px] font-mono-tabular text-[#8C7A70]">
                              {entry.wins}W-{entry.losses}L ({winRate}%)
                            </div>
                          </div>
                        </div>

                        <div className="col-span-3 sm:col-span-2 flex justify-center">
                          <span
                            className={`px-1.5 sm:px-2 py-0.5 rounded-[2px] border text-[10px] sm:text-[11px] font-bold whitespace-nowrap ${info.tier.badgeBgClass} ${info.tier.badgeBorderClass} ${info.tier.textClass}`}
                          >
                            {fullLabel}
                          </span>
                        </div>

                        <div className="col-span-2 sm:col-span-2 text-right font-mono-tabular font-bold text-sm text-[#FAF5EE]">
                          {entry.rating}
                        </div>

                        <div className="hidden sm:block sm:col-span-2 text-right font-mono-tabular text-xs text-[#B8A79B]">
                          <span>
                            {entry.wins}/{entry.losses}
                          </span>
                          <span className="text-[#7D6E65] ml-1.5">{winRate}%</span>
                        </div>

                        <div className="hidden sm:flex sm:col-span-1 justify-end items-center gap-0.5 font-mono-tabular text-xs">
                          {entry.winStreak >= 2 ? (
                            <span className="inline-flex items-center gap-0.5 text-[#ECC083] font-bold">
                              <Flame className="w-3 h-3 text-[#E26F5A]" />
                              {entry.winStreak}
                            </span>
                          ) : (
                            <span className="text-[#6E5F56]">{entry.winStreak}</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {/* TAB 2: MY MATCH HISTORY */}
          {activeTab === 'HISTORY' && (
            <>
              <div className="shrink-0 flex items-center justify-between border-b border-[#2A1F1B] pb-2 mb-2">
                <h2 className="text-sm sm:text-base font-display font-bold text-[#F0EAE1]">
                  {tx('我的排位战绩记录', 'My Ranked Match History', '내 랭크 전적 기록')}
                </h2>
                <span className="text-[11px] font-mono-tabular text-[#8C7A70]">
                  {tx(`最近 ${myRecords.length} 场`, `Last ${myRecords.length}`, `최근 ${myRecords.length}전`)}
                </span>
              </div>

              {!isVerified ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center space-y-3 p-6">
                  <div className="text-sm text-[#B8A79B]">
                    {tx(
                      '登录并完成邮箱验证后，即可云端同步您的每一场排位赛积分明细。',
                      'Sign in and verify your email to sync your ranked match history in the cloud.',
                      '로그인 및 이메일 인증을 완료하면 모든 랭크 전적과 점수 변동이 클라우드에 저장됩니다.'
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={onOpenAuth}
                    className="chamber-btn px-4 py-2 rounded-[3px] bg-[#9E3E30] border border-[#C86A59] text-[#FAF5EE] text-xs font-bold cursor-pointer"
                  >
                    {tx('登录 / 注册账号', 'Sign In / Sign Up', '로그인 / 회원가입')}
                  </button>
                </div>
              ) : myRecords.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center space-y-3 p-6">
                  <div className="text-sm text-[#B8A79B]">
                    {tx(
                      '暂无排位战绩，完成一场完整的「实时联机 BO5」对局即可自动结算积分与战绩！',
                      'No ranked games yet. Finish an Online Bo5 match to record your rating!',
                      '아직 랭크 전적이 없습니다. 온라인 실시간 Bo5 대전을 완료하면 자동으로 기록됩니다.'
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={onStartRankedOnline}
                      className="chamber-btn px-4 py-2 rounded-[3px] bg-[#9E3E30] border border-[#C86A59] text-[#FAF5EE] text-xs font-bold cursor-pointer"
                    >
                      {tx('前往联机大厅冲榜', 'Go to Online Lobby', '온라인 로비로 이동')}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-0.5">
                  {myRecords.map((rec) => {
                    const isWin = rec.result === 'WIN';
                    return (
                      <div
                        key={rec.id}
                        className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-[3px] bg-[#110D0B] border border-[#261B17]"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span
                              className={`px-1.5 py-0.5 rounded-[2px] text-[10px] font-bold font-mono-tabular ${
                                isWin
                                  ? 'bg-[#10241A] border border-[#4E9F72]/60 text-[#82D1A3]'
                                  : 'bg-[#291310] border border-[#9E3E30]/70 text-[#F1A396]'
                              }`}
                            >
                              {isWin ? tx('胜', 'WIN', '승') : tx('负', 'LOSS', '패')}
                            </span>
                            <span className="text-xs font-semibold text-[#F0EAE1] truncate">
                              vs {rec.opponentName}
                            </span>
                            <span className="text-[10px] font-mono-tabular text-[#8C7A70] shrink-0">
                              {rec.mode === 'ONLINE'
                                ? tx('联机 BO5', 'Online Bo5', '온라인 Bo5')
                                : tx('故事 AI', 'Story AI', '스토리 AI')}
                            </span>
                          </div>
                          <div className="text-[11px] font-mono-tabular text-[#8C7A70]">
                            {tx('比分', 'Score', '스코어')} {rec.scoreSelf}:{rec.scoreOpp} ·{' '}
                            {tx('对手分', 'Opp Elo', '상대 점수')} {rec.opponentRating} ·{' '}
                            {formatRecordDate(rec)}
                          </div>
                        </div>

                        <div className="text-right font-mono-tabular shrink-0">
                          <div
                            className={`text-sm font-bold ${
                              rec.ratingDelta >= 0 ? 'text-[#82D1A3]' : 'text-[#E27B68]'
                            }`}
                          >
                            {rec.ratingDelta >= 0 ? `+${rec.ratingDelta}` : rec.ratingDelta}
                          </div>
                          <div className="text-[10px] text-[#8C7A70]">
                            {rec.ratingBefore} → {rec.ratingAfter}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {/* TAB 3: RANK TIERS & ELO SCORING RULES */}
          {activeTab === 'RULES' && (
            <div className="flex-1 min-h-0 overflow-y-auto space-y-3 pr-0.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {RANK_TIERS.map((tier) => (
                  <div
                    key={tier.id}
                    className="p-2.5 rounded-[3px] bg-[#110D0B] border border-[#2A1F1B] flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-[2px] border text-xs font-bold ${tier.badgeBgClass} ${tier.badgeBorderClass} ${tier.textClass}`}
                        >
                          {getRankTierName(tier.id, tier.name)}
                        </span>
                        <span className="text-[10px] font-mono-tabular text-[#8C7A70]">
                          {tier.enName}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#A8998F] truncate">
                        {getRankTierSummary(tier.id, tier.summary)}
                      </div>
                    </div>
                    <div className="text-xs font-mono-tabular font-bold text-[#F0EAE1] shrink-0">
                      {tier.maxRating !== null ? `${tier.minRating}–${tier.maxRating}` : `${tier.minRating}+`}
                    </div>
                  </div>
                ))}
              </div>

              <div className="p-3 rounded-[3px] chamber-subpanel space-y-2 text-xs text-[#C7B8AC] leading-relaxed">
                <div className="font-display font-bold text-[#ECC083]">
                  {tx('常规 Elo 积分结算细则', 'Standard Elo Rating Rules', '표준 Elo 점수 정산 규칙')}
                </div>
                <ul className="space-y-1 text-[11px] sm:text-xs">
                  <li>
                    • <strong className="text-[#F0EAE1]">{tx('起始积分', 'Starting Elo', '시작 점수')}</strong>
                    {tx(
                      '：完成邮箱验证注册即获 1000 分（青铜 II），每个主段位内每 100 分晋升一个小段（III → II → I）。',
                      ': Verified accounts start at 1000 Elo (Bronze II). Every +100 pts advances one sub-division (III → II → I).',
                      ': 이메일 인증 가입 시 1000점(브론즈 II)으로 시작하며, 100점마다 세부 티어(III → II → I)가 승급합니다.'
                    )}
                  </li>
                  <li>
                    • <strong className="text-[#F0EAE1]">{tx('联机专属排位（K=32）', 'Online Ranked Only (K=32)', '온라인 전용 랭크 (K=32)')}</strong>
                    {tx(
                      '：排位积分仅对「实时联机 BO5」对局生效；基于双方分差计算预期胜率，以弱胜强可获最高 +48 基础分（保底 +12 分），3:0 完胜额外 +4 分，3 连胜起每连胜 +3 分（封顶 +9 分）。',
                      ': Applies exclusively to Online Bo5. Upsets grant up to +48 base pts (min +12), 3:0 sweeps add +4, and 3+ streaks grant +3 per win (cap +9).',
                      ': 온라인 실시간 Bo5에만 적용됩니다. 업셋 시 최대 +48점(최소 +12점), 3:0 완승 +4점, 3연승부터 연승당 +3점(최대 +9점).'
                    )}
                  </li>
                  <li>
                    • <strong className="text-[#F0EAE1]">{tx('中途认输退出', 'Mid-Match Forfeit', '중도 기권 퇴장')}</strong>
                    {tx(
                      '：联机对局进行中若主动退出房间，将直接判负（对手 3:0 获胜）并扣除对应排位积分。',
                      ': Leaving an active online match counts as an automatic 0:3 forfeit loss with Elo deduction.',
                      ': 진행 중인 온라인 방을 퇴장하면 0:3 기권패 처리되며 랭크 점수가 차감됩니다.'
                    )}
                  </li>
                  <li>
                    • <strong className="text-[#F0EAE1]">{tx('新手保护与休闲模式', 'Rookie Shield & Casual', '초보자 보호 및 캐주얼 모드')}</strong>
                    {tx(
                      '：黑铁与青铜段位（<1200 分）失利时扣分减半，最低不低于 0 分。故事模式 AI 对战与本地双人同屏模式均为练习与娱乐，不影响排位积分。',
                      ': Below 1200 Elo, defeat penalties are halved (floor 0). Story AI and Local 2P modes never affect your ranked Elo.',
                      ': 1200점 미만 구간에서는 패배 시 감점이 절반으로 줄어듭니다(최소 0점). 스토리 AI와 로컬 2인 대전은 점수에 영향을 주지 않습니다.'
                    )}
                  </li>
                </ul>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
