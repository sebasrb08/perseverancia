import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createTerrain, heightAt } from './terrain.js';
import { createRocks } from './rocks.js';
import { createSky, createMoons, skyDir, HORIZON } from './sky.js';
import { loadRover, RoverDriver } from './rover.js';
import { Tracks } from './tracks.js';

// Renderizador con tono de cine (ACES) y sombras suaves.
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
document.body.append(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(HORIZON, 0.0042);

const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 3000);
// El rover arranca en la llanura, mirando hacia el sol y las lunas.
const START = new THREE.Vector3(0, 0, 12);
const CAM_OFFSET = new THREE.Vector3(0, 0.8, 8);
const TARGET_HEIGHT = 1.6;
camera.position.set(0, heightAt(0, 12) + TARGET_HEIGHT, 12).add(CAM_OFFSET);

// Sol de tarde: bajo, a la izquierda del encuadre.
const sunDir = skyDir(-24, 12);
const sun = new THREE.DirectionalLight('#ffbd7f', 4.0);
sun.position.copy(sunDir).multiplyScalar(250);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -50, right: 50, top: 50, bottom: -50, near: 10, far: 600 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.15;
sun.shadow.radius = 4;
scene.add(sun, sun.target, new THREE.HemisphereLight('#dca575', '#6b2f1c', 0.7));

// Cielo y lunas viajan con la cámara: siempre están "en el infinito".
const skyGroup = new THREE.Group();
skyGroup.add(createSky(sunDir), createMoons());
const rocks = createRocks();
scene.add(skyGroup, createTerrain(), rocks);

// Polvo flotando con el viento.
function dustTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
const DUST = 2500, BOX = 80;
const dustPos = new Float32Array(DUST * 3);
for (let i = 0; i < DUST; i++) {
  dustPos.set([(Math.random() - 0.5) * 2 * BOX, Math.random() * 18, (Math.random() - 0.5) * 2 * BOX], i * 3);
}
const dustGeo = new THREE.BufferGeometry();
dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({
  color: '#f0c495', size: 0.12, map: dustTexture(), transparent: true,
  opacity: 0.55, depthWrite: false,
}));
scene.add(dust);

// Cámara que sigue al rover; con el ratón puedes girar alrededor y hacer zoom.
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, heightAt(0, 12) + TARGET_HEIGHT, 12);
controls.enableDamping = true;
controls.enablePan = false;
controls.minDistance = 3.5;
controls.maxDistance = 60;
controls.maxPolarAngle = Math.PI * 0.49;
let dragging = false;
controls.addEventListener('start', () => { dragging = true; });
controls.addEventListener('end', () => { dragging = false; });

// Rover real de la NASA, huellas y conducción.
const tracks = new Tracks(scene);
let driver = null;
loadRover().then(({ group, size }) => {
  scene.add(group);
  driver = new RoverDriver(group, size, START, rocks.userData.obstacles);
}).catch((err) => console.error('No se pudo cargar el rover:', err));

const _target = new THREE.Vector3(), _offset = new THREE.Vector3();
function followRover(dt) {
  _target.copy(driver.pos).y += TARGET_HEIGHT;
  camera.position.add(_offset.subVectors(_target, controls.target));
  controls.target.copy(_target);
  // Al conducir, la cámara se acomoda poco a poco detrás del rover.
  if (driver.driving && !dragging) {
    _offset.subVectors(camera.position, _target);
    const flat = Math.hypot(_offset.x, _offset.z);
    let a = Math.atan2(_offset.x, _offset.z);
    const diff = THREE.MathUtils.euclideanModulo(driver.yaw - a + Math.PI, Math.PI * 2) - Math.PI;
    a += diff * (1 - Math.exp(-dt * 1.5));
    camera.position.set(_target.x + Math.sin(a) * flat, camera.position.y, _target.z + Math.cos(a) * flat);
  }
  // El sol (y su caja de sombras) acompaña al rover.
  sun.position.copy(driver.pos).addScaledVector(sunDir, 250);
  sun.target.position.copy(driver.pos);
}

// Postproceso: un poco de resplandor (bloom) alrededor del sol.
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.22, 0.5, 1.0);
composer.addPass(bloom);
composer.addPass(new OutputPass());

function resize() {
  renderer.setSize(innerWidth, innerHeight);
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

const timer = new THREE.Timer();
let frames = 0;
renderer.setAnimationLoop((time) => {
  timer.update(time);
  const dt = Math.min(timer.getDelta(), 0.05), t = timer.getElapsed();
  const cx = camera.position.x, cz = camera.position.z;
  for (let i = 0; i < DUST; i++) {
    // El polvo se recicla alrededor de la cámara, vaya donde vaya.
    const x = dustPos[i * 3] + dt * 2.2, z = dustPos[i * 3 + 2];
    dustPos[i * 3] = cx + THREE.MathUtils.euclideanModulo(x - cx + BOX, 2 * BOX) - BOX;
    dustPos[i * 3 + 2] = cz + THREE.MathUtils.euclideanModulo(z - cz + BOX, 2 * BOX) - BOX;
    dustPos[i * 3 + 1] += Math.sin(t * 0.7 + i) * dt * 0.15;
  }
  dustGeo.attributes.position.needsUpdate = true;

  if (driver) {
    const moved = driver.update(dt);
    tracks.update(moved, driver.wheelPoints(), driver.group.quaternion);
    followRover(dt);
  }
  controls.update();
  // La cámara nunca atraviesa el suelo.
  const ground = heightAt(camera.position.x, camera.position.z) + 1.2;
  if (camera.position.y < ground) camera.position.y = ground;
  skyGroup.position.copy(camera.position);

  composer.render();
  if (driver && ++frames === 3) window.__sceneReady = true;
});
