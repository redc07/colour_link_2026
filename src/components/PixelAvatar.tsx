import React, { useEffect, useId, useState } from 'react';
import { AVATAR_MAP, DEFAULT_AVATAR_ID } from '../data/avatars';
import {
  getCachedAvatarSrc,
  isAvatarCached,
  preloadAvatarPair,
  subscribeAvatarCached,
} from '../engine/avatarPreload';
import { AvatarId } from '../types/game';

interface PixelAvatarProps {
  avatarId?: AvatarId | null;
  thinking?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  showThinkingBadge?: boolean;
  className?: string;
}

const SIZE_MAP: Record<NonNullable<PixelAvatarProps['size']>, string> = {
  xs: 'w-9 h-9',
  sm: 'w-11 h-11 sm:w-12 sm:h-12',
  md: 'w-14 h-14 sm:w-16 sm:h-16',
  lg: 'w-20 h-20 sm:w-[88px] sm:h-[88px]',
  xl: 'w-24 h-24 sm:w-28 sm:h-28',
};

const RADIUS_MAP: Record<NonNullable<PixelAvatarProps['size']>, string> = {
  xs: 'rounded-[3px]',
  sm: 'rounded-[4px]',
  md: 'rounded-[4px]',
  lg: 'rounded-[5px]',
  xl: 'rounded-[6px]',
};

export const PixelAvatar: React.FC<PixelAvatarProps> = ({
  avatarId,
  thinking = false,
  size = 'md',
  showThinkingBadge = true,
  className = '',
}) => {
  const gradId = useId();
  const def = (avatarId && AVATAR_MAP[avatarId]) || AVATAR_MAP[DEFAULT_AVATAR_ID];
  const rawSrc = thinking ? def.thinkingImageUrl : def.imageUrl;
  const [, setCacheTick] = useState(0);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
    if (!isAvatarCached(def.imageUrl) || !isAvatarCached(def.thinkingImageUrl)) {
      preloadAvatarPair(def.id);
    }
    return subscribeAvatarCached(rawSrc, () => {
      setCacheTick((t) => t + 1);
    });
  }, [def.id, def.imageUrl, def.thinkingImageUrl, rawSrc]);

  const resolvedSrc = getCachedAvatarSrc(rawSrc);

  const rows = thinking && def.thinkingSprite ? def.thinkingSprite : def.defaultSprite;
  const gridSize = rows.length || 24;
  const isLarge = size === 'md' || size === 'lg' || size === 'xl';

  return (
    <div
      className={`relative shrink-0 overflow-visible select-none ${SIZE_MAP[size]} ${className}`}
      title={`${def.name} · ${def.traitLabel} · ${thinking ? '思考中' : '待机'}`}
    >
      <div
        className={`relative w-full h-full overflow-hidden border transition-all duration-200 ${RADIUS_MAP[size]} ${
          thinking
            ? 'border-[#E6B35F] shadow-[0_0_16px_rgba(212,155,84,0.55)]'
            : 'border-[#4D382E] shadow-[0_3px_10px_rgba(0,0,0,0.72)]'
        }`}
        style={{ backgroundColor: def.bgHex }}
      >
        {!imgFailed ? (
          <>
            <img
              src={resolvedSrc}
              alt={`${def.name}（${thinking ? '思考中' : '默认'}）像素头像`}
              width={128}
              height={128}
              loading="eager"
              decoding="sync"
              onError={() => setImgFailed(true)}
              style={{ imageRendering: 'pixelated' }}
              className={`w-full h-full object-cover object-top block transition-transform duration-200 ${
                thinking ? 'scale-[1.03]' : 'scale-100'
              }`}
            />

            {/* Subtle warm Strategy Chamber inner bevel */}
            <span
              className="pointer-events-none absolute inset-0"
              style={{
                boxShadow: thinking
                  ? 'inset 0 0 0 1px rgba(236,192,131,0.48), inset 0 -8px 12px rgba(10,7,6,0.28)'
                  : 'inset 0 1px 0 rgba(255,235,210,0.14), inset 0 -6px 10px rgba(10,7,6,0.26)',
              }}
            />

            {/* Character signature top accent hairline */}
            <span
              className="pointer-events-none absolute top-0 inset-x-0 h-[1.5px]"
              style={{
                backgroundColor: thinking ? '#ECC083' : def.accentHex,
                opacity: thinking ? 0.92 : 0.65,
              }}
            />
          </>
        ) : (
          /* Zero-broken-image 24x24 SVG pixel fallback */
          <svg
            viewBox={`0 0 ${gridSize} ${gridSize}`}
            className="w-full h-full block"
            shapeRendering="crispEdges"
            aria-hidden="true"
          >
            <defs>
              <radialGradient id={gradId} cx="50%" cy="42%" r="65%">
                <stop offset="0%" stopColor={def.accentHex} stopOpacity="0.32" />
                <stop offset="70%" stopColor={def.bgHex} stopOpacity="0.1" />
                <stop offset="100%" stopColor="#080605" stopOpacity="0.65" />
              </radialGradient>
            </defs>
            <rect x="0" y="0" width={gridSize} height={gridSize} fill={def.bgHex} />
            <rect x="0" y="0" width={gridSize} height={gridSize} fill={`url(#${gradId})`} />
            {rows.map((row, r) =>
              row.split('').map((ch, c) => {
                if (ch === '.') return null;
                const fill = def.palette[ch];
                if (!fill) return null;
                return <rect key={`${r}-${c}`} x={c} y={r} width={1} height={1} fill={fill} />;
              })
            )}
          </svg>
        )}

        {/* Crisp metallic corner ticks on larger avatars */}
        {isLarge && (
          <>
            <span
              className="pointer-events-none absolute top-0 left-0 w-1.5 h-1.5 border-t border-l"
              style={{ borderColor: thinking ? '#ECC083' : `${def.accentHex}AA` }}
            />
            <span
              className="pointer-events-none absolute bottom-0 right-0 w-1.5 h-1.5 border-b border-r"
              style={{ borderColor: thinking ? '#ECC083' : `${def.accentHex}AA` }}
            />
          </>
        )}
      </div>

      {thinking && showThinkingBadge && (
        <span className="absolute -bottom-1 -right-1 px-1 py-[1px] rounded-[2px] bg-[#D49B54] border border-[#0D0A09] text-[8px] sm:text-[9px] font-mono-tabular font-bold leading-none text-[#0D0A09] shadow">
          ♦
        </span>
      )}
    </div>
  );
};
