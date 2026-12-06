import * as THREE from 'three';

/**
 * Loads a vertically stacked strip image (W x (H * layers)) into a WebGL2 DataArrayTexture
 * with mipmaps, RepeatWrapping, NoColorSpace, and exact anisotropy matching the active quality tier.
 */
export function loadTerrainNrArrayTexture(
  url: string,
  sliceSize: number,
  layers: number,
  anisotropy: number
): THREE.DataArrayTexture {
  const fallback = new Uint8Array(layers * 4);
  for (let i = 0; i < layers; i++) {
    fallback[i * 4] = 128;
    fallback[i * 4 + 1] = 128;
    fallback[i * 4 + 2] = 224;
    fallback[i * 4 + 3] = 255;
  }

  const tex = new THREE.DataArrayTexture(fallback, 1, 1, layers);
  tex.format = THREE.RGBAFormat;
  tex.type = THREE.UnsignedByteType;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.flipY = false;
  tex.unpackAlignment = 1;
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  tex.userData = { disposed: false };
  tex.needsUpdate = true;

  if (typeof window === 'undefined' || typeof Image === 'undefined') {
    return tex;
  }

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    if (tex.userData?.disposed) return;
    const w = sliceSize;
    const h = sliceSize * layers;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(img, 0, 0, w, h);
    const imgData = ctx.getImageData(0, 0, w, h);
    const bytes = new Uint8Array(imgData.data.buffer);
    tex.image = { data: bytes, width: w, height: h / layers, depth: layers };
    tex.needsUpdate = true;
  };
  img.src = url;

  return tex;
}

export function disposeTerrainNrArrayTexture(tex: THREE.DataArrayTexture): void {
  tex.userData = { ...(tex.userData || {}), disposed: true };
  tex.dispose();
}
