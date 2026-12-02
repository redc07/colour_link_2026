import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';

export interface FloatingCallout {
  id: number;
  text: string;
  subtext?: string;
  color: string;
  tone: 'GOLD' | 'CRIMSON' | 'EMERALD' | 'CYAN';
}

interface Particle {
  id: number;
  x: number;
  y: number;
  dx: number;
  dy: number;
  size: number;
  color: string;
  rotate: number;
  shape: 'DIAMOND' | 'PIECE';
}

interface BalatroOverlayProps {
  enabled: boolean;
  callouts: FloatingCallout[];
  burstTrigger: { id: number; color: string; count?: number } | null;
  challengeFlashTrigger: number;
}

const FLOATING_PIECES = [
  { id: 'p1', left: '6%', top: '18%', size: 58, delay: '0s', duration: '13s', tone: '#D49B54' },
  { id: 'p2', left: '88%', top: '14%', size: 74, delay: '-4s', duration: '15s', tone: '#C67B5C' },
  { id: 'p3', left: '13%', top: '72%', size: 46, delay: '-7s', duration: '12s', tone: '#B54A3A' },
  { id: 'p4', left: '84%', top: '76%', size: 64, delay: '-2.5s', duration: '14s', tone: '#D49B54' },
  { id: 'p5', left: '46%', top: '10%', size: 38, delay: '-5.5s', duration: '11s', tone: '#7BC4C2' },
  { id: 'p6', left: '54%', top: '84%', size: 42, delay: '-9s', duration: '16s', tone: '#C67B5C' },
];

const CHAMBER_EMBERS = [
  { id: 'e1', left: '9%', top: '82%', size: 4, delay: '0s', duration: '8.5s', color: '#ECC083' },
  { id: 'e2', left: '19%', top: '68%', size: 3, delay: '-2.1s', duration: '10s', color: '#D6604D' },
  { id: 'e3', left: '28%', top: '88%', size: 5, delay: '-4.8s', duration: '9.2s', color: '#D49B54' },
  { id: 'e4', left: '39%', top: '74%', size: 3, delay: '-1.2s', duration: '11.4s', color: '#ECC083' },
  { id: 'e5', left: '52%', top: '90%', size: 4, delay: '-6.3s', duration: '9.8s', color: '#C67B5C' },
  { id: 'e6', left: '63%', top: '78%', size: 3, delay: '-3.4s', duration: '8.8s', color: '#ECC083' },
  { id: 'e7', left: '74%', top: '86%', size: 5, delay: '-5.1s', duration: '10.6s', color: '#D6604D' },
  { id: 'e8', left: '83%', top: '70%', size: 3, delay: '-0.8s', duration: '9.5s', color: '#D49B54' },
  { id: 'e9', left: '91%', top: '84%', size: 4, delay: '-7.2s', duration: '11s', color: '#ECC083' },
  { id: 'e10', left: '15%', top: '42%', size: 3, delay: '-3.9s', duration: '10.4s', color: '#7BC4C2' },
  { id: 'e11', left: '78%', top: '46%', size: 3, delay: '-6.0s', duration: '10.8s', color: '#D49B54' },
  { id: 'e12', left: '47%', top: '56%', size: 3, delay: '-2.6s', duration: '12s', color: '#C67B5C' },
];

/**
 * The Devil's Plan — Strategy Chamber Atmospheric Backdrop:
 * Obsidian architectural hall with rotating Piece astrolabe geometry, volumetric crimson-amber
 * studio spotlights, drifting beveled Piece medallions, orthogonal topological light traces,
 * and floating ember motes. Calibrated so active game boards stay crisp and legible.
 */
