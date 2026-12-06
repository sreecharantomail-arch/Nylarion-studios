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

function createGrainTexture(
  kind: 'wood' | 'plaster' | 'velvet' | 'basalt' | 'iron' | 'boxwood'
): { map: THREE.DataTexture; rough: THREE.DataTexture } {
  const s = 64;
  const rgb = new Uint8Array(s * s * 4);
  const rgh = new Uint8Array(s * s * 4);
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const idx = (y * s + x) * 4;
      const h = Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;
      let luma = 215;
      let rVal = 195;
      if (kind === 'wood') {
        const ring = Math.sin(x * 0.48 + Math.sin(y * 0.14) * 2.1) * 0.5 + 0.5;
        const seam = x % 16 === 0 ? 0.62 : 1.0;
        luma = Math.round((152 + ring * 78 + (h - 0.5) * 18) * seam);
        rVal = Math.round(168 + (1 - ring) * 52);
      } else if (kind === 'plaster') {
        const blotch = Math.sin(x * 0.22 + y * 0.17) * Math.cos(x * 0.15 - y * 0.24) * 0.5 + 0.5;
        luma = Math.round(212 + blotch * 30 + (h - 0.5) * 14);
        rVal = Math.round(206 + (1 - blotch) * 34);
      } else if (kind === 'velvet') {
        const weave = (Math.sin(x * 1.57) * Math.sin(y * 1.57)) * 0.5 + 0.5;
        luma = Math.round(196 + weave * 46 + (h - 0.5) * 10);
        rVal = Math.round(190 + (1 - weave) * 40);
      } else if (kind === 'basalt') {
        const cleft = Math.sin(x * 0.28 - y * 0.31) * 0.5 + 0.5;
        luma = Math.round(168 + cleft * 62 + (h - 0.5) * 28);
        rVal = Math.round(140 + (1 - cleft) * 78);
      } else if (kind === 'iron') {
        luma = Math.round(188 + (h - 0.5) * 48);
        rVal = Math.round(92 + h * 74);
      } else {
        // boxwood
        const leaf = Math.sin(x * 0.9 + y * 0.7) * Math.cos(x * 0.8 - y * 1.1) * 0.5 + 0.5;
        luma = Math.round(162 + leaf * 84 + (h - 0.5) * 24);
        rVal = Math.round(198 + (1 - leaf) * 40);
      }
      rgb[idx] = rgb[idx + 1] = rgb[idx + 2] = Math.max(40, Math.min(255, luma));
      rgb[idx + 3] = 255;
      rgh[idx] = rgh[idx + 1] = rgh[idx + 2] = Math.max(40, Math.min(250, rVal));
      rgh[idx + 3] = 255;
    }
  }
  const map = new THREE.DataTexture(rgb, s, s, THREE.RGBAFormat);
  const rough = new THREE.DataTexture(rgh, s, s, THREE.RGBAFormat);
  for (const t of [map, rough]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(3, 3);
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.needsUpdate = true;
  }
  map.colorSpace = THREE.SRGBColorSpace;
  rough.colorSpace = THREE.NoColorSpace;
  return { map, rough };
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
  oakWood: THREE.MeshStandardMaterial;
  stuccoPlaster: THREE.MeshStandardMaterial;
  crimsonCloth: THREE.MeshStandardMaterial;
  obsidianBasalt: THREE.MeshStandardMaterial;
  wroughtIron: THREE.MeshStandardMaterial;
  gardenFoliage: THREE.MeshStandardMaterial;
}

