export type RankTierId =
  | 'IRON'
  | 'BRONZE'
  | 'SILVER'
  | 'GOLD'
  | 'PLATINUM'
  | 'DIAMOND'
  | 'GRANDMASTER';

export interface RankTierDefinition {
  id: RankTierId;
  name: string;
  enName: string;
  minRating: number;
  maxRating: number | null; // null for Grandmaster
  step: number; // points per sub-division
  accentHex: string;
  badgeBgClass: string;
  badgeBorderClass: string;
  textClass: string;
  summary: string;
}

export const INITIAL_RATING = 1000;
export const AI_BASELINE_RATING = 1400;

export const RANK_TIERS: RankTierDefinition[] = [
  {
    id: 'IRON',
    name: '黑铁',
    enName: 'IRON',
    minRating: 0,
    maxRating: 899,
    step: 100,
    accentHex: '#8E847E',
    badgeBgClass: 'bg-[#1D1917]',
    badgeBorderClass: 'border-[#574D48]',
    textClass: 'text-[#B5AAA3]',
    summary: '初入博弈厅 · 负场享受新手保护（扣分减半）',
  },
  {
    id: 'BRONZE',
    name: '青铜',
    enName: 'BRONZE',
    minRating: 900,
    maxRating: 1199,
    step: 100,
    accentHex: '#C67B5C',
    badgeBgClass: 'bg-[#261712]',
    badgeBorderClass: 'border-[#C67B5C]/70',
    textClass: 'text-[#E5A387]',
    summary: '新注册玩家 1000 分起步（青铜 II）· 享受新手保护',
  },
  {
    id: 'SILVER',
    name: '白银',
    enName: 'SILVER',
    minRating: 1200,
    maxRating: 1499,
    step: 100,
    accentHex: '#CBD5E1',
    badgeBgClass: 'bg-[#1A1F24]',
    badgeBorderClass: 'border-[#94A3B8]/70',
    textClass: 'text-[#E2E8F0]',
    summary: '掌握 6 格奇偶与基础封锁，进入标准 Elo 计分',
  },
  {
    id: 'GOLD',
    name: '黄金',
    enName: 'GOLD',
    minRating: 1500,
    maxRating: 1799,
    step: 100,
    accentHex: '#D49B54',
    badgeBgClass: 'bg-[#281E10]',
    badgeBorderClass: 'border-[#D49B54]/80',
    textClass: 'text-[#F2CB8F]',
    summary: '精通多色绕环与“宣布不可能”心理博弈',
  },
  {
    id: 'PLATINUM',
    name: '铂金',
    enName: 'PLATINUM',
    minRating: 1800,
    maxRating: 2099,
    step: 100,
    accentHex: '#53B6B2',
    badgeBgClass: 'bg-[#102424]',
    badgeBorderClass: 'border-[#53B6B2]/80',
    textClass: 'text-[#8EE0DC]',
    summary: '高阶拓扑棋手，稳定压制中后期算术陷阱',
  },
  {
    id: 'DIAMOND',
    name: '钻石',
    enName: 'DIAMOND',
    minRating: 2100,
    maxRating: 2399,
    step: 100,
    accentHex: '#8B9BFF',
    badgeBgClass: 'bg-[#171B2E]',
    badgeBorderClass: 'border-[#8B9BFF]/80',
    textClass: 'text-[#B9C3FF]',
    summary: '顶尖策略大脑，跨区连线与反证明大师',
  },
  {
    id: 'GRANDMASTER',
    name: '魔鬼宗师',
    enName: 'GRANDMASTER',
    minRating: 2400,
    maxRating: null,
    step: 100,
    accentHex: '#E26F5A',
    badgeBgClass: 'bg-[#2E1310]',
    badgeBorderClass: 'border-[#E26F5A]',
    textClass: 'text-[#FFAD9D]',
    summary: '2400+ 至高殿堂 · 争夺全服榜首称号',
  },
];

export interface RankInfo {
  tier: RankTierDefinition;
  division: 'III' | 'II' | 'I' | '';
  fullLabel: string;
  progressPercent: number;
  nextThreshold: number | null;
  pointsToNext: number;
}

export function getRankTierId(rating: number): RankTierId {
  const safe = Math.max(0, Math.min(9999, Math.round(rating)));
  if (safe >= 2400) return 'GRANDMASTER';
  if (safe >= 2100) return 'DIAMOND';
  if (safe >= 1800) return 'PLATINUM';
  if (safe >= 1500) return 'GOLD';
  if (safe >= 1200) return 'SILVER';
  if (safe >= 900) return 'BRONZE';
  return 'IRON';
}

