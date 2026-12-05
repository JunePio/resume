import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import type UniformNode from 'three/src/nodes/core/UniformNode.js';
import { forestSoundEngine } from '../audio/forestSoundEngine';
import { AudioShaderBridge } from './audioBridge';
import { instantiateNormalizedCandle, loadCandleTemplates } from './candleFactory';
import { createCandleFlameRig, createEmberSystem, type CandleFlameRig } from './flameRig';
import { createFluidMistBackdrop } from './shaders/fluidMist';
import { createHeroPostProcessing, type HeroPostProcessing } from './shaders/postProcessing';
import type { Hero3DController } from './types';

export interface Hero3DCallbacks {
  onCandleClick: (candleId: number) => void;
  onCandleHover: (candleId: number | null) => void;
}

interface CandleUnit {
  id: number;
  root: THREE.Group;
  hitMesh: THREE.Mesh;
  flame: CandleFlameRig;
  anchorWorld: THREE.Vector3;
  uLit: UniformNode<'float'>;
  uHover: UniformNode<'float'>;
  uFocused: UniformNode<'float'>;
  uAudio: UniformNode<'float'>;
  uTime: UniformNode<'float'>;
  materials: THREE.MeshStandardNodeMaterial[];
  litTarget: boolean;
  hoverTarget: boolean;
  focusTarget: boolean;
}

const CANDLE_LAYOUT = [
  { id: 1, variant: 'short' as const, x: -2.68, z: -0.24, rotY: 0.28, height: 1.04 },
  { id: 2, variant: 'tall' as const, x: -1.36, z: 0.12, rotY: -0.38, height: 1.28 },
  { id: 3, variant: 'tall' as const, x: 0.0, z: 0.3, rotY: 0.14, height: 1.48 },
  { id: 4, variant: 'tall' as const, x: 1.36, z: 0.12, rotY: 0.85, height: 1.28 },
  { id: 5, variant: 'short' as const, x: 2.68, z: -0.24, rotY: Math.PI - 0.28, height: 1.04 },
];

function shouldUse2DFallback(): boolean {
  if (typeof window === 'undefined') return true;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return true;
  }
  const nav = navigator as Navigator & { deviceMemory?: number };
  if (typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 2 && window.innerWidth < 768) {
    return true;
  }
  const hasWebGpu = 'gpu' in navigator;
  if (!hasWebGpu) {
    try {
      const testCanvas = document.createElement('canvas');
      const gl2 = testCanvas.getContext('webgl2');
      if (!gl2) return true;
    } catch {
      return true;
    }
  }
  return false;
}

