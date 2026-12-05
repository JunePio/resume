import { state } from './state';

export interface FallbackAtmosphereHandle {
  pause: () => void;
  resume: () => void;
  dispose: () => void;
}

/**
 * 2D 반딧불이 · 상승 불티 캔버스 + 밤숲 SVG 패럴랙스 (2D/모션감소 폴백용)
 */
export function initForestAtmosphere(
  canvas: HTMLCanvasElement | null,
  forestStage: HTMLElement | null,
  candelabraShelf: HTMLElement | null
): FallbackAtmosphereHandle {
  if (!canvas) {
    return { pause: () => {}, resume: () => {}, dispose: () => {} };
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { pause: () => {}, resume: () => {}, dispose: () => {} };
  }

  const prefersReducedMotion =
    Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  let width = 0;
  let height = 0;
  let dpr = 1;
  let rafId: number | null = null;
  let isPaused = false;
  let isDisposed = false;

  const fireflies = Array.from({ length: 34 }, () => ({
    x: Math.random(),
    y: 0.08 + Math.random() * 0.78,
    r: 1.0 + Math.random() * 1.9,
    vx: (Math.random() - 0.5) * 0.00018,
    vy: (Math.random() - 0.5) * 0.00012,
    phase: Math.random() * Math.PI * 2,
    speed: 0.015 + Math.random() * 0.025,
    hue: Math.random() > 0.35 ? '251, 191, 36' : '245, 158, 11',
  }));

  const embers: Array<{
    x: number;
    y: number;
    vx: number;
    vy: number;
    life: number;
    decay: number;
    r: number;
  }> = [];

  const resize = () => {
    const parent = canvas.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = Math.max(300, Math.floor(rect.width));
    height = Math.max(300, Math.floor(rect.height));
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  const maybeSpawnEmber = () => {
    const litIds = Array.from(state.litCandles);
    if (litIds.length === 0 || embers.length > 42) return;
    if (Math.random() > 0.06 * litIds.length) return;

    const pickedId = litIds[Math.floor(Math.random() * litIds.length)];
    const candleBtn = candelabraShelf
      ? candelabraShelf.querySelector(`[data-candle-id="${pickedId}"]`)
      : null;

    let spawnX = width * (0.2 + (pickedId - 1) * 0.15);
    let spawnY = height * 0.65;
    if (candleBtn) {
      const stageRect = canvas.getBoundingClientRect();
      const cRect = candleBtn.getBoundingClientRect();
      spawnX = cRect.left - stageRect.left + cRect.width / 2 + (Math.random() - 0.5) * 10;
      spawnY = cRect.top - stageRect.top + 36;
    }

    embers.push({
      x: spawnX,
      y: spawnY,
      vx: (Math.random() - 0.5) * 0.45,
      vy: -(0.45 + Math.random() * 0.9),
      life: 1,
      decay: 0.01 + Math.random() * 0.012,
      r: 1.0 + Math.random() * 1.5,
    });
  };

  const drawFrame = () => {
    if (isPaused || isDisposed) {
      rafId = null;
      return;
    }

    ctx.clearRect(0, 0, width, height);

    for (let i = 0; i < fireflies.length; i++) {
      const f = fireflies[i];
      f.x += f.vx;
      f.y += f.vy;
      f.phase += f.speed;

      if (f.x < -0.02) f.x = 1.02;
      if (f.x > 1.02) f.x = -0.02;
      if (f.y < 0.05) f.y = 0.84;
      if (f.y > 0.86) f.y = 0.06;

      const px = f.x * width;
      const py = f.y * height;
      const alpha = 0.22 + 0.55 * (0.5 + 0.5 * Math.sin(f.phase));

      const grad = ctx.createRadialGradient(px, py, 0, px, py, f.r * 5.2);
      grad.addColorStop(0, `rgba(${f.hue}, ${alpha})`);
      grad.addColorStop(1, `rgba(${f.hue}, 0)`);

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(px, py, f.r * 5.2, 0, Math.PI * 2);
      ctx.fill();
    }

    maybeSpawnEmber();
    for (let j = embers.length - 1; j >= 0; j--) {
      const em = embers[j];
      em.x += em.vx + Math.sin(em.y * 0.04) * 0.18;
      em.y += em.vy;
      em.life -= em.decay;

      if (em.life <= 0) {
        embers.splice(j, 1);
        continue;
      }

      ctx.fillStyle = `rgba(251, 191, 36, ${(em.life * 0.85).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(em.x, em.y, em.r * em.life, 0, Math.PI * 2);
      ctx.fill();
    }

    if (!prefersReducedMotion) {
      rafId = window.requestAnimationFrame(drawFrame);
    }
  };

  const far = forestStage?.querySelector('.forest-layer-far') as HTMLElement | null;
  const mid = forestStage?.querySelector('.forest-layer-mid') as HTMLElement | null;
  const near = forestStage?.querySelector('.forest-layer-near') as HTMLElement | null;

  const onMouseMove = (e: MouseEvent) => {
    if (!forestStage || isPaused || prefersReducedMotion) return;
    const rect = forestStage.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    if (far) far.style.transform = `translate3d(${(-nx * 8).toFixed(1)}px,${(-ny * 4).toFixed(1)}px,0)`;
    if (mid) mid.style.transform = `translate3d(${(-nx * 14).toFixed(1)}px,${(-ny * 6).toFixed(1)}px,0)`;
    if (near) near.style.transform = `translate3d(${(-nx * 22).toFixed(1)}px,${(-ny * 8).toFixed(1)}px,0)`;
  };

  resize();
  window.addEventListener('resize', resize);
  if (!prefersReducedMotion && forestStage) {
    forestStage.addEventListener('mousemove', onMouseMove);
  }
  drawFrame();

  return {
    pause() {
      isPaused = true;
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    },
    resume() {
      if (isDisposed || !isPaused) return;
      isPaused = false;
      drawFrame();
    },
    dispose() {
      isDisposed = true;
      isPaused = true;
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      window.removeEventListener('resize', resize);
      if (forestStage) {
        forestStage.removeEventListener('mousemove', onMouseMove);
      }
    },
  };
}
