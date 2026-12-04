import React, { useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { GraphicsQuality } from '../../types/studio';
import type { PlanetEnvironmentSnapshot } from './planetEnvironment';
import { PLANET_SEA_RADIUS, samplePlanetNormal, samplePlanetSurface } from './planetMath';

export interface TracksHandle {
  emitPrint: (
    dir: THREE.Vector3,
    fwd: THREE.Vector3,
    normal: THREE.Vector3,
    kind: 'snow' | 'sand' | 'mud' | 'ice',
    sizeMeters: number,
    emitPuff?: boolean,
    isSkid?: boolean
  ) => void;
  emitWaterSplash: (dir: THREE.Vector3, normal: THREE.Vector3, count?: number) => void;
}

interface Props {
  quality: GraphicsQuality;
  orbitGlobe: boolean;
  renderOriginRef: React.MutableRefObject<THREE.Vector3>;
  envSnapshotRef: React.MutableRefObject<PlanetEnvironmentSnapshot>;
}

interface PrintSlot {
  active: boolean;
  worldPos64: THREE.Vector3;
  quat: THREE.Quaternion;
  scale: number;
  stretchZ: number;
  age: number;
  maxAge: number;
  color: THREE.Color;
}

interface PuffSlot {
  active: boolean;
  worldPos64: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  maxAge: number;
  color: THREE.Color;
}

const MAX_PRINTS = 96;
const MAX_PUFFS = 40;

const _bx = new THREE.Vector3();
const _by = new THREE.Vector3();
const _bz = new THREE.Vector3();
const _mat = new THREE.Matrix4();
const _tmpPos = new THREE.Vector3();
const _scaleVec = new THREE.Vector3();
const _cSnow = new THREE.Color('#46648b');
const _cIce = new THREE.Color('#b6daff');
const _cSand = new THREE.Color('#664720');
const _cMud = new THREE.Color('#3b2d1f');
const _cPuffSnow = new THREE.Color('#eef7ff');
const _cPuffSand = new THREE.Color('#e6c98e');
const _cPuffMud = new THREE.Color('#7a6248');
const _cPuffWater = new THREE.Color('#cbefff');

function createPrintDecalTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 64, 64);
    const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 28);
    g.addColorStop(0, 'rgba(255,255,255,0.88)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.45)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(32, 32, 20, 26, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function createPuffTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(16, 16, 1, 16, 16, 15);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.45)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 32, 32);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

export const SphericalTracksLayer = React.forwardRef<TracksHandle, Props>(
  ({ quality, orbitGlobe, renderOriginRef, envSnapshotRef }, ref) => {
    const instRef = useRef<THREE.InstancedMesh | null>(null);
    const puffsRef = useRef<THREE.Points | null>(null);
    const cursorRef = useRef(0);
    const puffCursorRef = useRef(0);

    const prints = useMemo<PrintSlot[]>(
      () =>
        Array.from({ length: MAX_PRINTS }, () => ({
          active: false,
          worldPos64: new THREE.Vector3(),
          quat: new THREE.Quaternion(),
          scale: 0.4,
          stretchZ: 1.0,
          age: 0,
          maxAge: 20,
          color: new THREE.Color('#778899'),
        })),
      []
    );

    const puffs = useMemo<PuffSlot[]>(
      () =>
        Array.from({ length: MAX_PUFFS }, () => ({
          active: false,
          worldPos64: new THREE.Vector3(),
          vel: new THREE.Vector3(),
          age: 0,
          maxAge: 0.75,
          color: new THREE.Color('#eef6ff'),
        })),
      []
    );

    const { printGeo, printMat, puffGeo, puffMat } = useMemo(() => {
      const pTex = createPrintDecalTexture();
      const geo = new THREE.PlaneGeometry(1, 1);
      geo.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({
        map: pTex,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
      });

      const dTex = createPuffTexture();
      const posArr = new Float32Array(MAX_PUFFS * 3);
      const colArr = new Float32Array(MAX_PUFFS * 3);
      const pg = new THREE.BufferGeometry();
      const pAttr = new THREE.BufferAttribute(posArr, 3);
      pAttr.setUsage(THREE.DynamicDrawUsage);
      const cAttr = new THREE.BufferAttribute(colArr, 3);
      cAttr.setUsage(THREE.DynamicDrawUsage);
      pg.setAttribute('position', pAttr);
      pg.setAttribute('color', cAttr);
      const pm = new THREE.PointsMaterial({
        map: dTex,
        size: 0.76,
        vertexColors: true,
        transparent: true,
        opacity: 0.74,
        alphaTest: 0.02,
        depthWrite: false,
        sizeAttenuation: true,
      });

      return { printGeo: geo, printMat: mat, puffGeo: pg, puffMat: pm };
    }, []);

    useEffect(() => {
      return () => {
        printGeo.dispose();
        printMat.map?.dispose();
        printMat.dispose();
        puffGeo.dispose();
        puffMat.map?.dispose();
        puffMat.dispose();
      };
    }, [printGeo, printMat, puffGeo, puffMat]);

    useImperativeHandle(
      ref,
      () => ({
        emitPrint: (dir, fwd, normal, kind, sizeMeters, emitPuff = true, isSkid = false) => {
          if (orbitGlobe) return;
          const surf = samplePlanetSurface(dir.x, dir.y, dir.z);
          if (surf.height < 0.02) return;
          samplePlanetNormal(dir.x, dir.y, dir.z, _by);
          _by.lerp(normal, 0.5).normalize();

          _bz.copy(fwd).addScaledVector(_by, -fwd.dot(_by));
          if (_bz.lengthSq() < 1e-6) return;
          _bz.normalize();
          _bx.crossVectors(_by, _bz).normalize();
          _bz.crossVectors(_bx, _by).normalize();
          _mat.makeBasis(_bx, _by, _bz);

          const slot = prints[cursorRef.current];
          cursorRef.current = (cursorRef.current + 1) % MAX_PRINTS;
          slot.active = true;
          slot.age = 0;
          slot.maxAge = quality === 'low' ? 12 : 20;
          slot.scale = sizeMeters * 1.25;
          slot.stretchZ = isSkid ? 2.0 : 1.0;
          slot.worldPos64.copy(dir).multiplyScalar(surf.radius + 0.085);
          slot.quat.setFromRotationMatrix(_mat);
          slot.color.copy(kind === 'snow' ? _cSnow : kind === 'ice' ? _cIce : kind === 'sand' ? _cSand : _cMud);

          if ((emitPuff || isSkid) && quality !== 'low') {
            const puffCount = isSkid ? 4 : 2;
            for (let k = 0; k < puffCount; k++) {
              const ps = puffs[puffCursorRef.current];
              puffCursorRef.current = (puffCursorRef.current + 1) % MAX_PUFFS;
              ps.active = true;
              ps.age = 0;
              ps.maxAge = (isSkid ? 0.65 : 0.52) + Math.random() * 0.25;
              ps.worldPos64.copy(dir).multiplyScalar(surf.radius + 0.24);
              ps.vel
                .copy(_by)
                .multiplyScalar((isSkid ? 1.45 : 1.1) + Math.random() * 0.9)
                .addScaledVector(_bz, (isSkid ? 0.9 : -0.8) - Math.random() * 0.5)
                .addScaledVector(_bx, (Math.random() - 0.5) * 1.3);
              ps.color.copy(kind === 'snow' || kind === 'ice' ? _cPuffSnow : kind === 'sand' ? _cPuffSand : _cPuffMud);
            }
          }
        },
        emitWaterSplash: (dir, normal, count = 4) => {
          if (orbitGlobe || quality === 'low') return;
          for (let k = 0; k < count; k++) {
            const ps = puffs[puffCursorRef.current];
            puffCursorRef.current = (puffCursorRef.current + 1) % MAX_PUFFS;
            ps.active = true;
            ps.age = 0;
            ps.maxAge = 0.45 + Math.random() * 0.28;
            ps.worldPos64.copy(dir).multiplyScalar(PLANET_SEA_RADIUS + 0.12);
            ps.vel
              .copy(normal)
              .multiplyScalar(1.8 + Math.random() * 1.4)
              .add(new THREE.Vector3((Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 1.6));
            ps.color.copy(_cPuffWater);
          }
        },
      }),
      [orbitGlobe, prints, puffs, quality]
    );

    useFrame((_, rawDelta) => {
      const dt = Math.min(rawDelta, 0.08);
      const origin = renderOriginRef.current;
      const env = envSnapshotRef.current;
      const washMul = 1 + env.rainIntensity * 1.8 + env.sandstormIntensity * 2.2;

      const mesh = instRef.current;
      if (mesh) {
        if (orbitGlobe) {
          mesh.count = 0;
        } else {
          let visibleCount = 0;
          for (let i = 0; i < MAX_PRINTS; i++) {
            const slot = prints[i];
            if (!slot.active) continue;
            slot.age += dt * washMul;
            if (slot.age >= slot.maxAge) {
              slot.active = false;
              continue;
            }
            const distSq = slot.worldPos64.distanceToSquared(origin);
            if (distSq > 95 * 95) continue;

            const fade = Math.max(0.05, 1 - slot.age / slot.maxAge);
            const sc = slot.scale * (0.85 + 0.15 * fade);
            _tmpPos.set(
              slot.worldPos64.x - origin.x,
              slot.worldPos64.y - origin.y,
              slot.worldPos64.z - origin.z
            );
            _scaleVec.set(sc * 0.72, sc, sc * slot.stretchZ);
            _mat.compose(_tmpPos, slot.quat, _scaleVec);
            mesh.setMatrixAt(visibleCount, _mat);
            mesh.setColorAt(visibleCount, slot.color);
            visibleCount++;
          }
          mesh.count = visibleCount;
          mesh.instanceMatrix.needsUpdate = true;
          if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        }
      }

      const pt = puffsRef.current;
      if (pt) {
        if (orbitGlobe) {
          pt.visible = false;
        } else {
          const pAttr = puffGeo.getAttribute('position') as THREE.BufferAttribute;
          const cAttr = puffGeo.getAttribute('color') as THREE.BufferAttribute;
          const pArr = pAttr.array as Float32Array;
          const cArr = cAttr.array as Float32Array;
          let count = 0;
          for (let i = 0; i < MAX_PUFFS; i++) {
            const ps = puffs[i];
            if (!ps.active) continue;
            ps.age += dt;
            if (ps.age >= ps.maxAge) {
              ps.active = false;
              continue;
            }
            ps.worldPos64.addScaledVector(ps.vel, dt);
            ps.vel.multiplyScalar(1 - Math.min(0.8, dt * 3.0));
            const i3 = count * 3;
            pArr[i3] = ps.worldPos64.x - origin.x;
            pArr[i3 + 1] = ps.worldPos64.y - origin.y;
            pArr[i3 + 2] = ps.worldPos64.z - origin.z;
            const b = 1 - ps.age / ps.maxAge;
            cArr[i3] = ps.color.r * b;
            cArr[i3 + 1] = ps.color.g * b;
            cArr[i3 + 2] = ps.color.b * b;
            count++;
          }
          pt.visible = count > 0;
          if (count > 0) {
            puffGeo.setDrawRange(0, count);
            pAttr.needsUpdate = true;
            cAttr.needsUpdate = true;
          }
        }
      }
    });

    return (
      <group name="SphericalTracksAndPuffs">
        <instancedMesh
          ref={instRef}
          args={[printGeo, printMat, MAX_PRINTS]}
          frustumCulled={false}
          renderOrder={3}
        />
        <points ref={puffsRef} geometry={puffGeo} material={puffMat} visible={false} frustumCulled={false} />
      </group>
    );
  }
);
SphericalTracksLayer.displayName = 'SphericalTracksLayer';

