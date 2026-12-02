import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { AVATAR_MAP, DEFAULT_AVATAR_ID } from '../data/avatars';
import { AvatarId, BoardPreset } from '../types/game';

export type Language = 'zh' | 'en' | 'ko';

export interface LanguageOption {
  code: Language;
  label: string;
  fullLabel: string;
  shortLabel: string;
}

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  { code: 'zh', label: '中文', fullLabel: '简体中文', shortLabel: '中' },
  { code: 'en', label: 'English', fullLabel: 'English', shortLabel: 'EN' },
  { code: 'ko', label: '한국어', fullLabel: '한국어', shortLabel: '한' },
];

const LANG_STORAGE_KEY = 'colorlink_language_v1';

export function isValidLanguage(val: unknown): val is Language {
  return val === 'zh' || val === 'en' || val === 'ko';
}

export function detectInitialLanguage(): Language {
  if (typeof window === 'undefined') return 'zh';
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (isValidLanguage(saved)) return saved;
    const rawProfile = window.localStorage.getItem('colorlink_user_profile_v1');
    if (rawProfile) {
      const parsed = JSON.parse(rawProfile) as { language?: unknown; onboarded?: boolean };
      if (isValidLanguage(parsed.language)) return parsed.language;
      // Preserve Chinese for returning users from before i18n was introduced
      if (parsed.onboarded) return 'zh';
    }
  } catch {
    // ignore storage errors
  }

  if (typeof navigator !== 'undefined' && navigator.language) {
    const nav = navigator.language.toLowerCase();
    if (nav.startsWith('ko')) return 'ko';
    if (nav.startsWith('zh')) return 'zh';
    return 'en';
  }
  return 'zh';
}

export function saveLanguagePreference(lang: Language): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    // ignore storage errors
  }
}

interface LocalizedAvatarMeta {
  name: Record<Language, string>;
  title: Record<Language, string>;
  traitLabel: Record<Language, string>;
}