export const BalatroAmbientLayer: React.FC<{ enabled: boolean; intense?: boolean }> = ({
  enabled,
  intense = false,
}) => {
  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#0B0807]">
      {/* 1. Architectural Chamber Coordinate Grid */}
      <div
        className="absolute inset-0 opacity-70"
        style={{
          backgroundImage:
            'linear-gradient(rgba(214, 174, 142, 0.035) 1px, transparent 1px), linear-gradient(90deg, rgba(214, 174, 142, 0.035) 1px, transparent 1px)',
          backgroundSize: '56px 56px',
        }}
      />

      {enabled && (
        <>
          {/* 2. Volumetric Studio Light Shafts & Warm Terracotta/Bronze Halo */}
          <div
            className="dp-beam-breathe absolute inset-0"
            style={{
              background: intense
                ? 'radial-gradient(ellipse 68% 58% at 70% 44%, rgba(168, 60, 44, 0.22) 0%, rgba(132, 68, 46, 0.09) 42%, transparent 74%), radial-gradient(ellipse 52% 48% at 18% 72%, rgba(212, 155, 84, 0.13) 0%, transparent 68%), conic-gradient(from 155deg at 50% -18%, transparent 0deg, rgba(212, 155, 84, 0.07) 18deg, transparent 36deg, rgba(181, 74, 58, 0.08) 54deg, transparent 72deg)'
                : 'radial-gradient(ellipse 72% 62% at 50% 42%, rgba(158, 62, 48, 0.13) 0%, rgba(110, 62, 46, 0.05) 48%, transparent 76%), conic-gradient(from 155deg at 50% -18%, transparent 0deg, rgba(212, 155, 84, 0.045) 20deg, transparent 42deg)',
            }}
          />

          {/* 3. Subtle Diagonal Architectural Sheen */}
          <div
            className="absolute inset-0 opacity-[0.045]"
            style={{
              backgroundImage:
                'repeating-linear-gradient(-45deg, rgba(212, 155, 84, 0.28) 0px, rgba(212, 155, 84, 0.28) 1px, transparent 1px, transparent 30px)',
            }}
          />

          {/* 4. Rotating The Devil's Plan Piece Astrolabe Sigil */}
          <div
            className={`absolute inset-0 flex items-center justify-center transition-opacity duration-500 ${
              intense ? 'opacity-[0.34]' : 'opacity-[0.15]'
            }`}
          >
            <svg
              viewBox="0 0 900 900"
              className="w-[min(125vw,920px)] h-[min(125vw,920px)] max-w-none"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="dp-bronze-stroke" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#ECC083" stopOpacity="0.65" />
                  <stop offset="50%" stopColor="#B54A3A" stopOpacity="0.45" />
                  <stop offset="100%" stopColor="#D49B54" stopOpacity="0.55" />
                </linearGradient>
              </defs>

              {/* Outer rotating dial with 24 architectural clockwork ticks */}
              <g className="dp-spin-cw">
                <circle
                  cx="450"
                  cy="450"
                  r="410"
                  fill="none"
                  stroke="url(#dp-bronze-stroke)"
                  strokeWidth="1"
                  strokeDasharray="6 10"
                />
                <circle
                  cx="450"
                  cy="450"
                  r="365"
                  fill="none"
                  stroke="#5A4035"
                  strokeWidth="0.9"
                />
                {Array.from({ length: 24 }, (_, idx) => {
                  const angle = (idx * 15 * Math.PI) / 180;
                  const r1 = idx % 3 === 0 ? 350 : 358;
                  const r2 = 374;
                  const x1 = 450 + Math.cos(angle) * r1;
                  const y1 = 450 + Math.sin(angle) * r1;
                  const x2 = 450 + Math.cos(angle) * r2;
                  const y2 = 450 + Math.sin(angle) * r2;
                  return (
                    <line
                      key={idx}
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke={idx % 6 === 0 ? '#D49B54' : '#5E4438'}
                      strokeWidth={idx % 6 === 0 ? '1.6' : '0.9'}
                    />
                  );
                })}
                {/* Octagonal Devil's Piece Frame */}
                <polygon
                  points="318,132 582,132 768,318 768,582 582,768 318,768 132,582 132,318"
                  fill="none"
                  stroke="#7D5645"
                  strokeWidth="1.1"
                />
              </g>

              {/* Counter-rotating inner Piece diamond star */}
              <g className="dp-spin-ccw">
                <polygon
                  points="450,188 712,450 450,712 188,450"
                  fill="none"
                  stroke="url(#dp-bronze-stroke)"
                  strokeWidth="1.2"
                />
                <rect
                  x="265"
                  y="265"
                  width="370"
                  height="370"
                  fill="none"
                  stroke="#533B31"
                  strokeWidth="0.9"
                  strokeDasharray="4 6"
                />
                <circle
                  cx="450"
                  cy="450"
                  r="192"
                  fill="none"
                  stroke="#8C5944"
                  strokeWidth="1"
                />
                {/* 4 Cardinal Piece Diamond Nodes */}
                {[
                  [450, 188],
                  [712, 450],
                  [450, 712],
                  [188, 450],
                ].map(([cx, cy], i) => (
                  <polygon
                    key={i}
                    points={`${cx},${cy - 8} ${cx + 8},${cy} ${cx},${cy + 8} ${cx - 8},${cy}`}
                    fill="#140D0B"
                    stroke="#D49B54"
                    strokeWidth="1.2"
                  />
                ))}
              </g>
            </svg>
          </div>

          {/* 5. Floating Faceted Devil's Plan Piece Silhouettes */}
          <div className={intense ? 'opacity-100' : 'opacity-45'}>
            {FLOATING_PIECES.map((piece) => (
              <svg
                key={piece.id}
                viewBox="0 0 64 64"
                width={piece.size}
                height={piece.size}
                className="dp-piece-float absolute"
                style={{
                  left: piece.left,
                  top: piece.top,
                  animationDelay: piece.delay,
                  animationDuration: piece.duration,
                }}
                aria-hidden="true"
              >
                {/* Outer octagonal Piece bevel */}
                <polygon
                  points="20,4 44,4 60,20 60,44 44,60 20,60 4,44 4,20"
                  fill={piece.tone}
                  fillOpacity="0.06"
                  stroke={piece.tone}
                  strokeOpacity="0.55"
                  strokeWidth="1.2"
                />
                {/* Inner diamond facet */}
                <polygon
                  points="32,12 52,32 32,52 12,32"
                  fill="none"
                  stroke={piece.tone}
                  strokeOpacity="0.45"
                  strokeWidth="1"
                />
                <polygon
                  points="32,23 41,32 32,41 23,32"
                  fill={piece.tone}
                  fillOpacity="0.22"
                />
              </svg>
            ))}
          </div>

          {/* 6. Orthogonal Topological Light Traces (Color Link × Devil's Plan) */}
          <div className={intense ? 'opacity-90' : 'opacity-40'}>
            <div
              className="dp-trace-h absolute top-[22%] left-0 h-[1.5px] w-44"
              style={{
                background:
                  'linear-gradient(90deg, transparent 0%, rgba(212, 155, 84, 0.55) 60%, rgba(245, 224, 184, 0.9) 100%)',
                animationDelay: '-1.5s',
                animationDuration: '12s',
              }}
            />
            <div
              className="dp-trace-h absolute top-[74%] left-0 h-[1.5px] w-56"
              style={{
                background:
                  'linear-gradient(90deg, transparent 0%, rgba(198, 96, 79, 0.55) 65%, rgba(245, 169, 154, 0.85) 100%)',
                animationDelay: '-6.5s',
                animationDuration: '14s',
              }}
            />
            <div
              className="dp-trace-v absolute left-[18%] top-0 w-[1.5px] h-40"
              style={{
                background:
                  'linear-gradient(180deg, transparent 0%, rgba(83, 182, 178, 0.45) 65%, rgba(162, 232, 229, 0.8) 100%)',
                animationDelay: '-3.2s',
                animationDuration: '15s',
              }}
            />
            <div
              className="dp-trace-v absolute left-[82%] top-0 w-[1.5px] h-44"
              style={{
                background:
                  'linear-gradient(180deg, transparent 0%, rgba(212, 155, 84, 0.45) 65%, rgba(245, 224, 184, 0.85) 100%)',
                animationDelay: '-9.4s',
                animationDuration: '13.5s',
              }}
            />
          </div>

          {/* 7. Rising Chamber Ember Motes */}
          <div className={intense ? 'opacity-90' : 'opacity-45'}>
            {CHAMBER_EMBERS.map((mote) => (
              <span
                key={mote.id}
                className="dp-ember-rise absolute block"
                style={{
                  left: mote.left,
                  top: mote.top,
                  width: mote.size,
                  height: mote.size,
                  backgroundColor: mote.color,
                  boxShadow: `0 0 8px ${mote.color}`,
                  animationDelay: mote.delay,
                  animationDuration: mote.duration,
                }}
              />
            ))}
          </div>
        </>
      )}

      {/* 8. Deep Obsidian Studio Vignette & Subtle Top/Bottom Rim Shadows */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 45%, transparent 46%, rgba(5, 3, 3, 0.78) 100%)',
        }}
      />
    </div>
  );
};

