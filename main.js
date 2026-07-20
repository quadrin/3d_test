// Jerusalem: Age of Herod — a Wizard101-style 3D sandbox
// Chunky bright low-poly look, third-person wizard, spells, collectible scrolls.

import * as THREE from 'three';
import { EffectComposer } from './vendor/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from './vendor/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from './vendor/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from './vendor/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from './vendor/jsm/postprocessing/OutputPass.js';

// ---------------------------------------------------------------- constants
const MOUNT_H = 10;                 // temple mount platform height
const MOUNT = { x0: -70, x1: 70, z0: -150, z1: -10 };
const STAIRS = { halfW: 22, zTop: -10, zBot: 34 };
const WALL_R = 190;                 // city wall radius
const GATE_ANGLE = Math.PI / 2;     // south gate (+z)
const GATE_HALF = 0.09;             // half-angle of gate opening
const SCROLL_TOTAL = 12;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smoothstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const rand = (a, b) => a + Math.random() * (b - a);

// ---------------------------------------------------------------- renderer / scene
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xe8dcc0, 170, 1050);

const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 3000);

// HDR post chain: render -> bloom -> tonemap/sRGB -> vignette
const composerRT = new THREE.WebGLRenderTarget(window.innerWidth, window.innerHeight, {
  type: THREE.HalfFloatType, samples: 4,
});
const composer = new EffectComposer(renderer, composerRT);
composer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.38, 0.65, 0.9);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());
const vignettePass = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, strength: { value: 0.32 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float strength; varying vec2 vUv;
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      float d = distance(vUv, vec2(0.5));
      c.rgb *= 1.0 - strength * smoothstep(0.38, 0.92, d);
      gl_FragColor = c;
    }`,
});
composer.addPass(vignettePass);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
});

// ---------------------------------------------------------------- sky (with sun disc) + environment map
const SUN_DIR = new THREE.Vector3(150, 145, 100).normalize();   // late-afternoon raking light
function makeSkyMesh(radius) {
  const skyGeo = new THREE.SphereGeometry(radius, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      top: { value: new THREE.Color(0x2f7fdd) },
      mid: { value: new THREE.Color(0x9cc8f5) },
      bot: { value: new THREE.Color(0xf6e3bb) },
      sunDir: { value: SUN_DIR.clone() },
      sunColor: { value: new THREE.Color(0xfff3d0) },
    },
    vertexShader: `
      varying vec3 vPos;
      void main() { vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform vec3 top; uniform vec3 mid; uniform vec3 bot;
      uniform vec3 sunDir; uniform vec3 sunColor;
      varying vec3 vPos;
      void main() {
        vec3 dir = normalize(vPos);
        float h = dir.y;
        vec3 c = h > 0.12 ? mix(mid, top, smoothstep(0.12, 0.65, h))
                          : mix(bot, mid, smoothstep(-0.08, 0.12, h));
        float s = max(dot(dir, sunDir), 0.0);
        c += sunColor * (pow(s, 1200.0) * 6.0 + pow(s, 80.0) * 0.55 + pow(s, 6.0) * 0.12);
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  return new THREE.Mesh(skyGeo, skyMat);
}
scene.add(makeSkyMesh(1600));
{
  // bake the sky into a PMREM environment so gold, marble and water pick up reflections
  const envScene = new THREE.Scene();
  envScene.add(makeSkyMesh(100));
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(90, 24).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xcbb27c })
  );
  floor.position.y = -2;
  envScene.add(floor);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(envScene, 0.05).texture;
  pmrem.dispose();
}

// ---------------------------------------------------------------- lights
scene.add(new THREE.HemisphereLight(0xbcd8ff, 0xa8895e, 0.62));
const sun = new THREE.DirectionalLight(0xffe3b0, 3.4);
sun.position.set(150, 145, 100);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
sun.shadow.camera.left = -300; sun.shadow.camera.right = 300;
sun.shadow.camera.top = 300; sun.shadow.camera.bottom = -300;
sun.shadow.camera.far = 900;
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;
scene.add(sun);
scene.add(sun.target);

// sun glare sprite, fixed far along the sun direction
const sunFlare = (() => {
  const cvs = document.createElement('canvas');
  cvs.width = cvs.height = 128;
  const ctx = cvs.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0, 'rgba(255,246,220,1)');
  g.addColorStop(0.25, 'rgba(255,236,180,0.45)');
  g.addColorStop(1, 'rgba(255,236,180,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({
    map: new THREE.CanvasTexture(cvs), transparent: true, opacity: 0.85,
    blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true,
  }));
  sp.scale.set(320, 320, 1);
  scene.add(sp);
  return sp;
})();

// ---------------------------------------------------------------- procedural textures
function canvasTex(size, draw, repX = 1, repY = 1) {
  const cvs = document.createElement('canvas');
  cvs.width = cvs.height = size;
  draw(cvs.getContext('2d'), size);
  const tex = new THREE.CanvasTexture(cvs);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repX, repY);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Herodian ashlar masonry: coursed blocks, drafted margins, tone jitter
function drawAshlar(ctx, S, base, mortar, jitter = 14) {
  ctx.fillStyle = mortar; ctx.fillRect(0, 0, S, S);
  const rows = 7, cols = 8, bh = S / rows, bw = S / cols;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * bw * 0.5;
    for (let c = -1; c < cols + 1; c++) {
      const x = c * bw + off, y = r * bh;
      const j = (Math.random() - 0.5) * 2 * jitter;
      ctx.fillStyle = `rgb(${base[0] + j | 0},${base[1] + j | 0},${base[2] + j * 0.8 | 0})`;
      ctx.fillRect(x + 2, y + 2, bw - 4, bh - 4);
      // drafted margin highlight along top-left, shade along bottom
      ctx.fillStyle = 'rgba(255,255,255,0.13)';
      ctx.fillRect(x + 2, y + 2, bw - 4, 2.5);
      ctx.fillStyle = 'rgba(60,40,15,0.18)';
      ctx.fillRect(x + 2, y + bh - 4.5, bw - 4, 2.5);
      // weathering speckle
      for (let k = 0; k < 14; k++) {
        ctx.fillStyle = Math.random() < 0.5 ? 'rgba(90,70,40,0.10)' : 'rgba(255,255,255,0.08)';
        ctx.fillRect(x + 3 + Math.random() * (bw - 8), y + 3 + Math.random() * (bh - 8), 2, 2);
      }
    }
  }
}
const ashlarTex = (repX, repY, base = [226, 211, 168], mortar = '#b9a578') =>
  canvasTex(512, (ctx, S) => drawAshlar(ctx, S, base, mortar), repX, repY);

const marbleTex = canvasTex(512, (ctx, S) => {
  ctx.fillStyle = '#e8dfc6'; ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 26; i++) {  // soft diagonal veins
    ctx.strokeStyle = `rgba(${170 + Math.random() * 40 | 0},${165 + Math.random() * 35 | 0},${150 + Math.random() * 30 | 0},${0.10 + Math.random() * 0.14})`;
    ctx.lineWidth = 1 + Math.random() * 3;
    ctx.beginPath();
    let x = Math.random() * S, y = 0;
    ctx.moveTo(x, y);
    while (y < S) { y += 14 + Math.random() * 30; x += (Math.random() - 0.42) * 40; ctx.lineTo(x, y); }
    ctx.stroke();
  }
  for (let i = 0; i < 500; i++) {
    ctx.fillStyle = `rgba(200,195,180,${Math.random() * 0.10})`;
    ctx.fillRect(Math.random() * S, Math.random() * S, 2, 2);
  }
}, 2, 2);

const sandTex = canvasTex(512, (ctx, S) => {
  ctx.fillStyle = '#e5d5ae'; ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 4200; i++) {  // grain
    const v = 200 + Math.random() * 55 | 0;
    ctx.fillStyle = `rgba(${v},${v - 12},${v - 45},${0.12 + Math.random() * 0.2})`;
    ctx.fillRect(Math.random() * S, Math.random() * S, 1.6, 1.6);
  }
  for (let i = 0; i < 36; i++) {  // faint wind streaks
    ctx.strokeStyle = `rgba(160,140,95,${0.05 + Math.random() * 0.06})`;
    ctx.lineWidth = 1 + Math.random() * 2.5;
    ctx.beginPath();
    const y = Math.random() * S;
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(S * 0.3, y + rand(-25, 25), S * 0.7, y + rand(-25, 25), S, y + rand(-14, 14));
    ctx.stroke();
  }
}, 48, 48);