/** Shared CC0 Poly Haven 1K PBR material suite for both Royal Sunspire Palace & Forgotten Citadel. */
export function useCastlePbrMaterials(): CastlePbrMaterialSet {
  const mats = useMemo(() => {
    const mDiff = loadPbrTex('/assets/castles/textures/marble_01_diff.jpg', 4, 4, true);
    const mNor = loadPbrTex('/assets/castles/textures/marble_01_nor.jpg', 4, 4, false);
    const mRough = loadPbrTex('/assets/castles/textures/marble_01_rough.jpg', 4, 4, false);

    const mbDiff = loadPbrTex('/assets/castles/textures/medieval_blocks_03_diff.jpg', 3, 2, true);
    const mbNor = loadPbrTex('/assets/castles/textures/medieval_blocks_03_nor.jpg', 3, 2, false);
    const mbRough = loadPbrTex('/assets/castles/textures/medieval_blocks_03_rough.jpg', 3, 2, false);

    const rsDiff = loadPbrTex('/assets/castles/textures/roof_slates_02_diff.jpg', 4, 3, true);
    const rsNor = loadPbrTex('/assets/castles/textures/roof_slates_02_nor.jpg', 4, 3, false);
    const rsRough = loadPbrTex('/assets/castles/textures/roof_slates_02_rough.jpg', 4, 3, false);

    const ftDiff = loadPbrTex('/assets/castles/textures/floor_tiles_06_diff.jpg', 5, 5, true);
    const ftNor = loadPbrTex('/assets/castles/textures/floor_tiles_06_nor.jpg', 5, 5, false);
    const ftRough = loadPbrTex('/assets/castles/textures/floor_tiles_06_rough.jpg', 5, 5, false);

    const bmDiff = loadPbrTex('/assets/castles/textures/brick_moss_001_diff.jpg', 4, 4, true);
    const bmNor = loadPbrTex('/assets/castles/textures/brick_moss_001_nor.jpg', 4, 4, false);
    const bmRough = loadPbrTex('/assets/castles/textures/brick_moss_001_rough.jpg', 4, 4, false);

    const cbDiff = loadPbrTex('/assets/castles/textures/castle_brick_02_red_diff.jpg', 3, 3, true);
    const cbNor = loadPbrTex('/assets/castles/textures/castle_brick_02_red_nor.jpg', 3, 3, false);
    const cbRough = loadPbrTex('/assets/castles/textures/castle_brick_02_red_rough.jpg', 3, 3, false);

    const ivyDiff = loadPbrTex('/assets/open-world/textures/ivy_diff_alpha.png', 3, 2, true);
    const ivyNor = loadPbrTex('/assets/open-world/textures/ivy_nor.jpg', 3, 2, false);
    const ivyRough = loadPbrTex('/assets/open-world/textures/ivy_rough.jpg', 3, 2, false);

    const woodTex = createGrainTexture('wood');
    const plasterTex = createGrainTexture('plaster');
    const velvetTex = createGrainTexture('velvet');
    const basaltTex = createGrainTexture('basalt');
    const ironTex = createGrainTexture('iron');
    const boxwoodTex = createGrainTexture('boxwood');

    return {
      textures: [
        mDiff, mNor, mRough,
        mbDiff, mbNor, mbRough,
        rsDiff, rsNor, rsRough,
        ftDiff, ftNor, ftRough,
        bmDiff, bmNor, bmRough,
        cbDiff, cbNor, cbRough,
        ivyDiff, ivyNor, ivyRough,
        woodTex.map, woodTex.rough,
        plasterTex.map, plasterTex.rough,
        velvetTex.map, velvetTex.rough,
        basaltTex.map, basaltTex.rough,
        ironTex.map, ironTex.rough,
        boxwoodTex.map, boxwoodTex.rough,
      ],
      set: {
        marbleWall: new THREE.MeshStandardMaterial({
          map: mDiff,
          normalMap: mNor,
          roughnessMap: mRough,
          color: '#f4efe6',
          roughness: 0.68,
          metalness: 0.04,
          envMapIntensity: 0.85,
        }),
        marbleFloor: new THREE.MeshStandardMaterial({
          map: mDiff,
          normalMap: mNor,
          roughnessMap: mRough,
          color: '#ece5d8',
          roughness: 0.56,
          metalness: 0.06,
          envMapIntensity: 0.94,
        }),
        ashlarWall: new THREE.MeshStandardMaterial({
          map: mbDiff,
          normalMap: mbNor,
          roughnessMap: mbRough,
          color: '#e6dccb',
          roughness: 0.88,
          metalness: 0.03,
          envMapIntensity: 0.65,
        }),
        slateRoof: new THREE.MeshStandardMaterial({
          map: rsDiff,
          normalMap: rsNor,
          roughnessMap: rsRough,
          color: '#2d4368',
          roughness: 0.66,
          metalness: 0.14,
          envMapIntensity: 0.88,
        }),
        hallTileFloor: new THREE.MeshStandardMaterial({
          map: ftDiff,
          normalMap: ftNor,
          roughnessMap: ftRough,
          color: '#dfd8cd',
          roughness: 0.58,
          metalness: 0.08,
          envMapIntensity: 0.96,
        }),
        ancientBrickMoss: new THREE.MeshStandardMaterial({
          map: bmDiff,
          normalMap: bmNor,
          roughnessMap: bmRough,
          color: '#9aa88c',
          roughness: 0.92,
          metalness: 0.02,
          envMapIntensity: 0.48,
        }),
        ancientBrickRed: new THREE.MeshStandardMaterial({
          map: cbDiff,
          normalMap: cbNor,
          roughnessMap: cbRough,
          color: '#887f74',
          roughness: 0.9,
          metalness: 0.03,
          envMapIntensity: 0.45,
        }),
        ivyDrape: new THREE.MeshStandardMaterial({
          map: ivyDiff,
          normalMap: ivyNor,
          roughnessMap: ivyRough,
          alphaTest: 0.32,
          transparent: false,
          side: THREE.DoubleSide,
          roughness: 0.82,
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
          map: velvetTex.map,
          roughnessMap: velvetTex.rough,
          color: '#193582',
          roughness: 0.86,
          metalness: 0.06,
          envMapIntensity: 0.58,
        }),
        oakWood: new THREE.MeshStandardMaterial({
          map: woodTex.map,
          roughnessMap: woodTex.rough,
          color: '#784c2b',
          roughness: 0.78,
          metalness: 0.04,
          envMapIntensity: 0.62,
        }),
        stuccoPlaster: new THREE.MeshStandardMaterial({
          map: plasterTex.map,
          roughnessMap: plasterTex.rough,
          color: '#ece2cf',
          roughness: 0.88,
          metalness: 0.02,
          envMapIntensity: 0.52,
        }),
        crimsonCloth: new THREE.MeshStandardMaterial({
          map: velvetTex.map,
          roughnessMap: velvetTex.rough,
          color: '#8c1f32',
          roughness: 0.84,
          metalness: 0.05,
          envMapIntensity: 0.60,
          side: THREE.DoubleSide,
        }),
        obsidianBasalt: new THREE.MeshStandardMaterial({
          map: basaltTex.map,
          roughnessMap: basaltTex.rough,
          color: '#252934',
          roughness: 0.56,
          metalness: 0.22,
          envMapIntensity: 0.72,
        }),
        wroughtIron: new THREE.MeshStandardMaterial({
          map: ironTex.map,
          roughnessMap: ironTex.rough,
          color: '#32363e',
          roughness: 0.44,
          metalness: 0.84,
          envMapIntensity: 0.96,
        }),
        gardenFoliage: new THREE.MeshStandardMaterial({
          map: boxwoodTex.map,
          roughnessMap: boxwoodTex.rough,
          color: '#346d34',
          roughness: 0.86,
          metalness: 0.02,
          envMapIntensity: 0.45,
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

