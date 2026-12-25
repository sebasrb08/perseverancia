import * as THREE from 'three';

const smooth = THREE.MathUtils.smoothstep;

function hash(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
// Ruido de valor 2D suave, entre 0 y 1.
export function noise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const u = x - xi, v = y - yi;
  const a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  const top = hash(xi, yi) * (1 - a) + hash(xi + 1, yi) * a;
  const bot = hash(xi, yi + 1) * (1 - a) + hash(xi + 1, yi + 1) * a;
  return top * (1 - b) + bot * b;
}

// Perfil de duna: subida larga y suave (barlovento), caída corta (sotavento).
function dune(t) {
  const f = t - Math.floor(t);
  const k = f < 0.7 ? f / 0.7 : (1 - f) / 0.3;
  return k * k * (3 - 2 * k);
}

// Devuelve la altura y datos para colorear.
function sample(x, z) {
  const d = Math.hypot(x, z);
  const warp = noise(x * 0.012, z * 0.012) * 2.4 + noise(x * 0.04, z * 0.04) * 0.35;
  const size = 0.35 + noise(x * 0.015 + 40, z * 0.015) * 0.9;
  // Llanura más suave en el centro, donde irá el rover.
  const plain = 0.3 + 0.7 * smooth(d, 12, 50);
  const crest = dune(x * 0.012 + z * 0.02 + warp);
  let h = crest * 5 * size * plain;
  h += noise(x * 0.09, z * 0.09) * 0.6;
  // Ondulaciones finas de arena cerca de la cámara.
  const ripple = Math.sin((x * 0.6 + z * 1.1) * 2.2 + noise(x * 0.05, z * 0.05) * 14 + noise(x * 0.3, z * 0.3) * 1.5);
  h += ripple * 0.03 * (0.4 + noise(x * 0.07 + 5, z * 0.07)) * (1 - smooth(d, 40, 120));
  // Montañas lejanas (borde del cráter).
  const far = smooth(d, 170, 420);
  h += far * (noise(x * 0.008 + 9, z * 0.008) * 65 + noise(x * 0.03, z * 0.03) * 12 - 14);
  return { h, crest: crest * size, far };
}

export function heightAt(x, z) {
  return sample(x, z).h;
}

export function createTerrain() {
  const seg = 512;
  const geo = new THREE.PlaneGeometry(2, 2, seg, seg).rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  const colors = new Float32Array(p.count * 3);
  // Más vértices en el centro, donde está la cámara.
  const stretch = (t) => Math.sign(t) * (Math.abs(t) * 0.16 + Math.abs(t) ** 3 * 0.84) * 650;

  const base = new THREE.Color('#b8653c');
  const light = new THREE.Color('#d6935c');
  const basalt = new THREE.Color('#5e3123');
  const rock = new THREE.Color('#8a4a32');
  const c = new THREE.Color();

  for (let i = 0; i < p.count; i++) {
    const x = stretch(p.getX(i)), z = stretch(p.getZ(i));
    const s = sample(x, z);
    p.setXYZ(i, x, s.h, z);

    const patch = smooth(noise(x * 0.02 + 3, z * 0.02), 0.55, 0.85);
    const grain = 0.9 + noise(x * 0.18, z * 0.18) * 0.2;
    c.copy(base)
      .lerp(light, Math.min(s.crest, 1) * 0.55)
      .lerp(basalt, patch * 0.55 * (1 - Math.min(s.crest, 1)))
      .lerp(rock, s.far * 0.6)
      .multiplyScalar(grain);
    colors.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();

  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  return mesh;
}