const AVATAR_I18N: Record<AvatarId, LocalizedAvatarMeta> = {
  'jang-dong-min': {
    name: { zh: '张东民', en: 'Jang Dong-min', ko: '장동민' },
    title: { zh: '生存五冠王', en: '5-Time Survival Champion', ko: '서바이벌 5회 우승자' },
    traitLabel: { zh: '心理统治力 · 残局压迫', en: 'Psychological Dominance', ko: '심리 지배력 · 종반 압박' },
  },
  'ha-seok-jin': {
    name: { zh: '河锡辰', en: 'Ha Seok-jin', ko: '하석진' },
    title: { zh: 'S1 初代魔王冠军', en: 'S1 Inaugural Champion', ko: '시즌1 초대 우승자' },
    traitLabel: { zh: '工科缜密 · 冷静破局', en: 'Analytical Precision', ko: '공대 브레인 · 냉철한 돌파' },
  },
  'jung-hyun-gyu': {
    name: { zh: '郑泫揆', en: 'Jung Hyun-gyu', ko: '정현규' },
    title: { zh: 'S2 卫冕冠军', en: 'S2 Defending Champion', ko: '시즌2 우승자' },
    traitLabel: { zh: '冷静算力 · 精准计算', en: 'Cold Calculation', ko: '냉정한 수싸움 · 정밀 계산' },
  },
  'hong-jin-ho': {
    name: { zh: '洪榛浩', en: 'Hong Jin-ho', ko: '홍진호' },
    title: { zh: '扑克与电竞传说', en: 'Poker & Esports Legend', ko: '포커·e스포츠 전설' },
    traitLabel: { zh: '直觉博弈 · 读心大师', en: 'Instinctive Bluff Master', ko: '직관적 블러핑 · 심리전 장인' },
  },
  'oh-hyun-min': {
    name: { zh: '吴炫旻', en: 'Oh Hyun-min', ko: '오현민' },
    title: { zh: 'KAIST 人形计算器', en: 'KAIST Human Calculator', ko: '카이스트 인간 계산기' },
    traitLabel: { zh: '极限推演 · 高速心算', en: 'Hyper-Speed Deduction', ko: '초고속 암산 · 극한 수읽기' },
  },
  'kim-dong-jae': {
    name: { zh: '金东载', en: 'Kim Dong-jae', ko: '김동재' },
    title: { zh: '职业德州牌手', en: 'Pro Poker Strategist', ko: '프로 포커 플레이어' },
    traitLabel: { zh: '大胆诈唬 · 风险博弈', en: 'Fearless High-Stakes Bluff', ko: '과감한 블러핑 · 승부사' },
  },
  'hyun-kyung-ryeol': {
    name: { zh: '玄庆烈', en: 'Hyun Kyung-ryeol', ko: '현경렬' },
    title: { zh: 'Google CS 博士', en: 'Google CS PhD', ko: '구글 CS 박사' },
    traitLabel: { zh: '拓扑算法 · 全局最优', en: 'Topological Solver Mind', ko: '토폴로지 알고리즘 · 최적해' },
  },
  'john-park': {
    name: { zh: 'John Park', en: 'John Park', ko: '존박' },
    title: { zh: '时间酒店冠军', en: 'Time Hotel Champion', ko: '타임호텔 우승자' },
    traitLabel: { zh: '沉稳布局 · 节奏掌控', en: 'Composed Tempo Control', ko: '차분한 설계 · 템포 장악' },
  },
  yurisa: {
    name: { zh: '尤丽莎', en: 'Yurisa', ko: '유리사' },
    title: { zh: '门萨 IQ156 冠军牌手', en: 'Mensa IQ 156 Champion', ko: '멘사 IQ 156 우승자' },
    traitLabel: { zh: '奇袭直觉 · 洞察破绽', en: 'Razor-Sharp Pattern Read', ko: '날카로운 통찰 · 허점 포착' },
  },
  xitsuh: {
    name: { zh: '西出口', en: 'XITSUH', ko: '서출구' },
    title: { zh: '高频计算说唱手', en: 'Rapid-Fire Tactician', ko: '고속 연산 래퍼' },
    traitLabel: { zh: '高速节奏 · 多线施压', en: 'Relentless Multi-Line Pressure', ko: '빠른 템포 · 다중 압박' },
  },
  'jung-won-young': {
    name: { zh: '郑元泳', en: 'Jung Won-young', ko: '정원영' },
    title: { zh: '门萨桌游头脑派', en: 'Mensa Board Game Ace', ko: '멘사 보드게임 브레인' },
    traitLabel: { zh: '空间几何 · 棋盘掌控', en: 'Spatial Geometry Expert', ko: '공간 지각 · 보드 장악력' },
  },
  shindong: {
    name: { zh: '神童', en: 'Shindong', ko: '신동' },
    title: { zh: '大逃出推理鬼才', en: 'Great Escape Deduction Ace', ko: '대탈출 추리 천재' },
    traitLabel: { zh: '逆向思维 · 破局奇招', en: 'Lateral Thinking Tactics', ko: '역발상 추리 · 기발한 한 수' },
  },
  jaejae: {
    name: { zh: 'JaeJae', en: 'JaeJae', ko: '재재' },
    title: { zh: '女高推理班智囊', en: 'Mystery Class Tactician', ko: '여고추리반 핵심 브레인' },
    traitLabel: { zh: '细节捕捉 · 敏锐反制', en: 'Keen Detail Observation', ko: '디테일 포착 · 날카로운 반격' },
  },
  nucksal: {
    name: { zh: 'Nucksal', en: 'Nucksal', ko: '넉살' },
    title: { zh: '说唱社交谈判王', en: 'Social Negotiation King', ko: '협상·심리전의 달인' },
    traitLabel: { zh: '情绪博弈 · 读懂表情', en: 'Poker-Face Reading', ko: '감정 심리전 · 표정 간파' },
  },
  'lee-do': {
    name: { zh: '李道', en: 'Lee Do', ko: '이도' },
    title: { zh: '首尔大明星讲师', en: 'SNU Star Educator', ko: '서울대 스타 강사' },
    traitLabel: { zh: '清晰推演 · 稳步封锁', en: 'Structured Lockdown', ko: '명쾌한 논리 · 견고한 봉쇄' },
  },
  'stella-jang': {
    name: { zh: 'Stella Jang', en: 'Stella Jang', ko: '스텔라장' },
    title: { zh: '四语全能才女', en: 'Quadrilingual Polymath', ko: '4개국어 만능 재원' },
    traitLabel: { zh: '优雅解构 · 精密布局', en: 'Graceful Structural Play', ko: '우아한 해체 · 정밀한 포석' },
  },
};

