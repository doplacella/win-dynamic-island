import React, { useEffect, useRef, useState } from "react";
import { WeatherCondition } from "../../../types/plugins";

interface WeatherShaderCanvasProps {
  condition: WeatherCondition;
  isDay: boolean;
  animationsEnabled?: boolean;
  roundedClassName?: string;
}

const VERT_SRC = `#version 300 es
in vec2 a_pos;
void main() {
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const FRAG_SRC = `#version 300 es
precision mediump float;
uniform vec2 u_res;
uniform float u_time;
uniform int u_cond;
uniform float u_isDay;
uniform float u_isDark;
out vec4 fragColor;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = rot * p * 2.02;
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 uv = gl_FragCoord.xy / max(u_res, vec2(1.0));
  vec2 p = vec2(uv.x * (u_res.x / max(u_res.y, 1.0)), uv.y);
  float t = u_time;

  vec3 col = vec3(0.0);
  float alpha = 1.0;

  if (u_cond == 0) {
    // Clear
    if (u_isDay > 0.5) {
      vec3 top = mix(vec3(0.28, 0.68, 0.96), vec3(0.08, 0.30, 0.56), u_isDark);
      vec3 bot = mix(vec3(0.98, 0.86, 0.66), vec3(0.24, 0.28, 0.42), u_isDark);
      col = mix(bot, top, smoothstep(0.0, 1.0, uv.y));
      vec2 sunPos = vec2(u_res.x / max(u_res.y, 1.0) * 0.86, 0.88);
      float d = length(p - sunPos);
      float pulse = 0.92 + 0.08 * sin(t * 0.8);
      float glow = exp(-d * 1.9) * pulse;
      col += vec3(1.0, 0.84, 0.48) * glow * mix(0.62, 0.46, u_isDark);
      float haze = fbm(p * 1.8 + vec2(t * 0.03, 0.0));
      col += vec3(1.0, 0.96, 0.88) * haze * mix(0.10, 0.06, u_isDark);
      alpha = mix(0.42, 0.52, u_isDark);
    } else {
      vec3 top = vec3(0.04, 0.06, 0.16);
      vec3 bot = vec3(0.09, 0.12, 0.26);
      col = mix(bot, top, uv.y);
      float neb = fbm(p * 2.1 + vec2(t * 0.025, -t * 0.012));
      col += mix(vec3(0.10, 0.14, 0.34), vec3(0.22, 0.18, 0.48), neb) * smoothstep(0.32, 0.82, neb) * 0.55;
      float aurora = sin(uv.x * 4.5 + t * 0.25 + neb * 2.2) * 0.5 + 0.5;
      col += vec3(0.14, 0.34, 0.58) * aurora * smoothstep(0.35, 0.95, uv.y) * 0.16;
      alpha = 0.82;
    }
  } else if (u_cond == 1) {
    // Partly cloudy
    vec3 skyA = mix(vec3(0.36, 0.68, 0.92), vec3(0.09, 0.16, 0.28), u_isDark);
    vec3 skyB = mix(vec3(0.92, 0.87, 0.78), vec3(0.18, 0.20, 0.28), u_isDark);
    col = mix(skyB, skyA, uv.y);
    float c1 = fbm(p * 2.1 + vec2(-t * 0.055, 0.0));
    float c2 = fbm(p * 3.6 + vec2(-t * 0.085, 2.4));
    float cloud = smoothstep(0.42, 0.78, c1 * 0.7 + c2 * 0.3);
    vec3 cCol = mix(vec3(0.98, 0.98, 1.0), vec3(0.55, 0.62, 0.74), u_isDark);
    col = mix(col, cCol, cloud * 0.52);
    if (u_isDay > 0.5) {
      vec2 sunPos = vec2(u_res.x / max(u_res.y, 1.0) * 0.84, 0.84);
      col += vec3(1.0, 0.86, 0.55) * exp(-length(p - sunPos) * 2.4) * mix(0.28, 0.18, u_isDark);
    }
    alpha = mix(0.38, 0.62, u_isDark);
  } else if (u_cond == 2 || u_cond == 3) {
    // Cloudy / Fog
    vec3 baseA = mix(vec3(0.62, 0.66, 0.72), vec3(0.13, 0.15, 0.20), u_isDark);
    vec3 baseB = mix(vec3(0.76, 0.79, 0.84), vec3(0.20, 0.22, 0.28), u_isDark);
    float speed = (u_cond == 3) ? 0.04 : 0.065;
    float mist = fbm(vec2(p.x * 1.4 - t * speed, p.y * 2.8 + t * 0.01));
    float mist2 = fbm(vec2(p.x * 2.4 - t * (speed * 1.5), p.y * 4.2));
    col = mix(baseA, baseB, smoothstep(0.25, 0.78, mist * 0.65 + mist2 * 0.35));
    alpha = mix(0.36, 0.65, u_isDark);
  } else if (u_cond == 4) {
    // Rain
    vec3 top = mix(vec3(0.22, 0.34, 0.48), vec3(0.07, 0.14, 0.24), u_isDark);
    vec3 bot = mix(vec3(0.42, 0.52, 0.64), vec3(0.10, 0.20, 0.32), u_isDark);
    float c = fbm(p * 2.4 + vec2(-t * 0.09, t * 0.04));
    col = mix(bot, top, uv.y) + vec3(0.10, 0.20, 0.34) * (c - 0.4) * 0.5;
    alpha = mix(0.40, 0.68, u_isDark);
  } else if (u_cond == 5) {
    // Snow
    vec3 top = mix(vec3(0.54, 0.72, 0.90), vec3(0.08, 0.16, 0.28), u_isDark);
    vec3 bot = mix(vec3(0.86, 0.92, 0.98), vec3(0.16, 0.24, 0.38), u_isDark);
    float fl = fbm(p * 2.2 + vec2(-t * 0.035, t * 0.05));
    col = mix(bot, top, uv.y) + vec3(0.16, 0.24, 0.32) * (fl - 0.45) * 0.45;
    alpha = mix(0.42, 0.68, u_isDark);
  } else {
    // Storm
    vec3 top = mix(vec3(0.16, 0.16, 0.28), vec3(0.07, 0.06, 0.16), u_isDark);
    vec3 bot = mix(vec3(0.28, 0.26, 0.40), vec3(0.14, 0.10, 0.24), u_isDark);
    float c = fbm(p * 2.8 + vec2(-t * 0.13, t * 0.03));
    col = mix(bot, top, uv.y) + vec3(0.16, 0.11, 0.28) * smoothstep(0.35, 0.85, c) * 0.65;
    alpha = mix(0.50, 0.78, u_isDark);
  }

  fragColor = vec4(col, alpha);
}
`;

function conditionToInt(c: WeatherCondition): number {
  switch (c) {
    case "clear":
      return 0;
    case "partly-cloudy":
      return 1;
    case "cloudy":
      return 2;
    case "fog":
      return 3;
    case "rain":
      return 4;
    case "snow":
      return 5;
    case "storm":
      return 6;
    default:
      return 2;
  }
}

function compileShader(
  gl: WebGL2RenderingContext,
  type: number,
  source: string
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

interface RainDrop {
  x: number;
  y: number;
  depth: number;
  speed: number;
  len: number;
}

interface Splash {
  x: number;
  y: number;
  r: number;
  alpha: number;
}

interface SnowFlake {
  x: number;
  y: number;
  depth: number;
  speed: number;
  phase: number;
  radius: number;
}

interface StarDot {
  x: number;
  y: number;
  r: number;
  phase: number;
  speed: number;
  warm: boolean;
}

interface BokehMote {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  phase: number;
}

interface CloudPuff {
  x: number;
  y: number;
  rx: number;
  ry: number;
  speed: number;
  alpha: number;
}

export const WeatherShaderCanvas: React.FC<WeatherShaderCanvasProps> = ({
  condition,
  isDay,
  animationsEnabled = true,
  roundedClassName = "rounded-xl",
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const glCanvasRef = useRef<HTMLCanvasElement>(null);
  const fxCanvasRef = useRef<HTMLCanvasElement>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    const fxCanvas = fxCanvasRef.current;
    if (!container || !fxCanvas) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
    const shouldAnimate = animationsEnabled && !prefersReduced;

    const readIsDark = () => {
      if (container.closest(".wdi-surface-dark")) return true;
      if (container.closest(".wdi-surface-light")) return false;
      return document.documentElement.classList.contains("dark");
    };
    let isDark = readIsDark();

    const themeObserver = new MutationObserver(() => {
      isDark = readIsDark();
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    const surfaceParent =
      container.closest(".wdi-surface-dark, .wdi-surface-light") ??
      container.parentElement;
    if (surfaceParent) {
      themeObserver.observe(surfaceParent, {
        attributes: true,
        attributeFilter: ["class"],
      });
    }

    // --- Initialize WebGL2 procedural atmospheric sky shader (best-effort) ---
    let gl: WebGL2RenderingContext | null = null;
    let glProgram: WebGLProgram | null = null;
    let glBuffer: WebGLBuffer | null = null;
    let uResLoc: WebGLUniformLocation | null = null;
    let uTimeLoc: WebGLUniformLocation | null = null;
    let uCondLoc: WebGLUniformLocation | null = null;
    let uIsDayLoc: WebGLUniformLocation | null = null;
    let uIsDarkLoc: WebGLUniformLocation | null = null;
    let glLost = false;

    const glCanvas = glCanvasRef.current;
    const onContextLost = (e: Event) => {
      e.preventDefault();
      glLost = true;
      setWebglFailed(true);
    };

    if (glCanvas && !webglFailed) {
      try {
        const ctx = glCanvas.getContext("webgl2", {
          alpha: true,
          antialias: false,
          depth: false,
          stencil: false,
          powerPreference: "low-power",
          preserveDrawingBuffer: false,
        });
        if (ctx) {
          glCanvas.addEventListener("webglcontextlost", onContextLost, false);
          const vs = compileShader(ctx, ctx.VERTEX_SHADER, VERT_SRC);
          const fs = compileShader(ctx, ctx.FRAGMENT_SHADER, FRAG_SRC);
          if (vs && fs) {
            const prog = ctx.createProgram();
            if (prog) {
              ctx.attachShader(prog, vs);
              ctx.attachShader(prog, fs);
              ctx.linkProgram(prog);
              if (ctx.getProgramParameter(prog, ctx.LINK_STATUS)) {
                gl = ctx;
                glProgram = prog;
                const posLoc = ctx.getAttribLocation(prog, "a_pos");
                glBuffer = ctx.createBuffer();
                ctx.bindBuffer(ctx.ARRAY_BUFFER, glBuffer);
                ctx.bufferData(
                  ctx.ARRAY_BUFFER,
                  new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
                  ctx.STATIC_DRAW
                );
                ctx.enableVertexAttribArray(posLoc);
                ctx.vertexAttribPointer(posLoc, 2, ctx.FLOAT, false, 0, 0);
                uResLoc = ctx.getUniformLocation(prog, "u_res");
                uTimeLoc = ctx.getUniformLocation(prog, "u_time");
                uCondLoc = ctx.getUniformLocation(prog, "u_cond");
                uIsDayLoc = ctx.getUniformLocation(prog, "u_isDay");
                uIsDarkLoc = ctx.getUniformLocation(prog, "u_isDark");
              } else {
                ctx.deleteProgram(prog);
              }
            }
            ctx.deleteShader(vs);
            ctx.deleteShader(fs);
          }
        }
        if (!gl) {
          setWebglFailed(true);
        }
      } catch {
        setWebglFailed(true);
      }
    }

    const fxCtx = fxCanvas.getContext("2d");
    let width = 220;
    let height = 110;
    let dpr = Math.min(2, window.devicePixelRatio || 1);

    let rainDrops: RainDrop[] = [];
    let splashes: Splash[] = [];
    let snowFlakes: SnowFlake[] = [];
    let stars: StarDot[] = [];
    let bokeh: BokehMote[] = [];
    let clouds: CloudPuff[] = [];

    const seedParticles = () => {
      const areaFactor = Math.max(1, Math.min(2.6, (width * height) / 24000));
      const rainCount = Math.round((condition === "storm" ? 38 : 26) * areaFactor);
      rainDrops = Array.from({ length: rainCount }, (_, i) => {
        const depth = 0.4 + ((i * 37) % 100) / 165;
        return {
          x: Math.random() * (width + 60) - 30,
          y: Math.random() * height,
          depth,
          speed: (condition === "storm" ? 290 : 210) * (0.65 + depth * 0.7),
          len: (condition === "storm" ? 13 : 9.5) * (0.6 + depth * 0.8),
        };
      });
      splashes = [];

      const snowCount = Math.round(24 * areaFactor);
      snowFlakes = Array.from({ length: snowCount }, (_, i) => {
        const depth = 0.35 + ((i * 29) % 100) / 150;
        return {
          x: Math.random() * width,
          y: Math.random() * height,
          depth,
          speed: 18 + depth * 28,
          phase: Math.random() * Math.PI * 2,
          radius: 0.9 + depth * 1.6,
        };
      });

      const starCount = Math.round(32 * areaFactor);
      stars = Array.from({ length: starCount }, (_, i) => ({
        x: Math.random() * width,
        y: Math.random() * height * 0.88,
        r: 0.55 + (i % 4 === 0 ? 0.9 : 0.45) * Math.random(),
        phase: Math.random() * Math.PI * 2,
        speed: 1.4 + Math.random() * 2.1,
        warm: i % 5 === 0,
      }));

      bokeh = Array.from({ length: 10 }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        r: 3 + Math.random() * 8,
        vx: (Math.random() - 0.35) * 6,
        vy: -3 - Math.random() * 5,
        phase: Math.random() * Math.PI * 2,
      }));

      clouds = Array.from({ length: 6 }, (_, i) => ({
        x: (i / 6) * (width + 120) - 60,
        y: height * (0.16 + (i % 3) * 0.28),
        rx: 42 + (i % 3) * 26,
        ry: 15 + (i % 2) * 9,
        speed: (condition === "fog" ? 5 : 8) + (i % 3) * 4,
        alpha: condition === "fog" ? 0.14 : 0.16,
      }));
    };

    const resize = () => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      width = rect.width;
      height = rect.height;
      dpr = Math.min(2, window.devicePixelRatio || 1);

      fxCanvas.width = Math.max(1, Math.round(width * dpr));
      fxCanvas.height = Math.max(1, Math.round(height * dpr));
      if (fxCtx) {
        fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }

      if (gl && glCanvas && !glLost) {
        // Half-resolution shader canvas keeps GPU load minimal while gradients stay silky smooth
        const glW = Math.max(16, Math.round(width * 0.65));
        const glH = Math.max(16, Math.round(height * 0.65));
        glCanvas.width = glW;
        glCanvas.height = glH;
        gl.viewport(0, 0, glW, glH);
      }

      seedParticles();
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    const condInt = conditionToInt(condition);
    let lightningTimer = 2.6;
    let lightningFlash = 0;
    let lightningBoltX = 0.5;
    let shootingStarTimer = 4.2;
    let shootingStar: { x: number; y: number; life: number } | null = null;
    let lastTs = performance.now();
    let elapsed = 0;
    let rafId = 0;
    let stopped = false;

    const renderFrame = (dt: number) => {
      elapsed += dt;

      // 1. WebGL2 atmospheric sky
      if (gl && glProgram && glCanvas && !glLost) {
        gl.useProgram(glProgram);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.uniform2f(uResLoc, glCanvas.width, glCanvas.height);
        gl.uniform1f(uTimeLoc, elapsed);
        gl.uniform1i(uCondLoc, condInt);
        gl.uniform1f(uIsDayLoc, isDay ? 1.0 : 0.0);
        gl.uniform1f(uIsDarkLoc, isDark ? 1.0 : 0.0);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }

      // 2. Canvas 2D particles & volumetric lighting
      if (!fxCtx) return;
      fxCtx.clearRect(0, 0, width, height);

      if (condition === "clear" && isDay) {
        // Soft rotating volumetric sun rays from top-right
        fxCtx.save();
        const ox = width * 0.9;
        const oy = height * 0.04;
        for (let i = 0; i < 4; i++) {
          const angle = 2.25 + i * 0.24 + Math.sin(elapsed * 0.35 + i) * 0.04;
          const rayLen = Math.max(width, height) * 1.15;
          const spread = 0.085;
          const grad = fxCtx.createLinearGradient(
            ox,
            oy,
            ox + Math.cos(angle) * rayLen,
            oy + Math.sin(angle) * rayLen
          );
          grad.addColorStop(0, isDark ? "rgba(253,224,71,0.16)" : "rgba(254,240,138,0.34)");
          grad.addColorStop(1, "rgba(253,224,71,0)");
          fxCtx.fillStyle = grad;
          fxCtx.beginPath();
          fxCtx.moveTo(ox, oy);
          fxCtx.lineTo(
            ox + Math.cos(angle - spread) * rayLen,
            oy + Math.sin(angle - spread) * rayLen
          );
          fxCtx.lineTo(
            ox + Math.cos(angle + spread) * rayLen,
            oy + Math.sin(angle + spread) * rayLen
          );
          fxCtx.closePath();
          fxCtx.fill();
        }
        fxCtx.restore();

        // Drifting golden bokeh motes
        for (const m of bokeh) {
          m.x += m.vx * dt;
          m.y += m.vy * dt;
          if (m.y + m.r < 0) {
            m.y = height + m.r;
            m.x = Math.random() * width;
          }
          if (m.x < -m.r) m.x = width + m.r;
          if (m.x > width + m.r) m.x = -m.r;
          const a = (0.12 + 0.1 * Math.sin(elapsed * 1.3 + m.phase)) * (isDark ? 0.75 : 1.0);
          fxCtx.fillStyle = `rgba(255, 244, 196, ${a.toFixed(3)})`;
          fxCtx.beginPath();
          fxCtx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
          fxCtx.fill();
        }
      } else if (condition === "clear" && !isDay) {
        // Twinkling multi-temp starfield
        for (const s of stars) {
          const twinkle = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(elapsed * s.speed + s.phase));
          fxCtx.fillStyle = s.warm
            ? `rgba(255, 232, 196, ${twinkle.toFixed(3)})`
            : `rgba(224, 236, 255, ${twinkle.toFixed(3)})`;
          fxCtx.beginPath();
          fxCtx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
          fxCtx.fill();
        }

        // Occasional delicate shooting star
        shootingStarTimer -= dt;
        if (shootingStarTimer <= 0 && !shootingStar && shouldAnimate) {
          shootingStar = {
            x: width * (0.2 + Math.random() * 0.45),
            y: height * (0.06 + Math.random() * 0.28),
            life: 0,
          };
          shootingStarTimer = 5.5 + Math.random() * 5.0;
        }
        if (shootingStar) {
          shootingStar.life += dt;
          const prog = shootingStar.life / 0.75;
          if (prog >= 1) {
            shootingStar = null;
          } else {
            const sx = shootingStar.x + prog * width * 0.42;
            const sy = shootingStar.y + prog * height * 0.32;
            const tail = 34;
            const alpha = Math.sin(prog * Math.PI) * 0.85;
            const sg = fxCtx.createLinearGradient(sx, sy, sx - tail, sy - tail * 0.42);
            sg.addColorStop(0, `rgba(255,255,255,${alpha.toFixed(3)})`);
            sg.addColorStop(1, "rgba(255,255,255,0)");
            fxCtx.strokeStyle = sg;
            fxCtx.lineWidth = 1.3;
            fxCtx.beginPath();
            fxCtx.moveTo(sx, sy);
            fxCtx.lineTo(sx - tail, sy - tail * 0.42);
            fxCtx.stroke();
          }
        }
      } else if (condition === "rain" || condition === "storm") {
        const slope = condition === "storm" ? -0.26 : -0.18;
        fxCtx.lineCap = "round";

        for (const d of rainDrops) {
          d.y += d.speed * dt;
          d.x += d.speed * slope * dt;
          if (d.y > height + 10) {
            if (Math.random() < 0.35 && d.depth > 0.65 && splashes.length < 14) {
              splashes.push({
                x: Math.max(8, Math.min(width - 8, d.x)),
                y: height - 3 - Math.random() * 4,
                r: 1.5,
                alpha: 0.48,
              });
            }
            d.y = -d.len - Math.random() * 20;
            d.x = Math.random() * (width + 60) - 10;
          }
          if (d.x < -30) d.x = width + 20;
          const a = (0.18 + d.depth * 0.46) * (isDark ? 1.0 : 0.78);
          fxCtx.strokeStyle = isDark
            ? `rgba(186, 230, 253, ${a.toFixed(3)})`
            : `rgba(56, 130, 196, ${a.toFixed(3)})`;
          fxCtx.lineWidth = 0.7 + d.depth * 0.8;
          fxCtx.beginPath();
          fxCtx.moveTo(d.x, d.y);
          fxCtx.lineTo(d.x - d.len * slope, d.y - d.len);
          fxCtx.stroke();
        }

        // Subtle expanding splash ripples at the bottom
        for (let i = splashes.length - 1; i >= 0; i--) {
          const sp = splashes[i];
          sp.r += dt * 16;
          sp.alpha -= dt * 1.15;
          if (sp.alpha <= 0) {
            splashes.splice(i, 1);
            continue;
          }
          fxCtx.strokeStyle = isDark
            ? `rgba(224, 242, 254, ${sp.alpha.toFixed(3)})`
            : `rgba(14, 116, 180, ${(sp.alpha * 0.75).toFixed(3)})`;
          fxCtx.lineWidth = 0.8;
          fxCtx.beginPath();
          fxCtx.ellipse(sp.x, sp.y, sp.r, sp.r * 0.28, 0, 0, Math.PI * 2);
          fxCtx.stroke();
        }

        if (condition === "storm") {
          lightningTimer -= dt;
          if (lightningTimer <= 0 && shouldAnimate) {
            lightningFlash = 1.0;
            lightningBoltX = 0.2 + Math.random() * 0.6;
            lightningTimer = 3.8 + Math.random() * 3.4;
          }
          if (lightningFlash > 0.01) {
            const flashAlpha = lightningFlash * 0.28;
            fxCtx.fillStyle = `rgba(254, 243, 199, ${flashAlpha.toFixed(3)})`;
            fxCtx.fillRect(0, 0, width, height);

            if (lightningFlash > 0.55) {
              const bx = width * lightningBoltX;
              fxCtx.strokeStyle = `rgba(254, 249, 195, ${(lightningFlash * 0.55).toFixed(3)})`;
              fxCtx.lineWidth = 1.2;
              fxCtx.beginPath();
              fxCtx.moveTo(bx, 0);
              fxCtx.lineTo(bx - 5, height * 0.22);
              fxCtx.lineTo(bx + 3, height * 0.36);
              fxCtx.lineTo(bx - 6, height * 0.58);
              fxCtx.stroke();
            }
            lightningFlash *= Math.pow(0.06, dt);
          }
        }
      } else if (condition === "snow") {
        for (const f of snowFlakes) {
          f.y += f.speed * dt;
          f.x += Math.sin(elapsed * 1.15 + f.phase) * 14 * dt;
          if (f.y > height + 6) {
            f.y = -6;
            f.x = Math.random() * width;
          }
          if (f.x < -6) f.x = width + 6;
          if (f.x > width + 6) f.x = -6;
          const a = (0.38 + f.depth * 0.52) * (isDark ? 1.0 : 0.88);
          const rg = fxCtx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.radius * 2.1);
          rg.addColorStop(0, `rgba(255,255,255,${a.toFixed(3)})`);
          rg.addColorStop(1, "rgba(255,255,255,0)");
          fxCtx.fillStyle = rg;
          fxCtx.beginPath();
          fxCtx.arc(f.x, f.y, f.radius * 2.1, 0, Math.PI * 2);
          fxCtx.fill();
        }
      } else {
        // Partly cloudy / Cloudy / Fog: silky layered mist puffs
        for (const c of clouds) {
          c.x += c.speed * dt;
          if (c.x - c.rx > width + 24) {
            c.x = -c.rx - 20;
          }
          const rg = fxCtx.createRadialGradient(c.x, c.y, 2, c.x, c.y, c.rx);
          const col = isDark ? "226, 232, 240" : "255, 255, 255";
          rg.addColorStop(0, `rgba(${col}, ${(c.alpha * (isDark ? 0.65 : 1.05)).toFixed(3)})`);
          rg.addColorStop(1, `rgba(${col}, 0)`);
          fxCtx.fillStyle = rg;
          fxCtx.beginPath();
          fxCtx.ellipse(c.x, c.y, c.rx, c.ry, 0, 0, Math.PI * 2);
          fxCtx.fill();
        }
      }
    };

    const tick = (now: number) => {
      if (stopped) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      renderFrame(dt);
      if (shouldAnimate) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    renderFrame(0.016);
    if (shouldAnimate) {
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      stopped = true;
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      themeObserver.disconnect();
      if (glCanvas) {
        glCanvas.removeEventListener("webglcontextlost", onContextLost);
      }
      if (gl && !glLost) {
        if (glBuffer) gl.deleteBuffer(glBuffer);
        if (glProgram) gl.deleteProgram(glProgram);
      }
    };
  }, [condition, isDay, animationsEnabled, webglFailed]);

  const fallbackGradientClass =
    condition === "clear" && isDay
      ? "bg-gradient-to-br from-sky-400/28 via-amber-300/22 to-orange-400/28 dark:from-sky-500/25 dark:via-amber-500/20 dark:to-orange-500/22"
      : condition === "clear" && !isDay
      ? "bg-gradient-to-br from-indigo-950/80 via-slate-900/75 to-blue-950/80"
      : condition === "storm"
      ? "bg-gradient-to-br from-slate-800/55 via-purple-950/45 to-slate-900/60"
      : condition === "rain"
      ? "bg-gradient-to-br from-slate-500/28 via-sky-700/25 to-blue-900/30"
      : condition === "snow"
      ? "bg-gradient-to-br from-sky-300/30 via-cyan-200/22 to-indigo-300/28 dark:from-sky-900/45 dark:via-cyan-900/35 dark:to-indigo-950/45"
      : condition === "partly-cloudy" && isDay
      ? "bg-gradient-to-br from-sky-400/24 via-slate-300/22 to-amber-300/20 dark:from-sky-900/35 dark:via-slate-800/45 dark:to-amber-900/20"
      : "bg-gradient-to-br from-slate-400/25 via-zinc-400/20 to-slate-500/28 dark:from-slate-800/55 dark:via-zinc-800/50 dark:to-slate-900/60";

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden ${roundedClassName} ${
        webglFailed ? fallbackGradientClass : ""
      }`}
    >
      {!webglFailed && (
        <canvas
          ref={glCanvasRef}
          className="absolute inset-0 h-full w-full"
          style={{ width: "100%", height: "100%" }}
        />
      )}
      <canvas
        ref={fxCanvasRef}
        className="absolute inset-0 h-full w-full"
        style={{ width: "100%", height: "100%" }}
      />
      {/* Leggero scrim per garantire contrasto nitido su testo e icone */}
      <div
        className={`absolute inset-0 ${
          condition === "clear" && !isDay
            ? "bg-slate-950/15"
            : "bg-white/10 dark:bg-slate-950/18"
        }`}
      />
    </div>
  );
};
