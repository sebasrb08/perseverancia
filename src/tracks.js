import * as THREE from 'three';
import { heightAt } from './terrain.js';

// Huellas de las ruedas: marcas pequeñas que se van dejando sobre la arena.
// Se reutilizan en anillo: cuando se acaban, se recicla la más vieja.
const MAX = 6000, SPACING = 0.22;

function treadTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(70,30,15,0.28)'; // arena compactada
  g.fillRect(4, 0, 56, 64);
  g.fillStyle = 'rgba(55,22,10,0.75)'; // marcas de los tacos de la rueda
  for (let y = 4; y < 64; y += 16) g.fillRect(6, y, 52, 7);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class Tracks {
  constructor(scene) {
    const geo = new THREE.PlaneGeometry(0.42, SPACING * 1.05).rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({
      map: treadTexture(), transparent: true, depthWrite: false, roughness: 1,
      polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, MAX);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    scene.add(this.mesh);
    this.next = 0;
    this.travel = 0;
    this._m = new THREE.Matrix4();
    this._s = new THREE.Vector3(1, 1, 1);
  }

  // distance: metros recorridos en este cuadro.
  update(distance, points, quaternion) {
    this.travel += distance;
    if (this.travel < SPACING) return;
    this.travel = 0;
    for (const p of points) {
      p.y = heightAt(p.x, p.z) + 0.03;
      this.mesh.setMatrixAt(this.next, this._m.compose(p, quaternion, this._s));
      this.next = (this.next + 1) % MAX;
      this.mesh.count = Math.min(this.mesh.count + 1, MAX);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
