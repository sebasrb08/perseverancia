import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { heightAt } from './terrain.js';

// Medida real usada para escalar: las ruedas de Perseverance miden 52,5 cm de diámetro.
const WHEEL_DIAMETER = 0.525;

// Piezas del modelo de la NASA que son cámaras (lo demás son tapas o cables).
const CAMERA_INFO = {
  Mastcam_Z_cams: 'Mastcam-Z: par estéreo con zoom en la cabeza del mástil',
  NavCams: 'Navcam: cámaras de navegación del mástil',
  lens: 'SuperCam (probablemente): lente en la cabeza del mástil',
  hazcams_front: 'Hazcams delanteras: evitar peligros al avanzar',
  hazcams_rear: 'Hazcams traseras: evitar peligros al retroceder',
  WATSON: 'WATSON: cámara de primer plano en la torreta del brazo',
  Up_Look_Camera: 'Cámara que mira hacia arriba (aterrizaje)',
  Down_Look_Camera: 'Cámara que mira hacia abajo (aterrizaje)',
};
const CAMERA_PATTERN = /cam|lens|watson|look_camera/i;
const NOT_CAMERA = /cover|wiring|bracket/i;

export async function loadRover() {
  const draco = new DRACOLoader().setDecoderPath('/draco/');
  const loader = new GLTFLoader().setDRACOLoader(draco);
  const gltf = await loader.loadAsync('/models/perseverance.glb');
  draco.dispose();
  const model = gltf.scene;

  model.traverse((o) => {
    if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
  });

  // Girar el modelo para que su frente (lado opuesto al RTG) mire hacia -z.
  model.updateMatrixWorld(true);
  const center = new THREE.Box3().setFromObject(model).getCenter(new THREE.Vector3());
  const rtg = model.getObjectByName('rtg');
  const back = new THREE.Box3().setFromObject(rtg).getCenter(new THREE.Vector3());
  const fx = center.x - back.x, fz = center.z - back.z;
  const angle = Math.PI - Math.atan2(fx, fz);
  model.rotation.y = Math.round(angle / (Math.PI / 2)) * (Math.PI / 2);

  // Escala real y ruedas apoyadas en y = 0, centrado en x/z.
  model.updateMatrixWorld(true);
  const wheels = new THREE.Box3().setFromObject(model.getObjectByName('Wheels_objs'));
  model.scale.multiplyScalar(WHEEL_DIAMETER / wheels.getSize(new THREE.Vector3()).y);
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const c = box.getCenter(new THREE.Vector3());
  model.position.sub(new THREE.Vector3(c.x, box.min.y, c.z));
  model.updateMatrixWorld(true);
  const size = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());

  // Cámaras: se listan en la consola y quedan en window.roverCameras.
  const cameras = {};
  model.traverse((o) => {
    if (CAMERA_PATTERN.test(o.name) && !NOT_CAMERA.test(o.name)) cameras[o.name] = o;
  });
  console.log(
    `📷 Piezas de Perseverance que son cámaras (${Object.keys(cameras).length}):\n` +
    Object.keys(cameras).map((n) => `  - ${n}: ${CAMERA_INFO[n] ?? 'cámara'}`).join('\n'),
  );
  console.log(`📏 Tamaño del rover: ${size.z.toFixed(2)} m largo × ${size.x.toFixed(2)} m ancho × ${size.y.toFixed(2)} m alto`);
  window.roverCameras = cameras;

  const group = new THREE.Group();
  group.add(model);
  return { group, cameras, size };
}

// Conducción: W/S avanzar y retroceder, A/D girar. Se adapta a la pendiente.
export class RoverDriver {
  constructor(group, size, start = new THREE.Vector3(), obstacles = []) {
    this.obstacles = obstacles; // rocas grandes: { x, z, r }
    this.group = group;
    this.halfLength = size.z * 0.45;
    this.halfWidth = size.x * 0.45;
    this.wheelOffset = size.x * 0.5 - 0.22; // centro de las ruedas a cada lado
    this.pos = start.clone();
    this.yaw = 0;
    this.speed = 0;
    this.keys = new Set();
    this._basis = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    addEventListener('keydown', (e) => this.keys.add(e.key.toLowerCase()));
    addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    addEventListener('blur', () => this.keys.clear());
    this.place(1);
  }

  get forward() { return new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); }
  get right() { return new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw)); }
  get driving() { return Math.abs(this.speed) > 0.05; }

  update(dt) {
    const k = this.keys;
    const up = k.has('w') || k.has('arrowup'), down = k.has('s') || k.has('arrowdown');
    const left = k.has('a') || k.has('arrowleft'), rightKey = k.has('d') || k.has('arrowright');
    // Velocidad de demostración (el real va a ~0,04 m/s).
    const target = up ? 3.2 : down ? -1.6 : 0;
    this.speed += (target - this.speed) * (1 - Math.exp(-dt * (target ? 1.8 : 3)));
    const turn = (left ? 1 : 0) - (rightKey ? 1 : 0);
    const dir = this.speed < -0.05 ? -1 : 1;
    this.yaw += turn * dir * dt * (0.35 + Math.min(Math.abs(this.speed), 1.5) * 0.4);
    const step = this.speed * dt;
    const nx = this.pos.x + this.forward.x * step, nz = this.pos.z + this.forward.z * step;
    // Choque simple con rocas grandes: el rover se detiene.
    const body = Math.hypot(this.halfLength, this.halfWidth) * 0.75;
    if (this.obstacles.some((o) => Math.hypot(nx - o.x, nz - o.z) < o.r + body)) {
      this.speed = 0;
      this.place(1 - Math.exp(-dt * 10));
      return 0;
    }
    this.pos.x = nx; this.pos.z = nz;
    this.place(1 - Math.exp(-dt * 10));
    return Math.abs(step);
  }

  // Apoya el rover en el terreno: altura e inclinación según 4 puntos.
  place(blend) {
    const f = this.forward, r = this.right, p = this.pos;
    const pt = (v, s) => {
      const x = p.x + v.x * s, z = p.z + v.z * s;
      return new THREE.Vector3(x, heightAt(x, z), z);
    };
    const front = pt(f, this.halfLength), back = pt(f, -this.halfLength);
    const rt = pt(r, this.halfWidth), lt = pt(r, -this.halfWidth);
    const vF = front.clone().sub(back), vR = rt.clone().sub(lt);
    const y = new THREE.Vector3().crossVectors(vR, vF).normalize();
    const z = new THREE.Vector3().crossVectors(vR, y).normalize();
    const x = new THREE.Vector3().crossVectors(y, z);
    this._q.setFromRotationMatrix(this._basis.makeBasis(x, y, z));
    this.group.quaternion.slerp(this._q, blend);
    const h = (front.y + back.y + rt.y + lt.y) / 4;
    this.pos.y = THREE.MathUtils.lerp(this.pos.y || h, h, blend);
    this.group.position.copy(this.pos);
  }

  // Puntos de contacto izquierdo y derecho (para las huellas).
  wheelPoints() {
    const r = this.right;
    return [-1, 1].map((s) => this.pos.clone().addScaledVector(r, s * this.wheelOffset));
  }
}