const woodTex = canvasTex(256, (ctx, S) => {
  ctx.fillStyle = '#8a5c33'; ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 40; i++) {
    ctx.strokeStyle = `rgba(${60 + Math.random() * 50 | 0},${35 + Math.random() * 30 | 0},14,${0.15 + Math.random() * 0.25})`;
    ctx.lineWidth = 1 + Math.random() * 3;
    ctx.beginPath();
    const x = Math.random() * S;
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + rand(-10, 10), S * 0.33, x + rand(-10, 10), S * 0.66, x + rand(-6, 6), S);
    ctx.stroke();
  }
});

let glowTex = null;
function glowTexture() {
  if (glowTex) return glowTex;
  const cvs = document.createElement('canvas');
  cvs.width = cvs.height = 64;
  const ctx = cvs.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,240,180,0.9)');
  g.addColorStop(0.4, 'rgba(255,220,120,0.35)');
  g.addColorStop(1, 'rgba(255,220,120,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  glowTex = new THREE.CanvasTexture(cvs);
  return glowTex;
}

// woven Judean traveler's robe: cream ground with vertical stripes
const robeStripeTex = canvasTex(256, (ctx, S) => {
  ctx.fillStyle = '#ede0c4'; ctx.fillRect(0, 0, S, S);
  const bands = ['#5877a8', '#a85450', '#5877a8', '#b8975c'];
  let x = 10;
  while (x < S) {
    const w = 6 + Math.random() * 10;
    ctx.fillStyle = bands[Math.floor(Math.random() * bands.length)];
    ctx.globalAlpha = 0.85;
    ctx.fillRect(x, 0, w, S);
    ctx.globalAlpha = 0.35;
    ctx.fillRect(x + w + 3, 0, 2.5, S);
    ctx.globalAlpha = 1;
    x += w + 18 + Math.random() * 22;
  }
  for (let i = 0; i < 900; i++) {  // weave grain
    ctx.fillStyle = `rgba(120,95,60,${Math.random() * 0.07})`;
    ctx.fillRect(Math.random() * S, Math.random() * S, 2, 1);
  }
}, 2, 1);

// ---------------------------------------------------------------- materials
const stone = (repX, repY, extra = {}) => new THREE.MeshStandardMaterial({
  map: ashlarTex(repX, repY), roughness: 0.93, metalness: 0.0, ...extra,
});
const MAT = {
  limestone: stone(1, 1),
  limestoneBig: stone(6, 1),                                       // giant courses for the mount platform
  limestoneWall: stone(3, 1),                                      // city wall segments
  limestoneDark: new THREE.MeshStandardMaterial({ map: ashlarTex(1, 1, [206, 188, 142], '#a08c62'), roughness: 0.95 }),
  marble: new THREE.MeshStandardMaterial({ map: marbleTex, roughness: 0.52, metalness: 0.04, envMapIntensity: 0.65 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xf0b93c, metalness: 1.0, roughness: 0.32, envMapIntensity: 1.4, emissive: 0x2a1c02 }),
  goldBright: new THREE.MeshStandardMaterial({ color: 0xffd977, metalness: 1.0, roughness: 0.22, envMapIntensity: 1.7, emissive: 0x3a2804 }),
  doorDark: new THREE.MeshStandardMaterial({ color: 0x1c1208, roughness: 0.95 }),
  wood: new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.85 }),
  trunk: new THREE.MeshStandardMaterial({ color: 0x6b4a2c, roughness: 1 }),
  olive: new THREE.MeshStandardMaterial({ color: 0x7a8a56, flatShading: true, roughness: 1 }),
  oliveDark: new THREE.MeshStandardMaterial({ color: 0x66774a, flatShading: true, roughness: 1 }),
  palmLeaf: new THREE.MeshStandardMaterial({ color: 0x4f9147, flatShading: true, roughness: 0.9 }),
  skin: new THREE.MeshStandardMaterial({ color: 0xe8b98a, roughness: 0.75 }),
};
const awningMats = [0xc0574f, 0x4f7cc0, 0x77a05a, 0xc09a3f].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 }));

function box(w, h, d, mat, x, y, z, parent = scene, castShadow = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = castShadow; m.receiveShadow = true;
  parent.add(m);
  return m;
}
function cyl(rTop, rBot, h, mat, x, y, z, parent = scene, seg = 12) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, seg), mat);
  m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  parent.add(m);
  return m;
}

// ---------------------------------------------------------------- terrain
function terrainH(x, z) {
  const r = Math.hypot(x, z);
  let h = Math.sin(x * 0.03) * Math.cos(z * 0.025) * 0.7;         // faint texture
  const t = smoothstep(185, 320, r);                              // rolling hills outside walls
  h += t * (6 * Math.sin(x * 0.01 + 2) * Math.cos(z * 0.012) + 5);
  h += smoothstep(240, 430, x) * 34;                              // Mount of Olives, east
  h -= 9 * Math.exp(-((r - 225) * (r - 225)) / 1600) * smoothstep(0.15, 1, t); // valley ring
  return h;
}

// gameplay ground height (includes temple mount platform + grand stairs)
function groundHeightAt(x, z) {
  if (x > MOUNT.x0 && x < MOUNT.x1 && z > MOUNT.z0 && z < MOUNT.z1) return MOUNT_H;
  if (Math.abs(x) < STAIRS.halfW && z >= STAIRS.zTop && z <= STAIRS.zBot) {
    return MOUNT_H * clamp((STAIRS.zBot - z) / (STAIRS.zBot - STAIRS.zTop), 0, 1);
  }
  return terrainH(x, z);
}

{
  const size = 1200, seg = 160;
  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cSand = new THREE.Color(0xd9c48f);
  const cDust = new THREE.Color(0xcbb27c);
  const cScrub = new THREE.Color(0x9aa06a);
  const cOlive = new THREE.Color(0x8b955f);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = terrainH(x, z);
    pos.setY(i, h);
    const r = Math.hypot(x, z);
    const outside = smoothstep(185, 260, r);
    tmp.copy(cSand).lerp(cDust, Math.abs(Math.sin(x * 0.05) * Math.cos(z * 0.05)) * 0.6);
    tmp.lerp(cScrub, outside * 0.55);
    tmp.lerp(cOlive, smoothstep(250, 420, x) * 0.6);
    colors[i * 3] = tmp.r; colors[i * 3 + 1] = tmp.g; colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: sandTex, vertexColors: true, roughness: 1 }));
  ground.receiveShadow = true;
  scene.add(ground);
}

// ---------------------------------------------------------------- clouds
const clouds = [];
{
  const cvs = document.createElement('canvas');
  cvs.width = cvs.height = 128;
  const ctx = cvs.getContext('2d');
  const blob = (x, y, r) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
  };
  blob(45, 70, 38); blob(75, 62, 42); blob(60, 80, 30); blob(95, 76, 26);
  const tex = new THREE.CanvasTexture(cvs);
  for (let i = 0; i < 14; i++) {
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: rand(0.65, 0.9), depthWrite: false });
    const s = new THREE.Sprite(mat);
    const sc = rand(90, 190);
    s.scale.set(sc, sc * 0.5, 1);
    s.position.set(rand(-700, 700), rand(130, 230), rand(-700, 700));
    s.userData.speed = rand(1.2, 3.2);
    scene.add(s);
    clouds.push(s);
  }
}

// ---------------------------------------------------------------- colliders
// circles: { x, z, r } — player and NPCs are pushed out of these
const colliders = [];
const addCollider = (x, z, r) => colliders.push({ x, z, r });

// ---------------------------------------------------------------- temple mount + temple
function crenellate(parent, x0, z0, x1, z1, y, mat, step = 4, s = 1.6) {
  const dx = x1 - x0, dz = z1 - z0;
  const len = Math.hypot(dx, dz), n = Math.floor(len / step);
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    box(s, s, s, mat, x0 + dx * t, y, z0 + dz * t, parent);
  }
}

