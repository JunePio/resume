import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { withBase } from '../utils/basePath';
import { createCandleDitherMaterial, type CandleVisualUniforms } from './shaders/ditherMaterial';

export interface CandleTemplates {
  tall: THREE.Group;
  short: THREE.Group;
  source: 'glb' | 'procedural';
}

export interface NormalizedCandleInstance {
  group: THREE.Group;
  wickTopY: number;
  bounds: THREE.Box3;
  materials: THREE.MeshStandardNodeMaterial[];
}

/**
 * Lightweight LatheGeometry procedural candle + gleaming sterling silver pedestal fallback
 * used automatically when GLB loading fails or times out.
 */
export function createProceduralCandleTemplate(variant: 'tall' | 'short'): THREE.Group {
  const root = new THREE.Group();
  const isTall = variant === 'tall';

  const stemTopY = isTall ? 0.46 : 0.32;
  const waxHeight = isTall ? 0.98 : 0.72;
  const waxRadius = isTall ? 0.24 : 0.29;
  const dishRadius = isTall ? 0.36 : 0.4;

  const waxMat = new THREE.MeshStandardMaterial({
    color: 0xf4ede0,
    roughness: 0.54,
    metalness: 0.02,
  });
  const silverMat = new THREE.MeshStandardMaterial({
    color: 0xdbe3ee,
    roughness: 0.16,
    metalness: 0.92,
  });
  const wickMat = new THREE.MeshStandardMaterial({
    color: 0x1e1916,
    roughness: 0.9,
    metalness: 0.05,
  });

  // Ornate sterling silver pedestal holder profile
  const pedPoints: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(dishRadius * 0.92, 0.0),
    new THREE.Vector2(dishRadius * 0.88, 0.035),
    new THREE.Vector2(dishRadius * 0.65, 0.075),
    new THREE.Vector2(0.11, 0.12),
    new THREE.Vector2(0.065, stemTopY * 0.48),
    new THREE.Vector2(0.125, stemTopY * 0.62),
    new THREE.Vector2(0.065, stemTopY * 0.78),
    new THREE.Vector2(dishRadius * 0.88, stemTopY - 0.02),
    new THREE.Vector2(dishRadius, stemTopY + 0.03),
    new THREE.Vector2(dishRadius * 0.92, stemTopY + 0.045),
    new THREE.Vector2(waxRadius * 1.05, stemTopY),
    new THREE.Vector2(0.0, stemTopY),
  ];
  const pedGeo = new THREE.LatheGeometry(pedPoints, 32);
  const pedMesh = new THREE.Mesh(pedGeo, silverMat);
  root.add(pedMesh);

  // Grand smooth pearlescent ivory pillar candle
  const waxBaseY = stemTopY;
  const waxPoints: THREE.Vector2[] = [
    new THREE.Vector2(0.0, waxBaseY),
    new THREE.Vector2(waxRadius * 1.04, waxBaseY),
    new THREE.Vector2(waxRadius, waxBaseY + 0.05),
    new THREE.Vector2(waxRadius * 0.99, waxBaseY + waxHeight * 0.45),
    new THREE.Vector2(waxRadius * 1.01, waxBaseY + waxHeight * 0.85),
    new THREE.Vector2(waxRadius * 0.96, waxBaseY + waxHeight),
    new THREE.Vector2(waxRadius * 0.78, waxBaseY + waxHeight - 0.035),
    new THREE.Vector2(0.0, waxBaseY + waxHeight - 0.025),
  ];
  const waxGeo = new THREE.LatheGeometry(waxPoints, 32);
  const waxMesh = new THREE.Mesh(waxGeo, waxMat);
  root.add(waxMesh);

  // Short unlit wick
  const wickGeo = new THREE.CylinderGeometry(0.014, 0.017, 0.08, 8);
  const wickMesh = new THREE.Mesh(wickGeo, wickMat);
  wickMesh.position.set(0, waxBaseY + waxHeight + 0.015, 0);
  root.add(wickMesh);

  return root;
}

function loadGlbWithTimeout(
  loader: GLTFLoader,
  url: string,
  timeoutMs: number
): Promise<THREE.Group> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error(`GLB load timeout after ${timeoutMs}ms: ${url}`));
      }
    }, timeoutMs);

    loader.load(
      url,
      (gltf) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(gltf.scene);
      },
      undefined,
      (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(err instanceof Error ? err : new Error(String(err)));
      }
    );
  });
}

export async function loadCandleTemplates(): Promise<CandleTemplates> {
  try {
    await MeshoptDecoder.ready;
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);

    const [tall, short] = await Promise.all([
      loadGlbWithTimeout(loader, withBase('models/candle-tall.glb'), 6500),
      loadGlbWithTimeout(loader, withBase('models/candle-short.glb'), 6500),
    ]);

    return { tall, short, source: 'glb' };
  } catch (err) {
    console.warn('[Hero3D] GLB candle loading fell back to procedural LatheGeometry:', err);
    return {
      tall: createProceduralCandleTemplate('tall'),
      short: createProceduralCandleTemplate('short'),
      source: 'procedural',
    };
  }
}

/**
 * Clones a candle template, normalizes its pivot so base sits strictly at y = 0
 * and height matches `targetHeight`, wraps materials in model-only Bayer dither nodes,
 * and returns exact `wickTopY` for procedural flame auto-anchoring.
 */
export function instantiateNormalizedCandle(
  template: THREE.Object3D,
  targetHeight: number,
  uniforms: Omit<CandleVisualUniforms, 'topY'>
): NormalizedCandleInstance {
  const container = new THREE.Group();
  const clone = template.clone(true);

  const initialBox = new THREE.Box3().setFromObject(clone);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  initialBox.getSize(size);
  initialBox.getCenter(center);

  const safeHeight = Math.max(0.001, size.y);
  const scale = targetHeight / safeHeight;

  clone.position.set(-center.x * scale, -initialBox.min.y * scale, -center.z * scale);
  clone.scale.setScalar(scale);
  container.add(clone);
  container.updateMatrixWorld(true);

  const finalBox = new THREE.Box3().setFromObject(container);
  const materials: THREE.MeshStandardNodeMaterial[] = [];

  clone.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      if (child.geometry && !child.geometry.attributes.normal) {
        child.geometry.computeVertexNormals();
      }
      const origMat = Array.isArray(child.material) ? child.material[0] : child.material;
      const ditherMat = createCandleDitherMaterial(origMat ?? null, {
        ...uniforms,
        topY: finalBox.max.y,
      });
      child.material = ditherMat;
      child.castShadow = false;
      child.receiveShadow = false;
      materials.push(ditherMat);
    }
  });

  return {
    group: container,
    wickTopY: finalBox.max.y,
    bounds: finalBox,
    materials,
  };
}
