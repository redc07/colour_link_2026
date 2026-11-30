import React, { useEffect, useRef, useState } from 'react';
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
}

interface BalatroOverlayProps {
  enabled: boolean;
  callouts: FloatingCallout[];
  burstTrigger: { id: number; color: string; count?: number } | null;
  challengeFlashTrigger: number;
}

/**
 * Balatro-inspired swirling plasma vortex canvas + CRT scanline & phosphor aperture grille.
 */
export const BalatroAmbientLayer: React.FC<{ enabled: boolean; intense?: boolean }> = ({
  enabled,
  intense = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!enabled) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = 160;
    const h = 90;
    canvas.width = w;
    canvas.height = h;
    const imgData = ctx.createImageData(w, h);
    const data = imgData.data;

    let rafId = 0;
    let start = performance.now();
    let lastDraw = 0;

    // Respect prefers-reduced-motion by rendering a single static swirl frame
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const renderFrame = (now: number) => {
      if (!reducedMotion && now - lastDraw < 45) {
        rafId = window.requestAnimationFrame(renderFrame);
        return;
      }
      lastDraw = now;
      const t = ((now - start) * 0.00055) + 12.0;

      // Balatro swirling domain-warped bands in crimson / deep teal / midnight obsidian
      for (let y = 0; y < h; y++) {
        const ny = (y / h - 0.5) * 2.0;
        for (let x = 0; x < w; x++) {
          const nx = ((x / w - 0.5) * 2.0) * (w / h);
          const r = Math.sqrt(nx * nx + ny * ny);
          const angle = Math.atan2(ny, nx);

          // Swirl warp
          const swirl = angle + r * 2.4 - t * 0.65;
          const vx = nx + Math.cos(swirl) * 0.48 + Math.sin(ny * 2.5 + t) * 0.22;
          const vy = ny + Math.sin(swirl) * 0.48 + Math.cos(nx * 2.5 - t) * 0.22;

          const wave1 = Math.sin(vx * 3.1 + Math.cos(vy * 2.7 + t * 0.8));
          const wave2 = Math.cos(vy * 3.4 - Math.sin(vx * 2.3 - t * 0.6));
          const band = (wave1 + wave2) * 0.5;

          // Quantize slightly for subtle retro contour bands like Balatro
          const q = Math.floor((band + 1) * 4.5) / 4.5 - 1;
          const mix = intense ? 1.0 : 0.72;

          let red = 11;
          let green = 18;
          let blue = 29;

          if (q > 0.22) {
            // Warm Balatro crimson-ruby swirl
            const f = Math.min(1, (q - 0.22) * 1.35) * mix;
            red = Math.round(11 + f * 112);
            green = Math.round(18 + f * 12);
            blue = Math.round(29 + f * 24);
          } else if (q < -0.18) {
            // Deep Balatro emerald-teal swirl
            const f = Math.min(1, (-0.18 - q) * 1.3) * mix;
            red = Math.round(11 + f * 8);
            green = Math.round(18 + f * 62);
            blue = Math.round(29 + f * 68);
          } else {
            // Midnight navy transition
            const f = (0.22 - Math.abs(q)) * 1.5 * mix;
            red = Math.round(11 + f * 14);
            green = Math.round(18 + f * 20);
            blue = Math.round(29 + f * 42);
          }

          const idx = (y * w + x) * 4;
          data[idx] = red;
          data[idx + 1] = green;
          data[idx + 2] = blue;
          data[idx + 3] = 255;
        }
      }

      ctx.putImageData(imgData, 0, 0);
      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    rafId = window.requestAnimationFrame(renderFrame);
    return () => window.cancelAnimationFrame(rafId);
  }, [enabled, intense]);

  if (!enabled) return null;

  return (
    <>
      {/* Animated Balatro Vortex Backdrop */}
      <canvas
        ref={canvasRef}
        className="pointer-events-none fixed inset-0 z-0 w-full h-full object-cover opacity-90"
        style={{ imageRendering: 'auto' }}
      />

      {/* CRT Scanline & RGB Subpixel Mask + Curved Screen Vignette */}
      <div className="pointer-events-none fixed inset-0 z-30 overflow-hidden">
        {/* Crisp CRT horizontal scanlines */}
        <div
          className="absolute inset-0 opacity-[0.14]"
          style={{
            backgroundImage:
              'repeating-linear-gradient(0deg, rgba(0,0,0,0.65) 0px, rgba(0,0,0,0.65) 1px, transparent 1px, transparent 3px)',
          }}
        />
        {/* Subtle vertical RGB phosphor grille */}
        <div
          className="absolute inset-0 opacity-[0.04]"
          style={{
            backgroundImage:
              'repeating-linear-gradient(90deg, rgba(255,60,60,0.4) 0px, rgba(60,255,140,0.4) 1px, rgba(80,160,255,0.4) 2px, transparent 3px)',
          }}
        />
        {/* Deep CRT corner vignette */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 48%, transparent 50%, rgba(4, 7, 14, 0.72) 100%)',
          }}
        />
      </div>
    </>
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
    const count = burstTrigger.count ?? 18;
    const batch: Particle[] = Array.from({ length: count }, (_, idx) => {
      const angle = (Math.PI * 2 * idx) / count + (Math.random() - 0.5) * 0.4;
      const dist = 60 + Math.random() * 140;
      return {
        id: burstTrigger.id * 100 + idx,
        x: 50 + (Math.random() - 0.5) * 8,
        y: 45 + (Math.random() - 0.5) * 8,
        dx: Math.cos(angle) * dist,
        dy: Math.sin(angle) * dist - 20,
        size: 6 + Math.floor(Math.random() * 7),
        color: burstTrigger.color,
        rotate: Math.random() * 240 - 120,
      };
    });
    setParticles((prev) => [...prev.slice(-36), ...batch]);
    const t = window.setTimeout(() => {
      setParticles((prev) => prev.filter((p) => !batch.some((b) => b.id === p.id)));
    }, 750);
    return () => window.clearTimeout(t);
  }, [burstTrigger, enabled]);

  useEffect(() => {
    if (!enabled || challengeFlashTrigger === 0) return;
    setFlashActive(true);
    const t = window.setTimeout(() => setFlashActive(false), 450);
    return () => window.clearTimeout(t);
  }, [challengeFlashTrigger, enabled]);

  if (!enabled) return null;

  const toneStyles: Record<FloatingCallout['tone'], string> = {
    GOLD: 'bg-amber-500 text-slate-950 border-amber-200 shadow-[0_6px_0_#92400E,0_12px_28px_rgba(245,158,11,0.5)]',
    CRIMSON:
      'bg-[#FE5F55] text-white border-rose-200 shadow-[0_6px_0_#881337,0_12px_32px_rgba(225,29,72,0.55)]',
    EMERALD:
      'bg-[#35A86E] text-slate-950 border-emerald-200 shadow-[0_6px_0_#065F46,0_12px_28px_rgba(16,185,129,0.5)]',
    CYAN: 'bg-[#009DFF] text-slate-950 border-sky-100 shadow-[0_6px_0_#075985,0_12px_24px_rgba(56,189,248,0.45)]',
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
      <AnimatePresence>
        {flashActive && (
          <motion.div
            initial={{ opacity: 0.55 }}
            animate={{ opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.45, ease: 'easeOut' }}
            className="absolute inset-0 border-[12px] border-[#FE5F55]/80 bg-rose-600/15"
          />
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
          }}
          className="absolute rounded-[2px] border border-slate-950/60"
        />
      ))}

      <div className="absolute inset-x-0 top-[18%] flex flex-col items-center gap-2">
        <AnimatePresence>
          {callouts.map((c) => (
            <motion.div
              key={c.id}
              initial={{ opacity: 0, y: 24, scale: 0.6, rotate: -6 }}
              animate={{ opacity: 1, y: -12, scale: 1.05, rotate: -2 }}
              exit={{ opacity: 0, y: -56, scale: 0.88, rotate: 2 }}
              transition={{ type: 'spring', stiffness: 420, damping: 20 }}
              className={`px-5 py-2 rounded-xl border-2 font-pixel font-bold text-base sm:text-xl ${toneStyles[c.tone]}`}
            >
              <span>{c.text}</span>
              {c.subtext && (
                <span className="ml-2 text-xs sm:text-sm font-mono-tabular opacity-90">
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