export const BalatroFXOverlay: React.FC<BalatroOverlayProps> = ({
  enabled,
  callouts,
  burstTrigger,
  challengeFlashTrigger,
}) => {
  const [particles, setParticles] = useState<Particle[]>([]);
  const [flashActive, setFlashActive] = useState(false);

  useEffect(() => {
    if (!enabled || !burstTrigger) return;
    const count = burstTrigger.count ?? 14;
    const batch: Particle[] = Array.from({ length: count }, (_, idx) => {
      const angle = (Math.PI * 2 * idx) / count + (Math.random() - 0.5) * 0.4;
      const dist = 55 + Math.random() * 135;
      return {
        id: burstTrigger.id * 100 + idx,
        x: 50 + (Math.random() - 0.5) * 6,
        y: 45 + (Math.random() - 0.5) * 6,
        dx: Math.cos(angle) * dist,
        dy: Math.sin(angle) * dist - 18,
        size: 5 + Math.floor(Math.random() * 6),
        color: burstTrigger.color,
        rotate: Math.random() * 220 - 110,
        shape: idx % 3 === 0 ? 'PIECE' : 'DIAMOND',
      };
    });
    setParticles((prev) => [...prev.slice(-30), ...batch]);
    const t = window.setTimeout(() => {
      setParticles((prev) => prev.filter((p) => !batch.some((b) => b.id === p.id)));
    }, 740);
    return () => window.clearTimeout(t);
  }, [burstTrigger, enabled]);

  useEffect(() => {
    if (!enabled || challengeFlashTrigger === 0) return;
    setFlashActive(true);
    const t = window.setTimeout(() => setFlashActive(false), 540);
    return () => window.clearTimeout(t);
  }, [challengeFlashTrigger, enabled]);

  if (!enabled) return null;

  const toneStyles: Record<FloatingCallout['tone'], string> = {
    GOLD: 'bg-[#1D1511]/95 text-[#F2D19B] border-[#D49B54] shadow-[0_12px_32px_rgba(0,0,0,0.7),0_0_26px_rgba(212,155,84,0.28)]',
    CRIMSON:
      'bg-[#26110E]/95 text-[#F6D5CE] border-[#C8604F] shadow-[0_12px_32px_rgba(0,0,0,0.72),0_0_32px_rgba(181,74,58,0.38)]',
    EMERALD:
      'bg-[#101C17]/95 text-[#B4E5C8] border-[#4E9F72] shadow-[0_12px_32px_rgba(0,0,0,0.7),0_0_24px_rgba(78,159,114,0.26)]',
    CYAN: 'bg-[#101A1B]/95 text-[#BBE6E5] border-[#4E9F9E] shadow-[0_12px_32px_rgba(0,0,0,0.7),0_0_24px_rgba(78,159,158,0.26)]',
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
      <AnimatePresence>
        {flashActive && (
          <>
            <motion.div
              initial={{ opacity: 0.55 }}
              animate={{ opacity: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.52, ease: 'easeOut' }}
              className="absolute inset-0 border-[8px] border-[#C85A48]/80 bg-[#9E3E30]/16"
            />
            {/* Dramatic Devil's Plan octagonal shockwave on "不可能!" challenge */}
            <motion.div
              initial={{ opacity: 0.7, scale: 0.35, rotate: 0 }}
              animate={{ opacity: 0, scale: 2.1, rotate: 24 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.52, ease: [0.16, 1, 0.3, 1] }}
              className="absolute inset-0 flex items-center justify-center"
            >
              <svg viewBox="0 0 200 200" className="w-72 h-72" aria-hidden="true">
                <polygon
                  points="62,8 138,8 192,62 192,138 138,192 62,192 8,138 8,62"
                  fill="none"
                  stroke="#E26F5A"
                  strokeWidth="2.5"
                />
                <polygon
                  points="100,20 180,100 100,180 20,100"
                  fill="none"
                  stroke="#ECC083"
                  strokeWidth="1.5"
                />
              </svg>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {particles.map((p) => (
        <motion.div
          key={p.id}
          initial={{
            left: `${p.x}%`,
            top: `${p.y}%`,
            opacity: 1,
            scale: 1.15,
            rotate: 0,
            x: 0,
            y: 0,
          }}
          animate={{
            opacity: 0,
            scale: 0.2,
            rotate: p.rotate,
            x: p.dx,
            y: p.dy,
          }}
          transition={{ duration: 0.68, ease: [0.16, 1, 0.3, 1] }}
          style={{
            width: p.size,
            height: p.size,
            backgroundColor: p.color,
            boxShadow: `0 0 8px ${p.color}`,
            clipPath:
              p.shape === 'PIECE'
                ? 'polygon(30% 0%, 70% 0%, 100% 30%, 100% 70%, 70% 100%, 30% 100%, 0% 70%, 0% 30%)'
                : undefined,
          }}
          className={`absolute ${p.shape === 'DIAMOND' ? 'rotate-45' : ''} border border-[#0D0A09]/65`}
        />
      ))}

      <div className="absolute inset-x-0 top-[16%] flex flex-col items-center gap-2">
        <AnimatePresence>
          {callouts.map((c) => (
            <motion.div
              key={c.id}
              initial={{ opacity: 0, y: 18, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -28, scale: 0.94 }}
              transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
              className={`px-5 py-2.5 rounded-[4px] border backdrop-blur-md font-display font-bold tracking-wide text-sm sm:text-base flex items-center gap-2 ${toneStyles[c.tone]}`}
            >
              <span className="text-[11px] opacity-85" aria-hidden="true">
                ◆
              </span>
              <span>{c.text}</span>
              {c.subtext && (
                <span className="ml-1 text-xs font-mono-tabular opacity-85">
                  {c.subtext}
                </span>
              )}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
};