{
  const mount = new THREE.Group();
  // platform with Herodian pilaster strips
  box(140, MOUNT_H, 140, MAT.limestoneBig, 0, MOUNT_H / 2, -80, mount);
  for (let x = -66; x <= 66; x += 12) {
    box(2.4, MOUNT_H, 1.6, MAT.limestoneDark, x, MOUNT_H / 2, -9.4, mount);
    box(2.4, MOUNT_H, 1.6, MAT.limestoneDark, x, MOUNT_H / 2, -150.6, mount);
  }
  for (let z = -146; z <= -14; z += 12) {
    box(1.6, MOUNT_H, 2.4, MAT.limestoneDark, -70.6, MOUNT_H / 2, z, mount);
    box(1.6, MOUNT_H, 2.4, MAT.limestoneDark, 70.6, MOUNT_H / 2, z, mount);
  }

  // grand southern staircase (visual steps; gameplay uses a ramp)
  const steps = 11;
  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) / steps;
    const z = STAIRS.zBot - (STAIRS.zBot - STAIRS.zTop) * t;
    const h = MOUNT_H * t;
    box(STAIRS.halfW * 2, h, (STAIRS.zBot - STAIRS.zTop) / steps + 0.3, MAT.limestoneDark, 0, h / 2, z, mount);
  }

  // royal stoa colonnade along mount edges
  const lintel = (x, z, w, d) => box(w, 1.2, d, MAT.marble, x, MOUNT_H + 7, z, mount);
  const colRow = (x0, z0, x1, z1) => {
    const n = Math.floor(Math.hypot(x1 - x0, z1 - z0) / 9);
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
      cyl(0.9, 1.05, 6, MAT.marble, x, MOUNT_H + 3, z, mount, 10);
      box(2.2, 0.8, 2.2, MAT.marble, x, MOUNT_H + 6.3, z, mount);
    }
  };
  colRow(-62, -18, 62, -18);  lintel(0, -18, 130, 3);
  colRow(-62, -142, 62, -142); lintel(0, -142, 130, 3);
  colRow(-62, -30, -62, -130); lintel(-62, -80, 3, 106);
  colRow(62, -30, 62, -130);   lintel(62, -80, 3, 106);

  // ---- the Second Temple (stylized) ----
  const T = new THREE.Group();
  T.position.set(0, MOUNT_H, -95);
  // plinth + steps
  box(48, 2, 76, MAT.marble, 0, 1, 0, T);
  box(40, 1.2, 8, MAT.marble, 0, 0.6, 42, T);
  // sanctuary hall
  box(30, 24, 52, MAT.marble, 0, 14, -8, T);
  // tall facade block (Herod's facade was famously square and gold-faced)
  box(42, 30, 10, MAT.marble, 0, 17, 22, T);
  box(42, 2.4, 11, MAT.gold, 0, 33.2, 22, T);        // gold cornice
  box(43, 1.6, 11.5, MAT.gold, 0, 3, 22, T);         // gold base band
  // gold pilasters on facade
  for (const px of [-17, -8.5, 8.5, 17]) box(2.2, 28, 1.2, MAT.gold, px, 17, 27.4, T);
  // great doorway with golden frame
  box(10, 16, 1.4, MAT.doorDark, 0, 10, 27.6, T);
  box(12.4, 1.6, 1.6, MAT.goldBright, 0, 18.6, 27.6, T);
  box(1.6, 16, 1.6, MAT.goldBright, -6.2, 10, 27.6, T);
  box(1.6, 16, 1.6, MAT.goldBright, 6.2, 10, 27.6, T);
  // roofline gold spikes (kept birds off the real one, they say)
  for (let x = -19; x <= 19; x += 3.8) {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.5, 2.2, 6), MAT.goldBright);
    spike.position.set(x, 33.2 + 2.2, 22); spike.castShadow = true; T.add(spike);
  }
  for (let z = -32; z <= 16; z += 4) {
    for (const sx of [-14.5, 14.5]) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.4, 1.8, 6), MAT.goldBright);
      spike.position.set(sx, 26 + 1.4, z); spike.castShadow = true; T.add(spike);
    }
  }
  mount.add(T);

  // altar of burnt offering, in the court before the temple
  box(8, 2, 8, MAT.limestoneDark, 0, MOUNT_H + 1, -50, mount);
  box(6, 2, 6, MAT.limestoneDark, 0, MOUNT_H + 3, -50, mount);
  box(4.4, 1.6, 4.4, MAT.limestoneDark, 0, MOUNT_H + 4.8, -50, mount);

  // ---- Antonia fortress at the NW corner ----
  const A = new THREE.Group();
  A.position.set(-52, MOUNT_H, -138);
  box(26, 14, 20, MAT.limestoneDark, 0, 7, 0, A);
  for (const [tx, tz] of [[-13, -10], [13, -10], [-13, 10], [13, 10]]) {
    cyl(4, 4.4, 20, MAT.limestoneDark, tx, 10, tz, A, 10);
    cyl(4.6, 4.6, 1.6, MAT.limestone, tx, 20.4, tz, A, 10);
  }
  mount.add(A);

  scene.add(mount);

  addCollider(0, -95 - 8 + 0, 30);      // temple hall (broad circle)
  addCollider(0, -95 + 22, 24);         // facade
  addCollider(0, -50, 6);               // altar
  addCollider(-52, -138, 18);           // antonia
}

// walls of the temple mount block movement (cliff edges handled by step-height check)

// ---------------------------------------------------------------- city wall + gate
{
  const wallG = new THREE.Group();
  const N = 40;
  const gateIdxSkip = new Set();
  for (let i = 0; i < N; i++) {
    const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1) / N) * Math.PI * 2;
    const mid = (a0 + a1) / 2;
    // skip segment at the south gate
    let d = Math.abs(mid - GATE_ANGLE); if (d > Math.PI) d = 2 * Math.PI - d;
    if (d < GATE_HALF) { gateIdxSkip.add(i); continue; }
    const x = Math.cos(mid) * WALL_R, z = Math.sin(mid) * WALL_R;
    const len = 2 * Math.PI * WALL_R / N + 1.5;
    const y0 = terrainH(x, z);
    const seg = box(len, 14, 5, MAT.limestoneWall, x, y0 + 7, z, wallG);
    seg.rotation.y = -mid + Math.PI / 2;
    // crenellations
    for (let k = -2; k <= 2; k++) {
      const t = k / 5;
      const cx = Math.cos(mid + t * (a1 - a0)) * WALL_R, cz = Math.sin(mid + t * (a1 - a0)) * WALL_R;
      const c = box(3, 2, 5.6, MAT.limestoneDark, cx, y0 + 15, cz, wallG);
      c.rotation.y = -mid + Math.PI / 2;
    }
    if (i % 5 === 0) {
      cyl(6, 6.8, 22, MAT.limestoneDark, Math.cos(mid) * WALL_R, y0 + 11, Math.sin(mid) * WALL_R, wallG, 12);
      cyl(7.4, 7.4, 2, MAT.limestone, Math.cos(mid) * WALL_R, y0 + 22.6, Math.sin(mid) * WALL_R, wallG, 12);
      addCollider(Math.cos(mid) * WALL_R, Math.sin(mid) * WALL_R, 7.5);
    }
  }
  // south gate: flanking towers + arch beam
  const gx = Math.cos(GATE_ANGLE) * WALL_R, gz = Math.sin(GATE_ANGLE) * WALL_R;
  const gy = terrainH(gx, gz);
  for (const off of [-16, 16]) {
    cyl(6.5, 7.4, 26, MAT.limestoneDark, gx + off, gy + 13, gz, wallG, 12);
    cyl(8, 8, 2.2, MAT.limestone, gx + off, gy + 27, gz, wallG, 12);
    addCollider(gx + off, gz, 8);
  }
  box(34, 6, 8, MAT.limestone, gx, gy + 18, gz, wallG);
  crenellate(wallG, gx - 15, gz, gx + 15, gz, gy + 22, MAT.limestoneDark, 4, 1.8);
  scene.add(wallG);
}

// keeps the player from walking through the wall ring except at the gate
function resolveWall(p) {
  const r = Math.hypot(p.x, p.z);
  if (r < WALL_R - 4 || r > WALL_R + 4) return;
  let ang = Math.atan2(p.z, p.x);
  let d = Math.abs(ang - GATE_ANGLE); if (d > Math.PI) d = 2 * Math.PI - d;
  if (d < GATE_HALF * 0.75) return; // inside the gate corridor
  const target = r < WALL_R ? WALL_R - 4 : WALL_R + 4;
  const s = target / r;
  p.x *= s; p.z *= s;
}

