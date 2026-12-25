import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createTerrain, heightAt } from './terrain.js';
import { createRocks } from './rocks.js';
import { createSky, createMoons, skyDir, HORIZON } from './sky.js';

// Renderizador con tono de cine (ACES) y sombras suaves.
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.append(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(HORIZON, 0.0042);

const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 3000);
camera.position.set(0, heightAt(0, 22) + 3.2, 22);

// Sol de tarde: bajo, a la izquierda del encuadre.
const sunDir = skyDir(-24, 12);
const sun = new THREE.DirectionalLight('#ffbd7f', 4.0);
sun.position.copy(sunDir).multiplyScalar(250);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 10, far: 600 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.15;
sun.shadow.radius = 4;
scene.add(sun, new THREE.HemisphereLight('#dca575', '#6b2f1c', 0.7));

// Cielo y lunas viajan con la cámara: siempre están "en el infinito".
const skyGroup = new THREE.Group();
skyGroup.add(createSky(sunDir), createMoons());
scene.add(skyGroup, createTerrain(), createRocks());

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

// Cámara orbital con deriva lenta; se detiene al arrastrar.
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, heightAt(0, -10) + 4, -10);
controls.enableDamping = true;
controls.autoRotate = true;
controls.autoRotateSpeed = 0.08;
controls.maxDistance = 120;
controls.addEventListener('start', () => { controls.autoRotate = false; });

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

const clock = new THREE.Clock();
let frames = 0;
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
  for (let i = 0; i < DUST; i++) {
    let x = dustPos[i * 3] + dt * 2.2;
    if (x > BOX) x -= 2 * BOX;
    dustPos[i * 3] = x;
    dustPos[i * 3 + 1] += Math.sin(t * 0.7 + i) * dt * 0.15;
  }
  dustGeo.attributes.position.needsUpdate = true;

  controls.update();
  // La cámara nunca atraviesa el suelo.
  const ground = heightAt(camera.position.x, camera.position.z) + 1.2;
  if (camera.position.y < ground) camera.position.y = ground;
  skyGroup.position.copy(camera.position);

  composer.render();
  if (++frames === 3) window.__sceneReady = true;
});
