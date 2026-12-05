import * as THREE from 'three/webgpu';
import {
  color,
  cos,
  float,
  mix,
  positionLocal,
  pow,
  sin,
  smoothstep,
  uniform,
  uv,
  vec3,
} from 'three/tsl';
import type { SmoothedAudioState } from './audioBridge';

export interface CandleFlameRig {
  group: THREE.Group;
  light: THREE.PointLight;
  update(
    dt: number,
    elapsed: number,
    isLit: boolean,
    isHovered: boolean,
    audio: SmoothedAudioState,
    windX: number
  ): void;
  getFlameTipWorldPos(out: THREE.Vector3): THREE.Vector3;
  getLitAmount(): number;
  dispose(): void;
}

function createTeardropGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [];
  const segs = 16;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs; // 0 (bottom) -> 1 (tip)
    const y = t * 0.44;
    const bulge = Math.sin(Math.pow(t, 0.56) * Math.PI);
    const taper = Math.pow(1 - t, 0.56);
    const r = Math.max(0.0008, 0.084 * bulge * (0.45 + 0.55 * taper));
    pts.push(new THREE.Vector2(r, y));
  }
  return new THREE.LatheGeometry(pts, 18);
}

/**
 * 100% 프로시저럴 TSL 촛불 불꽃 + 심지 불씨 + 웜 PointLight 리그
 * - .glb 에셋에는 정적 불꽃이 포함되지 않으며, boundingBox.max.y 위에 자동 앵커됩니다.
 */