interface LocalizedBoardMeta {
  name: Record<Language, string>;
  subtitle: Record<Language, string>;
  strategyNote: Record<Language, string>;
}

const BOARD_I18N: Record<string, LocalizedBoardMeta> = {
  r1: {
    name: {
      zh: '第一局 · 标准 9×9 交叉局',
      en: 'Round 1 · Standard 9×9 Cross',
      ko: '1라운드 · 표준 9×9 교차 보드',
    },
    subtitle: {
      zh: '9×9 标准方格 · 预设交叉 X–X 与 Y–Y',
      en: '9×9 Grid · Crossing Preset X–X & Y–Y',
      ko: '9×9 표준 격자 · 대각 교차 X–X, Y–Y',
    },
    strategyNote: {
      zh: 'X–X 与 Y–Y 呈对角交叉，从首回合起就迫使路径在外侧绕行。贴边放置同色并绕大环可瞬间压缩对手可用空间。',
      en: 'Preset X–X and Y–Y cross diagonally from Turn 1, forcing outer detours. Placing matching pairs near the edges compresses board space rapidly.',
      ko: 'X–X와 Y–Y가 대각선으로 교차해 첫 수부터 외곽 우회를 강제합니다. 가장자리 부근에 같은 색을 배치하면 상대의 공간을 순식간에 압축할 수 있습니다.',
    },
  },
  r2: {
    name: {
      zh: '第二局 · 同心“回”字环廊',
      en: 'Round 2 · Concentric Corridors',
      ko: '2라운드 · 동심원 이중 회랑',
    },
    subtitle: {
      zh: '11×11 多层障碍 · 双层环廊与中心柱',
      en: '11×11 Multi-Wall · Twin Rings & Core Pillar',
      ko: '11×11 다중 장벽 · 이중 회랑과 중앙 기둥',
    },
    strategyNote: {
      zh: '11×11 双层“回”字环廊仅靠南侧外门与北侧内门连通，任何穿门路径都会彻底锁死通道，极易形成拓扑死锁。',
      en: 'Two concentric corridors connect only through single-cell gates on the south and north. Any path crossing a gate seals it completely.',
      ko: '11×11 이중 회랑은 남쪽 외문과 북쪽 내문 1칸 통로로만 연결됩니다. 문을 통과하는 선 하나가 통로 전체를 봉쇄해 극심한 교착이 발생합니다.',
    },
  },
  r3: {
    name: {
      zh: '第三局 · 斜向箭头 ↗ 异形盘',
      en: 'Round 3 · Diagonal Arrow ↗',
      ko: '3라운드 · 대각선 화살표 ↗ 보드',
    },
    subtitle: {
      zh: '11×11 障碍墙异形边界 · 61 格紧凑空间与 X–X',
      en: '11×11 Shaped Walls · Tight 61 Cells & X–X',
      ko: '11×11 이형 장벽 · 61칸 협소 공간 및 X–X',
    },
    strategyNote: {
      zh: '斜向箭头外的黑色障壁大幅削减可用格数（仅 61 格），X–X 分居箭尖与箭尾，极易出现“剩余格数不足 6 格”的算术陷阱。',
      en: 'Walls trim the board down to just 61 playable cells while X–X sits at opposite tips—making 6-cell minimum arithmetic traps lethal.',
      ko: '대각선 화살표 외곽 장벽으로 가용 칸이 61칸뿐이며, X–X가 양 끝에 놓여 "최소 6칸" 산술 함정이 매우 자주 등장합니다.',
    },
  },
  r4: {
    name: {
      zh: '第四局 · 11×10 宏大决战',
      en: 'Round 4 · 11×10 Open Arena',
      ko: '4라운드 · 11×10 광활한 결전장',
    },
    subtitle: {
      zh: '11×10 百一十格全开 · 无预设障碍长线博弈',
      en: '110 Open Cells · Pure Long-Game Topology',
      ko: '11×10 110칸 개방 · 장애물 없는 장기 수싸움',
    },
    strategyNote: {
      zh: '11×10 共 110 格的开阔战场，几乎可容纳全部 14 对标记。胜负关键在于中后期对全局分割区域和奇偶格数的精密推演。',
      en: 'With 110 unobstructed cells capable of hosting nearly all 14 color pairs, victory hinges on late-game region splitting and parity counting.',
      ko: '110칸의 넓은 전장으로 14쌍 대부분을 수용할 수 있습니다. 중후반 영역 분할과 홀짝 칸수 계산이 승부를 가릅니다.',
    },
  },
  r5: {
    name: {
      zh: '第五局 · 横向障壁对峙',
      en: 'Round 5 · Twin-Barrier Showdown',
      ko: '5라운드 · 수평 장벽 대치전',
    },
    subtitle: {
      zh: '11×9 双黑墙三通道分隔 · 预设 X–X 与 Y–Y',
      en: '11×9 Split Walls · 3 Gates + X–X & Y–Y',
      ko: '11×9 이중 장벽 3통로 · X–X 및 Y–Y',
    },
    strategyNote: {
      zh: '11×9 纵向长盘被中排两段横向黑墙分隔，仅留左（5,0）、中（5,4）、右（5,8）三处单格通道。跨区连线通道争夺与格数计算难度达到顶峰。',
      en: 'Two horizontal barriers bisect the 11×9 board, leaving only three 1-cell gates at left, center, and right. Gate control decides the final round.',
      ko: '중앙 두 장벽이 11×9 보드를 남북으로 가르고 좌·중·우 3개의 1칸 통로만 남깁니다. 통로 쟁탈전과 칸수 계산이 최고 난도에 달합니다.',
    },
  },
};

