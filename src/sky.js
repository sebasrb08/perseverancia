import * as THREE from 'three';
import { noise } from './terrain.js';

export const HORIZON = new THREE.Color('#e3ac78');

// Dirección en el cielo a partir de azimut (0 = al frente, -z) y elevación, en grados.
export function skyDir(azimuth, elevation) {
  const a = THREE.MathUtils.degToRad(azimuth), e = THREE.MathUtils.degToRad(elevation);
  return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
}

// Cúpula con degradado caramelo, bruma en el horizonte y halo del sol.
export function createSky(sunDir) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uZenith: { value: new THREE.Color('#a9653d') },
      uHorizon: { value: HORIZON },
      uSunColor: { value: new THREE.Color('#ffc887') },
      uSunDir: { value: sunDir },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenith, uHorizon, uSunColor, uSunDir;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float h = max(d.y, 0.0);
        vec3 col = mix(uHorizon, uZenith, pow(h, 0.55));
        float s = max(dot(d, uSunDir), 0.0);
        // Bruma de polvo más densa y luminosa hacia el horizonte y el sol.
        col += uHorizon * 0.3 * exp(-h * 10.0) * (0.4 + 0.8 * pow(s, 3.0));
        col += uSunColor * (pow(s, 8.0) * 0.2 + pow(s, 80.0) * 0.45 + pow(s, 1500.0) * 1.2);
        // Disco solar.
        col += vec3(9.0, 7.8, 6.2) * smoothstep(0.99975, 0.99988, s);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1500, 48, 24), mat);
  sky.renderOrder = -1;
  sky.frustumCulled = false;
  return sky;
}

// Luna irregular con cráteres (Fobos o Deimos).
function moonGeometry(seed, stretch) {
  const geo = new THREE.IcosahedronGeometry(1, 4);
  const p = geo.attributes.position;
  const v = new THREE.Vector3(), n = new THREE.Vector3();
  const craters = [];
  for (let i = 0; i < 28; i++) {
    const t = Math.sin(seed * 91.7 + i * 12.9898) * 43758.5453;
    const r1 = t - Math.floor(t), r2 = (t * 7.31) % 1, r3 = (t * 3.17) % 1;
    const th = r1 * Math.PI * 2, ph = Math.acos(2 * Math.abs(r2) - 1);
    craters.push({
      c: new THREE.Vector3(Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th)),
      r: 0.12 + Math.abs(r3) * 0.38,
    });
  }
  for (let i = 0; i < p.count; i++) {
    n.fromBufferAttribute(p, i).normalize();
    let h = 1 + (noise(n.x * 2 + seed, n.y * 2) + noise(n.y * 2.5, n.z * 2.5 + seed) - 1) * 0.18;
    for (const { c, r } of craters) {
      const d = n.angleTo(c) / r;
      if (d < 1.25) h += d < 1 ? -(1 - d * d) * r * 0.22 : (1.25 - d) * r * 0.12;
    }
    v.copy(n).multiplyScalar(h).multiply(stretch);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

export function createMoons() {
  const mat = new THREE.MeshStandardMaterial({
    color: '#d2b498', roughness: 1, fog: false,
    emissive: '#c08a60', emissiveIntensity: 0.4,
    transparent: true, opacity: 0.6,
  });
  const group = new THREE.Group();
  // Tamaños exagerados para que se lean en pantalla.
  const phobos = new THREE.Mesh(moonGeometry(1, new THREE.Vector3(1.3, 1, 1.05)), mat);
  phobos.scale.setScalar(24);
  phobos.position.copy(skyDir(16, 21)).multiplyScalar(900);
  phobos.rotation.set(0.4, 1.2, 0.2);
  const deimos = new THREE.Mesh(moonGeometry(7, new THREE.Vector3(1.15, 0.95, 1)), mat);
  deimos.scale.setScalar(8);
  deimos.position.copy(skyDir(31, 14)).multiplyScalar(900);
  group.add(phobos, deimos);
  return group;
}