export async function initForestHero3D(
  host: HTMLElement | null,
  canvas: HTMLCanvasElement | null,
  stageEl: HTMLElement | null,
  callbacks: Hero3DCallbacks
): Promise<Hero3DController | null> {
  if (!host || !canvas || shouldUse2DFallback()) {
    return null;
  }

  let renderer: THREE.WebGPURenderer | null = null;
  try {
    renderer = new THREE.WebGPURenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));

    await renderer.init();
  } catch (err) {
    console.warn('[Hero3D] WebGPURenderer/WebGL2 initialization failed, using 2D fallback:', err);
    try {
      renderer?.dispose();
    } catch {
      // ignore
    }
    return null;
  }

  const backendFlag = (renderer.backend as { isWebGPUBackend?: boolean } | null)?.isWebGPUBackend;
  const backend: 'webgpu' | 'webgl2' = backendFlag ? 'webgpu' : 'webgl2';

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.1, 40);

  const updateViewportAndCamera = () => {
    const rect = host.getBoundingClientRect();
    const width = Math.max(300, Math.floor(rect.width));
    const height = Math.max(260, Math.floor(rect.height));
    camera.aspect = width / height;

    // 반응형 프레이밍: 5구 촛불이 상단 헤드라인과 겹치지 않고 원목 선반·명패 바로 위에 정갈하게 배치되도록 조정
    if (width < 640) {
      camera.fov = 40;
      camera.position.set(0, 2.25, 9.0);
      camera.lookAt(0, 1.32, 0);
    } else if (width < 980) {
      camera.fov = 36;
      camera.position.set(0, 2.05, 7.45);
      camera.lookAt(0, 1.26, 0);
    } else {
      camera.fov = 33;
      camera.position.set(0, 1.92, 6.55);
      camera.lookAt(0, 1.18, 0);
    }

    camera.updateProjectionMatrix();
    renderer?.setSize(width, height, false);
  };

  updateViewportAndCamera();

  // Nocturnal forest moonlight + subtle warm desk bounce
  const ambientLight = new THREE.AmbientLight(0x304766, 1.2);
  scene.add(ambientLight);

  const moonLight = new THREE.DirectionalLight(0x98c2f4, 1.45);
  moonLight.position.set(-2.5, 5.2, 3.8);
  scene.add(moonLight);

  const rimBackLight = new THREE.DirectionalLight(0x5c88bd, 0.85);
  rimBackLight.position.set(2.2, 3.6, -3.8);
  scene.add(rimBackLight);

  const deskBounceLight = new THREE.PointLight(0xf59e0b, 0, 9.0, 1.8);
  deskBounceLight.position.set(0, 0.65, 1.4);
  scene.add(deskBounceLight);

  // Fluid mist backdrop
  const mistLayer = createFluidMistBackdrop();
  scene.add(mistLayer.mesh);

  // Load Hi3D GLBs (or procedural LatheGeometry fallback)
  const templates = await loadCandleTemplates();
  const candleUnits: CandleUnit[] = [];
  const hitTargets: THREE.Mesh[] = [];
  const hitGeo = new THREE.CylinderGeometry(0.46, 0.5, 2.05, 10);
  const hitMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });

  CANDLE_LAYOUT.forEach((cfg, idx) => {
    const template = cfg.variant === 'tall' ? templates.tall : templates.short;
    const uLit = uniform(0);
    const uHover = uniform(0);
    const uFocused = uniform(0);
    const uAudio = uniform(0.2);
    const uTime = uniform(0);

    const normalized = instantiateNormalizedCandle(template, cfg.height, {
      lit: uLit,
      hover: uHover,
      focused: uFocused,
      audio: uAudio,
      time: uTime,
    });

    const candleRoot = new THREE.Group();
    candleRoot.position.set(cfg.x, 0, cfg.z);
    candleRoot.rotation.y = cfg.rotY;
    candleRoot.add(normalized.group);

    const flame = createCandleFlameRig(normalized.wickTopY, idx);
    candleRoot.add(flame.group);

    // Padded invisible cylinder collider for forgiving hover & click raycasting
    const hitMesh = new THREE.Mesh(hitGeo, hitMat);
    hitMesh.position.set(0, (cfg.height + 0.45) * 0.5, 0);
    hitMesh.userData.candleId = cfg.id;
    candleRoot.add(hitMesh);
    hitTargets.push(hitMesh);

    scene.add(candleRoot);

    candleUnits.push({
      id: cfg.id,
      root: candleRoot,
      hitMesh,
      flame,
      anchorWorld: new THREE.Vector3(cfg.x, normalized.wickTopY + 0.05, cfg.z),
      uLit,
      uHover,
      uFocused,
      uAudio,
      uTime,
      materials: normalized.materials,
      litTarget: false,
      hoverTarget: false,
      focusTarget: false,
    });
  });

  // 3D Rising Embers
  const emberSystem = createEmberSystem(36);
  scene.add(emberSystem.mesh);

  // Post-processing stack (Selective Bloom + Micro Heat Shimmer + Edge CA Pulse)
  const postProcessing: HeroPostProcessing = createHeroPostProcessing(renderer, scene, camera);

  // Pointer & Raycasting
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2(0, 0);
  let lastPtrX = 0;
  let lastPtrY = 0;
  let velX = 0;
  let velY = 0;
  let hoveredId: number | null = null;
  let pointerDownPos: { x: number; y: number } | null = null;

  const updatePointerNdc = (clientX: number, clientY: number) => {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -(((clientY - rect.top) / rect.height) * 2 - 1);
    velX = Math.max(-1.5, Math.min(1.5, (nx - lastPtrX) * 6.5));
    velY = Math.max(-1.5, Math.min(1.5, (ny - lastPtrY) * 6.5));
    lastPtrX = nx;
    lastPtrY = ny;
    pointerNdc.set(nx, ny);
    return true;
  };

  const pickCandleAtPointer = (): number | null => {
    raycaster.setFromCamera(pointerNdc, camera);
    const hits = raycaster.intersectObjects(hitTargets, false);
    if (!hits.length) return null;
    const cid = hits[0].object.userData.candleId;
    return typeof cid === 'number' ? cid : null;
  };

  const onPointerMove = (e: PointerEvent) => {
    if (!updatePointerNdc(e.clientX, e.clientY)) return;
    const picked = pickCandleAtPointer();
    if (picked !== hoveredId) {
      hoveredId = picked;
      canvas.style.cursor = picked ? 'pointer' : '';
      candleUnits.forEach((u) => {
        u.hoverTarget = u.id === picked;
      });
      callbacks.onCandleHover(picked);
      if (picked !== null) {
        const unit = candleUnits.find((u) => u.id === picked);
        if (unit && !unit.litTarget) {
          const pan = ((picked - 3) / 2) * 0.52;
          forestSoundEngine.playEmberHover(pan);
        }
      }
    }
  };

  const onPointerLeave = () => {
    if (hoveredId !== null) {
      hoveredId = null;
      canvas.style.cursor = '';
      candleUnits.forEach((u) => {
        u.hoverTarget = false;
      });
      callbacks.onCandleHover(null);
    }
  };

  const onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    pointerDownPos = { x: e.clientX, y: e.clientY };
  };

  const onPointerUp = (e: PointerEvent) => {
    if (e.button !== 0 || !pointerDownPos) return;
    const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
    pointerDownPos = null;
    if (dist > 10) return;

    if (!updatePointerNdc(e.clientX, e.clientY)) return;
    const picked = pickCandleAtPointer();
    if (picked !== null) {
      callbacks.onCandleClick(picked);
    }
  };

  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerleave', onPointerLeave);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointerup', onPointerUp);

  // Observers & Pause/Resume Guardrails
  const pauseReasons = new Set<string>();
  let isDisposed = false;
  let rafId: number | null = null;
  let lastFrameTime = performance.now();
  let elapsedSec = 0;
  let renderCount = 0;

  const audioBridge = new AudioShaderBridge();
  const tmpTipWorld = new THREE.Vector3();
  const flameScreenCoords = CANDLE_LAYOUT.map(() => ({ x: 0.5, y: 0.5, lit: 0 }));
  const litMask = [false, false, false, false, false];
  const emberAnchors = candleUnits.map((u) => ({ pos: u.anchorWorld, lit: false }));

  const tick = (nowMs: number) => {
    if (isDisposed || pauseReasons.size > 0) {
      rafId = null;
      return;
    }

    const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameTime) / 1000));
    lastFrameTime = nowMs;
    elapsedSec += dt;

    // Damp pointer velocity cleanly
    const damp = Math.exp(-dt * 7.0);
    velX *= damp;
    velY *= damp;

    const audio = audioBridge.update(dt, elapsedSec);
    let litCount = 0;

    for (let i = 0; i < candleUnits.length; i++) {
      const u = candleUnits[i];
      if (u.litTarget) litCount++;
      litMask[i] = u.litTarget;
      emberAnchors[i].lit = u.litTarget;

      const rate = 1 - Math.exp(-dt * 9.0);
      u.uLit.value += ((u.litTarget ? 1 : 0) - u.uLit.value) * rate;
      u.uHover.value += ((u.hoverTarget ? 1 : 0) - u.uHover.value) * rate;
      u.uFocused.value += ((u.focusTarget ? 1 : 0) - u.uFocused.value) * rate;
      u.uAudio.value = audio.energy;
      u.uTime.value = elapsedSec;

      u.flame.update(dt, elapsedSec, u.litTarget, u.hoverTarget, audio, velX * 0.45);

      u.flame.getFlameTipWorldPos(tmpTipWorld);
      tmpTipWorld.project(camera);
      flameScreenCoords[i].x = tmpTipWorld.x * 0.5 + 0.5;
      flameScreenCoords[i].y = tmpTipWorld.y * 0.5 + 0.5;
      flameScreenCoords[i].lit = u.flame.getLitAmount();
    }

    deskBounceLight.intensity = (litCount / 5) * (0.95 + audio.energy * 0.35);

    mistLayer.update(elapsedSec, pointerNdc.x, pointerNdc.y, velX, velY, litMask, audio);
    emberSystem.update(dt, elapsedSec, emberAnchors, audio);
    postProcessing.updateFlames(elapsedSec, flameScreenCoords, litCount, audio.energy);
    postProcessing.render();
    renderCount += 1;

    rafId = window.requestAnimationFrame(tick);
  };

  const startLoop = () => {
    if (isDisposed || pauseReasons.size > 0 || rafId !== null) return;
    lastFrameTime = performance.now();
    rafId = window.requestAnimationFrame(tick);
  };

  const stopLoop = () => {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
  };

  const pause3D = (reason: string) => {
    pauseReasons.add(reason);
    stopLoop();
  };

  const resume3D = (reason: string) => {
    pauseReasons.delete(reason);
    if (pauseReasons.size === 0) {
      startLoop();
    }
  };

  const resizeObserver = new ResizeObserver(() => {
    updateViewportAndCamera();
    if (pauseReasons.size === 0 && !isDisposed) {
      postProcessing.render();
    }
  });
  resizeObserver.observe(host);

  const onVisibilityChange = () => {
    if (document.hidden) pause3D('tab-hidden');
    else resume3D('tab-hidden');
  };
  document.addEventListener('visibilitychange', onVisibilityChange);

  let intersectionObserver: IntersectionObserver | null = null;
  if (stageEl && 'IntersectionObserver' in window) {
    intersectionObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        if (entry.isIntersecting) resume3D('offscreen');
        else pause3D('offscreen');
      },
      { threshold: 0.01 }
    );
    intersectionObserver.observe(stageEl);
  }

  startLoop();

  return {
    backend,
    modelSource: templates.source,
    syncCandles(litIds, activeId) {
      candleUnits.forEach((u) => {
        u.litTarget = litIds.has(u.id);
        u.focusTarget = activeId === u.id;
      });
    },
    setHoveredCandle(candleId) {
      hoveredId = candleId;
      candleUnits.forEach((u) => {
        u.hoverTarget = u.id === candleId;
      });
    },
    triggerIgnite(_candleId) {
      postProcessing.pulseIgnite();
    },
    pause3D,
    resume3D,
    getDebugState() {
      return {
        paused: pauseReasons.size > 0,
        pauseReasons: Array.from(pauseReasons),
        renderCount,
      };
    },
    dispose() {
      isDisposed = true;
      stopLoop();
      resizeObserver.disconnect();
      intersectionObserver?.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointerup', onPointerUp);

      candleUnits.forEach((u) => {
        u.flame.dispose();
        u.materials.forEach((m) => m.dispose());
      });
      hitGeo.dispose();
      hitMat.dispose();
      mistLayer.dispose();
      emberSystem.dispose();
      postProcessing.dispose();
      renderer?.dispose();
    },
  };
}
