import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

function loadPbrTex(url: string, repX: number, repY: number, isColor: boolean): THREE.Texture {
  const tex = new THREE.TextureLoader().load(url);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repX, repY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 2;
  return tex;
}

export interface CastlePbrMaterialSet {
  marbleWall: THREE.MeshStandardMaterial;
  marbleFloor: THREE.MeshStandardMaterial;
  ashlarWall: THREE.MeshStandardMaterial;
  slateRoof: THREE.MeshStandardMaterial;
  hallTileFloor: THREE.MeshStandardMaterial;
  ancientBrickMoss: THREE.MeshStandardMaterial;
  ancientBrickRed: THREE.MeshStandardMaterial;
  ivyDrape: THREE.MeshStandardMaterial;
  goldTrim: THREE.MeshStandardMaterial;
  sapphireVelvet: THREE.MeshStandardMaterial;
}

/** Shared CC0 Poly Haven 1K PBR material suite for both Royal Sunspire Palace & Forgotten Citadel. */
export function useCastlePbrMaterials(): CastlePbrMaterialSet {
  const mats = useMemo(() => {
    const mDiff = loadPbrTex('/assets/castles/textures/marble_01_diff.jpg', 4, 4, true);
    const mNor = loadPbrTex('/assets/castles/textures/marble_01_nor.jpg', 4, 4, false);

    const mbDiff = loadPbrTex('/assets/castles/textures/medieval_blocks_03_diff.jpg', 3, 2, true);
    const mbNor = loadPbrTex('/assets/castles/textures/medieval_blocks_03_nor.jpg', 3, 2, false);

    const rsDiff = loadPbrTex('/assets/castles/textures/roof_slates_02_diff.jpg', 4, 3, true);
    const rsNor = loadPbrTex('/assets/castles/textures/roof_slates_02_nor.jpg', 4, 3, false);

    const ftDiff = loadPbrTex('/assets/castles/textures/floor_tiles_06_diff.jpg', 5, 5, true);

    const bmDiff = loadPbrTex('/assets/castles/textures/brick_moss_001_diff.jpg', 4, 4, true);
    const bmNor = loadPbrTex('/assets/castles/textures/brick_moss_001_nor.jpg', 4, 4, false);

    const cbDiff = loadPbrTex('/assets/castles/textures/castle_brick_02_red_diff.jpg', 3, 3, true);

    const ivyDiff = loadPbrTex('/assets/open-world/textures/ivy_diff_alpha.png', 3, 2, true);

    return {
      textures: [mDiff, mNor, mbDiff, mbNor, rsDiff, rsNor, ftDiff, bmDiff, bmNor, cbDiff, ivyDiff],
      set: {
        marbleWall: new THREE.MeshStandardMaterial({
          map: mDiff,
          normalMap: mNor,
          color: '#f4efe6',
          roughness: 0.42,
          metalness: 0.04,
          envMapIntensity: 0.85,
        }),
        marbleFloor: new THREE.MeshStandardMaterial({
          map: mDiff,
          normalMap: mNor,
          color: '#ece5d8',
          roughness: 0.36,
          metalness: 0.06,
          envMapIntensity: 0.92,
        }),
        ashlarWall: new THREE.MeshStandardMaterial({
          map: mbDiff,
          normalMap: mbNor,
          color: '#e6dccb',
          roughness: 0.78,
          metalness: 0.03,
          envMapIntensity: 0.65,
        }),
        slateRoof: new THREE.MeshStandardMaterial({
          map: rsDiff,
          normalMap: rsNor,
          color: '#25395c',
          roughness: 0.48,
          metalness: 0.16,
          envMapIntensity: 0.88,
        }),
        hallTileFloor: new THREE.MeshStandardMaterial({
          map: ftDiff,
          color: '#dfd8cd',
          roughness: 0.36,
          metalness: 0.08,
          envMapIntensity: 0.95,
        }),
        ancientBrickMoss: new THREE.MeshStandardMaterial({
          map: bmDiff,
          normalMap: bmNor,
          color: '#9aa88c',
          roughness: 0.88,
          metalness: 0.02,
          envMapIntensity: 0.48,
        }),
        ancientBrickRed: new THREE.MeshStandardMaterial({
          map: cbDiff,
          color: '#7a756c',
          roughness: 0.86,
          metalness: 0.03,
          envMapIntensity: 0.45,
        }),
        ivyDrape: new THREE.MeshStandardMaterial({
          map: ivyDiff,
          alphaTest: 0.32,
          transparent: false,
          side: THREE.DoubleSide,
          roughness: 0.68,
          metalness: 0.02,
          color: '#88b878',
          envMapIntensity: 0.55,
        }),
        goldTrim: new THREE.MeshStandardMaterial({
          color: '#f2c15a',
          roughness: 0.22,
          metalness: 0.92,
          envMapIntensity: 1.4,
        }),
        sapphireVelvet: new THREE.MeshStandardMaterial({
          color: '#12296b',
          roughness: 0.82,
          metalness: 0.08,
          envMapIntensity: 0.55,
        }),
      } satisfies CastlePbrMaterialSet,
    };
  }, []);

  useEffect(() => {
    return () => {
      mats.textures.forEach((t) => t.dispose());
      Object.values(mats.set).forEach((m) => m.dispose());
    };
  }, [mats]);

  return mats.set;
}

export interface StaticPieceSpec {
  geometry: THREE.BufferGeometry;
  pos?: [number, number, number];
  rot?: [number, number, number];
  scale?: [number, number, number];
}

/** Transform and merge heterogeneous static geometries sharing one material into a single draw call. */
export function mergeStaticPieces(pieces: StaticPieceSpec[]): THREE.BufferGeometry {
  if (pieces.length === 0) return new THREE.BufferGeometry();
  const mat = new THREE.Matrix4();
  const euler = new THREE.Euler();
  const quat = new THREE.Quaternion();
  const posV = new THREE.Vector3();
  const sclV = new THREE.Vector3();

  const prepped: THREE.BufferGeometry[] = [];
  for (const p of pieces) {
    const g = p.geometry.index ? p.geometry.toNonIndexed() : p.geometry.clone();
    p.geometry.dispose();
    if (p.rot) euler.set(p.rot[0], p.rot[1], p.rot[2]);
    else euler.set(0, 0, 0);
    quat.setFromEuler(euler);
    posV.set(...(p.pos ?? [0, 0, 0]));
    sclV.set(...(p.scale ?? [1, 1, 1]));
    mat.compose(posV, quat, sclV);
    g.applyMatrix4(mat);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) {
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    }
    prepped.push(g);
  }
  const merged = mergeGeometries(prepped, false);
  prepped.forEach((g) => g.dispose());
  if (!merged) return new THREE.BufferGeometry();
  merged.computeBoundingSphere();
  return merged;
}

