import React, { useId } from 'react';
import { MARKERS } from '../data/boards';
import { MarkerId } from '../types/game';

type PieceShapeKind =
  | 'OCTAGON'
  | 'DIAMOND'
  | 'CIRCLE'
  | 'SQUARE'
  | 'TRIANGLE_UP'
  | 'HEX_H'
  | 'PENTAGON'
  | 'CHAMFER_SQ'
  | 'SHIELD'
  | 'TRIANGLE_DOWN'
  | 'STAR4'
  | 'PILL_H'
  | 'HEX_V'
  | 'TRAPEZOID'
  | 'CLOVER'
  | 'RING_DIAMOND';

interface CoverPieceTheme {
  shape: PieceShapeKind;
  rim: string;
  fillTop: string;
  fillBottom: string;
  text: string;
  glow: string;
  /** Optional vertical nudge (in 40x40 viewBox units) to optically center the letter inside asymmetric shapes */
  textDy?: number;
  /** Font scale tuning so letters sit comfortably inside pointed/narrow silhouettes */
  fontScale?: number;
}

/**
 * Cover-inspired standalone Strategy Chamber tokens:
 * Sculpted geometric silhouettes (no outer circle) with rich gradient fill, crisp bevel rim, and centered letter.
 */
const PIECE_THEMES: Record<MarkerId, CoverPieceTheme> = {
  X: {
    shape: 'OCTAGON',
    rim: '#D49B54',
    fillTop: '#332924',
    fillBottom: '#15100E',
    text: '#FAF2E4',
    glow: 'rgba(212, 155, 84, 0.45)',
    fontScale: 1.0,
  },
  Y: {
    shape: 'RING_DIAMOND',
    rim: '#5A473D',
    fillTop: '#FFFFFF',
    fillBottom: '#D6CAB8',
    text: '#140F0C',
    glow: 'rgba(237, 229, 216, 0.45)',
    fontScale: 0.94,
  },
  A: {
    shape: 'CIRCLE',
    rim: '#FF9E94',
    fillTop: '#F87166',
    fillBottom: '#C83226',
    text: '#FFFFFF',
    glow: 'rgba(232, 97, 79, 0.52)',
  },
  B: {
    shape: 'SQUARE',
    rim: '#FFC08A',
    fillTop: '#FB9B4A',
    fillBottom: '#D4520A',
    text: '#FFFFFF',
    glow: 'rgba(245, 133, 46, 0.5)',
  },
  C: {
    shape: 'DIAMOND',
    rim: '#FDE89B',
    fillTop: '#F9D65C',
    fillBottom: '#C98A12',
    text: '#1B1203',
    glow: 'rgba(232, 181, 56, 0.52)',
    fontScale: 0.94,
  },
  D: {
    shape: 'TRIANGLE_UP',
    rim: '#D7F89E',
    fillTop: '#B5EE56',
    fillBottom: '#5FA20B',
    text: '#101D03',
    glow: 'rgba(148, 216, 45, 0.48)',
    textDy: 4.5,
    fontScale: 0.88,
  },
  E: {
    shape: 'HEX_H',
    rim: '#8EF2CB',
    fillTop: '#4BE3A8',
    fillBottom: '#0C8B5E',
    text: '#052318',
    glow: 'rgba(36, 201, 140, 0.48)',
    fontScale: 0.96,
  },
  F: {
    shape: 'PENTAGON',
    rim: '#94F2ED',
    fillTop: '#4CE0D8',
    fillBottom: '#0C7F7B',
    text: '#042221',
    glow: 'rgba(32, 189, 182, 0.48)',
    textDy: 1.8,
    fontScale: 0.94,
  },
  G: {
    shape: 'CHAMFER_SQ',
    rim: '#A7F0FE',
    fillTop: '#67E2FC',
    fillBottom: '#0B88AE',
    text: '#04202A',
    glow: 'rgba(51, 198, 235, 0.5)',
    fontScale: 0.98,
  },
  H: {
    shape: 'SHIELD',
    rim: '#B2D0FF',
    fillTop: '#7DB0FF',
    fillBottom: '#2359CC',
    text: '#FFFFFF',
    glow: 'rgba(77, 143, 247, 0.52)',
    textDy: -0.8,
    fontScale: 0.96,
  },
  I: {
    shape: 'TRIANGLE_DOWN',
    rim: '#CACBFF',
    fillTop: '#A1A4FF',
    fillBottom: '#4845CF',
    text: '#FFFFFF',
    glow: 'rgba(123, 125, 252, 0.52)',
    textDy: -4.2,
    fontScale: 0.88,
  },
  J: {
    shape: 'STAR4',
    rim: '#DFC7FF',
    fillTop: '#C49BFF',
    fillBottom: '#6D32D9',
    text: '#FFFFFF',
    glow: 'rgba(168, 110, 255, 0.52)',
    fontScale: 0.88,
  },
  K: {
    shape: 'PILL_H',
    rim: '#F9C4FF',
    fillTop: '#F394FF',
    fillBottom: '#AD21C2',
    text: '#FFFFFF',
    glow: 'rgba(228, 92, 245, 0.52)',
    fontScale: 0.94,
  },
  L: {
    shape: 'HEX_V',
    rim: '#FFB5C8',
    fillTop: '#FF85A4',
    fillBottom: '#BE1946',
    text: '#FFFFFF',
    glow: 'rgba(246, 84, 125, 0.52)',
    fontScale: 0.96,
  },
  M: {
    shape: 'TRAPEZOID',
    rim: '#FCD197',
    fillTop: '#F5B056',
    fillBottom: '#9E4D08',
    text: '#FFFBEB',
    glow: 'rgba(224, 140, 43, 0.5)',
    textDy: 2.0,
    fontScale: 0.92,
  },
  N: {
    shape: 'CLOVER',
    rim: '#F9A9C9',
    fillTop: '#F274A7',
    fillBottom: '#8C1548',
    text: '#FFFFFF',
    glow: 'rgba(214, 65, 126, 0.5)',
    fontScale: 0.94,
  },
};

