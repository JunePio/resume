import * as THREE from 'three/webgpu';
import {
  abs,
  clamp,
  color,
  dot,
  float,
  floor,
  fract,
  luminance,
  max,
  mix,
  normalView,
  output,
  positionViewDirection,
  positionWorld,
  pow,
  screenCoordinate,
  smoothstep,
  vec3,
  vec4,
} from 'three/tsl';
import type Node from 'three/src/nodes/core/Node.js';
import type UniformNode from 'three/src/nodes/core/UniformNode.js';

export interface CandleVisualUniforms {
  lit: UniformNode<'float'>;
  hover: UniformNode<'float'>;
  focused: UniformNode<'float'>;
  audio: UniformNode<'float'>;
  time: UniformNode<'float'>;
  topY: number;
}

/**
 * Pure arithmetic 4x4 Bayer ordered dithering threshold in [0.03125, 0.96875].
 * Uses bit extraction via fract/floor (no array indexing) for WebGPU WGSL + WebGL2 GLSL parity.
 */
export function bayer4x4(coord: Node<'vec2'>): Node<'float'> {
  const px = floor(fract(coord.x.mul(0.25)).mul(4.0));
  const py = floor(fract(coord.y.mul(0.25)).mul(4.0));

  const x0 = floor(fract(px.mul(0.5)).mul(2.0));
  const x1 = floor(px.mul(0.5));
  const y0 = floor(fract(py.mul(0.5)).mul(2.0));
  const y1 = floor(py.mul(0.5));

  const a0 = abs(x0.sub(y0));
  const a1 = abs(x1.sub(y1));

  const idx = a0.mul(8.0).add(y0.mul(4.0)).add(a1.mul(2.0)).add(y1);
  return idx.add(0.5).div(16.0);
}

/**
 * Wraps a loaded GLB (or procedural) material into a custom MeshStandardNodeMaterial
 * with model-only ordered Bayer dithering, warm wax subsurface illumination, and rim highlight.
 */
export function createCandleDitherMaterial(
  sourceMat: THREE.Material | null,
  uniforms: CandleVisualUniforms
): THREE.MeshStandardNodeMaterial {
  const src = sourceMat instanceof THREE.MeshStandardMaterial ? sourceMat : null;

  const mat = new THREE.MeshStandardNodeMaterial({
    color: src ? src.color.clone() : new THREE.Color(0xdfd4be),
    map: src?.map ?? null,
    normalMap: src?.normalMap ?? null,
    normalScale: src?.normalScale ? src.normalScale.clone() : new THREE.Vector2(1.0, 1.0),
    roughnessMap: src?.roughnessMap ?? null,
    metalnessMap: src?.metalnessMap ?? null,
    roughness: src ? Math.min(0.95, Math.max(0.1, src.roughness)) : 0.56,
    metalness: src ? Math.min(0.98, Math.max(0.0, src.metalness)) : 0.15,
    envMapIntensity: 1.65,
  });

  // Model-only screen-space ordered dithering over PBR lit output (preserves silver sheen & normal relief)
  const bayer = bayer4x4(screenCoordinate.xy.div(1.4));
  const baseRgb = output.rgb;
  const luma = luminance(baseRgb);
  const levels = float(8.0);
  const quantizedLuma = floor(luma.mul(levels).add(bayer)).div(levels);
  const ratio = clamp(quantizedLuma.div(max(luma, 0.002)), 0.18, 2.2);
  const ditheredRgb = baseRgb.mul(ratio);
  const stylizedRgb = mix(baseRgb, ditheredRgb, 0.3);

  // Subtle warm candle-top subsurface glow when lit
  const topFactor = smoothstep(uniforms.topY * 0.52, uniforms.topY * 0.98, positionWorld.y);
  const waxWarmth = mix(color(0xfbbf24), color(0xfff3c4), 0.3).mul(topFactor).mul(uniforms.lit).mul(0.26);
  const subGlow = waxWarmth.mul(float(0.88).add(uniforms.audio.mul(0.32)));

  // Soft silvery-gold Fresnel rim highlight on hover / active selection
  const viewDot = clamp(abs(dot(normalView, positionViewDirection)), 0.0, 1.0);
  const fresnel = pow(float(1.0).sub(viewDot), 2.6);
  const rimIntensity = uniforms.hover.mul(0.48).add(uniforms.focused.mul(0.22));
  const rimColor = mix(color(0xfbbf24), color(0xfffdf5), 0.4).mul(fresnel).mul(rimIntensity);

  // Crisp nocturnal silver moonlight lift when unlit -> warm candlelight lift when lit
  const baseLift = mix(vec3(0.98, 1.01, 1.08), vec3(1.08, 1.02, 0.95), uniforms.lit);

  mat.outputNode = vec4(stylizedRgb.mul(baseLift).add(subGlow).add(rimColor), output.a);

  return mat;
}