// ---------------------------------------------------------------- Herod's palace (three towers)
{
  const P = new THREE.Group();
  const px = -138, pz = -30;
  const py = terrainH(px, pz);
  P.position.set(px, py, pz);
  box(56, 4, 44, MAT.limestone, 0, 2, 0, P);                    // platform
  box(38, 14, 26, MAT.limestoneDark, 0, 11, 2, P);              // great hall
  box(40, 2, 28, MAT.limestone, 0, 18.6, 2, P);                 // roof slab
  crenellate(P, -19, -11, 19, -11, 20.4, MAT.limestone, 4, 1.5);
  crenellate(P, -19, 15, 19, 15, 20.4, MAT.limestone, 4, 1.5);
  box(8, 10, 1.5, MAT.doorDark, 0, 8, 15.2, P);                 // entry
  box(10, 1.4, 1.8, MAT.goldBright, 0, 13.5, 15.2, P);
  // the three towers: Phasael, Hippicus, Mariamne
  const tower = (tx, tz, h, r) => {
    cyl(r, r + 0.8, h, MAT.limestoneDark, tx, 4 + h / 2, tz, P, 14);
    cyl(r + 1, r + 1, 2.2, MAT.limestone, tx, 4 + h + 1.1, tz, P, 14);
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 5) {
      box(1.6, 1.8, 1.6, MAT.limestone, tx + Math.cos(a) * (r + 0.6), 4 + h + 3, tz + Math.sin(a) * (r + 0.6), P);
    }
    addCollider(px + tx, pz + tz, r + 2);
  };
  tower(-22, -14, 30, 5.5);   // Phasael, the tallest
  tower(0, -18, 24, 4.6);     // Hippicus
  tower(22, -14, 20, 4.2);    // Mariamne
  // garden palms
  scene.add(P);
  addCollider(px, pz + 2, 22);
}

// ---------------------------------------------------------------- houses (lower city)
const housePlots = [];
{
  const tries = 300;
  for (let i = 0; i < tries && housePlots.length < 46; i++) {
    const x = rand(-160, 160), z = rand(20, 165);
    const r = Math.hypot(x, z);
    if (r > WALL_R - 22) continue;
    if (Math.abs(x) < 34) continue;                                   // main street: gate to temple stairs
    if (Math.hypot(x - 60, z - 85) < 26) continue;                    // market square stays open
    if (Math.hypot(x + 70, z - 125) < 28) continue;                   // pool of Siloam stays open
    if ([[40, 60], [82, 68], [78, 104], [34, 102]].some(([px, pz]) => Math.hypot(x - px, z - pz) < 18)) continue; // palm spots
    let ok = true;
    for (const p of housePlots) if (Math.hypot(p.x - x, p.z - z) < p.s + 14) { ok = false; break; }
    if (!ok) continue;
    housePlots.push({ x, z, s: rand(5, 9) });
  }
  // a few houses in the upper west city too
  for (let i = 0; i < 120 && housePlots.length < 58; i++) {
    const x = rand(-165, -70), z = rand(-120, 10);
    if (Math.hypot(x + 138, z + 30) < 44) continue;                   // palace grounds
    let ok = true;
    for (const p of housePlots) if (Math.hypot(p.x - x, p.z - z) < p.s + 14) { ok = false; break; }
    if (!ok) continue;
    housePlots.push({ x, z, s: rand(5, 9) });
  }

  for (const p of housePlots) {
    const g = new THREE.Group();
    const y = terrainH(p.x, p.z);
    g.position.set(p.x, y, p.z);
    g.rotation.y = rand(-0.3, 0.3) + Math.round(rand(0, 3)) * (Math.PI / 2);
    const w = p.s * 2, d = p.s * rand(1.4, 2.1), h = rand(4.5, 7.5);
    const mat = Math.random() < 0.5 ? MAT.limestone : MAT.limestoneDark;
    box(w, h, d, mat, 0, h / 2, 0, g);
    box(w + 0.8, 0.9, d + 0.8, MAT.limestoneDark, 0, h + 0.45, 0, g);  // roof parapet lip
    box(1.8, 3, 0.5, MAT.doorDark, rand(-w / 4, w / 4), 1.5, d / 2 + 0.05, g);
    if (Math.random() < 0.6) box(1.2, 1.2, 0.4, MAT.doorDark, rand(-w / 3, w / 3), h * 0.65, d / 2 + 0.05, g);
    if (Math.random() < 0.4) {  // striped awning over the door
      const aw = box(3.2, 0.3, 2, awningMats[Math.floor(rand(0, awningMats.length))], 0, 3.4, d / 2 + 1.1, g);
      aw.rotation.x = 0.25;
    }
    if (Math.random() < 0.35) box(w * 0.5, 2.6, d * 0.5, mat, rand(-w / 5, w / 5), h + 1.3 + 0.45, rand(-d / 5, d / 5), g); // rooftop room
    scene.add(g);
    addCollider(p.x, p.z, Math.max(w, d) * 0.62);
  }
}

// ---------------------------------------------------------------- market
{
  const mx = 60, mz = 85;
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const x = mx + Math.cos(a) * rand(10, 17), z = mz + Math.sin(a) * rand(10, 17);
    const y = terrainH(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = -a + Math.PI / 2;
    box(3.6, 1, 2, MAT.wood, 0, 1, 0, g);                                   // counter
    for (const px of [-1.6, 1.6]) for (const pz of [-0.8, 0.8]) cyl(0.12, 0.12, 3.4, MAT.wood, px, 1.7, pz, g, 6);
    const top = box(4.6, 0.25, 3, awningMats[i % awningMats.length], 0, 3.5, 0, g);
    top.rotation.x = 0.18;
    // wares: little amphorae + fruit
    for (let k = 0; k < 3; k++) cyl(0.22, 0.32, 0.8, awningMats[(i + k) % awningMats.length], rand(-1.2, 1.2), 1.9, rand(-0.6, 0.6), g, 8);
    scene.add(g);
    addCollider(x, z, 2.6);
  }
  // well at the center of the square
  const wy = terrainH(mx, mz);
  cyl(2.4, 2.6, 1.6, MAT.limestoneDark, mx, wy + 0.8, mz, scene, 14);
  cyl(1.7, 1.7, 1.7, MAT.doorDark, mx, wy + 0.9, mz, scene, 14);
  addCollider(mx, mz, 3);
}

// ---------------------------------------------------------------- trees
function oliveTree(x, z, scale = 1) {
  const g = new THREE.Group();
  g.position.set(x, terrainH(x, z), z);
  g.scale.setScalar(scale);
  const t = cyl(0.35, 0.55, 3, MAT.trunk, 0, 1.5, 0, g, 7);
  t.rotation.z = rand(-0.15, 0.15);
  for (let i = 0; i < 4; i++) {
    const b = new THREE.Mesh(new THREE.IcosahedronGeometry(rand(1.1, 1.8), 0), MAT.olive);
    b.position.set(rand(-1.2, 1.2), rand(3, 4.4), rand(-1.2, 1.2));
    b.castShadow = true; g.add(b);
  }
  scene.add(g);
  addCollider(x, z, 0.9 * scale);
}
function palmTree(x, z, scale = 1) {
  const g = new THREE.Group();
  g.position.set(x, terrainH(x, z), z);
  g.scale.setScalar(scale);
  const lean = rand(-0.1, 0.1);
  for (let i = 0; i < 5; i++) cyl(0.28 - i * 0.03, 0.34 - i * 0.03, 1.5, MAT.trunk, lean * i, 0.75 + i * 1.4, 0, g, 7);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.5, 3.6, 4), MAT.palmLeaf);
    leaf.position.set(lean * 4 + Math.cos(a) * 1.4, 7.6, Math.sin(a) * 1.4);
    leaf.rotation.set(Math.sin(a) * 1.25, 0, -Math.cos(a) * 1.25);
    leaf.castShadow = true; g.add(leaf);
  }
  scene.add(g);
  addCollider(x, z, 0.7 * scale);
}