function renderPieceShape(
  shape: PieceShapeKind,
  fill: string,
  stroke: string,
  strokeWidth: number
) {
  const shared = {
    fill,
    stroke,
    strokeWidth,
    strokeLinejoin: 'round' as const,
    strokeLinecap: 'round' as const,
  };

  switch (shape) {
    case 'CIRCLE':
      return <circle cx="20" cy="20" r="16.2" {...shared} />;
    case 'SQUARE':
      return <rect x="4.8" y="4.8" width="30.4" height="30.4" rx="4.4" {...shared} />;
    case 'DIAMOND':
      return <polygon points="20,2.6 37.4,20 20,37.4 2.6,20" {...shared} />;
    case 'RING_DIAMOND':
      return <polygon points="20,2.8 37.2,20 20,37.2 2.8,20" {...shared} />;
    case 'OCTAGON':
      return (
        <polygon
          points="12.6,3.4 27.4,3.4 36.6,12.6 36.6,27.4 27.4,36.6 12.6,36.6 3.4,27.4 3.4,12.6"
          {...shared}
        />
      );
    case 'CHAMFER_SQ':
      return (
        <polygon
          points="10.2,4.4 29.8,4.4 35.6,10.2 35.6,29.8 29.8,35.6 10.2,35.6 4.4,29.8 4.4,10.2"
          {...shared}
        />
      );
    case 'TRIANGLE_UP':
      return <polygon points="20,3.2 37,34.4 3,34.4" {...shared} />;
    case 'TRIANGLE_DOWN':
      return <polygon points="3,5.6 37,5.6 20,36.8" {...shared} />;
    case 'HEX_H':
      return <polygon points="11.2,5.2 28.8,5.2 37.2,20 28.8,34.8 11.2,34.8 2.8,20" {...shared} />;
    case 'HEX_V':
      return <polygon points="20,2.8 34.8,11.4 34.8,28.6 20,37.2 5.2,28.6 5.2,11.4" {...shared} />;
    case 'PENTAGON':
      return <polygon points="20,3.0 36.4,14.9 30.1,34.6 9.9,34.6 3.6,14.9" {...shared} />;
    case 'SHIELD':
      return (
        <path
          d="M 5.4 5.2 L 34.6 5.2 L 34.6 22.8 C 34.6 30.2 26.4 34.8 20 37.0 C 13.6 34.8 5.4 30.2 5.4 22.8 Z"
          {...shared}
        />
      );
    case 'STAR4':
      return (
        <path
          d="M 20 2.6 Q 24.4 15.6 37.4 20 Q 24.4 24.4 20 37.4 Q 15.6 24.4 2.6 20 Q 15.6 15.6 20 2.6 Z"
          {...shared}
        />
      );
    case 'PILL_H':
      return <rect x="2.8" y="8.2" width="34.4" height="23.6" rx="11.8" {...shared} />;
    case 'TRAPEZOID':
      return <polygon points="10.4,6.4 29.6,6.4 36.8,33.6 3.2,33.6" {...shared} />;
    case 'CLOVER':
      return (
        <path
          d="M 12.6 4.2 H 27.4 V 12.6 H 35.8 V 27.4 H 27.4 V 35.8 H 12.6 V 27.4 H 4.2 V 12.6 H 12.6 Z"
          {...shared}
        />
      );
  }
}