const RANK_TIER_I18N: Record<string, { name: Record<Language, string>; summary: Record<Language, string> }> = {
  IRON: {
    name: { zh: '黑铁', en: 'Iron', ko: '아이언' },
    summary: { zh: '初入对局室 · 掌握最小 6 格规则', en: 'Novice · Learning the 6-cell rule', ko: '입문자 · 최소 6칸 규칙 습득' },
  },
  BRONZE: {
    name: { zh: '青铜', en: 'Bronze', ko: '브론즈' },
    summary: { zh: '熟悉基本连线与空间计数', en: 'Core linking & cell counting', ko: '기본 연결 및 칸수 계산 숙달' },
  },
  SILVER: {
    name: { zh: '白银', en: 'Silver', ko: '실버' },
    summary: { zh: '善用压缩布局与通道封锁', en: 'Space compression & gate control', ko: '공간 압축 및 통로 봉쇄 활용' },
  },
  GOLD: {
    name: { zh: '黄金', en: 'Gold', ko: '골드' },
    summary: { zh: '精通绕路奇偶与“不可能”质疑时机', en: 'Parity mastery & sharp challenges', ko: '우회 홀짝 계산 및 이의 제기 타이밍' },
  },
  PLATINUM: {
    name: { zh: '铂金', en: 'Platinum', ko: '플래티넘' },
    summary: { zh: '高阶拓扑读盘与心理博弈高手', en: 'Advanced topology & mind games', ko: '고급 토폴로지 수읽기 · 심리전 고수' },
  },
  DIAMOND: {
    name: { zh: '钻石', en: 'Diamond', ko: '다이아몬드' },
    summary: { zh: '决赛级空间推理与残局精准控场', en: 'Finals-caliber spatial mastery', ko: '결승급 공간 추론 · 종반 완벽 장악' },
  },
  GRANDMASTER: {
    name: { zh: '魔鬼宗师', en: 'Devil Grandmaster', ko: '데블스 그랜드마스터' },
    summary: { zh: '巅峰头脑殿堂 · 全服顶尖策略家', en: 'Apex Strategist · Top of the Ladder', ko: '최정점 브레인 · 서버 최강 전략가' },
  },
};

