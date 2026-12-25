import * as THREE from 'three';
import { heightAt, noise } from './terrain.js';

// Números aleatorios con semilla: la escena sale igual cada vez.
function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Una roca: icosaedro deformado con ruido y base aplanada.
function rockGeometry(seed) {
  const geo = new THREE.IcosahedronGeometry(1, 2);
  const p = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = noise(v.x * 1.6 + seed, v.y * 1.6) + noise(v.y * 2.4, v.z * 2.4 + seed) * 0.6 + noise(v.z * 4 + seed, v.x * 4) * 0.25;
    v.multiplyScalar(0.7 + n * 0.32);
    if (v.y < -0.15) v.y = -0.15 + (v.y + 0.15) * 0.25;
    p.setXYZ(i, v.x, v.y * 0.7, v.z * 0.85);
  }
  geo.computeVertexNormals();
  return geo;
}

export function createRocks() {
  const rand = rng(42);
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true });
  const dark = new THREE.Color('#6b3a27'), red = new THREE.Color('#a0603f');

  // Rocas protagonistas, colocadas a mano para la composición.
  const hero = [
    [-5, 10, 1.6], [7, 4, 1.1], [-13, -8, 2.6], [16, -20, 3.2],
    [-2, -2, 0.7], [3, 14, 0.45], [-24, -30, 4], [10, 9, 0.6],
  ];
  const items = hero.map(([x, z, s]) => ({ x, z, s }));
  while (items.length < 700) {
    const r = Math.sqrt(rand()) * 160, a = rand() * Math.PI * 2;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.abs(x) < 3 && z > 8 && z < 32) continue; // despejar el frente de la cámara
    items.push({ x, z, s: 0.08 + Math.pow(rand(), 5) * 2.2 });
  }

  const variants = 4;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const pos = new THREE.Vector3(), scl = new THREE.Vector3(), col = new THREE.Color();
  for (let k = 0; k < variants; k++) {
    const mine = items.filter((_, i) => i % variants === k);
    const mesh = new THREE.InstancedMesh(rockGeometry(k * 17.3), mat, mine.length);
    mine.forEach((it, i) => {
      pos.set(it.x, heightAt(it.x, it.z) - it.s * 0.08, it.z);
      e.set((rand() - 0.5) * 0.3, rand() * Math.PI * 2, (rand() - 0.5) * 0.3);
      scl.set(it.s * (0.8 + rand() * 0.5), it.s * (0.7 + rand() * 0.5), it.s * (0.8 + rand() * 0.5));
      mesh.setMatrixAt(i, m.compose(pos, q.setFromEuler(e), scl));
      mesh.setColorAt(i, col.copy(dark).lerp(red, rand()));
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  // Las rocas grandes son obstáculos para el rover; los guijarros se pueden pisar.
  group.userData.obstacles = items.filter((it) => it.s > 0.55).map((it) => ({ x: it.x, z: it.z, r: it.s * 0.9 }));
  return group;
}
