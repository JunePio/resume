import * as THREE from 'three/webgpu';
import {
  Fn,
  clamp,
  exp,
  luminance,
  max,
  pass,
  screenCoordinate,
  sin,
  smoothstep,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { bayer4x4 } from './ditherMaterial';

export interface HeroPostProcessing {
  render(): void;
  updateFlames(
    elapsed: number,
    flamesScreenUv: ReadonlyArray<{ x: number; y: number; lit: number }>,
    litCount: number,
    audioEnergy: number
  ): void;
  pulseIgnite(): void;
  dispose(): void;
}

/**
 * TSL 기반 RenderPipeline 포스트프로세싱 스택:
 * 1) 마스크리스 Selective Bloom (Threshold 0.92 — HDR 불꽃·불티만 따뜻한 엠버 발광)
 * 2) 불꽃 상단 국소 열기 아지랑이 (Micro Heat Displacement) + 미세 밴딩 방지 스크린 디더
 * 3) 절제된 엣지 색수차 (평상시 ~0.00025 유지, 점화 순간 부드러운 펄스)
 */
export function createHeroPostProcessing(
  renderer: THREE.WebGPURenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera
): HeroPostProcessing {
  const renderPipeline = new THREE.RenderPipeline(renderer);
  const scenePass = pass(scene, camera);
  const sceneColor = scenePass.getTextureNode('output');

  const uTime = uniform(0);
  const uBloomStrength = uniform(0.42);
  const uAberration = uniform(0.00025);

  const uFlame0 = uniform(new THREE.Vector3(0.22, 0.5, 0));
  const uFlame1 = uniform(new THREE.Vector3(0.36, 0.5, 0));
  const uFlame2 = uniform(new THREE.Vector3(0.5, 0.5, 0));
  const uFlame3 = uniform(new THREE.Vector3(0.64, 0.5, 0));
  const uFlame4 = uniform(new THREE.Vector3(0.78, 0.5, 0));

  // 1) 마스크리스 Selective Bloom
  const bloomPass = bloom(sceneColor, uBloomStrength as unknown as number, 0.42, 0.92);

  // 2) 불꽃 직상단 국소 열기 아지랑이 + 3) 엣지 색수차 + 미세 스크린 디더 합성
  const compositeOutput = Fn(() => {
    const baseUv = uv();

    const heatFromFlame = (flameVec: typeof uFlame0) => {
      const dx = baseUv.x.sub(flameVec.x);
      const dy = baseUv.y.sub(flameVec.y);
      const aboveMask = smoothstep(0.0, 0.035, dy).mul(smoothstep(0.18, 0.02, dy));
      const radialMask = exp(dx.mul(dx).mul(-900.0));
      const plume = aboveMask.mul(radialMask).mul(flameVec.z);
      const wave = sin(baseUv.y.mul(95.0).sub(uTime.mul(11.0)))
        .mul(0.0018)
        .add(sin(baseUv.x.mul(130.0).add(uTime.mul(7.5))).mul(0.0008));
      return vec2(wave, wave.mul(0.45)).mul(plume);
    };

    const heatOffset = heatFromFlame(uFlame0)
      .add(heatFromFlame(uFlame1))
      .add(heatFromFlame(uFlame2))
      .add(heatFromFlame(uFlame3))
      .add(heatFromFlame(uFlame4));

    const heatedUv = clamp(baseUv.add(heatOffset), vec2(0.001, 0.001), vec2(0.999, 0.999));

    // 비네팅 가중 엣지 색수차 (가독성 최우선으로 평상시 거의 0에 가깝게 억제)
    const radialOffset = heatedUv.sub(0.5);
    const edgeWeight = radialOffset.dot(radialOffset).mul(uAberration);
    const rUv = clamp(heatedUv.add(radialOffset.mul(edgeWeight)), vec2(0.001, 0.001), vec2(0.999, 0.999));
    const bUv = clamp(heatedUv.sub(radialOffset.mul(edgeWeight)), vec2(0.001, 0.001), vec2(0.999, 0.999));

    const r = sceneColor.sample(rUv).r;
    const gSample = sceneColor.sample(heatedUv);
    const b = sceneColor.sample(bUv).b;

    const screenDither = bayer4x4(screenCoordinate.xy).sub(0.5).mul(1.2 / 255.0);
    const bloomRgb = bloomPass.rgb;

    const finalRgb = clamp(vec3(r, gSample.g, b).add(bloomRgb).add(screenDither), vec3(0.0), vec3(4.0));
    const finalAlpha = clamp(max(gSample.a, luminance(bloomRgb).mul(1.4)), 0.0, 1.0);

    return vec4(finalRgb, finalAlpha);
  });

  renderPipeline.outputNode = compositeOutput();

  let pulseStrength = 0;
  let pipelineBroken = false;

  return {
    render() {
      if (pipelineBroken) {
        renderer.render(scene, camera);
        return;
      }
      try {
        renderPipeline.render();
      } catch (err) {
        console.warn('[Hero3D] PostProcessing fallback to direct renderer.render():', err);
        pipelineBroken = true;
        renderer.render(scene, camera);
      }
    },
    updateFlames(elapsed, flamesScreenUv, litCount, audioEnergy) {
      uTime.value = elapsed;

      const targetBloom = 0.34 + litCount * 0.036 + audioEnergy * 0.14;
      uBloomStrength.value += (targetBloom - uBloomStrength.value) * 0.12;

      pulseStrength *= 0.91;
      uAberration.value = 0.00025 + pulseStrength;

      const targets = [uFlame0, uFlame1, uFlame2, uFlame3, uFlame4];
      for (let i = 0; i < 5; i++) {
        const f = flamesScreenUv[i];
        if (f) {
          targets[i].value.set(f.x, f.y, f.lit);
        }
      }
    },
    pulseIgnite() {
      pulseStrength = 0.0042;
    },
    dispose() {
      renderPipeline.dispose();
    },
  };
}