export function createCandleFlameRig(wickTopY: number, candleIndex: number): CandleFlameRig {
  const group = new THREE.Group();
  group.position.set(0, wickTopY + 0.012, 0);

  const uTime = uniform(0);
  const uLit = uniform(0);
  const uHover = uniform(0);
  const uAudio = uniform(0.2);
  const uWindX = uniform(0);
  const uPhase = uniform(candleIndex * 1.47);

  // 1) 외곽 + 내핵 통합 프로시저럴 티어드롭 불꽃 (HDR 발광 -> Selective Bloom 구동)
  const flameGeo = createTeardropGeometry();
  const flameMat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

  const normH = smoothstep(0.0, 0.42, positionLocal.y);
  const swayFreq = uTime.mul(4.2).add(uPhase);
  const flutter = sin(swayFreq)
    .mul(0.022)
    .add(cos(uTime.mul(8.6).add(uPhase.mul(1.7))).mul(0.012))
    .add(uWindX.mul(0.045));
  const audioExpand = float(1.0).add(uAudio.mul(0.26));

  const displacedX = positionLocal.x.add(flutter.mul(normH).mul(normH));
  const displacedY = positionLocal.y.mul(uLit).mul(audioExpand);
  const displacedZ = positionLocal.z.add(
    cos(uTime.mul(3.4).add(uPhase)).mul(0.012).mul(normH)
  );
  flameMat.positionNode = vec3(displacedX, displacedY, displacedZ);

  const vCoord = uv().y;
  const coreWeight = pow(float(1.0).sub(vCoord), 1.65);
  const hotCore = color(0xfffdf5).mul(2.9);
  const midGold = color(0xfbbf24).mul(1.95);
  const outerAmber = color(0xea580c).mul(1.25);

  const gradMid = mix(outerAmber, midGold, smoothstep(0.05, 0.55, float(1.0).sub(vCoord)));
  const finalFlameColor = mix(gradMid, hotCore, coreWeight);

  flameMat.colorNode = finalFlameColor.mul(uLit);
  flameMat.opacityNode = smoothstep(0.0, 0.14, vCoord)
    .mul(smoothstep(1.0, 0.18, vCoord))
    .mul(uLit)
    .mul(0.95);

  const flameMesh = new THREE.Mesh(flameGeo, flameMat);
  flameMesh.visible = false;
  group.add(flameMesh);

  // 2) 외곽 은은한 아우라 볼륨 (부드러운 촛불 할로)
  const haloGeo = new THREE.SphereGeometry(0.16, 14, 14);
  const haloMat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  haloMat.colorNode = color(0xf59e0b).mul(0.55).mul(uLit);
  haloMat.opacityNode = pow(float(1.0).sub(uv().y.sub(0.5).abs().mul(2.0)), 2.2)
    .mul(0.32)
    .mul(uLit);
  const haloMesh = new THREE.Mesh(haloGeo, haloMat);
  haloMesh.position.set(0, 0.14, 0);
  haloMesh.scale.set(1.0, 1.45, 0.85);
  haloMesh.visible = false;
  group.add(haloMesh);

  // 3) 미점화 상태 호버 시 심지 불씨 (Ember Hover)
  const emberGeo = new THREE.SphereGeometry(0.022, 10, 10);
  const emberMat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
  });
  const emberActive = uHover.mul(float(1.0).sub(uLit));
  emberMat.colorNode = color(0xf97316).mul(2.2).mul(emberActive);
  emberMat.opacityNode = emberActive.mul(0.95);
  const emberMesh = new THREE.Mesh(emberGeo, emberMat);
  emberMesh.position.set(0, 0.004, 0);
  group.add(emberMesh);

  // 4) 따뜻한 촛불 PointLight
  const light = new THREE.PointLight(0xffb347, 0, 5.5, 2.0);
  light.position.set(0, 0.2, 0.14);
  group.add(light);

  let currentLit = 0;
  let currentHover = 0;

  return {
    group,
    light,
    update(dt, elapsed, isLit, isHovered, audio, windX) {
      const clampedDt = Math.min(0.1, Math.max(0.001, dt));
      const litRate = 1 - Math.exp(-clampedDt * (isLit ? 9.5 : 7.0));
      const hoverRate = 1 - Math.exp(-clampedDt * 11.0);

      currentLit += ((isLit ? 1 : 0) - currentLit) * litRate;
      currentHover += ((isHovered ? 1 : 0) - currentHover) * hoverRate;

      uTime.value = elapsed;
      uLit.value = currentLit;
      uHover.value = currentHover;
      uAudio.value = audio.energy * 0.75 + audio.crackle * 0.45;
      uWindX.value = windX;

      const showFlame = currentLit > 0.015;
      flameMesh.visible = showFlame;
      haloMesh.visible = showFlame;
      emberMesh.visible = currentHover > 0.02 && currentLit < 0.85;

      const flicker =
        1 +
        0.09 * Math.sin(elapsed * 7.3 + candleIndex * 1.9) +
        0.06 * Math.sin(elapsed * 15.1 + candleIndex * 3.1) +
        audio.crackle * 0.28 +
        audio.bass * 0.15;

      light.intensity = currentLit * 2.55 * flicker;
    },
    getFlameTipWorldPos(out) {
      out.set(0, 0.24, 0);
      group.localToWorld(out);
      return out;
    },
    getLitAmount() {
      return currentLit;
    },
    dispose() {
      flameGeo.dispose();
      flameMat.dispose();
      haloGeo.dispose();
      haloMat.dispose();
      emberGeo.dispose();
      emberMat.dispose();
      light.dispose();
    },
  };
}

export interface EmberParticleSystem {
  mesh: THREE.InstancedMesh;
  update(dt: number, elapsed: number, anchors: Array<{ pos: THREE.Vector3; lit: boolean }>, audio: SmoothedAudioState): void;
  dispose(): void;
}

/**
 * WebGPU & WebGL2 양쪽에서 동일 크기로 렌더링되는 경량 3D 불티 파티클 (InstancedMesh 쿼드)
 */