export interface GamePieceProps {
  id: MarkerId;
  size?: 'mini' | 'xs' | 'tray' | 'board';
  textClassName?: string;
  highlighted?: boolean;
  removable?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<GamePieceProps['size']>, string> = {
  mini: 'w-[86%] h-[86%]',
  xs: 'w-5 h-5',
  tray: 'w-7 h-7 sm:w-8 sm:h-8',
  board: 'w-[86%] h-[86%]',
};

export const GamePiece: React.FC<GamePieceProps> = ({
  id,
  size = 'board',
  highlighted = false,
  removable = false,
  className = '',
}) => {
  const gradId = useId();
  const info = MARKERS[id];
  const theme = PIECE_THEMES[id];
  const baseFont = size === 'mini' ? 19 : 17.5;
  const fontSize = baseFont * (theme.fontScale ?? 1);
  const textY = 20.5 + (theme.textDy ?? 0);
  const isPreset = id === 'X' || id === 'Y';
  const rimWidth = highlighted ? 2.4 : isPreset ? 2.2 : 1.4;
  const rimStroke = highlighted ? '#ECC083' : theme.rim;

  return (
    <span
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${SIZE_CLASSES[size]} ${className}`}
      style={{
        filter: highlighted
          ? `drop-shadow(0 0 6px ${theme.glow}) drop-shadow(0 2px 5px rgba(0,0,0,0.85))`
          : size === 'board'
            ? `drop-shadow(0 2px 4px rgba(0,0,0,0.82))`
            : 'drop-shadow(0 1px 2.5px rgba(0,0,0,0.72))',
      }}
    >
      <svg
        viewBox="0 0 40 40"
        className="w-full h-full block overflow-visible"
        aria-label={`棋子 ${info.label}`}
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={theme.fillTop} />
            <stop offset="100%" stopColor={theme.fillBottom} />
          </linearGradient>
        </defs>

        {/* Standalone Geometric Colored Piece */}
        {renderPieceShape(theme.shape, `url(#${gradId})`, rimStroke, rimWidth)}

        {/* Crisp Centered Letter */}
        <text
          x="20"
          y={textY}
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={fontSize}
          fontWeight={800}
          fontFamily="JetBrains Mono, ui-monospace, monospace"
          fill={theme.text}
          style={{
            paintOrder: 'stroke',
            stroke:
              theme.text === '#FFFFFF' || theme.text === '#FAF2E4' || theme.text === '#FFFBEB'
                ? 'rgba(13,10,9,0.58)'
                : 'rgba(255,255,255,0.28)',
            strokeWidth: '0.85px',
          }}
        >
          {info.label}
        </text>
      </svg>

      {/* Removable / Staged amber corner bead */}
      {removable && (
        <span
          title="右键或长按可取消此落子"
          className="pointer-events-none absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#ECC083] border border-[#0D0A09] shadow-[0_0_6px_rgba(236,192,131,0.85)]"
        />
      )}
    </span>
  );
};
