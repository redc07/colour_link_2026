import React, { useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  FolderOpen,
  Grid3X3,
  Network,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { useI18n } from '../i18n';
import { AvatarId } from '../types/game';
import { PixelAvatar } from './PixelAvatar';

interface TitleMenuViewProps {
  playerName: string;
  avatarId: AvatarId;
  fxEnabled: boolean;
  bgmEnabled: boolean;
  onToggleFX: () => void;
  onToggleBGM: () => void;
  onOpenSettings: () => void;
  onStartAI: () => void;
  onStartLocal2P: () => void;
  onOpenOnline: () => void;
  onOpenLeaderboard: () => void;
  onOpenSandbox: () => void;
  onOpenGallery: () => void;
  onOpenRules: () => void;
  onOpenTutorial: () => void;
}

type PreviewColorId = 'RED' | 'CYAN' | 'GOLD' | 'WHITE';

interface PreviewPathSpec {
  id: PreviewColorId;
  label: string;
  shape: 'CIRCLE' | 'SQUARE' | 'DIAMOND' | 'TRIANGLE';
  stroke: string;
  glow: string;
  pts: Array<[number, number]>; // [col 0..7, row 0..7]
}

const PREVIEW_PATHS: PreviewPathSpec[] = [
  {
    id: 'RED',
    label: '赤',
    shape: 'CIRCLE',
    stroke: '#E26F5A',
    glow: 'rgba(226, 111, 90, 0.55)',
    pts: [
      [0, 0],
      [4, 0],
      [4, 2],
      [5, 2],
      [5, 1],
      [7, 1],
    ],
  },
  {
    id: 'CYAN',
    label: '青',
    shape: 'SQUARE',
    stroke: '#53B6B2',
    glow: 'rgba(83, 182, 178, 0.5)',
    pts: [
      [0, 2],
      [2, 2],
      [2, 4],
      [4, 4],
      [4, 6],
      [6, 6],
    ],
  },
  {
    id: 'GOLD',
    label: '金',
    shape: 'DIAMOND',
    stroke: '#D99B4E',
    glow: 'rgba(217, 155, 78, 0.52)',
    pts: [
      [7, 3],
      [6, 3],
      [6, 4],
      [5, 4],
      [5, 5],
      [7, 5],
      [7, 7],
    ],
  },
  {
    id: 'WHITE',
    label: '白',
    shape: 'TRIANGLE',
    stroke: '#EDE5D8',
    glow: 'rgba(237, 229, 216, 0.45)',
    pts: [
      [0, 5],
      [2, 5],
      [2, 6],
      [3, 6],
      [3, 7],
      [1, 7],
    ],
  },
];

const COL_LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
const ROW_LABELS = ['1', '2', '3', '4', '5', '6', '7', '8'];

function renderEndpointShape(
  shape: PreviewPathSpec['shape'],
  cx: number,
  cy: number,
  color: string
) {
  switch (shape) {
    case 'CIRCLE':
      return <circle cx={cx} cy={cy} r={6.2} fill={color} />;
    case 'SQUARE':
      return <rect x={cx - 5.5} y={cy - 5.5} width={11} height={11} rx={1.5} fill={color} />;
    case 'DIAMOND':
      return (
        <polygon
          points={`${cx},${cy - 7.5} ${cx + 7.5},${cy} ${cx},${cy + 7.5} ${cx - 7.5},${cy}`}
          fill={color}
        />
      );
    case 'TRIANGLE':
      return (
        <polygon
          points={`${cx},${cy - 7} ${cx + 6.8},${cy + 5.2} ${cx - 6.8},${cy + 5.2}`}
          fill={color}
        />
      );
  }
}

export const TitleMenuView: React.FC<TitleMenuViewProps> = ({
  playerName,
  avatarId,
  fxEnabled,
  bgmEnabled,
  onToggleFX,
  onToggleBGM,
  onOpenSettings,
  onStartAI,
  onStartLocal2P,
  onOpenOnline,
  onOpenLeaderboard,
  onOpenSandbox,
  onOpenGallery,
  onOpenRules,
  onOpenTutorial,
}) => {
  const { tx, getAvatarInfo } = useI18n();
  const avatarInfo = getAvatarInfo(avatarId);
  const [selectedPreview, setSelectedPreview] = useState<PreviewColorId | null>(null);

  const togglePreviewColor = (id: PreviewColorId) => {
    setSelectedPreview((prev) => (prev === id ? null : id));
  };

  return (
    <div className="h-full min-h-0 flex flex-col justify-between px-3 sm:px-6 lg:px-8 xl:px-12 py-1.5 sm:py-3 max-w-[1580px] w-full mx-auto relative z-10 overflow-hidden gap-1.5 sm:gap-2">
      {/* Top Architectural Section Hairline */}
      <div className="shrink-0 flex items-center gap-3 text-[10px] sm:text-[11px] font-mono-tabular tracking-[0.22em] text-[#7D6E65] uppercase">
        <span>GAME FILE 01</span>
        <span className="flex-1 h-px bg-[#2A1F1B]" />
        <span>STRATEGY CHAMBER</span>
      </div>

      {/* Main 2-Column Hero Split */}
      <div className="flex-1 min-h-0 flex flex-col md:grid md:grid-cols-12 gap-2 sm:gap-5 lg:gap-8 xl:gap-12 md:items-center overflow-hidden">
        {/* Left: Editorial Hero Typography & Primary Modes */}
        <div className="shrink-0 md:col-span-5 lg:col-span-5 flex flex-col justify-center space-y-1.5 sm:space-y-3.5">
          <div className="space-y-0.5 sm:space-y-1.5">
            <div className="flex items-center gap-2 text-[10px] sm:text-[11px] font-mono-tabular tracking-[0.18em] text-[#C97B67] uppercase">
              <span aria-hidden="true">◇</span>
              <span>THE DEVIL&apos;S PLAN III</span>
              <span className="text-[#4B3830]">|</span>
              <span className="text-[#9E8D82]">{tx('主题概念', 'CONCEPT EDITION', '테마 콘셉트')}</span>
            </div>

            <h1 className="font-hero-serif font-black tracking-[-0.025em] leading-[0.9] text-[1.9rem] sm:text-[3.25rem] lg:text-[4rem] xl:text-[4.75rem] text-[#F0EAE1] select-none">
              <span className="inline md:block">COLOR </span>
              <span className="inline md:block">
                LINK<span className="text-[#D6604D]">.</span>
              </span>
            </h1>

            <div className="text-xs sm:text-base lg:text-lg xl:text-xl font-display font-bold text-[#F0EAE1] tracking-wide">
              {tx('颜色连线 — 拓扑心理战', 'Color Link — Topological Mind Game', '컬러 링크 — 토폴로지 심리전')}
            </div>

            <p className="text-[11px] sm:text-xs lg:text-[13px] text-[#9B8B80] leading-snug sm:leading-relaxed max-w-md hidden min-[380px]:block line-clamp-1 sm:line-clamp-none">
              {tx(
                '每一条线都在改变棋局。连上同色端点，别让对手读懂你的下一步。',
                'Every line reshapes the board. Link matching colors without letting your rival read your bluff.',
                '하나의 선이 판세를 바꿉니다. 같은 색을 연결하되, 상대가 다음 수를 읽지 못하게 하세요.'
              )}
            </p>
          </div>

          {/* Primary Action Stack */}
          <div className="space-y-2 max-w-md w-full">
            {/* 1. Primary Hero CTA: Story Mode */}
            <button
              type="button"
              onClick={onStartAI}
              className="chamber-btn group w-full flex items-center justify-between gap-3 px-3.5 py-2.5 sm:py-3 rounded-[3px] bg-[#9E3E30] hover:bg-[#B24737] border border-[#C86A59] text-left shadow-[0_10px_28px_rgba(158,62,48,0.28)] cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-[3px] bg-[#782B20]/85 border border-[#D48372]/50 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                  <svg viewBox="0 0 24 24" className="w-4 h-4 sm:w-5 sm:h-5 text-[#F6ECE4]" fill="none" stroke="currentColor" strokeWidth="1.6">
                    <polygon points="12,3 21,12 12,21 3,12" />
                    <polygon points="12,8 16,12 12,16 8,12" fill="currentColor" />
                  </svg>
                </div>
                <div className="min-w-0">
                  <div className="text-sm sm:text-[15px] font-display font-bold text-[#FAF5EE] leading-tight">
                    {tx('故事模式', 'Story Mode', '스토리 모드')}
                  </div>
                  <div className="text-[10px] sm:text-[11px] text-[#EACBC4] mt-0.5 truncate">
                    {tx('挑战 AI · 五局三胜', 'Challenge AI · Best of 5', 'AI 대결 · 5판 3선승')}
                  </div>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-[#FAF5EE] shrink-0 group-hover:translate-x-0.5 transition-transform" />
            </button>

            {/* 2. Secondary 2-Column Modes: Online + Local 2P */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onOpenOnline}
                className="chamber-btn group flex items-center justify-between gap-2 p-2 sm:p-2.5 rounded-[3px] bg-[#15100E] hover:bg-[#1D1613] border border-[#2F231E] hover:border-[#6A4A3D] text-left cursor-pointer"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-[3px] bg-[#100C0A] border border-[#2C201B] flex items-center justify-center shrink-0 text-[#B8A79B] group-hover:text-[#F0EAE1]">
                    <Network className="w-3.5 h-3.5" strokeWidth={1.7} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-display font-semibold text-[#F0EAE1] truncate">
                      {tx('联机对战', 'Online Match', '온라인 대전')}
                    </div>
                    <div className="text-[10px] sm:text-[11px] text-[#8C7A70] truncate">
                      {tx('公开大厅', 'Public Lobby', '공개 로비')}
                    </div>
                  </div>
                </div>
                <ArrowUpRight className="w-3.5 h-3.5 text-[#7D6E65] group-hover:text-[#D49B54] shrink-0" />
              </button>

              <button
                type="button"
                onClick={onStartLocal2P}
                className="chamber-btn group flex items-center justify-between gap-2 p-2 sm:p-2.5 rounded-[3px] bg-[#15100E] hover:bg-[#1D1613] border border-[#2F231E] hover:border-[#6A4A3D] text-left cursor-pointer"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-[3px] bg-[#100C0A] border border-[#2C201B] flex items-center justify-center shrink-0 text-[#B8A79B] group-hover:text-[#F0EAE1]">
                    <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.7">
                      <polygon points="8.5,6 13.5,12 8.5,18 3.5,12" />
                      <polygon points="15.5,6 20.5,12 15.5,18 10.5,12" />
                    </svg>
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-display font-semibold text-[#F0EAE1] truncate">
                      {tx('本地双人', 'Local 2P', '로컬 2인 대전')}
                    </div>
                    <div className="text-[10px] sm:text-[11px] text-[#8C7A70] truncate">
                      {tx('同屏对抗', 'Pass & Play', '한 화면 대결')}
                    </div>
                  </div>
                </div>
                <ArrowUpRight className="w-3.5 h-3.5 text-[#7D6E65] group-hover:text-[#D49B54] shrink-0" />
              </button>
            </div>

            {/* Compact Player Profile Pill-Free Bar (Desktop only — mobile header already displays profile) */}
            <div className="hidden md:flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[3px] bg-[#130E0C] border border-[#2A1F1B]">
              <div className="flex items-center gap-2 min-w-0">
                <PixelAvatar avatarId={avatarId} thinking={false} size="sm" />
                <div className="min-w-0 flex items-baseline gap-1.5 truncate">
                  <span className="text-xs font-semibold text-[#F0EAE1] truncate">
                    {playerName || avatarInfo.name}
                  </span>
                  <span className="text-[10px] text-[#8C7A70] truncate hidden sm:inline">
                    {avatarInfo.name} · {avatarInfo.title}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenSettings}
                className="text-[10px] sm:text-[11px] font-mono-tabular text-[#D49B54] hover:text-[#ECC083] whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-0.5"
              >
                <span>{tx('档案设置', 'Settings', '설정')}</span>
                <ArrowUpRight className="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>

        {/* Right: Framed Interactive Strategy Chamber Board Preview */}
        <div className="flex-1 min-h-0 md:h-full md:col-span-7 flex flex-col justify-center overflow-hidden">
          <div className="relative h-full md:h-auto max-h-full flex flex-col bg-[#130E0C]/90 border border-[#2D211C] p-2.5 sm:p-4 lg:p-5 rounded-[2px] shadow-[0_20px_50px_rgba(0,0,0,0.6)]">
            {/* Copper L-bracket Corner Accents */}
            <span className="pointer-events-none absolute -top-px -left-px w-3 h-3 border-t-2 border-l-2 border-[#C67B5C]" />
            <span className="pointer-events-none absolute -top-px -right-px w-3 h-3 border-t-2 border-r-2 border-[#C67B5C]" />
            <span className="pointer-events-none absolute -bottom-px -left-px w-3 h-3 border-b-2 border-l-2 border-[#C67B5C]" />
            <span className="pointer-events-none absolute -bottom-px -right-px w-3 h-3 border-b-2 border-r-2 border-[#C67B5C]" />

            {/* Card Header */}
            <div className="shrink-0 flex items-center justify-between text-[10px] sm:text-[11px] font-mono-tabular mb-1.5 sm:mb-2.5">
              <div className="flex items-center gap-2 tracking-[0.18em] text-[#C67B5C]">
                <span>◆</span>
                <span>BOARD / 01</span>
              </div>
              <span className="text-[#8C7A70] font-sans">{tx('棋盘预览', 'Board Preview', '보드 미리보기')}</span>
            </div>

            {/* Interactive SVG Tactical Board with Architectural Backdrop Ornament */}
            <div className="flex-1 min-h-0 relative flex items-center justify-center py-0.5 overflow-hidden">
              {/* Subtle concentric ring & diamond crosshairs behind board */}
              <svg
                viewBox="0 0 560 400"
                className="pointer-events-none absolute inset-0 w-full h-full opacity-55"
                aria-hidden="true"
              >
                <circle
                  cx="280"
                  cy="200"
                  r="175"
                  fill="none"
                  stroke="#3B2B24"
                  strokeWidth="0.9"
                />
                <circle
                  cx="280"
                  cy="200"
                  r="150"
                  fill="none"
                  stroke="#2C201B"
                  strokeWidth="0.8"
                  strokeDasharray="3 5"
                />
                {/* The Devil's Plan octagonal Piece chamber frame */}
                <polygon
                  points="204,22 356,22 458,124 458,276 356,378 204,378 102,276 102,124"
                  fill="none"
                  stroke="#4B3429"
                  strokeWidth="0.85"
                  strokeOpacity="0.65"
                />
                <line x1="28" y1="200" x2="532" y2="200" stroke="#2D201B" strokeWidth="1" />
                <polygon
                  points="44,200 54,191 64,200 54,209"
                  fill="none"
                  stroke="#6C4E3E"
                  strokeWidth="1"
                />
                <polygon
                  points="496,200 506,191 516,200 506,209"
                  fill="none"
                  stroke="#6C4E3E"
                  strokeWidth="1"
                />
              </svg>

              {/* Octagonal Dark Bronze Board SVG */}
              <svg
                viewBox="0 0 400 400"
                className="relative z-10 h-full w-auto max-w-full aspect-square md:h-auto md:w-full md:max-w-[360px] lg:max-w-[420px] xl:max-w-[470px] 2xl:max-w-[520px] md:max-h-[48dvh] xl:max-h-[54dvh] select-none"
                role="img"
                aria-label="8×8 颜色连线拓扑预览棋盘"
              >
                <defs>
                  <filter id="preview-glow" x="-30%" y="-30%" width="160%" height="160%">
                    <feGaussianBlur stdDeviation="3.2" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                  <linearGradient id="bronze-bevel" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#261B17" />
                    <stop offset="50%" stopColor="#18120F" />
                    <stop offset="100%" stopColor="#1E1512" />
                  </linearGradient>
                </defs>

                {/* Chamfered Outer Bronze Frame */}
                <polygon
                  points="26,8 374,8 392,26 392,374 374,392 26,392 8,374 8,26"
                  fill="url(#bronze-bevel)"
                  stroke="#4B362D"
                  strokeWidth="1.5"
                />
                <polygon
                  points="32,14 368,14 386,32 386,368 368,386 32,386 14,368 14,32"
                  fill="none"
                  stroke="#2D201B"
                  strokeWidth="1"
                />

                {/* 4 Corner Rivets */}
                {[
                  [25, 25],
                  [375, 25],
                  [25, 375],
                  [375, 375],
                ].map(([rx, ry], idx) => (
                  <g key={idx}>
                    <circle cx={rx} cy={ry} r={3.5} fill="#120D0B" stroke="#5A4236" strokeWidth="1" />
                    <line x1={rx - 2} y1={ry - 2} x2={rx + 2} y2={ry + 2} stroke="#5A4236" strokeWidth="0.8" />
                  </g>
                ))}

                {/* Inner Playable Field Background (44..356 => 312px => 39px per cell) */}
                <rect
                  x="44"
                  y="44"
                  width="312"
                  height="312"
                  fill="#100C0A"
                  stroke="#4A352C"
                  strokeWidth="1.5"
                />

                {/* Coordinates A-H (Top/Bottom) & 1-8 (Left/Right) */}
                {COL_LABELS.map((lbl, c) => {
                  const x = 44 + c * 39 + 19.5;
                  return (
                    <g key={`col-${lbl}`}>
                      <text
                        x={x}
                        y={33}
                        textAnchor="middle"
                        fontSize="10"
                        fontFamily="JetBrains Mono, monospace"
                        fill="#7D6B60"
                      >
                        {lbl}
                      </text>
                      <text
                        x={x}
                        y={374}
                        textAnchor="middle"
                        fontSize="10"
                        fontFamily="JetBrains Mono, monospace"
                        fill="#7D6B60"
                      >
                        {lbl}
                      </text>
                    </g>
                  );
                })}
                {ROW_LABELS.map((lbl, r) => {
                  const y = 44 + r * 39 + 23;
                  return (
                    <g key={`row-${lbl}`}>
                      <text
                        x={29}
                        y={y}
                        textAnchor="middle"
                        fontSize="10"
                        fontFamily="JetBrains Mono, monospace"
                        fill="#7D6B60"
                      >
                        {lbl}
                      </text>
                      <text
                        x={371}
                        y={y}
                        textAnchor="middle"
                        fontSize="10"
                        fontFamily="JetBrains Mono, monospace"
                        fill="#7D6B60"
                      >
                        {lbl}
                      </text>
                    </g>
                  );
                })}

                {/* Grid Hairlines & Center Cell Dots */}
                {Array.from({ length: 7 }, (_, i) => {
                  const pos = 44 + (i + 1) * 39;
                  return (
                    <g key={`grid-${i}`}>
                      <line x1={pos} y1={44} x2={pos} y2={356} stroke="#241A16" strokeWidth="1" />
                      <line x1={44} y1={pos} x2={356} y2={pos} stroke="#241A16" strokeWidth="1" />
                    </g>
                  );
                })}
                {Array.from({ length: 8 }, (_, r) =>
                  Array.from({ length: 8 }, (_, c) => (
                    <circle
                      key={`dot-${r}-${c}`}
                      cx={44 + c * 39 + 19.5}
                      cy={44 + r * 39 + 19.5}
                      r={1.3}
                      fill="#3B2B24"
                    />
                  ))
                )}

                {/* 4 Glowing Topological Paths */}
                {PREVIEW_PATHS.map((path) => {
                  const isFocused = selectedPreview === null || selectedPreview === path.id;
                  const d = path.pts
                    .map(([c, r], idx) => {
                      const x = 44 + c * 39 + 19.5;
                      const y = 44 + r * 39 + 19.5;
                      return `${idx === 0 ? 'M' : 'L'} ${x} ${y}`;
                    })
                    .join(' ');
                  const start = path.pts[0];
                  const end = path.pts[path.pts.length - 1];
                  const sx = 44 + start[0] * 39 + 19.5;
                  const sy = 44 + start[1] * 39 + 19.5;
                  const ex = 44 + end[0] * 39 + 19.5;
                  const ey = 44 + end[1] * 39 + 19.5;

                  return (
                    <g
                      key={path.id}
                      style={{
                        opacity: isFocused ? 1 : 0.22,
                        transition: 'opacity 180ms ease',
                      }}
                    >
                      {/* Outer Glow */}
                      <path
                        d={d}
                        fill="none"
                        stroke={path.stroke}
                        strokeWidth={selectedPreview === path.id ? 6 : 4.2}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeOpacity={0.35}
                        filter={fxEnabled ? 'url(#preview-glow)' : undefined}
                      />
                      {/* Crisp Inner Line */}
                      <path
                        d={d}
                        fill="none"
                        stroke={path.stroke}
                        strokeWidth={3.2}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      {/* Flowing Specular Signal Pulse */}
                      {fxEnabled && (
                        <path
                          d={d}
                          fill="none"
                          stroke="#FAF5EE"
                          strokeWidth={1.5}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeDasharray="10 26"
                          strokeOpacity={0.65}
                          className="dp-dash-flow"
                        />
                      )}
                      {/* Endpoints */}
                      {[
                        [sx, sy],
                        [ex, ey],
                      ].map(([px, py], i) => (
                        <g key={i}>
                          <circle
                            cx={px}
                            cy={py}
                            r={13}
                            fill="#120D0B"
                            stroke={path.stroke}
                            strokeWidth={1.6}
                          />
                          {renderEndpointShape(path.shape, px, py, path.stroke)}
                        </g>
                      ))}
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* Interactive Color Path Legend Strip */}
            <div className="shrink-0 mt-1.5 sm:mt-2.5 flex flex-wrap items-center justify-between gap-1.5 sm:gap-2 pt-1.5 sm:pt-2.5 border-t border-[#261B17]">
              <div className="flex flex-wrap items-center gap-1.5">
                {PREVIEW_PATHS.map((p) => {
                  const active = selectedPreview === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => togglePreviewColor(p.id)}
                      className={`px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-[2px] border text-[11px] font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#251B17] border-[#C67B5C] text-[#F5EFE6]'
                          : 'bg-[#100C0A] border-[#2C201B] text-[#B8A79B] hover:border-[#5C4338] hover:text-[#F0EAE1]'
                      }`}
                    >
                      <span
                        className="inline-block w-2.5 h-2.5 shrink-0"
                        style={{
                          backgroundColor: p.stroke,
                          borderRadius: p.shape === 'CIRCLE' ? '9999px' : '1px',
                          transform: p.shape === 'DIAMOND' ? 'rotate(45deg) scale(0.82)' : undefined,
                          clipPath:
                            p.shape === 'TRIANGLE'
                              ? 'polygon(50% 8%, 95% 92%, 5% 92%)'
                              : undefined,
                        }}
                      />
                      <span>
                        {p.id === 'RED'
                          ? tx('赤', 'Red', '적')
                          : p.id === 'CYAN'
                            ? tx('青', 'Cyan', '청')
                            : p.id === 'GOLD'
                              ? tx('金', 'Gold', '금')
                              : tx('白', 'Ivory', '백')}
                      </span>
                    </button>
                  );
                })}
              </div>
              <span className="text-[10px] sm:text-[11px] text-[#7D6E65] hidden min-[370px]:inline">
                {selectedPreview
                  ? tx('再次点选恢复全局', 'Click again to show all', '다시 클릭해 전체 보기')
                  : tx('点选色标，查看路径', 'Click a color to trace', '색상을 눌러 경로 확인')}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Full-Width 4-Column Utility Strip + Subtle Footer */}
      <div className="shrink-0 space-y-1.5 sm:space-y-2 pt-0.5">
        <div className="grid grid-cols-4 border border-[#2C201B] bg-[#130E0C]/90 divide-x divide-[#2C201B]">
          <button
            type="button"
            onClick={onOpenLeaderboard}
            className="group flex items-center justify-between gap-1 sm:gap-3 px-1.5 sm:px-4 py-2 sm:py-2.5 hover:bg-[#1B1411] transition-colors text-left cursor-pointer"
          >
            <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
              <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-[2px] bg-[#100C0A] border border-[#2C201B] flex items-center justify-center shrink-0 text-[#D49B54] group-hover:text-[#ECC083]">
                <Trophy className="w-3.5 h-3.5" strokeWidth={1.7} />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] sm:text-xs md:text-sm font-display font-semibold text-[#F0EAE1] truncate">
                  {tx('排行榜', 'Leaderboard', '랭킹')}
                </div>
                <div className="text-[9px] font-mono-tabular tracking-[0.1em] text-[#7D6E65] hidden sm:block truncate">
                  RANKED
                </div>
              </div>
            </div>
            <ArrowUpRight className="w-3 h-3 text-[#7D6E65] group-hover:text-[#D49B54] shrink-0 hidden sm:block" />
          </button>

          <button
            type="button"
            onClick={onOpenSandbox}
            className="group flex items-center justify-between gap-1 sm:gap-3 px-1.5 sm:px-4 py-2 sm:py-2.5 hover:bg-[#1B1411] transition-colors text-left cursor-pointer"
          >
            <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
              <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-[2px] bg-[#100C0A] border border-[#2C201B] flex items-center justify-center shrink-0 text-[#9B8B80] group-hover:text-[#D49B54]">
                <Grid3X3 className="w-3.5 h-3.5" strokeWidth={1.6} />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] sm:text-xs md:text-sm font-display font-semibold text-[#F0EAE1] truncate">
                  {tx('自由摆盘', 'Sandbox', '자유 보드')}
                </div>
                <div className="text-[9px] font-mono-tabular tracking-[0.1em] text-[#7D6E65] hidden sm:block truncate">
                  LAYOUT
                </div>
              </div>
            </div>
            <ArrowUpRight className="w-3 h-3 text-[#7D6E65] group-hover:text-[#D49B54] shrink-0 hidden sm:block" />
          </button>

          <button
            type="button"
            onClick={onOpenGallery}
            className="group flex items-center justify-between gap-1 sm:gap-3 px-1.5 sm:px-4 py-2 sm:py-2.5 hover:bg-[#1B1411] transition-colors text-left cursor-pointer"
          >
            <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
              <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-[2px] bg-[#100C0A] border border-[#2C201B] flex items-center justify-center shrink-0 text-[#9B8B80] group-hover:text-[#D49B54]">
                <FolderOpen className="w-3.5 h-3.5" strokeWidth={1.6} />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] sm:text-xs md:text-sm font-display font-semibold text-[#F0EAE1] truncate">
                  {tx('棋盘库', 'Boards', '보드 도감')}
                </div>
                <div className="text-[9px] font-mono-tabular tracking-[0.1em] text-[#7D6E65] hidden sm:block truncate">
                  ARCHIVE
                </div>
              </div>
            </div>
            <ArrowUpRight className="w-3 h-3 text-[#7D6E65] group-hover:text-[#D49B54] shrink-0 hidden sm:block" />
          </button>

          <button
            type="button"
            onClick={onOpenRules}
            className="group flex items-center justify-between gap-1 sm:gap-3 px-1.5 sm:px-4 py-2 sm:py-2.5 hover:bg-[#1B1411] transition-colors text-left cursor-pointer"
          >
            <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
              <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-[2px] bg-[#100C0A] border border-[#2C201B] flex items-center justify-center shrink-0 text-[#9B8B80] group-hover:text-[#D49B54]">
                <BookOpen className="w-3.5 h-3.5" strokeWidth={1.6} />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] sm:text-xs md:text-sm font-display font-semibold text-[#F0EAE1] truncate">
                  {tx('规则攻略', 'Rules & Guide', '규칙·공략')}
                </div>
                <div className="text-[9px] font-mono-tabular tracking-[0.1em] text-[#7D6E65] hidden sm:block truncate">
                  FIELD GUIDE
                </div>
              </div>
            </div>
            <ArrowUpRight className="w-3 h-3 text-[#7D6E65] group-hover:text-[#D49B54] shrink-0 hidden sm:block" />
          </button>
        </div>

        {/* Quiet Editorial Footer (Desktop / Tablet) */}
        <div className="hidden sm:flex items-center justify-between gap-2 text-[10px] sm:text-[11px] font-mono-tabular text-[#6F6057] px-0.5">
          <span className="truncate">
            {tx('COLOR LINK / 非官方主题设计', 'COLOR LINK / FAN CONCEPT EDITION', 'COLOR LINK / 비공식 테마 에디션')}
          </span>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onOpenTutorial}
              className="text-[#D49B54] hover:text-[#ECC083] transition-colors cursor-pointer"
            >
              {tx('新手教程', 'Tutorial', '튜토리얼')}
            </button>
            <button
              type="button"
              onClick={onToggleBGM}
              className="hover:text-[#D49B54] transition-colors cursor-pointer"
            >
              {bgmEnabled ? 'BGM: ON' : 'BGM: OFF'}
            </button>
            <button
              type="button"
              onClick={onToggleFX}
              className="hover:text-[#D49B54] transition-colors cursor-pointer flex items-center gap-1"
            >
              <Sparkles className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
              <span>{fxEnabled ? tx('光效: ON', 'FX: ON', '효과: ON') : tx('光效: OFF', 'FX: OFF', '효과: OFF')}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
