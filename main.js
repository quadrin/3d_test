// Jerusalem: Age of Herod — a Wizard101-style 3D sandbox
// Chunky bright low-poly look, third-person wizard, spells, collectible scrolls.

import * as THREE from 'three';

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

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xdce9f7, 180, 950);

const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 3000);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------------------------------------------------------------- sky
{
  const skyGeo = new THREE.SphereGeometry(1600, 24, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      top: { value: new THREE.Color(0x3f8fe8) },
      mid: { value: new THREE.Color(0x9cc8f5) },
      bot: { value: new THREE.Color(0xf3e6c8) },
    },
    vertexShader: `
      varying vec3 vPos;
      void main() { vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform vec3 top; uniform vec3 mid; uniform vec3 bot;
      varying vec3 vPos;
      void main() {
        float h = normalize(vPos).y;
        vec3 c = h > 0.12 ? mix(mid, top, smoothstep(0.12, 0.65, h))
                          : mix(bot, mid, smoothstep(-0.08, 0.12, h));
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  scene.add(new THREE.Mesh(skyGeo, skyMat));
}

// ---------------------------------------------------------------- lights
scene.add(new THREE.HemisphereLight(0xcfe4ff, 0xb0906a, 0.9));
const sun = new THREE.DirectionalLight(0xfff1d6, 2.4);
sun.position.set(180, 260, 120);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -280; sun.shadow.camera.right = 280;
sun.shadow.camera.top = 280; sun.shadow.camera.bottom = -280;
sun.shadow.camera.far = 900;
sun.shadow.bias = -0.0005;
scene.add(sun);
scene.add(sun.target);

// ---------------------------------------------------------------- materials
const MAT = {
  limestone: new THREE.MeshLambertMaterial({ color: 0xe9dcb4 }),
  limestoneDark: new THREE.MeshLambertMaterial({ color: 0xd6c495 }),
  marble: new THREE.MeshLambertMaterial({ color: 0xf8f4e9 }),
  gold: new THREE.MeshLambertMaterial({ color: 0xf5c542, emissive: 0x7a5a08 }),
  goldBright: new THREE.MeshLambertMaterial({ color: 0xffd977, emissive: 0xa87c10 }),
  doorDark: new THREE.MeshLambertMaterial({ color: 0x3c2a17 }),
  wood: new THREE.MeshLambertMaterial({ color: 0x8a5c33 }),
  trunk: new THREE.MeshLambertMaterial({ color: 0x6b4a2c }),
  olive: new THREE.MeshLambertMaterial({ color: 0x7a8a56, flatShading: true }),
  palmLeaf: new THREE.MeshLambertMaterial({ color: 0x4f9147, flatShading: true }),
  skin: new THREE.MeshLambertMaterial({ color: 0xe8b98a }),
};
const awningMats = [0xc0574f, 0x4f7cc0, 0x77a05a, 0xc09a3f].map(c => new THREE.MeshLambertMaterial({ color: c }));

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
  const ground = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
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
  box(140, MOUNT_H, 140, MAT.limestone, 0, MOUNT_H / 2, -80, mount);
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
    const seg = box(len, 14, 5, MAT.limestone, x, y0 + 7, z, wallG);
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

// ---------------------------------------------------------------- wizard builder (player + NPCs)
function buildFigure({ robeColor = 0x6a3fa0, trimColor = 0xf2d060, hat = true, staff = true, scarfColor = null }) {
  const g = new THREE.Group();
  const robeMat = new THREE.MeshLambertMaterial({ color: robeColor });
  const trimMat = new THREE.MeshLambertMaterial({ color: trimColor, emissive: hat ? 0x6b5410 : 0x000000 });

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

  if (hat) {
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.78, 0.1, 12), robeMat);
    brim.position.y = 2.92; g.add(brim);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.5, 10), robeMat);
    cone.position.y = 3.6; cone.rotation.z = -0.12; cone.castShadow = true; g.add(cone);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.47, 0.52, 0.16, 10), trimMat);
    band.position.y = 3.02; g.add(band);
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), trimMat);
    star.position.set(0.16, 4.3, 0.02); g.add(star);
  } else if (scarfColor) {
    const scarf = new THREE.Mesh(new THREE.SphereGeometry(0.56, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), new THREE.MeshLambertMaterial({ color: scarfColor }));
    scarf.position.y = 2.62; g.add(scarf);
  }

  let staffTip = null;
  if (staff) {
    const staffG = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 3, 7), MAT.wood);
    pole.position.y = 1.5; pole.castShadow = true; staffG.add(pole);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), new THREE.MeshLambertMaterial({ color: 0x9ef6ff, emissive: 0x2fa8c9 }));
    orb.position.y = 3.1; staffG.add(orb);
    staffG.position.set(0.85, 0.05, 0.25);
    staffG.rotation.z = -0.1;
    g.add(staffG);
    staffTip = orb;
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
  const fig = buildFigure({ robeColor: 0x6a3fa0, trimColor: 0xf2d060, hat: true, staff: true });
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
    const fig = buildFigure({ ...looks[i], hat: false, staff: false });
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
  const capMat = new THREE.MeshLambertMaterial({ color: 0xf5c542, emissive: 0x8a6410 });
  const paperMat = new THREE.MeshLambertMaterial({ color: 0xf0e2b8 });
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
function spawnParticle(pos, vel, color, size, life, gravity = 0) {
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false });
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
function castSpell() {
  if (state.mana < 10) { toast('Not enough mana!', 900); return; }
  state.mana -= 10;
  const origin = new THREE.Vector3();
  player.staffTip.getWorldPosition(origin);
  const dir = new THREE.Vector3();
  camera.getWorldDirection(dir);
  dir.y = clamp(dir.y + 0.08, -0.5, 0.6);
  dir.normalize();
  const mat = new THREE.MeshBasicMaterial({ color: 0xffb347, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
  const m = new THREE.Mesh(particleGeo, mat);
  m.scale.setScalar(0.45);
  m.position.copy(origin);
  scene.add(m);
  projectiles.push({ mesh: m, vel: dir.multiplyScalar(48), life: 2.2 });
  burst(origin, 0xfff0a8, 8, 3, 0.18, 0.35);
}

// ---------------------------------------------------------------- input
const keys = {};
window.addEventListener('keydown', e => { keys[e.code] = true; if (e.code === 'Space') e.preventDefault(); });
window.addEventListener('keyup', e => { keys[e.code] = false; });

let camYaw = 0, camPitch = 0.32, camDist = 13;   // yaw 0 = camera south of player, looking north at the temple
let dragging = false, dragMoved = 0, lastX = 0, lastY = 0;
canvas.addEventListener('mousedown', e => { dragging = true; dragMoved = 0; lastX = e.clientX; lastY = e.clientY; canvas.classList.add('dragging'); });
window.addEventListener('mouseup', () => {
  if (dragging && dragMoved < 6 && state.started) castSpell();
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
window.__pp = () => ({ x: player.pos.x, y: player.pos.y, z: player.pos.z }); // debug hook

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  // --- player movement
  let moveX = 0, moveZ = 0;
  if (state.started) {
    const f = (keys['KeyW'] ? 1 : 0) - (keys['KeyS'] ? 1 : 0);
    const s = (keys['KeyD'] ? 1 : 0) - (keys['KeyA'] ? 1 : 0);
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

  // staff orb twinkle
  if (Math.random() < 0.12) {
    const p = new THREE.Vector3();
    player.staffTip.getWorldPosition(p);
    spawnParticle(p, new THREE.Vector3(rand(-0.4, 0.4), rand(0.4, 1.2), rand(-0.4, 0.4)), 0x9ef6ff, 0.09, 0.6);
  }

  // --- camera orbit
  const camTarget = new THREE.Vector3(player.pos.x, player.pos.y + 3.2, player.pos.z);
  const cx = camTarget.x + Math.sin(camYaw) * Math.cos(camPitch) * camDist;
  const cy = camTarget.y + Math.sin(camPitch) * camDist;
  const cz = camTarget.z + Math.cos(camYaw) * Math.cos(camPitch) * camDist;
  const floorY = groundHeightAt(cx, cz) + 1.2;
  camera.position.set(cx, Math.max(cy, floorY), cz);
  camera.lookAt(camTarget);

  // sun follows the player so shadows stay crisp
  sun.position.set(player.pos.x + 180, 260, player.pos.z + 120);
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
        toast('✨ All 12 scrolls recovered! The city\'s secrets are yours. ✨', 6000);
        burst(new THREE.Vector3(player.pos.x, player.pos.y + 3, player.pos.z), 0xf2d060, 60, 12, 0.3, 1.4);
      } else {
        toast(`📜 Ancient scroll recovered! (${state.scrolls}/${SCROLL_TOTAL})`, 1800);
      }
    }
  }

  // --- projectiles
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i];
    p.mesh.position.addScaledVector(p.vel, dt);
    p.life -= dt;
    spawnParticle(p.mesh.position, new THREE.Vector3(rand(-0.6, 0.6), rand(-0.2, 0.8), rand(-0.6, 0.6)), 0xffb347, 0.16, 0.4);
    const hitGround = p.mesh.position.y <= groundHeightAt(p.mesh.position.x, p.mesh.position.z) + 0.3;
    if (p.life <= 0 || hitGround) {
      burst(p.mesh.position, 0xffc36b, 22, 9, 0.3, 0.7);
      scene.remove(p.mesh);
      p.mesh.material.dispose();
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

  renderer.render(scene, camera);
}
animate();