export function getRankInfo(rating: number): RankInfo {
  const safe = Math.max(0, Math.min(9999, Math.round(rating)));
  const tierId = getRankTierId(safe);
  const tier = RANK_TIERS.find((t) => t.id === tierId) ?? RANK_TIERS[1];

  if (tier.id === 'GRANDMASTER') {
    return {
      tier,
      division: '',
      fullLabel: tier.name,
      progressPercent: 100,
      nextThreshold: null,
      pointsToNext: 0,
    };
  }

  if (tier.id === 'IRON') {
    if (safe < 700) {
      return {
        tier,
        division: 'III',
        fullLabel: '黑铁 III',
        progressPercent: Math.round((safe / 700) * 100),
        nextThreshold: 700,
        pointsToNext: 700 - safe,
      };
    }
    if (safe < 800) {
      return {
        tier,
        division: 'II',
        fullLabel: '黑铁 II',
        progressPercent: safe - 700,
        nextThreshold: 800,
        pointsToNext: 800 - safe,
      };
    }
    return {
      tier,
      division: 'I',
      fullLabel: '黑铁 I',
      progressPercent: safe - 800,
      nextThreshold: 900,
      pointsToNext: 900 - safe,
    };
  }

  const offset = safe - tier.minRating;
  const subIdx = Math.min(2, Math.floor(offset / 100)); // 0 => III, 1 => II, 2 => I
  const division: 'III' | 'II' | 'I' = subIdx === 0 ? 'III' : subIdx === 1 ? 'II' : 'I';
  const subFloor = tier.minRating + subIdx * 100;
  const nextThreshold = subFloor + 100;

  return {
    tier,
    division,
    fullLabel: `${tier.name} ${division}`,
    progressPercent: Math.max(0, Math.min(100, safe - subFloor)),
    nextThreshold,
    pointsToNext: Math.max(0, nextThreshold - safe),
  };
}

export interface RatingCalcInput {
  mode: 'AI' | 'ONLINE';
  selfRating: number;
  opponentRating: number;
  won: boolean;
  scoreSelf: number;
  scoreOpp: number;
  currentWinStreak: number;
}

export interface RatingCalcOutput {
  ratingBefore: number;
  ratingAfter: number;
  delta: number;
  baseDelta: number;
  sweepBonus: number;
  streakBonus: number;
  rookieShieldApplied: boolean;
  newTier: RankTierId;
  tierChanged: 'UP' | 'DOWN' | 'NONE';
}

/**
 * Standard Elo + competitive BO5 bonus calculation (Online ranked matches only):
 * - Online BO5: K = 32, min win +12, max win +48, 3:0 sweep +4, 3+ streak +3..+9
 * - Rookie shield (< 1200 pts): loss penalty halved (min -5)
 */
export function calculateMatchRatingChange(input: RatingCalcInput): RatingCalcOutput {
  const before = Math.max(0, Math.min(9999, Math.round(input.selfRating)));
  const opp = Math.max(0, Math.min(9999, Math.round(input.opponentRating)));
  const expected = 1 / (1 + Math.pow(10, (opp - before) / 400));

  let baseDelta = 0;
  let sweepBonus = 0;
  let streakBonus = 0;
  let rookieShieldApplied = false;

  if (input.won) {
    const k = 32;
    const minGain = 12;
    baseDelta = Math.max(minGain, Math.min(48, Math.round(k * (1 - expected))));

    // Clean 3:0 BO5 sweep bonus
    if (input.scoreSelf >= 3 && input.scoreOpp === 0) {
      sweepBonus = 4;
    }

    // 3+ consecutive wins bonus
    const nextStreak = input.currentWinStreak + 1;
    if (nextStreak >= 3) {
      const perStep = 3;
      streakBonus = Math.min(perStep * 3, (nextStreak - 2) * perStep);
    }

    const totalGain = Math.min(65, baseDelta + sweepBonus + streakBonus);
    const after = Math.min(9999, before + totalGain);
    const actualDelta = after - before;
    const oldTier = getRankTierId(before);
    const newTier = getRankTierId(after);

    return {
      ratingBefore: before,
      ratingAfter: after,
      delta: actualDelta,
      baseDelta,
      sweepBonus,
      streakBonus,
      rookieShieldApplied: false,
      newTier,
      tierChanged: oldTier !== newTier ? 'UP' : 'NONE',
    };
  } else {
    const k = input.mode === 'ONLINE' ? 32 : 16;
    const rawLoss = Math.max(input.mode === 'ONLINE' ? 10 : 8, Math.min(36, Math.round(k * expected)));
    let finalLoss = rawLoss;

    if (before < 1200) {
      rookieShieldApplied = true;
      finalLoss = Math.max(5, Math.round(rawLoss * 0.5));
    }

    finalLoss = Math.min(45, finalLoss);
    const after = Math.max(0, before - finalLoss);
    const actualDelta = after - before; // <= 0
    baseDelta = actualDelta;
    const oldTier = getRankTierId(before);
    const newTier = getRankTierId(after);

    return {
      ratingBefore: before,
      ratingAfter: after,
      delta: actualDelta,
      baseDelta,
      sweepBonus: 0,
      streakBonus: 0,
      rookieShieldApplied,
      newTier,
      tierChanged: oldTier !== newTier ? 'DOWN' : 'NONE',
    };
  }
}
