import * as THREE from 'three/webgpu';
import {
  clamp,
  color,
  cos,
  exp,
  float,
  mix,
  pow,
  sin,
  smoothstep,
  uniform,
  uv,
  vec2,
} from 'three/tsl';
import type Node from 'three/src/nodes/core/Node.js';
import type { SmoothedAudioState } from '../audioBridge';

export interface FluidMistLayer {
  mesh: THREE.Mesh;
  update(
    elapsed: number,
    pointerNdcX: number,
    pointerNdcY: number,
    pointerVelX: number,
    pointerVelY: number,
    litMask: readonly boolean[],
    audio: SmoothedAudioState
  ): void;
  dispose(): void;
}

/**
 * 단일 패스 포인터·오디오 반응형 밤숲 유체 안개 셰이더 (Single-Pass, 60fps 타겟)
 * - 멀티 패스 FBO 없이 curl-like 도메인 워핑 FBM으로 밤숲 연무와 촛불 주변 웜 라이트 산란을 표현합니다.
 */
export function createFluidMistBackdrop(): FluidMistLayer {
  const geo = new THREE.PlaneGeometry(15.5, 8.2);
  const mat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
  });

  const uTime = uniform(0);
  const uPointer = uniform(new THREE.Vector2(0.5, 0.5));
  const uPointerVel = uniform(new THREE.Vector2(0, 0));
  const uAudio = uniform(0.2);

  const uLit0 = uniform(0);
  const uLit1 = uniform(0);
  const uLit2 = uniform(0);
  const uLit3 = uniform(0);
  const uLit4 = uniform(0);

  const st = uv();

  // 포인터 속도 기반 유체 교란 (잔잔한 밤공기 흐름)
  const toPtr = st.sub(uPointer);
  const ptrDistSq = toPtr.dot(toPtr);
  const ptrWake = exp(ptrDistSq.mul(-14.0));
  const advectedUv = st
    .add(uPointerVel.mul(ptrWake).mul(0.24))
    .add(vec2(uTime.mul(0.018), uTime.mul(-0.012)));

  // 2-옥타브 삼각함수 도메인 워핑 (WGSL/GLSL 일관성 높은 경량 단일 패스 유체 근사)
  const p1 = advectedUv.mul(vec2(5.2, 3.6));
  const warpX = sin(p1.y.mul(1.7).add(uTime.mul(0.55))).mul(0.42).add(
    cos(p1.x.mul(1.3).sub(uTime.mul(0.42))).mul(0.28)
  );
  const warpY = cos(p1.x.mul(1.9).add(uTime.mul(0.48))).mul(0.38).add(
    sin(p1.y.mul(1.5).add(uTime.mul(0.35))).mul(0.24)
  );
  const warped = p1.add(vec2(warpX, warpY).mul(float(0.65).add(uAudio.mul(0.55))));

  const layerA = sin(warped.x.mul(1.6).add(cos(warped.y.mul(1.4)).mul(1.3)))
    .mul(0.5)
    .add(0.5);
  const layerB = cos(warped.y.mul(2.3).sub(sin(warped.x.mul(2.1)).mul(1.1)))
    .mul(0.5)
    .add(0.5);
  const mistDensity = clamp(layerA.mul(0.58).add(layerB.mul(0.42)), 0.0, 1.0);

  // 스테이지 하단(촛대 뒤)으로 부드럽게 모이고 상단·좌우는 투명하게 페이드
  const verticalMask = smoothstep(0.02, 0.24, st.y).mul(smoothstep(0.88, 0.25, st.y));
  const horizontalMask = smoothstep(0.0, 0.16, st.x).mul(smoothstep(1.0, 0.84, st.x));
  const baseMistAlpha = mistDensity.mul(verticalMask).mul(horizontalMask).mul(0.26);

  // 켜진 촛불 위치 근처 안개에 따뜻한 호박빛(Amber) 산란 추가
  const candleGlow = (cx: number, litUni: Node<'float'>) => {
    const d = st.sub(vec2(cx, 0.34));
    return exp(d.x.mul(d.x).mul(-38.0).add(d.y.mul(d.y).mul(-16.0))).mul(litUni);
  };

  const warmScatter = clamp(
    candleGlow(0.22, uLit0)
      .add(candleGlow(0.36, uLit1))
      .add(candleGlow(0.5, uLit2))
      .add(candleGlow(0.64, uLit3))
      .add(candleGlow(0.78, uLit4)),
    0.0,
    1.0
  );

  const coolSlateMist = color(0x16263a);
  const warmCandleMist = color(0xd97706);
  const finalMistColor = mix(coolSlateMist, warmCandleMist, warmScatter.mul(0.62));

  mat.colorNode = finalMistColor;
  mat.opacityNode = clamp(
    baseMistAlpha.mul(float(1.0).add(warmScatter.mul(0.55))).add(ptrWake.mul(pow(mistDensity, 1.4)).mul(0.06)),
    0.0,
    0.34
  );

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(0, 1.35, -1.65);

  let litLerp = [0, 0, 0, 0, 0];

  return {
    mesh,
    update(elapsed, ptrX, ptrY, velX, velY, litMask, audio) {
      uTime.value = elapsed;
      uPointer.value.set(ptrX * 0.5 + 0.5, ptrY * 0.5 + 0.5);
      uPointerVel.value.set(velX, velY);
      uAudio.value = audio.energy;

      for (let i = 0; i < 5; i++) {
        const target = litMask[i] ? 1 : 0;
        litLerp[i] += (target - litLerp[i]) * 0.08;
      }
      uLit0.value = litLerp[0];
      uLit1.value = litLerp[1];
      uLit2.value = litLerp[2];
      uLit3.value = litLerp[3];
      uLit4.value = litLerp[4];
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}