// olives on the Mount of Olives, past the eastern wall
for (let i = 0; i < 42; i++) {
  const x = rand(230, 420), z = rand(-200, 200);
  oliveTree(x, z, rand(0.9, 1.6));
}
// a scattering inside and around the city
for (let i = 0; i < 10; i++) {
  const a = rand(0, Math.PI * 2), r = rand(205, 235);
  oliveTree(Math.cos(a) * r, Math.sin(a) * r, rand(0.8, 1.2));
}
palmTree(40, 60); palmTree(82, 68); palmTree(78, 104, 1.1); palmTree(34, 102, 0.9);
palmTree(-120, 8, 1.1); palmTree(-158, -46);

// ---------------------------------------------------------------- pool of Siloam (reflecting pool)
const waterUniforms = { time: { value: 0 } };
{
  const px = -70, pz = 125;
  const py = terrainH(px, pz);
  const g = new THREE.Group();
  g.position.set(px, py, pz);
  // stone rim + steps down on the east side
  box(34, 1.6, 2.4, MAT.limestoneDark, 0, 0.8, -11.2, g);
  box(34, 1.6, 2.4, MAT.limestoneDark, 0, 0.8, 11.2, g);
  box(2.4, 1.6, 20, MAT.limestoneDark, -15.8, 0.8, 0, g);
  box(2.4, 1.6, 20, MAT.limestoneDark, 15.8, 0.8, 0, g);
  box(6, 0.9, 3, MAT.limestone, 17.8, 0.45, 0, g);
  for (const [cx, cz] of [[-15.8, -11.2], [15.8, -11.2], [-15.8, 11.2], [15.8, 11.2]]) {
    cyl(0.55, 0.65, 3.4, MAT.marble, cx, 2.6, cz, g, 8);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 6), MAT.goldBright);
    cap.position.set(cx, 4.5, cz); cap.castShadow = true; g.add(cap);
  }
  const waterMat = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      time: waterUniforms.time,
      deep: { value: new THREE.Color(0x155a70) },
      sky: { value: new THREE.Color(0xa8d4f0) },
      sunDir: { value: SUN_DIR.clone() },
    },
    vertexShader: `
      varying vec3 vWorld;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `
      uniform float time; uniform vec3 deep; uniform vec3 sky; uniform vec3 sunDir;
      varying vec3 vWorld;
      void main() {
        vec2 p = vWorld.xz;
        float h1 = sin(p.x * 1.4 + time * 1.7) + sin(p.y * 1.1 - time * 1.3) + sin((p.x + p.y) * 0.8 + time * 2.1);
        vec3 n = normalize(vec3(
          cos(p.x * 1.4 + time * 1.7) * 0.12 + cos((p.x + p.y) * 0.8 + time * 2.1) * 0.08,
          1.0,
          cos(p.y * 1.1 - time * 1.3) * 0.12 + cos((p.x + p.y) * 0.8 + time * 2.1) * 0.08));
        vec3 view = normalize(cameraPosition - vWorld);
        float fres = pow(1.0 - max(dot(view, n), 0.0), 2.5);
        vec3 col = mix(deep, sky, clamp(fres * 0.9 + 0.12, 0.0, 1.0));
        float spec = pow(max(dot(reflect(-sunDir, n), view), 0.0), 140.0);
        col += vec3(1.0, 0.95, 0.8) * spec * 2.4;
        col += deep * 0.06 * h1;
        gl_FragColor = vec4(col, 0.93);
      }`,
  });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(29.6, 20).rotateX(-Math.PI / 2), waterMat);
  water.position.y = 0.5;
  g.add(water);
  scene.add(g);
}

// ---------------------------------------------------------------- scattered rocks + desert scrub (instanced)
{
  const dummy = new THREE.Object3D();
  const scatter = (geo, mat, count, rMin, rMax, sMin, sMax, flat) => {
    const im = new THREE.InstancedMesh(geo, mat, count);
    let placed = 0, guard = 0;
    while (placed < count && guard++ < count * 20) {
      const a = rand(0, Math.PI * 2), r = rand(rMin, rMax);
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      dummy.position.set(x, terrainH(x, z) + 0.15, z);
      dummy.rotation.set(flat ? 0 : rand(0, 3), rand(0, 6.3), flat ? 0 : rand(0, 3));
      const s = rand(sMin, sMax);
      dummy.scale.set(s, s * (flat ? 0.75 : 1), s);
      dummy.updateMatrix();
      im.setMatrixAt(placed++, dummy.matrix);
    }
    im.castShadow = true; im.receiveShadow = true;
    scene.add(im);
  };
  scatter(new THREE.DodecahedronGeometry(1, 0),
    new THREE.MeshStandardMaterial({ color: 0xbdae8e, flatShading: true, roughness: 1 }),
    170, 200, 560, 0.35, 2.4, false);
  scatter(new THREE.IcosahedronGeometry(1, 0), MAT.oliveDark, 240, 198, 540, 0.5, 1.5, true);
  scatter(new THREE.IcosahedronGeometry(1, 0),
    new THREE.MeshStandardMaterial({ color: 0x8f9a60, flatShading: true, roughness: 1 }),
    140, 210, 500, 0.4, 1.1, true);
}

// ---------------------------------------------------------------- birds circling the temple
const birds = [];
{
  const wingGeo = new THREE.PlaneGeometry(1.7, 0.5);
  const birdMat = new THREE.MeshBasicMaterial({ color: 0x33333d, side: THREE.DoubleSide });
  for (let i = 0; i < 7; i++) {
    const b = new THREE.Group();
    const wl = new THREE.Mesh(wingGeo, birdMat); wl.position.x = -0.85; b.add(wl);
    const wr = new THREE.Mesh(wingGeo, birdMat); wr.position.x = 0.85; b.add(wr);
    scene.add(b);
    birds.push({ mesh: b, wl, wr, phase: rand(0, 9), r: rand(40, 95), h: rand(55, 80), speed: rand(0.1, 0.24) * (Math.random() < 0.5 ? 1 : -1), a: rand(0, 6.3) });
  }
}

// ---------------------------------------------------------------- fire: altar, braziers, smoke
const emitters = [];
function brazier(x, z, y) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  box(1.7, 1.5, 1.7, MAT.limestoneDark, 0, 0.75, 0, g);
  cyl(0.95, 0.55, 0.8, MAT.doorDark, 0, 1.9, 0, g, 10);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.09, 6, 14), MAT.gold);
  rim.rotation.x = Math.PI / 2; rim.position.y = 2.3; g.add(rim);
  scene.add(g);
  emitters.push({ x, y: y + 2.5, z, flame: 16 });
  addCollider(x, z, 1.5);
}
brazier(-27, 40, terrainH(-27, 40));
brazier(27, 40, terrainH(27, 40));
brazier(-9, -63, MOUNT_H);   // flanking the temple doorway
brazier(9, -63, MOUNT_H);
emitters.push({ x: 0, y: MOUNT_H + 6.4, z: -50, flame: 30, smoke: 2.2 });  // the great altar
const altarLight = new THREE.PointLight(0xff9540, 60, 46, 1.8);
altarLight.position.set(0, MOUNT_H + 8, -50);
scene.add(altarLight);

const smokeTex = canvasTex(64, (ctx, S) => {
  const g = ctx.createRadialGradient(S / 2, S / 2, 3, S / 2, S / 2, S / 2 - 2);
  g.addColorStop(0, 'rgba(255,255,255,0.7)');
  g.addColorStop(0.6, 'rgba(255,255,255,0.28)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
});
const smokes = [];
function spawnSmoke(x, y, z) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({
    map: smokeTex, color: 0x8b8b90, transparent: true, opacity: 0.0, depthWrite: false,
  }));
  sp.position.set(x + rand(-0.7, 0.7), y, z + rand(-0.7, 0.7));
  const s = rand(1.4, 2.2);
  sp.scale.set(s, s, 1);
  scene.add(sp);
  smokes.push({ sp, vel: new THREE.Vector3(rand(-0.1, 0.7), rand(3.2, 4.6), rand(-0.3, 0.3)), life: rand(2.2, 3.2), maxLife: 3.2, s });
}

// ---------------------------------------------------------------- drifting dust motes
const motes = [];
{
  for (let i = 0; i < 46; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture(), color: 0xfff3c8, transparent: true, opacity: rand(0.06, 0.16),
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    const s = rand(0.14, 0.4);
    sp.scale.set(s, s, 1);
    sp.position.set(rand(-40, 40), rand(0.5, 12), rand(80, 160));
    scene.add(sp);
    motes.push({ sp, vel: new THREE.Vector3(rand(-0.5, 0.5), rand(-0.15, 0.25), rand(-0.5, 0.5)), phase: rand(0, 9) });
  }
}

// ---------------------------------------------------------------- wizard builder (player + NPCs)
function buildFigure({ robeColor = 0x8a6a4a, trimColor = 0x7a4a2c, staff = false, scarfColor = null, striped = false }) {
  const g = new THREE.Group();
  const robeMat = striped
    ? new THREE.MeshStandardMaterial({ map: robeStripeTex, roughness: 0.85 })
    : new THREE.MeshStandardMaterial({ color: robeColor, roughness: 0.85 });
  const trimMat = new THREE.MeshStandardMaterial({ color: trimColor, roughness: 0.6 });

  const robe = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 1.05, 2.1, 10), robeMat);
  robe.position.y = 1.05; robe.castShadow = true; g.add(robe);
  const hem = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.09, 8, 16), trimMat);
  hem.rotation.x = Math.PI / 2; hem.position.y = 0.12; g.add(hem);
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.66, 0.18, 10), trimMat);
  belt.position.y = 1.28; g.add(belt);

  // arms
  const armGeo = new THREE.CylinderGeometry(0.13, 0.16, 1.0, 8);
  const armL = new THREE.Mesh(armGeo, robeMat);
  armL.position.set(-0.55, 1.65, 0); armL.rotation.z = 0.5; armL.castShadow = true; g.add(armL);
  const armR = new THREE.Mesh(armGeo, robeMat);
  armR.position.set(0.55, 1.65, 0); armR.rotation.z = -0.5; armR.castShadow = true; g.add(armR);

  // big friendly head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.52, 14, 12), MAT.skin);
  head.position.y = 2.55; head.castShadow = true; g.add(head);
  const eyeGeo = new THREE.SphereGeometry(0.06, 6, 6);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x241812 });
  for (const ex of [-0.18, 0.18]) {
    const eye = new THREE.Mesh(eyeGeo, eyeMat);
    eye.position.set(ex, 2.62, 0.45); g.add(eye);
  }

  if (scarfColor) {
    const scarfMat = new THREE.MeshStandardMaterial({ color: scarfColor, roughness: 0.9 });
    const scarf = new THREE.Mesh(new THREE.SphereGeometry(0.56, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), scarfMat);
    scarf.position.y = 2.62; g.add(scarf);
    const drape = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.62, 0.5, 10, 1, true), scarfMat);
    drape.position.y = 2.42; drape.position.z = -0.08; g.add(drape);
    const cord = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.055, 6, 14), trimMat);
    cord.rotation.x = Math.PI / 2 - 0.12; cord.position.y = 2.88; g.add(cord);
  }

  let staffTip = null;
  if (staff) {
    const staffG = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 3, 7), MAT.wood);
    pole.position.y = 1.5; pole.castShadow = true; staffG.add(pole);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 7), MAT.trunk);
    knob.position.y = 3.05; staffG.add(knob);
    staffG.position.set(0.85, 0.05, 0.25);
    staffG.rotation.z = -0.1;
    g.add(staffG);
    staffTip = knob;
  }
  return { group: g, staffTip };
}

// ---------------------------------------------------------------- player
const player = {
  pos: new THREE.Vector3(0, 0, 120),
  vel: new THREE.Vector3(),
  yaw: Math.PI,            // facing -z (toward the temple)
  onGround: true,
  mesh: null,
  staffTip: null,
};
{
  const fig = buildFigure({ trimColor: 0x6b3a20, staff: true, scarfColor: 0xe6d9bc, striped: true });
  fig.group.scale.setScalar(1.05);
  player.mesh = fig.group;
  player.staffTip = fig.staffTip;
  player.pos.y = groundHeightAt(player.pos.x, player.pos.z);
  scene.add(player.mesh);
}

// ---------------------------------------------------------------- NPCs
const npcs = [];
{
  const looks = [
    { robeColor: 0x9a5b3c, scarfColor: 0xe8dcc0 }, { robeColor: 0x4f6d8f, scarfColor: 0xd9c48f },
    { robeColor: 0x7d8a4f, scarfColor: 0xf0e6d0 }, { robeColor: 0x8f4f6d, scarfColor: 0xe8dcc0 },
    { robeColor: 0xa08048, scarfColor: 0xf0e6d0 }, { robeColor: 0x5f7a6a, scarfColor: 0xd9c48f },
  ];
  const spots = [[52, 78], [70, 95], [20, 120], [-40, 90], [-90, -20], [10, 155]];
  for (let i = 0; i < looks.length; i++) {
    const fig = buildFigure({ ...looks[i] });
    fig.group.scale.setScalar(rand(0.85, 1.0));
    const [x, z] = spots[i];
    const npc = { mesh: fig.group, pos: new THREE.Vector3(x, groundHeightAt(x, z), z), target: null, wait: rand(0, 2), phase: rand(0, 9) };
    fig.group.position.copy(npc.pos);
    scene.add(fig.group);
    npcs.push(npc);
  }
}
function pickNpcTarget(npc) {
  for (let i = 0; i < 20; i++) {
    const x = npc.pos.x + rand(-35, 35), z = npc.pos.z + rand(-35, 35);
    if (Math.hypot(x, z) > WALL_R - 15) continue;
    if (z < 5) continue; // citizens stay off the mount approach
    let blocked = false;
    for (const c of colliders) if (Math.hypot(c.x - x, c.z - z) < c.r + 1.5) { blocked = true; break; }
    if (!blocked) return new THREE.Vector3(x, 0, z);
  }
  return null;
}

// ---------------------------------------------------------------- collectible scrolls
const scrolls = [];
{
  const spots = [
    [0, -60, true],        // before the altar, on the mount
    [-52, -122, true],     // by the Antonia
    [58, -80, true],       // royal stoa, east side
    [60, 85, false],       // market square
    [0, 178, false],       // inside the south gate
    [-138, -8, false],     // palace forecourt
    [-100, 60, false],     // west streets
    [110, 40, false],      // east streets
    [-30, 140, false],     // south streets
    [255, -30, false],     // Kidron valley
    [300, 90, false],      // Mount of Olives slope
    [340, -80, false],     // Mount of Olives north
  ];
  const capMat = new THREE.MeshStandardMaterial({ color: 0xf5c542, metalness: 1, roughness: 0.28, emissive: 0x4a3608, envMapIntensity: 1.5 });
  const paperMat = new THREE.MeshStandardMaterial({ color: 0xf0e2b8, roughness: 0.9 });
  for (const [x, z, onMount] of spots) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 1.5, 10), paperMat);
    body.rotation.z = Math.PI / 2; body.castShadow = true; g.add(body);
    for (const ex of [-0.75, 0.75]) {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.22, 10), capMat);
      cap.rotation.z = Math.PI / 2; cap.position.x = ex; g.add(cap);
    }
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture(), color: 0xffe9a0, transparent: true, opacity: 0.75, depthWrite: false,
      blending: THREE.AdditiveBlending,
    }));
    glow.scale.set(3.4, 3.4, 1); g.add(glow);
    const gy = onMount ? MOUNT_H : groundHeightAt(x, z);
    g.position.set(x, gy + 1.4, z);
    scene.add(g);
    scrolls.push({ mesh: g, x, z, baseY: gy + 1.4, taken: false, spin: rand(0, 6) });
  }
}
// ---------------------------------------------------------------- particles & projectiles
const particleGeo = new THREE.SphereGeometry(1, 6, 5);
const particles = [];
function spawnParticle(pos, vel, color, size, life, gravity = 0, additive = true) {
  const mat = new THREE.MeshBasicMaterial({
    color, transparent: true, opacity: 1, depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  if (additive) mat.color.multiplyScalar(1.7);   // push into HDR so bloom picks it up
  const m = new THREE.Mesh(particleGeo, mat);
  m.position.copy(pos);
  m.scale.setScalar(size);
  scene.add(m);
  particles.push({ mesh: m, vel: vel.clone(), life, maxLife: life, gravity, size });
}
function burst(pos, color, n = 18, speed = 8, size = 0.28, life = 0.7) {
  for (let i = 0; i < n; i++) {
    const v = new THREE.Vector3(rand(-1, 1), rand(-0.4, 1.2), rand(-1, 1)).normalize().multiplyScalar(rand(speed * 0.4, speed));
    spawnParticle(pos, v, color, rand(size * 0.6, size * 1.4), rand(life * 0.6, life * 1.3), 9);
  }
}

const projectiles = [];
const stoneGeo = new THREE.DodecahedronGeometry(0.22, 0);
const stoneMat = new THREE.MeshStandardMaterial({ color: 0x8f8578, roughness: 0.9, flatShading: true });
function dustPuff(pos) {
  for (let i = 0; i < 9; i++) {
    const v = new THREE.Vector3(rand(-1, 1), rand(0.3, 1.4), rand(-1, 1)).normalize().multiplyScalar(rand(2, 6));
    spawnParticle(pos, v, 0xc4b189, rand(0.16, 0.4), rand(0.35, 0.7), 11, false);
  }
  for (let i = 0; i < 3; i++) {
    const v = new THREE.Vector3(rand(-1, 1), rand(0.5, 1.6), rand(-1, 1)).normalize().multiplyScalar(rand(4, 8));
    spawnParticle(pos, v, 0x8f8578, rand(0.08, 0.14), rand(0.3, 0.55), 20, false);
  }
}
function slingStone() {
  if (state.mana < 10) { toast('Catch your breath!', 900); return; }
  state.mana -= 10;
  const origin = new THREE.Vector3();
  player.staffTip.getWorldPosition(origin);
  origin.y += 0.4;
  const dir = new THREE.Vector3();
  camera.getWorldDirection(dir);
  dir.y = clamp(dir.y + 0.14, -0.5, 0.7);
  dir.normalize();
  const m = new THREE.Mesh(stoneGeo, stoneMat);
  m.castShadow = true;
  m.position.copy(origin);
  m.rotation.set(rand(0, 3), rand(0, 3), rand(0, 3));
  scene.add(m);
  projectiles.push({ mesh: m, vel: dir.multiplyScalar(38), life: 3.2 });
}

// ---------------------------------------------------------------- input
const keys = {};
window.addEventListener('keydown', e => {
  keys[e.code] = true;
  if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
});
window.addEventListener('keyup', e => { keys[e.code] = false; });

let camYaw = 0, camPitch = 0.32, camDist = 13;   // yaw 0 = camera south of player, looking north at the temple
let dragging = false, dragMoved = 0, lastX = 0, lastY = 0;
canvas.addEventListener('mousedown', e => { dragging = true; dragMoved = 0; lastX = e.clientX; lastY = e.clientY; canvas.classList.add('dragging'); });
window.addEventListener('mouseup', () => {
  if (dragging && dragMoved < 6 && state.started) slingStone();
  dragging = false; canvas.classList.remove('dragging');
});
window.addEventListener('mousemove', e => {
  if (!dragging) return;
  const dx = e.clientX - lastX, dy = e.clientY - lastY;
  dragMoved += Math.abs(dx) + Math.abs(dy);
  lastX = e.clientX; lastY = e.clientY;
  camYaw -= dx * 0.005;
  camPitch = clamp(camPitch + dy * 0.004, -0.15, 1.15);
});
window.addEventListener('wheel', e => { camDist = clamp(camDist + e.deltaY * 0.012, 6, 26); }, { passive: true });

// ---------------------------------------------------------------- HUD / state
const state = { started: false, mana: 100, scrolls: 0, zone: '', won: false };
const el = {
  intro: document.getElementById('intro'),
  hud: document.getElementById('hud'),
  zone: document.getElementById('zoneBanner'),
  scrolls: document.getElementById('scrolls'),
  mana: document.getElementById('manaNum'),
  toast: document.getElementById('toast'),
};
document.getElementById('scrollsTotal').textContent = SCROLL_TOTAL;

document.getElementById('startBtn').addEventListener('click', () => {
  el.intro.style.display = 'none';
  el.hud.style.display = 'block';
  state.started = true;
  showZone('The Southern Approach');
});

let zoneTimer = null;
function showZone(name) {
  el.zone.textContent = name;
  el.zone.classList.add('show');
  clearTimeout(zoneTimer);
  zoneTimer = setTimeout(() => el.zone.classList.remove('show'), 3200);
}
let toastTimer = null;
function toast(text, ms = 2000) {
  el.toast.textContent = text;
  el.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.remove('show'), ms);
}

function zoneName(x, z) {
  if (x > MOUNT.x0 && x < MOUNT.x1 && z > MOUNT.z0 && z < MOUNT.z1) return 'The Temple Mount';
  if (Math.hypot(x + 138, z + 30) < 48) return "Herod's Palace";
  if (Math.hypot(x - 60, z - 85) < 32) return 'The Lower Market';
  if (Math.hypot(x, z - WALL_R) < 34) return 'The Southern Gate';
  const r = Math.hypot(x, z);
  if (r > WALL_R + 6) {
    if (x > 245) return 'The Mount of Olives';
    return 'The Kidron Valley';
  }
  return 'The Holy City';
}

// ---------------------------------------------------------------- movement / physics
function tryMove(p, dx, dz) {
  const next = { x: p.x + dx, z: p.z + dz };
  // step-height check: can't climb sheer platform walls
  const curH = groundHeightAt(p.x, p.z);
  const nextH = groundHeightAt(next.x, next.z);
  if (nextH - Math.max(p.y, curH) > 2.2) {
    // try sliding along each axis
    const nx = { x: p.x + dx, z: p.z };
    if (groundHeightAt(nx.x, nx.z) - Math.max(p.y, curH) <= 2.2) { p.x = nx.x; return; }
    const nz = { x: p.x, z: p.z + dz };
    if (groundHeightAt(nz.x, nz.z) - Math.max(p.y, curH) <= 2.2) { p.z = nz.z; return; }
    return;
  }
  p.x = next.x; p.z = next.z;
}
function resolveColliders(p, radius = 1.1) {
  for (const c of colliders) {
    const dx = p.x - c.x, dz = p.z - c.z;
    const d = Math.hypot(dx, dz);
    const min = c.r + radius;
    if (d < min && d > 0.0001) {
      const s = min / d;
      p.x = c.x + dx * s;
      p.z = c.z + dz * s;
    }
  }
  resolveWall(p);
}

// ---------------------------------------------------------------- main loop
const clock = new THREE.Clock();
let zoneCheck = 0;
window.__pp = () => ({ x: player.pos.x, y: player.pos.y, z: player.pos.z }); // debug hooks
window.__tp = (x, z, yaw = 0, pitch = 0.32, dist = 13) => {
  player.pos.set(x, groundHeightAt(x, z), z);
  camYaw = yaw; camPitch = pitch; camDist = dist;
};

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  // --- player movement
  let moveX = 0, moveZ = 0;
  if (state.started) {
    const f = (keys['ArrowUp'] ? 1 : 0) - (keys['ArrowDown'] ? 1 : 0);
    const s = (keys['ArrowRight'] ? 1 : 0) - (keys['ArrowLeft'] ? 1 : 0);
    if (f || s) {
      const speed = keys['ShiftLeft'] || keys['ShiftRight'] ? 26 : 17;
      const sin = Math.sin(camYaw), cos = Math.cos(camYaw);
      moveX = (sin * -f + cos * s) * speed * dt;
      moveZ = (cos * -f + -sin * s) * speed * dt;
      player.yaw = Math.atan2(moveX, moveZ);
    }
    if (keys['Space'] && player.onGround) { player.vel.y = 10.5; player.onGround = false; }
  }
  if (moveX || moveZ) tryMove(player.pos, moveX, moveZ);
  resolveColliders(player.pos);

  // gravity / ground
  const gh = groundHeightAt(player.pos.x, player.pos.z);
  player.vel.y -= 28 * dt;
  player.pos.y += player.vel.y * dt;
  if (player.pos.y <= gh) { player.pos.y = gh; player.vel.y = 0; player.onGround = true; }
  else if (player.pos.y > gh + 0.05) player.onGround = false;

  // player mesh: position, facing, bouncy idle/run bob
  player.mesh.position.copy(player.pos);
  const moving = (moveX || moveZ) && player.onGround;
  if (moving) player.mesh.position.y += Math.abs(Math.sin(t * 11)) * 0.22;
  else if (player.onGround) player.mesh.position.y += Math.sin(t * 2.2) * 0.05 + 0.05;
  const targetRotY = player.yaw;
  let dr = targetRotY - player.mesh.rotation.y;
  while (dr > Math.PI) dr -= Math.PI * 2;
  while (dr < -Math.PI) dr += Math.PI * 2;
  player.mesh.rotation.y += dr * Math.min(1, dt * 12);
  player.mesh.rotation.z = moving ? Math.sin(t * 11) * 0.045 : 0;

  // --- camera orbit
  const camTarget = new THREE.Vector3(player.pos.x, player.pos.y + 3.2, player.pos.z);
  const cx = camTarget.x + Math.sin(camYaw) * Math.cos(camPitch) * camDist;
  const cy = camTarget.y + Math.sin(camPitch) * camDist;
  const cz = camTarget.z + Math.cos(camYaw) * Math.cos(camPitch) * camDist;
  const floorY = groundHeightAt(cx, cz) + 1.2;
  camera.position.set(cx, Math.max(cy, floorY), cz);
  camera.lookAt(camTarget);

  // sun follows the player so shadows stay crisp
  sun.position.set(player.pos.x + 150, 145, player.pos.z + 100);
  sun.target.position.set(player.pos.x, 0, player.pos.z);

  // --- NPCs
  for (const npc of npcs) {
    if (npc.wait > 0) { npc.wait -= dt; }
    else if (!npc.target) {
      npc.target = pickNpcTarget(npc);
      if (!npc.target) npc.wait = 2;
    } else {
      const dx = npc.target.x - npc.pos.x, dz = npc.target.z - npc.pos.z;
      const d = Math.hypot(dx, dz);
      if (d < 1) { npc.target = null; npc.wait = rand(1.5, 5); }
      else {
        npc.pos.x += (dx / d) * 3.4 * dt;
        npc.pos.z += (dz / d) * 3.4 * dt;
        npc.mesh.rotation.y = Math.atan2(dx, dz);
      }
    }
    npc.pos.y = groundHeightAt(npc.pos.x, npc.pos.z);
    npc.mesh.position.copy(npc.pos);
    if (npc.target) npc.mesh.position.y += Math.abs(Math.sin(t * 9 + npc.phase)) * 0.15;
  }

  // --- scrolls
  for (const sc of scrolls) {
    if (sc.taken) continue;
    sc.mesh.rotation.y += dt * 1.6;
    sc.mesh.position.y = sc.baseY + Math.sin(t * 2 + sc.spin) * 0.35;
    if (state.started && Math.hypot(player.pos.x - sc.x, player.pos.z - sc.z) < 2.6 && Math.abs(player.pos.y + 1.5 - sc.mesh.position.y) < 4) {
      sc.taken = true;
      scene.remove(sc.mesh);
      state.scrolls++;
      el.scrolls.textContent = state.scrolls;
      burst(sc.mesh.position, 0xffe9a0, 26, 7, 0.22, 0.8);
      if (state.scrolls >= SCROLL_TOTAL) {
        state.won = true;
        toast('All 12 scrolls recovered! The city\'s story is yours.', 6000);
        burst(new THREE.Vector3(player.pos.x, player.pos.y + 3, player.pos.z), 0xf2d060, 60, 12, 0.3, 1.4);
      } else {
        toast(`📜 Ancient scroll recovered! (${state.scrolls}/${SCROLL_TOTAL})`, 1800);
      }
    }
  }

  // --- sling stones (ballistic arc + tumble)
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i];
    p.vel.y -= 26 * dt;
    p.mesh.position.addScaledVector(p.vel, dt);
    p.mesh.rotation.x += 9 * dt; p.mesh.rotation.z += 7 * dt;
    p.life -= dt;
    const hitGround = p.mesh.position.y <= groundHeightAt(p.mesh.position.x, p.mesh.position.z) + 0.2;
    if (p.life <= 0 || hitGround) {
      dustPuff(p.mesh.position);
      scene.remove(p.mesh);
      projectiles.splice(i, 1);
    }
  }

  // --- particles
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      scene.remove(p.mesh);
      p.mesh.material.dispose();
      particles.splice(i, 1);
      continue;
    }
    p.vel.y -= p.gravity * dt;
    p.mesh.position.addScaledVector(p.vel, dt);
    const k = p.life / p.maxLife;
    p.mesh.material.opacity = k;
    p.mesh.scale.setScalar(p.size * (0.4 + 0.6 * k));
  }

  // --- mana regen + HUD
  state.mana = Math.min(100, state.mana + 8 * dt);
  el.mana.textContent = Math.floor(state.mana);

  // --- zone banner
  zoneCheck -= dt;
  if (state.started && zoneCheck <= 0) {
    zoneCheck = 0.5;
    const z = zoneName(player.pos.x, player.pos.z);
    if (z !== state.zone) { state.zone = z; showZone(z); }
  }

  // --- clouds drift
  for (const c of clouds) {
    c.position.x += c.userData.speed * dt;
    if (c.position.x > 750) c.position.x = -750;
  }

  // --- water shimmer
  waterUniforms.time.value = t;

  // --- sun flare pinned far along the light direction
  sunFlare.position.copy(camera.position).addScaledVector(SUN_DIR, 1400);

  // --- birds wheeling over the temple
  for (const b of birds) {
    b.a += b.speed * dt;
    b.mesh.position.set(Math.cos(b.a) * b.r, b.h + Math.sin(t * 0.5 + b.phase) * 4, -85 + Math.sin(b.a) * b.r);
    b.mesh.rotation.y = -b.a - Math.PI / 2 * Math.sign(b.speed);
    const flap = Math.sin(t * 9 + b.phase) * 0.55;
    b.wl.rotation.z = flap; b.wr.rotation.z = -flap;
  }

  // --- fire emitters + smoke
  for (const em of emitters) {
    em.accF = (em.accF || 0) + (em.flame || 0) * dt;
    while (em.accF >= 1) {
      em.accF -= 1;
      spawnParticle(
        new THREE.Vector3(em.x + rand(-0.4, 0.4), em.y, em.z + rand(-0.4, 0.4)),
        new THREE.Vector3(rand(-0.4, 0.4), rand(2.2, 3.6), rand(-0.4, 0.4)),
        Math.random() < 0.5 ? 0xff9030 : 0xffd060, rand(0.12, 0.3), rand(0.35, 0.7), -2);
    }
    em.accS = (em.accS || 0) + (em.smoke || 0) * dt;
    while (em.accS >= 1) { em.accS -= 1; spawnSmoke(em.x, em.y + 0.8, em.z); }
  }
  altarLight.intensity = 55 + Math.sin(t * 11) * 9 + Math.sin(t * 23 + 1.7) * 6;
  for (let i = smokes.length - 1; i >= 0; i--) {
    const s = smokes[i];
    s.life -= dt;
    if (s.life <= 0) { scene.remove(s.sp); s.sp.material.dispose(); smokes.splice(i, 1); continue; }
    const k = s.life / s.maxLife;
    s.sp.position.addScaledVector(s.vel, dt);
    s.vel.x += 0.25 * dt;                              // wind
    s.sp.material.opacity = 0.16 * Math.sin(Math.PI * Math.min(1, (1 - k) * 3)) * k;
    const grow = s.s * (1 + (1 - k) * 2.4);
    s.sp.scale.set(grow, grow, 1);
  }

  // --- dust motes drift near the player
  for (const m of motes) {
    m.sp.position.addScaledVector(m.vel, dt);
    m.sp.position.y += Math.sin(t * 0.9 + m.phase) * 0.15 * dt;
    if (m.sp.position.distanceTo(player.pos) > 52) {
      m.sp.position.set(
        player.pos.x + rand(-40, 40),
        Math.max(groundHeightAt(player.pos.x, player.pos.z), player.pos.y) + rand(0.5, 12),
        player.pos.z + rand(-40, 40));
    }
  }

  composer.render();
}
animate();