export function createEmberSystem(count = 36): EmberParticleSystem {
  const geo = new THREE.PlaneGeometry(0.028, 0.028);
  const mat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

  const distFromCenter = uv().sub(0.5).length().mul(2.0);
  const radialFalloff = pow(float(1.0).sub(distFromCenter.clamp(0.0, 1.0)), 2.2);
  mat.colorNode = color(0xfbbf24).mul(2.1);
  mat.opacityNode = radialFalloff.mul(0.88);

  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.frustumCulled = false;

  const particles = Array.from({ length: count }, (_, i) => ({
    active: false,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0.35 + (i % 5) * 0.08,
    life: 0,
    decay: 0.45 + Math.random() * 0.45,
    scale: 0.6 + Math.random() * 0.7,
    phase: Math.random() * Math.PI * 2,
  }));

  const dummy = new THREE.Object3D();

  return {
    mesh,
    update(dt, elapsed, anchors, audio) {
      const litAnchors = anchors.filter((a) => a.lit);
      const spawnProb = litAnchors.length > 0 ? Math.min(0.45, 0.06 * litAnchors.length + audio.crackle * 0.25) : 0;

      for (let i = 0; i < count; i++) {
        const p = particles[i];

        if (!p.active) {
          if (litAnchors.length > 0 && Math.random() < spawnProb) {
            const pick = litAnchors[Math.floor(Math.random() * litAnchors.length)];
            p.active = true;
            p.x = pick.pos.x + (Math.random() - 0.5) * 0.08;
            p.y = pick.pos.y + 0.04;
            p.z = pick.pos.z + (Math.random() - 0.5) * 0.06;
            p.vx = (Math.random() - 0.5) * 0.16;
            p.vy = 0.38 + Math.random() * 0.35 + audio.energy * 0.2;
            p.life = 1.0;
          }
        } else {
          p.x += (p.vx + Math.sin(elapsed * 2.6 + p.phase + p.y * 3.0) * 0.14) * dt;
          p.y += p.vy * dt;
          p.life -= p.decay * dt;
          if (p.life <= 0) {
            p.active = false;
          }
        }

        if (p.active) {
          dummy.position.set(p.x, p.y, p.z);
          const s = p.scale * Math.max(0.001, p.life);
          dummy.scale.set(s, s, s);
        } else {
          dummy.position.set(0, -50, 0);
          dummy.scale.setScalar(0.0001);
        }
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }

      mesh.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}

export interface FireflySystem {
  mesh: THREE.InstancedMesh;
  update(dt: number, elapsed: number, camera: THREE.Camera): void;
  dispose(): void;
}

/**
 * 촛대 뒤쪽 깊은 밤숲 공간(z: -3.2 ~ -0.95)을 희미하게 유영하는 3D 반딧불이 파티클 시스템
 */
export function createFireflySystem(count = 28): FireflySystem {
  const geo = new THREE.PlaneGeometry(0.085, 0.085);
  const mat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

  const distFromCenter = uv().sub(0.5).length().mul(2.0);
  const glowFalloff = pow(float(1.0).sub(distFromCenter.clamp(0.0, 1.0)), 2.6);
  mat.colorNode = color(0xfde68a).mul(1.05);
  mat.opacityNode = glowFalloff.mul(0.42);

  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.frustumCulled = false;

  const fireflies = Array.from({ length: count }, (_, i) => ({
    baseX: -5.4 + ((i + 0.5) / count) * 10.8 + (Math.random() - 0.5) * 0.7,
    baseY: 0.45 + Math.random() * 2.85,
    baseZ: -3.25 + Math.random() * 2.25,
    ampX: 0.18 + Math.random() * 0.38,
    ampY: 0.14 + Math.random() * 0.28,
    ampZ: 0.1 + Math.random() * 0.22,
    freqX: 0.22 + Math.random() * 0.35,
    freqY: 0.28 + Math.random() * 0.4,
    pulseSpeed: 0.8 + Math.random() * 1.4,
    phase: Math.random() * Math.PI * 2,
    baseScale: 0.55 + Math.random() * 0.95,
  }));

  const dummy = new THREE.Object3D();

  return {
    mesh,
    update(_dt, elapsed, camera) {
      for (let i = 0; i < count; i++) {
        const f = fireflies[i];
        const x = f.baseX + Math.sin(elapsed * f.freqX + f.phase) * f.ampX;
        const y = f.baseY + Math.cos(elapsed * f.freqY + f.phase * 1.3) * f.ampY;
        const z = f.baseZ + Math.sin(elapsed * 0.31 + f.phase * 0.7) * f.ampZ;

        const pulse = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(elapsed * f.pulseSpeed + f.phase));
        const s = f.baseScale * pulse;

        dummy.position.set(x, y, z);
        dummy.quaternion.copy(camera.quaternion);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}
