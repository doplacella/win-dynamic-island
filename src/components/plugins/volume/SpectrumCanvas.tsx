import React, { useEffect, useRef } from "react";

interface SpectrumCanvasProps {
  bands: number[];
  muted: boolean;
  volumePercent: number;
  animationsEnabled?: boolean;
}

const BAR_COUNT = 16;

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  rTop: number,
  rBot: number
) {
  const safeH = Math.max(0, h);
  const rt = Math.min(rTop, w / 2, safeH / 2);
  const rb = Math.min(rBot, w / 2, safeH / 2);
  ctx.beginPath();
  ctx.moveTo(x + rt, y);
  ctx.lineTo(x + w - rt, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rt);
  ctx.lineTo(x + w, y + safeH - rb);
  ctx.quadraticCurveTo(x + w, y + safeH, x + w - rb, y + safeH);
  ctx.lineTo(x + rb, y + safeH);
  ctx.quadraticCurveTo(x, y + safeH, x, y + safeH - rb);
  ctx.lineTo(x, y + rt);
  ctx.quadraticCurveTo(x, y, x + rt, y);
  ctx.closePath();
}

export const SpectrumCanvas: React.FC<SpectrumCanvasProps> = ({
  bands,
  muted,
  volumePercent,
  animationsEnabled = true,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const targetRef = useRef<number[]>(new Array(BAR_COUNT).fill(0));
  const currentRef = useRef<number[]>(new Array(BAR_COUNT).fill(0));
  const peakRef = useRef<number[]>(new Array(BAR_COUNT).fill(0));
  const peakHoldRef = useRef<number[]>(new Array(BAR_COUNT).fill(0));
  const rafRef = useRef<number | null>(null);
  const lastTsRef = useRef<number>(0);
  const drawRef = useRef<() => void>(() => {});

  // Aggiorna array target e risveglia rAF solo quando necessario
  useEffect(() => {
    const next = new Array(BAR_COUNT).fill(0);
    const active = !muted && volumePercent > 0;
    if (active) {
      for (let i = 0; i < BAR_COUNT; i++) {
        const src = bands[i] ?? 0;
        next[i] = Math.max(0, Math.min(100, Number.isFinite(src) ? src : 0));
      }
    }
    targetRef.current = next;

    if (!animationsEnabled) {
      currentRef.current = [...next];
      peakRef.current = [...next];
      peakHoldRef.current.fill(0);
      drawRef.current();
      return;
    }

    if (rafRef.current === null) {
      lastTsRef.current = performance.now();
      rafRef.current = window.requestAnimationFrame(() => drawRef.current());
    }
  }, [bands, muted, volumePercent, animationsEnabled]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let width = 260;
    let height = 46;
    let dpr = Math.min(2, window.devicePixelRatio || 1);

    const readIsDark = () => {
      if (canvas.closest(".wdi-surface-dark")) return true;
      if (canvas.closest(".wdi-surface-light")) return false;
      return document.documentElement.classList.contains("dark");
    };
    let isDark = readIsDark();

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      width = rect.width;
      height = rect.height;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderOnce(false);
    };

    const renderOnce = (advancePhysics: boolean) => {
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.008, (now - lastTsRef.current) / 1000));
      lastTsRef.current = now;

      const cur = currentRef.current;
      const tgt = targetRef.current;
      const peak = peakRef.current;
      const hold = peakHoldRef.current;

      let stillMoving = false;
      const attackK = 1 - Math.pow(0.002, dt); // scattante in salita
      const decayK = 1 - Math.pow(0.08, dt); // morbido in discesa

      if (advancePhysics) {
        for (let i = 0; i < BAR_COUNT; i++) {
          const diff = tgt[i] - cur[i];
          if (Math.abs(diff) > 0.2) {
            cur[i] += diff * (diff > 0 ? attackK : decayK);
            stillMoving = true;
          } else {
            cur[i] = tgt[i];
          }

          if (cur[i] >= peak[i]) {
            peak[i] = cur[i];
            hold[i] = 0.36;
          } else if (hold[i] > 0) {
            hold[i] -= dt;
            if (peak[i] > 1.0) stillMoving = true;
          } else {
            peak[i] = Math.max(0, peak[i] - dt * 52);
            if (peak[i] > 0.4) stillMoving = true;
          }

          if (tgt[i] > 0.2) stillMoving = true;
        }
      }

      ctx.clearRect(0, 0, width, height);

      const baselineY = Math.round(height * 0.74);
      const maxBarH = baselineY - 4;
      const gap = 3;
      const barW = Math.max(3, (width - gap * (BAR_COUNT - 1)) / BAR_COUNT);

      // Linea orizzonte sottile
      ctx.fillStyle = isDark ? "rgba(255,255,255,0.10)" : "rgba(15,23,42,0.10)";
      ctx.fillRect(0, baselineY, width, 1);

      for (let i = 0; i < BAR_COUNT; i++) {
        const level = Math.max(0, Math.min(100, cur[i]));
        const pk = Math.max(0, Math.min(100, peak[i]));
        const x = i * (barW + gap);
        const h = Math.max(2.5, (level / 100) * maxBarH);
        const y = baselineY - h;

        if (level <= 1.8) {
          ctx.fillStyle = isDark ? "rgba(255,255,255,0.14)" : "rgba(100,116,139,0.28)";
          drawRoundedRect(ctx, x, baselineY - 2.5, barW, 2.5, 1.5, 0);
          ctx.fill();
          continue;
        }

        const isHot = level >= 68;
        const grad = ctx.createLinearGradient(0, baselineY, 0, Math.max(2, y));
        if (isHot) {
          grad.addColorStop(0, "#0284c7");
          grad.addColorStop(0.55, "#22d3ee");
          grad.addColorStop(1, "#34d399");
        } else if (level >= 38) {
          grad.addColorStop(0, "#0369a1");
          grad.addColorStop(0.6, "#0ea5e9");
          grad.addColorStop(1, "#67e8f9");
        } else {
          grad.addColorStop(0, "#0284c7");
          grad.addColorStop(1, "#38bdf8");
        }

        ctx.save();
        if (isHot) {
          ctx.shadowColor = "rgba(52, 211, 153, 0.52)";
          ctx.shadowBlur = 7;
        } else if (level >= 40) {
          ctx.shadowColor = "rgba(56, 189, 248, 0.32)";
          ctx.shadowBlur = 4;
        }
        ctx.fillStyle = grad;
        drawRoundedRect(ctx, x, y, barW, h, 2.6, 0.6);
        ctx.fill();
        ctx.restore();

        // Riflesso specchiato morbido sotto la baseline
        const reflMax = height - baselineY - 2;
        const reflH = Math.min(reflMax, h * 0.38);
        if (reflH > 1) {
          const rg = ctx.createLinearGradient(0, baselineY + 1, 0, baselineY + 1 + reflH);
          rg.addColorStop(
            0,
            isHot ? "rgba(52, 211, 153, 0.28)" : "rgba(56, 189, 248, 0.24)"
          );
          rg.addColorStop(1, "rgba(56, 189, 248, 0)");
          ctx.fillStyle = rg;
          drawRoundedRect(ctx, x, baselineY + 1.5, barW, reflH, 0.5, 2);
          ctx.fill();
        }

        // Peak-hold cap luminoso flottante
        if (pk > 6) {
          const py = Math.max(1, baselineY - (pk / 100) * maxBarH - 2.5);
          ctx.fillStyle =
            pk >= 72
              ? isDark
                ? "rgba(167, 243, 208, 0.92)"
                : "rgba(5, 150, 105, 0.88)"
              : isDark
              ? "rgba(186, 230, 253, 0.85)"
              : "rgba(2, 132, 199, 0.82)";
          drawRoundedRect(ctx, x, py, barW, 1.8, 1, 1);
          ctx.fill();
        }
      }

      if (advancePhysics && animationsEnabled && stillMoving) {
        rafRef.current = window.requestAnimationFrame(() => drawRef.current());
      } else {
        rafRef.current = null;
      }
    };

    drawRef.current = () => renderOnce(animationsEnabled);

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const themeObs = new MutationObserver(() => {
      isDark = readIsDark();
      renderOnce(false);
    });
    themeObs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    const surfaceParent = canvas.closest(".wdi-surface-dark, .wdi-surface-light");
    if (surfaceParent) {
      themeObs.observe(surfaceParent, {
        attributes: true,
        attributeFilter: ["class"],
      });
    }

    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      ro.disconnect();
      themeObs.disconnect();
    };
  }, [animationsEnabled]);

  return (
    <canvas
      ref={canvasRef}
      aria-label="Spettro audio in tempo reale"
      className="block h-[46px] w-full"
    />
  );
};