interface I18nContextValue {
  lang: Language;
  setLang: (lang: Language) => void;
  tx: (zh: string, en: string, ko: string) => string;
  getAvatarInfo: (avatarId: AvatarId) => { name: string; title: string; traitLabel: string };
  getBoardInfo: (board: BoardPreset) => { name: string; subtitle: string; strategyNote: string };
  getRankTierName: (tierId: string, fallbackName?: string) => string;
  getRankTierSummary: (tierId: string, fallbackSummary?: string) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<Language>(() => detectInitialLanguage());

  const setLang = useCallback((next: Language) => {
    setLangState(next);
    saveLanguagePreference(next);
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : lang === 'ko' ? 'ko' : 'en';
    document.title =
      lang === 'en'
        ? 'Color Link — Topological Mind Game'
        : lang === 'ko'
          ? '컬러 링크 Color Link — 토폴로지 심리전'
          : '颜色连线 Color Link — 拓扑心理博弈';
  }, [lang]);

  const tx = useCallback(
    (zh: string, en: string, ko: string): string => {
      if (lang === 'en') return en;
      if (lang === 'ko') return ko;
      return zh;
    },
    [lang]
  );

  const getAvatarInfo = useCallback(
    (avatarId: AvatarId) => {
      const entry = AVATAR_I18N[avatarId];
      const def = AVATAR_MAP[avatarId] || AVATAR_MAP[DEFAULT_AVATAR_ID];
      if (!entry) {
        return {
          name: lang === 'en' ? def.englishName : def.name,
          title: def.title,
          traitLabel: def.traitLabel,
        };
      }
      return {
        name: entry.name[lang],
        title: entry.title[lang],
        traitLabel: entry.traitLabel[lang],
      };
    },
    [lang]
  );

  const getBoardInfo = useCallback(
    (board: BoardPreset) => {
      const entry = BOARD_I18N[board.id];
      if (!entry) {
        return {
          name: board.name,
          subtitle: board.subtitle,
          strategyNote: board.strategyNote,
        };
      }
      return {
        name: entry.name[lang],
        subtitle: entry.subtitle[lang],
        strategyNote: entry.strategyNote[lang],
      };
    },
    [lang]
  );

  const getRankTierName = useCallback(
    (tierId: string, fallbackName = '') => {
      return RANK_TIER_I18N[tierId]?.name[lang] ?? fallbackName;
    },
    [lang]
  );

  const getRankTierSummary = useCallback(
    (tierId: string, fallbackSummary = '') => {
      return RANK_TIER_I18N[tierId]?.summary[lang] ?? fallbackSummary;
    },
    [lang]
  );

  const value = useMemo<I18nContextValue>(
    () => ({
      lang,
      setLang,
      tx,
      getAvatarInfo,
      getBoardInfo,
      getRankTierName,
      getRankTierSummary,
    }),
    [lang, setLang, tx, getAvatarInfo, getBoardInfo, getRankTierName, getRankTierSummary]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used within I18nProvider');
  }
  return ctx;
}
