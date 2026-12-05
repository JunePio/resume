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
 * Lightweight LatheGeometry procedural candle + antique brass saucer fallback
 * used automatically when GLB loading fails or times out.
 */
export function createProceduralCandleTemplate(variant: 'tall' | 'short'): THREE.Group {
  const root = new THREE.Group();
  const isTall = variant === 'tall';

  const waxHeight = isTall ? 1.05 : 0.72;
  const waxRadius = isTall ? 0.22 : 0.27;
  const dishRadius = isTall ? 0.38 : 0.42;

  const waxMat = new THREE.MeshStandardMaterial({
    color: 0xdccbb0,
    roughness: 0.68,
    metalness: 0.04,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0x8f6b39,
    roughness: 0.38,
    metalness: 0.78,
  });
  const wickMat = new THREE.MeshStandardMaterial({
    color: 0x221b16,
    roughness: 0.9,
    metalness: 0.05,
  });

  // Antique saucer holder profile
  const dishPoints: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(dishRadius * 0.72, 0.0),
    new THREE.Vector2(dishRadius * 0.85, 0.045),
    new THREE.Vector2(dishRadius, 0.095),
    new THREE.Vector2(dishRadius * 0.94, 0.11),
    new THREE.Vector2(dishRadius * 0.68, 0.04),
    new THREE.Vector2(0.0, 0.04),
  ];
  const dishGeo = new THREE.LatheGeometry(dishPoints, 28);
  const dishMesh = new THREE.Mesh(dishGeo, brassMat);
  root.add(dishMesh);

  // Side ring handle
  const ringGeo = new THREE.TorusGeometry(0.085, 0.016, 10, 24);
  const ringMesh = new THREE.Mesh(ringGeo, brassMat);
  ringMesh.position.set(dishRadius + 0.065, 0.1, 0);
  root.add(ringMesh);

  // Sculpted melted beeswax pillar profile
  const waxBaseY = 0.04;
  const waxPoints: THREE.Vector2[] = [
    new THREE.Vector2(0.0, waxBaseY),
    new THREE.Vector2(waxRadius * 1.15, waxBaseY),
    new THREE.Vector2(waxRadius * 1.08, waxBaseY + 0.06),
    new THREE.Vector2(waxRadius * 0.98, waxBaseY + waxHeight * 0.35),
    new THREE.Vector2(waxRadius * 1.03, waxBaseY + waxHeight * 0.65),
    new THREE.Vector2(waxRadius * 0.95, waxBaseY + waxHeight * 0.88),
    new THREE.Vector2(waxRadius * 1.04, waxBaseY + waxHeight),
    new THREE.Vector2(waxRadius * 0.78, waxBaseY + waxHeight - 0.04),
    new THREE.Vector2(0.0, waxBaseY + waxHeight - 0.03),
  ];
  const waxGeo = new THREE.LatheGeometry(waxPoints, 28);
  const waxMesh = new THREE.Mesh(waxGeo, waxMat);
  root.add(waxMesh);

  // Short unlit wick
  const wickGeo = new THREE.CylinderGeometry(0.014, 0.017, 0.08, 8);
  const wickMesh = new THREE.Mesh(wickGeo, wickMat);
  wickMesh.position.set(0, waxBaseY + waxHeight + 0.01, 0);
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
