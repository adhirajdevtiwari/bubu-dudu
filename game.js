/*  Bubu & Dudu - a small two-player 3D world.
    three.js from a CDN, PeerJS over the public broker. No build step, no keys, no backend.

    Everything you see is built from primitives in code. No models, no images. */

import * as THREE from 'three';

/* ------------------------------------------------------------------ renderer */
const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
const SKY = 0xd3e7f3;
scene.background = new THREE.Color(SKY);
scene.fog = new THREE.Fog(SKY, 26, 52);

const camera = new THREE.PerspectiveCamera(window.innerWidth < 480 ? 74 : 58, window.innerWidth / window.innerHeight, 0.08, 140);

/* ------------------------------------------------------------------ palette */
const MAT = {
  wall:      new THREE.MeshStandardMaterial({ color: 0xf6e6cd, roughness: 0.95 }),
  wallCool:  new THREE.MeshStandardMaterial({ color: 0xf1e7dd, roughness: 0.95 }),
  wallGarden:new THREE.MeshStandardMaterial({ color: 0xead9bd, roughness: 0.95 }),
  wood:      new THREE.MeshStandardMaterial({ color: 0xc79a63, roughness: 0.8 }),
  woodDark:  new THREE.MeshStandardMaterial({ color: 0x8d6239, roughness: 0.75 }),
  floor:     new THREE.MeshStandardMaterial({ color: 0xd9ab74, roughness: 0.85 }),
  galleryFloor: new THREE.MeshStandardMaterial({ color: 0xe8e0d2, roughness: 0.6 }),
  ceiling:   new THREE.MeshStandardMaterial({ color: 0xfff6e8, roughness: 1, emissive: 0xffeeda, emissiveIntensity: 0.45 }),
  grass:     new THREE.MeshStandardMaterial({ color: 0x8fbf63, roughness: 1 }),
  grassDark: new THREE.MeshStandardMaterial({ color: 0x79a952, roughness: 1 }),
  stone:     new THREE.MeshStandardMaterial({ color: 0xcfc7b8, roughness: 0.9 }),
  fabric:    new THREE.MeshStandardMaterial({ color: 0xd0806a, roughness: 0.95 }),
  fabric2:   new THREE.MeshStandardMaterial({ color: 0xe8b48f, roughness: 0.95 }),
  rug:       new THREE.MeshStandardMaterial({ color: 0xe9c7b4, roughness: 1 }),
  frame:     new THREE.MeshStandardMaterial({ color: 0xa8814f, roughness: 0.6, metalness: 0.1 }),
  canvasW:   new THREE.MeshStandardMaterial({ color: 0xfdf8ee, roughness: 0.9 }),
  leaf:      new THREE.MeshStandardMaterial({ color: 0x5f9c4a, roughness: 0.9 }),
  leaf2:     new THREE.MeshStandardMaterial({ color: 0x74ad55, roughness: 0.9 }),
  trunk:     new THREE.MeshStandardMaterial({ color: 0x8a6242, roughness: 0.95 }),
  water:     new THREE.MeshStandardMaterial({ color: 0x7fc2d8, roughness: 0.25, metalness: 0.05 }),
  white:     new THREE.MeshStandardMaterial({ color: 0xfffdf7, roughness: 0.7 }),
  glass:     new THREE.MeshStandardMaterial({ color: 0xbfe2f0, roughness: 0.2, transparent: true, opacity: 0.55 }),
  hill:      new THREE.MeshStandardMaterial({ color: 0x9ec47a, roughness: 1 })
};

/* ------------------------------------------------------------------ helpers */
const colliders = [];   // axis-aligned boxes in xz that block walking and block sound
const walls = [];       // same boxes, used for line of sight tests

function box(w, h, d, mat, x, y, z, ry) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  if (ry) m.rotation.y = ry;
  m.castShadow = true; m.receiveShadow = true;
  scene.add(m);
  return m;
}
function cyl(rt, rb, h, mat, x, y, z, seg) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 14), mat);
  m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  scene.add(m);
  return m;
}
function ball(r, mat, x, y, z, seg) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, seg || 16, (seg || 16) / 2), mat);
  m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  scene.add(m);
  return m;
}
function solid(m, pad) {
  const p = pad || 0;
  const b = new THREE.Box3().setFromObject(m);
  const c = { minX: b.min.x - p, maxX: b.max.x + p, minZ: b.min.z - p, maxZ: b.max.z + p };
  colliders.push(c); walls.push(c);
  return c;
}

// a plain xz blocker for furniture, so colliders always sit where the thing sits
function collide(w, d, x, z) {
  // furniture stops your feet, not your voice, so it goes in colliders only
  const c = { minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 };
  colliders.push(c);
  return c;
}

const WALL_H = 2.9, T = 0.26;
// a wall run along x or z. y0 raises it (lintels above doorways).
function wallRun(x1, z1, x2, z2, opts) {
  const o = opts || {};
  const h = o.h || WALL_H, y0 = o.y0 || 0;
  const mat = o.mat || MAT.wall;
  const w = Math.abs(x2 - x1) || T;
  const d = Math.abs(z2 - z1) || T;
  const cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
  const m = box(w, h, d, mat, cx, y0 + h / 2, cz);
  if (y0 < 1.4) {
    const c = { minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2 };
    colliders.push(c); walls.push(c);
  }
  return m;
}

/* ------------------------------------------------------------------ lights */
scene.add(new THREE.HemisphereLight(0xfff3e0, 0xb08a63, 0.85));
const sun = new THREE.DirectionalLight(0xfff2da, 2.0);
sun.position.set(9, 15, 7);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.near = 1; sun.shadow.camera.far = 60;
sun.shadow.camera.left = -22; sun.shadow.camera.right = 22;
sun.shadow.camera.top = 22; sun.shadow.camera.bottom = -22;
sun.shadow.bias = -0.0012;
scene.add(sun);
scene.add(sun.target);

const fill = new THREE.DirectionalLight(0xfff0dd, 0.75);
fill.position.set(-7, 6, -9);
scene.add(fill);
const fill2 = new THREE.DirectionalLight(0xe9f2ff, 0.35);
fill2.position.set(6, 5, 9);
scene.add(fill2);

const roomLamp = new THREE.PointLight(0xffd9a8, 7, 15, 2);
roomLamp.position.set(-1.2, 2.35, -0.6);
scene.add(roomLamp);

const galleryLight = new THREE.PointLight(0xfff0d0, 9, 13, 2);
galleryLight.position.set(0, 2.5, -9.6);
scene.add(galleryLight);

/* ================================================================== WORLD
   Living room   x[-5.6, 5.6]  z[-4.5, 4.5]
   Corridor      x[-1.1, 1.1]  z[-6.5, -4.5]   -> gallery
   Gallery       x[-4.1, 4.1]  z[-13.1, -6.5]
   Corridor      x[ 1.4, 3.4]  z[ 4.5, 6.0]    -> garden
   Garden        x[-9.1, 9.1]  z[ 6.0, 20.0]
   ================================================================== */

/* ---- floors ---- */
(function floors() {
  const f = new THREE.Mesh(new THREE.PlaneGeometry(11.5, 9.3), MAT.floor);
  f.rotation.x = -Math.PI / 2; f.position.set(0, 0, 0); f.receiveShadow = true; scene.add(f);

  const c1 = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 2.1), MAT.floor);
  c1.rotation.x = -Math.PI / 2; c1.position.set(0, 0.005, -5.5); c1.receiveShadow = true; scene.add(c1);

  const g = new THREE.Mesh(new THREE.PlaneGeometry(8.5, 6.8), MAT.galleryFloor);
  g.rotation.x = -Math.PI / 2; g.position.set(0, 0.01, -9.8); g.receiveShadow = true; scene.add(g);

  const c2 = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 1.6), MAT.floor);
  c2.rotation.x = -Math.PI / 2; c2.position.set(2.4, 0.005, 5.25); c2.receiveShadow = true; scene.add(c2);

  const gr = new THREE.Mesh(new THREE.PlaneGeometry(18.4, 14.2), MAT.grass);
  gr.rotation.x = -Math.PI / 2; gr.position.set(0, 0.0, 13); gr.receiveShadow = true; scene.add(gr);
})();

/* ---- ceilings ---- */
const ceilingMeshes = [];
(function ceilings() {
  const a = new THREE.Mesh(new THREE.PlaneGeometry(11.5, 9.3), MAT.ceiling);
  a.rotation.x = Math.PI / 2; a.position.set(0, WALL_H, 0); scene.add(a);
  const b = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 2.1), MAT.ceiling);
  b.rotation.x = Math.PI / 2; b.position.set(0, WALL_H, -5.5); scene.add(b);
  const c = new THREE.Mesh(new THREE.PlaneGeometry(8.5, 6.8), MAT.ceiling);
  c.rotation.x = Math.PI / 2; c.position.set(0, WALL_H, -9.8); scene.add(c);
  ceilingMeshes.push(a, b, c);
  // beams in the living room ceiling
  for (let i = -1; i <= 1; i++) {
    const bm = box(11.4, 0.16, 0.22, MAT.woodDark, 0, WALL_H - 0.1, i * 2.6);
    bm.castShadow = false;
  }
})();

/* ---- living room walls ---- */
wallRun(-5.74, -4.5, -1.1, -4.5);            // north, left of the gallery door
wallRun(1.1, -4.5, 5.74, -4.5);              // north, right of the door
wallRun(-1.1, -4.5, 1.1, -4.5, { y0: 2.25, h: 0.65 });  // lintel over the door
wallRun(-5.74, 4.5, 1.4, 4.5);               // south, left of the garden door
wallRun(3.4, 4.5, 5.74, 4.5);                // south, right of the door
wallRun(1.4, 4.5, 3.4, 4.5, { y0: 2.25, h: 0.65 });
wallRun(-5.74, -4.5, -5.74, 4.5);            // west
wallRun(5.74, -4.5, 5.74, 4.5);              // east

/* ---- corridor to the gallery ---- */
wallRun(-1.1, -4.5, -1.1, -6.5);
wallRun(1.1, -4.5, 1.1, -6.5);

/* ---- gallery walls ---- */
wallRun(-4.24, -6.5, -1.1, -6.5);
wallRun(1.1, -6.5, 4.24, -6.5);
wallRun(-1.1, -6.5, 1.1, -6.5, { y0: 2.25, h: 0.65 });
wallRun(-4.24, -13.1, 4.24, -13.1);
wallRun(-4.24, -13.1, -4.24, -6.5);
wallRun(4.24, -13.1, 4.24, -6.5);

/* ---- corridor to the garden ---- */
wallRun(1.4, 4.5, 1.4, 6.0, { mat: MAT.wallGarden });
wallRun(3.4, 4.5, 3.4, 6.0, { mat: MAT.wallGarden });

/* ---- garden: back wall of the house + low fence ---- */
wallRun(-9.24, 6.0, 1.4, 6.0, { mat: MAT.wallGarden });
wallRun(3.4, 6.0, 9.24, 6.0, { mat: MAT.wallGarden });
wallRun(1.4, 6.0, 3.4, 6.0, { y0: 2.25, h: 0.65, mat: MAT.wallGarden });
wallRun(-9.24, 6.0, -9.24, 20.2, { h: 1.0, mat: MAT.wallGarden });
wallRun(9.24, 6.0, 9.24, 20.2, { h: 1.0, mat: MAT.wallGarden });
wallRun(-9.24, 20.2, 9.24, 20.2, { h: 1.0, mat: MAT.wallGarden });
// fence posts
for (let i = -9; i <= 9; i += 3) {
  box(0.3, 1.35, 0.3, MAT.wallGarden, i, 0.67, 20.2);
}

/* ---- distant hills so the garden has a horizon ---- */
(function hills() {
  // far away and behind the garden only, so they never poke into a room
  for (let i = 0; i < 5; i++) {
    const x = -30 + i * 15;
    const h = ball(1, MAT.hill, x, -3.0, 46 + (i % 2) * 6, 10);
    h.scale.set(12, 7, 10);
    h.castShadow = false;
  }
})();

/* ================================================================== LIVING ROOM */
(function livingRoom() {
  // rug
  const rug = new THREE.Mesh(new THREE.CircleGeometry(2.5, 40), MAT.rug);
  rug.rotation.x = -Math.PI / 2; rug.position.set(0.2, 0.012, 0.1); rug.receiveShadow = true; scene.add(rug);
  const rug2 = new THREE.Mesh(new THREE.RingGeometry(1.85, 2.05, 40), MAT.fabric2);
  rug2.rotation.x = -Math.PI / 2; rug2.position.set(0.2, 0.014, 0.1); scene.add(rug2);

  // sofa against the north wall, facing the room
  const sx = -3.0, sz = -3.55;
  box(3.3, 0.42, 1.25, MAT.fabric, sx, 0.28, sz);
  box(3.3, 0.85, 0.28, MAT.fabric, sx, 0.72, sz - 0.5);
  box(0.3, 0.6, 1.25, MAT.fabric, sx - 1.55, 0.52, sz);
  box(0.3, 0.6, 1.25, MAT.fabric, sx + 1.55, 0.52, sz);
  box(0.75, 0.24, 0.75, MAT.fabric2, sx - 0.85, 0.58, sz + 0.05);
  box(0.75, 0.24, 0.75, MAT.fabric2, sx + 0.85, 0.58, sz + 0.05);
  box(0.72, 0.6, 0.16, MAT.fabric2, sx - 0.9, 0.82, sz - 0.35, 0.12);
  collide(3.3, 1.3, sx, sz);

  // coffee table
  box(1.7, 0.1, 0.95, MAT.wood, 0.3, 0.45, 0.2);
  cyl(0.06, 0.06, 0.45, MAT.woodDark, -0.4, 0.22, -0.15, 8);
  cyl(0.06, 0.06, 0.45, MAT.woodDark, 1.0, 0.22, -0.15, 8);
  cyl(0.06, 0.06, 0.45, MAT.woodDark, -0.4, 0.22, 0.55, 8);
  cyl(0.06, 0.06, 0.45, MAT.woodDark, 1.0, 0.22, 0.55, 8);
  box(0.34, 0.05, 0.26, MAT.white, 0.0, 0.52, 0.15);      // a book
  box(0.3, 0.04, 0.22, MAT.fabric2, 0.02, 0.57, 0.15);
  const mug = cyl(0.09, 0.08, 0.13, MAT.white, 0.75, 0.57, 0.3, 12);
  collide(1.7, 0.95, 0.3, 0.2);

  // bookshelf on the east wall
  const bx = 5.1, bz = -2.2;
  box(0.42, 2.0, 2.2, MAT.woodDark, bx, 1.0, bz);
  for (let i = 0; i < 4; i++) {
    box(0.44, 0.06, 2.2, MAT.wood, bx, 0.32 + i * 0.5, bz);
    const n = 5 + (i % 3);
    for (let j = 0; j < n; j++) {
      const col = [0xd9a05b, 0xa8bf8c, 0xcf8b7a, 0x8fa8c4, 0xe0c88a][(i + j) % 5];
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.3 + ((i * j) % 3) * 0.04, 0.1),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.9 }));
      b.position.set(bx - 0.02, 0.5 + i * 0.5, bz - 0.85 + j * 0.15);
      b.castShadow = true; scene.add(b);
    }
  }
  collide(0.42, 2.2, bx, bz);

  // floor lamp next to the sofa
  cyl(0.03, 0.03, 1.85, MAT.woodDark, -5.0, 0.93, -3.7, 8);
  cyl(0.22, 0.26, 0.05, MAT.woodDark, -5.0, 0.03, -3.7, 12);
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.46, 18, 1, true),
    new THREE.MeshStandardMaterial({ color: 0xffe3b8, roughness: 0.8, side: THREE.DoubleSide, emissive: 0xffcf8a, emissiveIntensity: 0.5 }));
  shade.position.set(-5.0, 1.9, -3.7); scene.add(shade);

  // potted plant in the corner
  cyl(0.3, 0.24, 0.42, MAT.fabric2, 4.9, 0.21, 3.7, 14);
  for (let i = 0; i < 5; i++) {
    const a = i * 1.26;
    const l = ball(0.28, i % 2 ? MAT.leaf : MAT.leaf2, 4.9 + Math.cos(a) * 0.22, 0.72 + (i % 3) * 0.16, 3.7 + Math.sin(a) * 0.22, 10);
    l.scale.set(1, 1.5, 0.55);
    l.rotation.y = a;
  }

  // window on the west wall
  box(0.1, 1.5, 2.0, MAT.white, -5.68, 1.75, 0.6);
  box(0.06, 1.28, 1.78, MAT.glass, -5.63, 1.75, 0.6);
  box(0.12, 0.08, 2.0, MAT.wood, -5.66, 1.0, 0.6);
  box(0.12, 0.08, 2.0, MAT.wood, -5.66, 2.5, 0.6);

  // a little picture rail and two small frames on the east wall
  box(0.06, 0.06, 3.4, MAT.wood, 5.6, 2.5, 1.4);
})();

/* ================================================================== GALLERY
   Paintings are drawn into canvases in code, so there are still no image files. */
const paintings = [];

function makeCanvasTexture(draw) {
  const c = document.createElement('canvas');
  c.width = 320; c.height = 400;
  const x = c.getContext('2d');
  draw(x, 320, 400);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const ART = [
  {
    title: 'Two Bears, One Scarf',
    caption: 'Oil on canvas, 2019. The brown one is wearing the scarf. The white one is pretending not to mind.',
    draw: (x, w, h) => {
      x.fillStyle = '#f2e3cd'; x.fillRect(0, 0, w, h);
      x.fillStyle = '#d9c3a3'; x.fillRect(0, h * 0.74, w, h * 0.26);
      // brown bear
      x.fillStyle = '#a5714a';
      x.beginPath(); x.arc(w * 0.36, h * 0.5, w * 0.2, 0, 7); x.fill();
      x.beginPath(); x.arc(w * 0.24, h * 0.33, w * 0.075, 0, 7); x.fill();
      x.beginPath(); x.arc(w * 0.48, h * 0.33, w * 0.075, 0, 7); x.fill();
      x.fillStyle = '#f3ddc0';
      x.beginPath(); x.ellipse(w * 0.36, h * 0.56, w * 0.1, w * 0.075, 0, 0, 7); x.fill();
      x.fillStyle = '#2b1d14';
      x.beginPath(); x.arc(w * 0.3, h * 0.46, 6, 0, 7); x.fill();
      x.beginPath(); x.arc(w * 0.42, h * 0.46, 6, 0, 7); x.fill();
      x.beginPath(); x.ellipse(w * 0.36, h * 0.545, 7, 5, 0, 0, 7); x.fill();
      // white bear
      x.fillStyle = '#fbf6ec';
      x.beginPath(); x.arc(w * 0.66, h * 0.52, w * 0.2, 0, 7); x.fill();
      x.beginPath(); x.arc(w * 0.54, h * 0.35, w * 0.075, 0, 7); x.fill();
      x.beginPath(); x.arc(w * 0.78, h * 0.35, w * 0.075, 0, 7); x.fill();
      x.fillStyle = '#2b1d14';
      x.beginPath(); x.arc(w * 0.6, h * 0.48, 6, 0, 7); x.fill();
      x.beginPath(); x.arc(w * 0.72, h * 0.48, 6, 0, 7); x.fill();
      x.beginPath(); x.ellipse(w * 0.66, h * 0.565, 7, 5, 0, 0, 7); x.fill();
      // scarf between them
      x.strokeStyle = '#c9624a'; x.lineWidth = 16; x.lineCap = 'round';
      x.beginPath(); x.moveTo(w * 0.44, h * 0.66); x.quadraticCurveTo(w * 0.51, h * 0.7, w * 0.58, h * 0.66); x.stroke();
    }
  },
  {
    title: 'Boy With Too Many Teeth',
    caption: 'Oil on canvas, 1998. The gallery has never explained it. Visitors count the teeth and leave.',
    draw: (x, w, h) => {
      x.fillStyle = '#2f4858'; x.fillRect(0, 0, w, h);
      x.fillStyle = '#e8c9a0';
      x.beginPath(); x.ellipse(w * 0.5, h * 0.45, w * 0.26, h * 0.24, 0, 0, 7); x.fill();
      x.fillStyle = '#f7f3e8';
      for (let r = 0; r < 3; r++) for (let c = 0; c < 6; c++) {
        x.beginPath(); x.arc(w * 0.32 + c * w * 0.072, h * 0.55 + r * h * 0.045, w * 0.026, 0, 7); x.fill();
      }
      x.fillStyle = '#1d2b33';
      x.beginPath(); x.arc(w * 0.4, h * 0.36, w * 0.045, 0, 7); x.fill();
      x.beginPath(); x.arc(w * 0.6, h * 0.36, w * 0.045, 0, 7); x.fill();
    }
  },
  {
    title: 'The Quiet Room',
    caption: 'Acrylic, 2021. A room with a chair and nothing else. Painted on a day the artist wanted to sit down.',
    draw: (x, w, h) => {
      x.fillStyle = '#e9dcc6'; x.fillRect(0, 0, w, h);
      x.fillStyle = '#cbb79a'; x.fillRect(0, h * 0.68, w, h * 0.32);
      x.fillStyle = '#b9a184'; x.fillRect(w * 0.12, h * 0.14, w * 0.32, h * 0.4);
      x.fillStyle = '#8d6f4e'; x.fillRect(w * 0.58, h * 0.44, w * 0.2, h * 0.26);
      x.fillRect(w * 0.6, h * 0.62, w * 0.05, h * 0.16);
      x.fillRect(w * 0.72, h * 0.62, w * 0.05, h * 0.16);
    }
  },
  {
    title: 'Pears, Fading',
    caption: 'Oil on board, 2016. Three pears on a windowsill, each one slightly further along than the last.',
    draw: (x, w, h) => {
      x.fillStyle = '#efe6d4'; x.fillRect(0, 0, w, h);
      x.fillStyle = '#cbd8d2'; x.fillRect(0, 0, w, h * 0.34);
      x.fillStyle = '#b6a288'; x.fillRect(0, h * 0.74, w, h * 0.26);
      const cols = ['#b7c65a', '#c9cf6e', '#d8c98a'];
      for (let i = 0; i < 3; i++) {
        x.fillStyle = cols[i];
        x.beginPath(); x.ellipse(w * (0.26 + i * 0.24), h * 0.62, w * 0.1, h * 0.11, 0, 0, 7); x.fill();
        x.beginPath(); x.ellipse(w * (0.26 + i * 0.24), h * 0.5, w * 0.055, h * 0.06, 0, 0, 7); x.fill();
        x.strokeStyle = '#6b5a34'; x.lineWidth = 4;
        x.beginPath(); x.moveTo(w * (0.26 + i * 0.24), h * 0.45); x.lineTo(w * (0.28 + i * 0.24), h * 0.4); x.stroke();
      }
    }
  }
];

function addPainting(art, x, y, z, ry, w, h) {
  const g = new THREE.Group();
  const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, h + 0.16, 0.09), MAT.frame);
  frame.castShadow = true; frame.receiveShadow = true;
  const canvasMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
    new THREE.MeshStandardMaterial({ map: makeCanvasTexture(art.draw), roughness: 0.85 }));
  canvasMesh.position.z = 0.052;
  const spot = new THREE.SpotLight(0xfff2d8, 6, 6, 0.5, 0.6, 1.6);
  spot.position.set(0, 1.4, 1.2);
  spot.target = canvasMesh;
  g.add(frame, canvasMesh, spot);
  g.position.set(x, y, z); g.rotation.y = ry;
  scene.add(g);
  const p = new THREE.Vector3(x, y, z);
  const normal = new THREE.Vector3(Math.sin(ry), 0, Math.cos(ry));
  paintings.push({ pos: p, normal: normal, title: art.title, caption: art.caption, mesh: g });
  return g;
}

addPainting(ART[0], -4.05, 1.65, -9.0, Math.PI / 2, 1.5, 1.9);   // west wall
addPainting(ART[1], -2.2, 1.65, -12.95, 0, 1.5, 1.9);            // north wall
addPainting(ART[2], 1.9, 1.65, -12.95, 0, 1.5, 1.9);             // north wall
addPainting(ART[3], 4.05, 1.65, -9.4, -Math.PI / 2, 1.5, 1.9);   // east wall

// gallery bench in the middle
box(2.4, 0.12, 0.55, MAT.woodDark, 0, 0.46, -9.7);
box(0.16, 0.4, 0.5, MAT.woodDark, -1.0, 0.2, -9.7);
box(0.16, 0.4, 0.5, MAT.woodDark, 1.0, 0.2, -9.7);
collide(2.4, 0.55, 0, -9.7);

/* ================================================================== GARDEN */
(function garden() {
  // stone path from the door down the middle
  for (let i = 0; i < 7; i++) {
    const st = cyl(0.52, 0.52, 0.06, MAT.stone, 2.4 + Math.sin(i * 0.8) * 0.5, 0.04, 7.2 + i * 1.5, 9);
    st.rotation.y = i;
  }
  // pond
  const pond = new THREE.Mesh(new THREE.CircleGeometry(2.2, 32), MAT.water);
  pond.rotation.x = -Math.PI / 2; pond.position.set(-4.6, 0.03, 12.4); pond.receiveShadow = true; scene.add(pond);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    ball(0.26, MAT.stone, -4.6 + Math.cos(a) * 2.35, 0.09, 12.4 + Math.sin(a) * 2.35, 8).scale.y = 0.45;
  }
  // bench facing the pond
  box(2.2, 0.1, 0.5, MAT.wood, -4.6, 0.5, 15.2);
  box(2.2, 0.45, 0.1, MAT.wood, -4.6, 0.78, 15.42);
  box(0.14, 0.5, 0.5, MAT.woodDark, -5.6, 0.25, 15.2);
  box(0.14, 0.5, 0.5, MAT.woodDark, -3.6, 0.25, 15.2);
  collide(2.2, 0.55, -4.6, 15.25);

  // trees
  const treeAt = (x, z, s) => {
    cyl(0.16 * s, 0.22 * s, 1.7 * s, MAT.trunk, x, 0.85 * s, z, 9);
    ball(0.95 * s, MAT.leaf, x, 2.1 * s, z, 12).scale.set(1, 0.85, 1);
    ball(0.68 * s, MAT.leaf2, x - 0.55 * s, 1.72 * s, z + 0.25 * s, 10);
    ball(0.62 * s, MAT.leaf2, x + 0.5 * s, 1.8 * s, z - 0.3 * s, 10);
    collide(0.5 * s, 0.5 * s, x, z);
  };
  treeAt(-7.2, 8.6, 1.15); treeAt(7.4, 9.4, 1.0); treeAt(7.8, 16.6, 1.2);
  treeAt(-7.6, 18.2, 0.95); treeAt(0.6, 18.8, 1.05); treeAt(5.0, 12.6, 0.8);

  // flowers
  const petal = [0xf08a8a, 0xf6c66a, 0xe79ac2, 0xfdf3e3, 0xb79ce0];
  for (let i = 0; i < 26; i++) {
    const x = -8.2 + (i * 3.17) % 16.4;
    const z = 6.8 + ((i * 5.31) % 12.4);
    if (Math.abs(x - 2.4) < 1.2 && z < 13) continue;
    if (Math.hypot(x + 4.6, z - 12.4) < 2.6) continue;
    const hgt = 0.28 + (i % 3) * 0.06;
    cyl(0.012, 0.012, hgt, MAT.leaf, x, hgt / 2, z, 5);
    const head = new THREE.MeshStandardMaterial({ color: petal[i % petal.length], roughness: 0.8 });
    ball(0.075, head, x, hgt, z, 7);
    ball(0.035, new THREE.MeshStandardMaterial({ color: 0xffd98a, roughness: 0.7 }), x, hgt + 0.02, z, 6);
  }

  // a low hedge along the back wall so the house does not look bare
  for (let i = 0; i < 9; i++) {
    const x = -8.4 + i * 2.1;
    if (x > 0.6 && x < 4.2) continue;
    const h = ball(0.62, MAT.leaf2, x, 0.35, 6.5, 9);
    h.scale.set(1.5, 0.75, 0.8);
  }
})();

/* ================================================================== BEARS
   Bubu is the white one, Dudu is the brown one. Built from spheres and cylinders.
   The proportions are the whole character: a head about twice the width of the body,
   dropped straight onto a small round body with no neck, and short stub limbs. */
const BEAR_PALETTE = {
  bubu: {                    // the white one, with the black patches
    fur:      0xf7f4ec,
    furShade: 0xe9e4d9,      // faint belly
    ear:      0x1f1714,      // black ears
    patch:    0x1f1714,      // one black eye patch
    muzzle:   0xeb9fb2,      // pink muzzle
    cheek:    null,
    nose:     0x231a16,
    shoe:     0x241b18,      // small black shoes
    bow:      0x1f1714       // black bowtie
  },
  dudu: {                    // the same shape, brown all over
    fur:      0xa5714a,
    furShade: 0xb8835c,
    ear:      0x8a5c3b,
    patch:    null,
    muzzle:   0xe8d3b4,      // beige cheeks
    cheek:    0xe8d3b4,
    nose:     0x2b1d16,
    shoe:     0x2b211b,      // black shoes
    bow:      null
  }
};

const HEAD_Y = 0.86;         // head centre, local to the body group

function makeBear(opts) {
  const fur      = new THREE.MeshStandardMaterial({ color: opts.fur, roughness: 0.9 });
  const furDark  = new THREE.MeshStandardMaterial({ color: opts.furShade, roughness: 0.95 });
  const muzzleMat= new THREE.MeshStandardMaterial({ color: opts.muzzle, roughness: 0.95 });
  const earMat   = new THREE.MeshStandardMaterial({ color: opts.ear, roughness: 0.9 });
  const shoeMat  = new THREE.MeshStandardMaterial({ color: opts.shoe, roughness: 0.5 });
  const dark     = new THREE.MeshStandardMaterial({ color: opts.nose, roughness: 0.28 });
  const shine    = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 });

  const root = new THREE.Group();
  const body = new THREE.Group();          // everything that bobs and waddles
  root.add(body);

  // small, round, chubby body
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.255, 18, 14), fur);
  torso.scale.set(1.05, 0.86, 0.98);
  torso.position.y = 0.31;
  torso.castShadow = true; torso.receiveShadow = true;
  body.add(torso);

  // a barely-there belly, just enough to catch the light
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 12), furDark);
  belly.scale.set(1, 0.92, 0.5);
  belly.position.set(0, 0.28, 0.16);
  body.add(belly);

  /* the head: nearly twice the body's width, sitting right on the shoulders */
  const head = new THREE.Group();
  head.position.y = HEAD_Y;
  body.add(head);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.46, 24, 18), fur);
  skull.scale.set(1.02, 0.97, 0.96);
  skull.castShadow = true; skull.receiveShadow = true;
  head.add(skull);

  // ears: small round balls near the top of the head
  const earGeo = new THREE.SphereGeometry(0.135, 14, 12);
  const earL = new THREE.Mesh(earGeo, earMat);
  earL.position.set(-0.215, 0.375, -0.03); earL.scale.set(1, 1, 0.78); earL.castShadow = true;
  const earR = new THREE.Mesh(earGeo, earMat);
  earR.position.set(0.215, 0.375, -0.03); earR.scale.set(1, 1, 0.78); earR.castShadow = true;
  head.add(earL, earR);

  // one dark eye patch, over the bear's left eye
  if (opts.patch) {
    const patchMat = new THREE.MeshStandardMaterial({ color: opts.patch, roughness: 0.62 });
    const patch = new THREE.Mesh(new THREE.SphereGeometry(0.125, 16, 12), patchMat);
    patch.scale.set(1, 1.12, 0.55);
    patch.position.set(0.17, 0.082, 0.365);
    head.add(patch);
  }

  // muzzle
  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.155, 18, 14), muzzleMat);
  muzzle.scale.set(1.2, 0.85, 0.75);
  muzzle.position.set(0, -0.10, 0.36);
  head.add(muzzle);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 10), dark);
  nose.scale.set(1.2, 0.85, 0.9);
  nose.position.set(0, -0.035, 0.46);
  head.add(nose);

  // eyes: small and dark, no brows
  const eyeGeo = new THREE.SphereGeometry(0.049, 12, 10);
  const eyeL = new THREE.Mesh(eyeGeo, dark); eyeL.position.set(-0.17, 0.09, 0.4);
  const eyeR = new THREE.Mesh(eyeGeo, dark); eyeR.position.set(0.17, 0.09, 0.4);
  const hlGeo = new THREE.SphereGeometry(0.011, 8, 6);
  const hlL = new THREE.Mesh(hlGeo, shine); hlL.position.set(0.014, 0.016, 0.038);
  const hlR = new THREE.Mesh(hlGeo, shine); hlR.position.set(0.014, 0.016, 0.038);
  eyeL.add(hlL); eyeR.add(hlR);
  head.add(eyeL, eyeR);

  // soft cheeks, only on the brown one
  if (opts.cheek) {
    const cheekMat = new THREE.MeshStandardMaterial({ color: opts.cheek, roughness: 1 });
    const cheekGeo = new THREE.SphereGeometry(0.06, 12, 10);
    const cL = new THREE.Mesh(cheekGeo, cheekMat);
    cL.scale.set(1, 0.9, 0.5); cL.position.set(-0.25, -0.05, 0.335);
    const cR = new THREE.Mesh(cheekGeo, cheekMat);
    cR.scale.set(1, 0.9, 0.5); cR.position.set(0.25, -0.05, 0.335);
    head.add(cL, cR);
  }

  // bowtie, tucked under the chin
  if (opts.bow) {
    const bowMat = new THREE.MeshStandardMaterial({ color: opts.bow, roughness: 0.45 });
    const bow = new THREE.Group();
    const wingGeo = new THREE.SphereGeometry(0.055, 12, 10);
    const wL = new THREE.Mesh(wingGeo, bowMat); wL.scale.set(1.55, 1, 0.5); wL.position.set(-0.062, 0, 0);
    const wR = new THREE.Mesh(wingGeo, bowMat); wR.scale.set(1.55, 1, 0.5); wR.position.set(0.062, 0, 0);
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), bowMat);
    knot.scale.set(1, 1, 0.8); knot.position.set(0, 0, 0.012);
    bow.add(wL, wR, knot);
    bow.position.set(0, 0.445, 0.2);
    bow.rotation.x = -0.22;
    body.add(bow);
  }

  // arms: short stubs hanging at the sides
  const armGeo = new THREE.SphereGeometry(0.088, 12, 10);
  const armL = new THREE.Group(); armL.position.set(-0.285, 0, 0.03);
  const armLm = new THREE.Mesh(armGeo, fur);
  armLm.position.set(0, 0.35, 0); armLm.scale.set(0.95, 1.4, 0.95); armLm.castShadow = true;
  armL.add(armLm);
  const armR = new THREE.Group(); armR.position.set(0.285, 0, 0.03);
  const armRm = new THREE.Mesh(armGeo, fur);
  armRm.position.set(0, 0.35, 0); armRm.scale.set(0.95, 1.4, 0.95); armRm.castShadow = true;
  armR.add(armRm);
  body.add(armL, armR);

  // legs and the small shoes
  const legGeo = new THREE.SphereGeometry(0.09, 12, 10);
  const shoeGeo = new THREE.SphereGeometry(0.1, 12, 10);
  const legL = new THREE.Group(); legL.position.set(-0.16, 0, 0.03);
  const legLm = new THREE.Mesh(legGeo, fur); legLm.position.set(0, 0.09, 0); legLm.castShadow = true;
  const shoeL = new THREE.Mesh(shoeGeo, shoeMat);
  shoeL.scale.set(1.05, 0.62, 1.35); shoeL.position.set(0, 0.055, 0.03); shoeL.castShadow = true;
  legL.add(legLm, shoeL);
  const legR = new THREE.Group(); legR.position.set(0.16, 0, 0.03);
  const legRm = new THREE.Mesh(legGeo, fur); legRm.position.set(0, 0.09, 0); legRm.castShadow = true;
  const shoeR = new THREE.Mesh(shoeGeo, shoeMat);
  shoeR.scale.set(1.05, 0.62, 1.35); shoeR.position.set(0, 0.055, 0.03); shoeR.castShadow = true;
  legR.add(legRm, shoeR);
  body.add(legL, legR);

  // tail
  const tail = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), fur);
  tail.position.set(0, 0.31, -0.24);
  body.add(tail);

  root.scale.setScalar(0.82);
  return { root, body, head, headY: HEAD_Y, earL, earR, armL, armR, legL, legR, eyeL, eyeR };
}

/* name tag above the bear, drawn into a canvas */
function makeTag(text, color) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 96;
  const x = c.getContext('2d');
  x.clearRect(0, 0, 256, 96);
  x.font = 'bold 44px ui-rounded, -apple-system, Segoe UI, Roboto, sans-serif';
  x.textAlign = 'center'; x.textBaseline = 'middle';
  const w = Math.min(240, x.measureText(text).width + 46);
  x.fillStyle = 'rgba(255,252,246,0.92)';
  x.beginPath();
  const r = 26, X = 128 - w / 2, Y = 20, W = w, H = 56;
  x.moveTo(X + r, Y); x.arcTo(X + W, Y, X + W, Y + H, r); x.arcTo(X + W, Y + H, X, Y + H, r);
  x.arcTo(X, Y + H, X, Y, r); x.arcTo(X, Y, X + W, Y, r); x.closePath(); x.fill();
  x.fillStyle = color || '#3b2f28';
  x.fillText(text, 128, 50);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false }));
  s.scale.set(0.7, 0.26, 1);
  s.position.y = 1.42;
  return s;
}

/* speech bubble above the bear */
function makeBubble() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  sprite.scale.set(2.0, 1.0, 1);
  sprite.position.y = 1.95;
  sprite.visible = false;
  const api = {
    show(text) {
      const x = c.getContext('2d');
      x.clearRect(0, 0, 512, 256);
      x.font = '600 34px ui-rounded, -apple-system, Segoe UI, Roboto, sans-serif';
      const words = String(text).slice(0, 120).split(/\s+/);
      const lines = []; let line = '';
      for (const w of words) {
        const test = line ? line + ' ' + w : w;
        if (x.measureText(test).width > 430 && line) { lines.push(line); line = w; } else line = test;
      }
      if (line) lines.push(line);
      const shown = lines.slice(0, 3);
      const lh = 44, pad = 22;
      const bw = Math.min(470, Math.max(...shown.map(l => x.measureText(l).width)) + pad * 2);
      const bh = shown.length * lh + pad * 2;
      const bx = 256 - bw / 2, by = 120 - bh / 2;
      x.fillStyle = 'rgba(255,253,248,0.97)';
      x.strokeStyle = 'rgba(165,113,74,0.35)'; x.lineWidth = 3;
      x.beginPath();
      const r = 24;
      x.moveTo(bx + r, by); x.arcTo(bx + bw, by, bx + bw, by + bh, r); x.arcTo(bx + bw, by + bh, bx, by + bh, r);
      x.arcTo(bx, by + bh, bx, by, r); x.arcTo(bx, by, bx + bw, by, r); x.closePath();
      x.fill(); x.stroke();
      // tail
      x.beginPath(); x.moveTo(256 - 18, by + bh - 2); x.lineTo(256, by + bh + 22); x.lineTo(256 + 18, by + bh - 2);
      x.closePath(); x.fillStyle = 'rgba(255,253,248,0.97)'; x.fill();
      x.fillStyle = '#3b2f28'; x.textAlign = 'center'; x.textBaseline = 'middle';
      shown.forEach((l, i) => x.fillText(l, 256, by + pad + lh / 2 + i * lh));
      tex.needsUpdate = true;
      sprite.visible = true;
      clearTimeout(api._t);
      api._t = setTimeout(() => { sprite.visible = false; }, 5200);
    },
    hide() { sprite.visible = false; }
  };
  return { sprite, api };
}

/* a player is: a bear, a tag, a bubble, a position and a walk cycle */
function makePlayer(kind, name) {
  const isBubu = kind === 'bubu';
  const bear = makeBear(isBubu ? BEAR_PALETTE.bubu : BEAR_PALETTE.dudu);
  const group = new THREE.Group();
  group.add(bear.root);
  const tag = makeTag(name, isBubu ? '#7d5335' : '#8a7768');
  group.add(tag);
  const bubble = makeBubble();
  group.add(bubble.sprite);
  scene.add(group);
  return {
    kind, name, group, bear, tag, bubble,
    pos: new THREE.Vector3(), vel: new THREE.Vector3(), ry: 0,
    walkPhase: 0, speed: 0, blinkAt: 2 + Math.random() * 3
  };
}

/* ================================================================== STATE */
const WORLD = {
  spawn: { bubu: new THREE.Vector3(-1.2, 0, 0.4), dudu: new THREE.Vector3(1.2, 0, 0.4) },
  minX: -9.4, maxX: 9.4, minZ: -13.4, maxZ: 20.4
};

let me = null;          // local player
let other = null;       // remote player
let myKind = 'bubu';
let myName = 'You';
let joined = false;
let startedAt = performance.now();

const cam = { yaw: 0, pitch: 0.36, dist: 6.4, curDist: 6.4, target: new THREE.Vector3(), pos: new THREE.Vector3(), manualUntil: 0 };

/* ================================================================== INPUT */
const keys = new Set();
const input = { fwd: 0, side: 0, joyActive: false, joyId: null, joyOrigin: { x: 0, y: 0 }, lookId: null, lookLast: { x: 0, y: 0 } };

const joyEl = document.getElementById('joy');
const joyBase = document.getElementById('joyBase');
const joyKnob = document.getElementById('joyKnob');
const JOY_R = 46;

function joyStart(x, y) {
  input.joyActive = true;
  input.joyOrigin.x = x; input.joyOrigin.y = y;
  joyBase.style.left = (x - 56) + 'px';
  joyBase.style.top = (y - 56) + 'px';
  joyBase.style.bottom = 'auto';
  joyBase.style.opacity = '1';
  joyKnob.style.transform = 'translate(-50%,-50%)';
}
function joyMove(x, y) {
  let dx = x - input.joyOrigin.x, dy = y - input.joyOrigin.y;
  const d = Math.hypot(dx, dy);
  if (d > JOY_R) { dx = dx / d * JOY_R; dy = dy / d * JOY_R; }
  joyKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
  input.side = dx / JOY_R;
  input.fwd = -dy / JOY_R;
}
function joyEnd() {
  input.joyActive = false; input.fwd = 0; input.side = 0;
  joyKnob.style.transform = 'translate(-50%,-50%)';
  joyBase.style.opacity = '0.55';
  joyBase.style.left = '26px';
  joyBase.style.top = 'auto';
  joyBase.style.bottom = 'calc(96px + env(safe-area-inset-bottom))';
}

joyEl.addEventListener('pointerdown', (e) => {
  if (!joined) return;
  e.preventDefault();
  input.joyId = e.pointerId;
  joyStart(e.clientX, e.clientY);
  joyMove(e.clientX, e.clientY);
  try { joyEl.setPointerCapture(e.pointerId); } catch (err) {}
});
joyEl.addEventListener('pointermove', (e) => {
  if (input.joyId !== e.pointerId) return;
  e.preventDefault();
  joyMove(e.clientX, e.clientY);
});
const joyUp = (e) => { if (input.joyId === e.pointerId) { input.joyId = null; joyEnd(); } };
joyEl.addEventListener('pointerup', joyUp);
joyEl.addEventListener('pointercancel', joyUp);

// drag anywhere else to look
canvas.addEventListener('pointerdown', (e) => {
  if (!joined) return;
  input.lookId = e.pointerId;
  input.lookLast.x = e.clientX; input.lookLast.y = e.clientY;
  try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
});
canvas.addEventListener('pointermove', (e) => {
  if (input.lookId !== e.pointerId) return;
  const dx = e.clientX - input.lookLast.x, dy = e.clientY - input.lookLast.y;
  input.lookLast.x = e.clientX; input.lookLast.y = e.clientY;
  cam.yaw -= dx * 0.0055;
  cam.pitch = Math.max(-0.15, Math.min(0.95, cam.pitch + dy * 0.0045));
  cam.manualUntil = performance.now() + 2600;
});
const lookUp = (e) => { if (input.lookId === e.pointerId) input.lookId = null; };
canvas.addEventListener('pointerup', lookUp);
canvas.addEventListener('pointercancel', lookUp);

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
  keys.add(k);
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
window.addEventListener('blur', () => keys.clear());

function readKeys() {
  let f = 0, s = 0;
  if (keys.has('w') || keys.has('arrowup')) f += 1;
  if (keys.has('s') || keys.has('arrowdown')) f -= 1;
  if (keys.has('d') || keys.has('arrowright')) s += 1;
  if (keys.has('a') || keys.has('arrowleft')) s -= 1;
  return { f, s };
}

/* ================================================================== PHYSICS */
const SPEED = 2.75;
const RADIUS = 0.46;

function resolveCollisions(p) {
  for (const c of colliders) {
    const nx = Math.max(c.minX, Math.min(p.x, c.maxX));
    const nz = Math.max(c.minZ, Math.min(p.z, c.maxZ));
    let dx = p.x - nx, dz = p.z - nz;
    const d2 = dx * dx + dz * dz;
    if (d2 < RADIUS * RADIUS) {
      if (d2 > 1e-6) {
        const d = Math.sqrt(d2);
        p.x = nx + (dx / d) * RADIUS;
        p.z = nz + (dz / d) * RADIUS;
      } else {
        // dead centre: push out along the shallowest axis
        const left = p.x - c.minX, right = c.maxX - p.x, up = p.z - c.minZ, down = c.maxZ - p.z;
        const m = Math.min(left, right, up, down);
        if (m === left) p.x = c.minX - RADIUS;
        else if (m === right) p.x = c.maxX + RADIUS;
        else if (m === up) p.z = c.minZ - RADIUS;
        else p.z = c.maxZ + RADIUS;
      }
    }
  }
  p.x = Math.max(WORLD.minX, Math.min(WORLD.maxX, p.x));
  p.z = Math.max(WORLD.minZ, Math.min(WORLD.maxZ, p.z));
}

function updateLocal(dt, t) {
  const k = readKeys();
  let fwd = input.fwd + k.f, side = input.side + k.s;
  const mag = Math.hypot(fwd, side);
  if (mag > 1) { fwd /= mag; side /= mag; }

  // camera relative movement
  const sin = Math.sin(cam.yaw), cos = Math.cos(cam.yaw);
  const wx = side * cos - fwd * sin;
  const wz = -side * sin - fwd * cos;
  const wantX = wx * SPEED, wantZ = wz * SPEED;

  const accel = 12;
  me.vel.x += (wantX - me.vel.x) * Math.min(1, accel * dt);
  me.vel.z += (wantZ - me.vel.z) * Math.min(1, accel * dt);
  if (Math.hypot(me.vel.x, me.vel.z) < 0.02) { me.vel.x = 0; me.vel.z = 0; }

  me.pos.x += me.vel.x * dt;
  me.pos.z += me.vel.z * dt;
  resolveCollisions(me.pos);

  me.speed = Math.hypot(me.vel.x, me.vel.z);
  if (me.speed > 0.25) {
    const target = Math.atan2(me.vel.x, me.vel.z);
    let diff = target - me.ry;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    me.ry += diff * Math.min(1, 11 * dt);
  }
  me.group.position.copy(me.pos);
  me.group.rotation.y = me.ry;
  animateBear(me, dt, t);
}

function animateBear(p, dt, t) {
  const b = p.bear;
  const moving = p.speed > 0.35;
  p.walkPhase += dt * (moving ? 6.5 + p.speed * 1.5 : 0);
  const bob = Math.sin(t * 1.9 + (p.kind === 'dudu' ? 1.4 : 0)) * 0.022;
  const waddle = moving ? Math.sin(p.walkPhase) * 0.09 : Math.sin(t * 1.9) * 0.018;
  b.body.position.y = bob + (moving ? Math.abs(Math.sin(p.walkPhase)) * 0.03 : 0);
  b.body.rotation.z = waddle;
  b.body.rotation.x = moving ? 0.07 : 0;
  b.head.rotation.z = -waddle * 0.5;
  b.head.rotation.x = moving ? -0.05 : Math.sin(t * 1.3) * 0.02;
  b.head.position.y = b.headY + (moving ? Math.sin(p.walkPhase * 2) * 0.012 : 0);
  if (moving) {
    b.legL.position.z = 0.03 + Math.sin(p.walkPhase) * 0.12;
    b.legR.position.z = 0.03 - Math.sin(p.walkPhase) * 0.12;
    b.armL.position.z = 0.03 - Math.sin(p.walkPhase) * 0.14;
    b.armR.position.z = 0.03 + Math.sin(p.walkPhase) * 0.14;
    b.armL.rotation.x = b.armR.rotation.x = 0;
  } else {
    b.legL.position.z = b.legR.position.z = 0.03;
    b.armL.position.z = b.armR.position.z = 0.03;
  }
  b.earL.rotation.z = Math.sin(t * 2.4) * 0.06 + (moving ? Math.sin(p.walkPhase) * 0.08 : 0);
  b.earR.rotation.z = -Math.sin(t * 2.4 + 0.4) * 0.06 - (moving ? Math.sin(p.walkPhase) * 0.08 : 0);
  // blink
  if (t > p.blinkAt) {
    const k = Math.max(0.08, 1 - Math.abs(((t - p.blinkAt) % 3.4) - 0.08) * 12);
    b.eyeL.scale.y = b.eyeR.scale.y = k;
    if (t > p.blinkAt + 0.3) p.blinkAt = t + 2.2 + Math.random() * 3.5;
  } else {
    b.eyeL.scale.y = b.eyeR.scale.y = 1;
  }
}

/* ================================================================== CAMERA */
function segmentHitsWall(x1, z1, x2, z2, pad) {
  const p = pad || 0;
  for (const c of walls) {
    const minX = c.minX - p, maxX = c.maxX + p, minZ = c.minZ - p, maxZ = c.maxZ + p;
    let t0 = 0, t1 = 1;
    const dx = x2 - x1, dz = z2 - z1;
    let ok = true;
    for (const [d, s, mn, mx] of [[dx, x1, minX, maxX], [dz, z1, minZ, maxZ]]) {
      if (Math.abs(d) < 1e-9) { if (s < mn || s > mx) { ok = false; break; } continue; }
      let a = (mn - s) / d, b = (mx - s) / d;
      if (a > b) { const tmp = a; a = b; b = tmp; }
      t0 = Math.max(t0, a); t1 = Math.min(t1, b);
      if (t0 > t1) { ok = false; break; }
    }
    if (ok) return true;
  }
  return false;
}

function updateCamera(dt) {
  const target = new THREE.Vector3(me.pos.x, me.pos.y + 1.15, me.pos.z);
  cam.target.lerp(target, Math.min(1, 12 * dt));

  const wantDist = cam.dist * (window.innerWidth < 480 ? 1.12 : 1);
  const dir = new THREE.Vector3(
    Math.sin(cam.yaw) * Math.cos(cam.pitch),
    Math.sin(cam.pitch),
    Math.cos(cam.yaw) * Math.cos(cam.pitch)
  );
  // pull the camera in if a wall is between it and the bear
  let d = wantDist;
  for (let i = 1; i <= 20; i++) {
    const t = (i / 20) * wantDist;
    const px = cam.target.x + dir.x * t, pz = cam.target.z + dir.z * t;
    if (segmentHitsWall(cam.target.x, cam.target.z, px, pz, 0.18)) { d = Math.max(2.8, t - 0.25); break; }
  }
  cam.curDist += (d - cam.curDist) * Math.min(1, 9 * dt);

  const squeeze = Math.max(0, wantDist - cam.curDist);   // how much a wall pushed us in
  const want = new THREE.Vector3(
    cam.target.x + dir.x * cam.curDist,
    cam.target.y + dir.y * cam.curDist + 0.85 + squeeze * 0.42,
    cam.target.z + dir.z * cam.curDist
  );
  const indoors = (want.z < 5.9 && want.z > -13.2 && Math.abs(want.x) < 6.0) || (Math.abs(want.x) < 4.3 && want.z < -6.4);
  if (indoors) want.y = Math.min(want.y, WALL_H - 0.72);
  want.y = Math.max(0.7, want.y);
  cam.pos.lerp(want, Math.min(1, 14 * dt));
  camera.position.copy(cam.pos);
  // aim a little above the bear, which keeps it in the lower part of the frame
  const lookY = cam.target.y + 0.34 + squeeze * 0.16;
  camera.lookAt(cam.target.x, lookY, cam.target.z);
}

/* ================================================================== VOICE
   Real WebRTC audio. The remote stream runs through a Web Audio gain node whose
   value follows in-world distance every frame, with a short ramp so it never clicks. */
const VOICE_NEAR = 3;     // full volume inside this
const VOICE_FAR = 15;     // silence past this
const WALL_FACTOR = 0.04; // across a wall or in another room

let audioCtx = null, localStream = null, remoteStream = null;
let localAnalyser = null, localData = null;
const activeCalls = [];
let remoteSource = null, remoteGain = null, remoteAnalyser = null, remoteData = null;
let micMuted = false, micDenied = false;
let lastGain = 0, lastLevel = 0, lastDb = -Infinity;

function distanceGain(d) {
  if (d <= VOICE_NEAR) return 1;
  if (d >= VOICE_FAR) return 0;
  const t = (d - VOICE_NEAR) / (VOICE_FAR - VOICE_NEAR);
  return 1 - t * t * (3 - 2 * t);   // smoothstep, so it eases in and out
}

function proximityGain() {
  if (!me || !other) return 0;
  const dx = me.pos.x - other.pos.x, dz = me.pos.z - other.pos.z;
  const d = Math.hypot(dx, dz);
  let g = distanceGain(d);
  if (g > 0 && segmentHitsWall(me.pos.x, me.pos.z, other.pos.x, other.pos.z, 0.05)) g *= WALL_FACTOR;
  return g;
}

async function initAudio() {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') await audioCtx.resume();
  } catch (e) { /* no audio context, the game still runs */ }
}

async function requestMic() {
  await initAudio();
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    micDenied = true; showMicFallback('This browser has no microphone access, so voice is off. You can still walk and text.');
    return null;
  }
  try {
    localStream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false
    });
    micDenied = false;
    attachLocalAnalyser();
    return localStream;
  } catch (err) {
    micDenied = true;
    window.__micErr = (err && err.name) + ': ' + (err && err.message);
    const msg = (err && err.name === 'NotAllowedError')
      ? 'Mic blocked, so voice is off. The game still works: walk around and use the text box. Tap the mic button to try again.'
      : 'No microphone found, so voice is off. The game still works with text chat.';
    showMicFallback(msg);
    return null;
  }
}

function showMicFallback(msg) {
  const b = document.getElementById('banner');
  b.textContent = msg;
  b.classList.add('on');
  document.getElementById('micBtn').classList.add('off');
  document.getElementById('micBtn').textContent = '🔇';
  const l = document.getElementById('proxLabel');
  if (l) l.textContent = 'voice off';
  setTimeout(() => b.classList.remove('on'), 9000);
}

function attachLocalAnalyser() {
  if (!audioCtx || !localStream || localAnalyser) return;
  try {
    const src = audioCtx.createMediaStreamSource(localStream);
    const mute = audioCtx.createGain(); mute.gain.value = 0;   // we never want to hear ourselves
    localAnalyser = audioCtx.createAnalyser();
    localAnalyser.fftSize = 512;
    localData = new Uint8Array(localAnalyser.fftSize);
    src.connect(localAnalyser); localAnalyser.connect(mute); mute.connect(audioCtx.destination);
  } catch (e) {}
}

function rmsOf(analyser, data) {
  if (!analyser || !data) return -Infinity;
  analyser.getByteTimeDomainData(data);
  let sum = 0;
  for (let i = 0; i < data.length; i++) { const v = (data[i] - 128) / 128; sum += v * v; }
  const rms = Math.sqrt(sum / data.length);
  return rms > 0 ? 20 * Math.log10(rms) : -Infinity;
}

function attachRemoteStream(stream) {
  remoteStream = stream;
  if (!audioCtx) return;
  const tracks = stream.getAudioTracks();
  if (!tracks.length) return;
  try {
    if (remoteSource) { try { remoteSource.disconnect(); } catch (e) {} }
    remoteSource = audioCtx.createMediaStreamSource(stream);
    if (!remoteGain) {
      remoteGain = audioCtx.createGain();
      remoteGain.gain.value = 0;
      remoteAnalyser = audioCtx.createAnalyser();
      remoteAnalyser.fftSize = 1024;
      remoteAnalyser.smoothingTimeConstant = 0.55;
      remoteData = new Uint8Array(remoteAnalyser.fftSize);
      remoteGain.connect(remoteAnalyser);
      remoteAnalyser.connect(audioCtx.destination);
    }
    remoteSource.connect(remoteGain);
    const b = document.getElementById('banner');
    b.classList.remove('on');
  } catch (e) {
    console.warn('audio attach failed', e);
  }
}

function updateAudio() {
  if (!me || !other) return;
  const target = proximityGain();
  lastGain = target;
  if (remoteGain && audioCtx) {
    // short ramp, so a doorway crossing does not click
    remoteGain.gain.setTargetAtTime(micMuted ? 0 : target, audioCtx.currentTime, 0.07);
  }
  // read the level that is actually going to the speaker
  let level = 0, db = -Infinity;
  if (remoteAnalyser && remoteData) {
    remoteAnalyser.getByteTimeDomainData(remoteData);
    let sum = 0;
    for (let i = 0; i < remoteData.length; i++) { const v = (remoteData[i] - 128) / 128; sum += v * v; }
    const rms = Math.sqrt(sum / remoteData.length);
    db = rms > 0 ? 20 * Math.log10(rms) : -Infinity;
    level = Math.max(0, Math.min(1, (db + 60) / 55));
  }
  lastLevel = level; lastDb = db;

  const fill = document.getElementById('proxFill');
  if (fill) fill.style.height = (level * 100).toFixed(0) + '%';
  const dbEl = document.getElementById('proxDb');
  if (dbEl) dbEl.textContent = db === -Infinity ? 'silent' : db.toFixed(0) + ' dB';
  const gEl = document.getElementById('gainVal');
  if (gEl) gEl.textContent = 'gain ' + target.toFixed(2);
}

/* ================================================================== NETWORK */
let peer = null, conn = null, isHost = false, roomCode = '', remoteName = 'Partner';
const callLog = [];
let netConnected = false, syncTimer = 0, stateTimer = 0, remoteFrozen = false;

function code4() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 4; i++) s += A[Math.floor(Math.random() * A.length)];
  return s;
}
const peerIdFor = (code) => 'bubududu-' + code.toLowerCase();

function setStatus(msg, isError) {
  const el = document.getElementById('joinStatus');
  if (!el) return;
  el.textContent = msg;
  el.style.color = isError ? '#a34a34' : '';
}

function send(obj) {
  if (conn && conn.open) { try { conn.send(obj); } catch (e) {} }
}

function wireConn(c) {
  conn = c;
  c.on('open', () => {
    netConnected = true;
    document.getElementById('connDot').classList.add('live');
    document.getElementById('banner').classList.remove('on');
    // the host decides who is who, and tells the guest
    send({ t: 'hello', n: myName, k: isHost ? 'bubu' : 'dudu', host: isHost });
    if (isHost) startGame();
    else startGame();
  });
  c.on('data', onData);
  c.on('close', () => {
    netConnected = false;
    document.getElementById('connDot').classList.remove('live');
    const b = document.getElementById('banner');
    b.textContent = 'Your person disconnected. The room is still here if they come back.';
    b.classList.add('on');
  });
  c.on('error', (e) => console.warn('conn error', e));
}

function onData(d) {
  if (!d || typeof d !== 'object') return;
  if (d.t === 'hello') {
    remoteName = (d.n || 'Partner').slice(0, 14);
    if (other) { other.name = remoteName; refreshTags(); }
    if (isHost) {
      // host already wears Bubu; make sure the guest knows
      send({ t: 'role', k: 'dudu', n: myName });
    }
  } else if (d.t === 'role') {
    // guest: the host says what I wear
    if (!isHost && d.k && d.k !== myKind) setKind(d.k);
  } else if (d.t === 'state') {
    if (other && typeof d.x === 'number' && !remoteFrozen) {
      other.target.set(d.x, 0, d.z);
      other.ryTarget = d.r;
    }
  } else if (d.t === 'chat') {
    const text = String(d.m || '').slice(0, 120);
    if (text) { showChat(text, false); if (other) other.bubble.api.show(text); }
  } else if (d.t === 'mic') {
    const l = document.getElementById('proxLabel');
    if (l) l.textContent = d.on ? (remoteName || 'partner') : (remoteName || 'partner') + ' (muted)';
  }
}

function connectHost() {
  isHost = true;
  myKind = 'bubu';
  roomCode = code4();
  document.getElementById('roomCode').textContent = roomCode;
  startGame();
  history.replaceState(null, '', '?room=' + roomCode);
  peer = new Peer(peerIdFor(roomCode), { debug: 0 });
  peer.on('open', () => {
    setStatus('Room ' + roomCode + ' is open. Send the link, or the code, to your person.');
  });
  peer.on('connection', (c) => { if (conn) { try { c.close(); } catch (e) {} return; } wireConn(c); });
  peer.on('call', (call) => {
    callLog.push('incoming, answering with ' + (localStream ? 'local mic' : 'empty stream'));
    activeCalls.push(call);
    call.answer(localStream || new MediaStream());
    call.on('stream', (st) => { callLog.push('remote stream on answer'); attachRemoteStream(st); });
    call.on('error', (e) => callLog.push('call error ' + e.type));
  });
  peer.on('error', (e) => {
    if (e.type === 'unavailable-id') {
      setStatus('That code was taken, trying another one.', true);
      try { peer.destroy(); } catch (err) {}
      setTimeout(connectHost, 400);
    } else if (e.type === 'network' || e.type === 'server-error') {
      setStatus('The free peer server is busy. Tap start again in a moment.', true);
    } else {
      console.warn('peer error', e);
    }
  });
}

function connectGuest(code) {
  isHost = false;
  myKind = 'dudu';
  roomCode = code;
  document.getElementById('roomCode').textContent = roomCode;
  startGame();
  peer = new Peer({ debug: 0 });
  peer.on('open', () => {
    setStatus('Knocking on room ' + roomCode + '...');
    const c = peer.connect(peerIdFor(code), { reliable: true });
    wireConn(c);
    // call the host with our mic; the host answers with theirs
    setTimeout(() => {
      if (!peer || peer.destroyed) return;
      const call = peer.call(peerIdFor(code), localStream || new MediaStream());
      callLog.push('outgoing call ' + (call ? 'placed with ' + (localStream ? 'local mic' : 'empty stream') : 'null'));
      if (call) activeCalls.push(call);
      if (call) {
        call.on('stream', (st) => { callLog.push('remote stream on outgoing call'); attachRemoteStream(st); });
        call.on('error', (e) => callLog.push('call error ' + e.type));
      }
    }, 700);
  });
  peer.on('error', (e) => {
    if (e.type === 'peer-unavailable') setStatus('No room with that code. Check it with your person.', true);
    else if (e.type === 'network' || e.type === 'server-error') setStatus('The free peer server is busy. Try again in a moment.', true);
    else console.warn('peer error', e);
  });
}

/* ================================================================== JOIN / SPAWN */
function setKind(k) {
  if (me) scene.remove(me.group);
  myKind = k;
  me = makePlayer(k, myName);
  me.pos.copy(WORLD.spawn[k] || WORLD.spawn.bubu);
  me.vel.set(0, 0, 0);
  me.ry = Math.PI;            // face the room (north), so the camera sits behind
  me.group.position.copy(me.pos);
  me.group.rotation.y = me.ry;
  cam.target.copy(me.pos).setY(0.95);
  cam.yaw = 0;                // camera south of the bear, looking north
  cam.pitch = 0.36;
  cam.pos.set(me.pos.x, 2.6, me.pos.z + 6.4);
  cam.curDist = 6.4;
}

function spawnOther() {
  if (other) return;
  const guestKind = myKind === 'bubu' ? 'dudu' : 'bubu';
  other = makePlayer(guestKind, remoteName);
  other.target = new THREE.Vector3().copy(WORLD.spawn[guestKind] || WORLD.spawn.dudu);
  other.pos.copy(other.target);
  other.ry = 0; other.ryTarget = 0;
  other.group.position.copy(other.pos);
}

function refreshTags() {
  if (!other) return;
  other.group.remove(other.tag);
  other.tag = makeTag(other.name, other.kind === 'bubu' ? '#7d5335' : '#8a7768');
  other.group.add(other.tag);
}

function startGame() {
  if (joined) { return; }
  joined = true;
  document.getElementById('join').classList.add('hidden');
  document.getElementById('hud').classList.add('on');
  document.getElementById('loading').classList.add('hidden');
  if (!me) setKind(myKind);
  spawnOther();
  const hint = document.getElementById('hint');
  hint.classList.add('on');
  setTimeout(() => hint.classList.remove('on'), 4200);
}

/* ================================================================== CHAT */
function showChat(text, mine) {
  const log = document.getElementById('chatLog');
  const d = document.createElement('div');
  d.className = 'm' + (mine ? ' me' : '');
  d.textContent = (mine ? 'you: ' : '') + text;
  log.appendChild(d);
  while (log.children.length > 4) log.removeChild(log.firstChild);
  setTimeout(() => { if (d.parentNode) d.parentNode.removeChild(d); }, 16000);
}

function sendChat(text) {
  const t = String(text || '').trim().slice(0, 120);
  if (!t) return;
  showChat(t, true);
  if (me) me.bubble.api.show(t);
  send({ t: 'chat', m: t });
}

document.getElementById('chatSend').addEventListener('click', () => {
  const el = document.getElementById('chatInput');
  sendChat(el.value); el.value = '';
});
document.getElementById('chatInput').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); document.getElementById('chatSend').click(); }
});

/* ================================================================== CAPTION */
let shownPainting = null;
function updateCaption() {
  if (!me) return;
  let best = null, bestD = 2.9;
  for (const p of paintings) {
    const d = Math.hypot(me.pos.x - p.pos.x, me.pos.z - p.pos.z);
    if (d < bestD) { bestD = d; best = p; }
  }
  const cap = document.getElementById('caption');
  if (best) {
    if (shownPainting !== best) {
      shownPainting = best;
      document.getElementById('capTitle').textContent = best.title;
      document.getElementById('capText').textContent = best.caption;
    }
    cap.classList.add('on');
  } else {
    cap.classList.remove('on');
    shownPainting = null;
  }
}

/* ================================================================== MIC BUTTON */
const micBtn = document.getElementById('micBtn');
micBtn.addEventListener('click', async () => {
  if (micDenied || !localStream) {
    const s = await requestMic();
    if (s) {
      micBtn.classList.remove('off'); micBtn.textContent = '🎤';
      if (peer && conn && conn.open) {
        const call = peer.call(conn.peer, s);
        if (call) call.on('stream', attachRemoteStream);
      }
      send({ t: 'mic', on: true });
    }
    return;
  }
  micMuted = !micMuted;
  localStream.getAudioTracks().forEach(tr => { tr.enabled = !micMuted; });
  micBtn.classList.toggle('off', micMuted);
  micBtn.textContent = micMuted ? '🔇' : '🎤';
  send({ t: 'mic', on: !micMuted });
});

/* ================================================================== ROOM PILL / COPY LINK */
document.getElementById('roomPill').addEventListener('click', async () => {
  const url = location.origin + location.pathname + '?room=' + roomCode;
  try {
    await navigator.clipboard.writeText(url);
    const b = document.getElementById('banner');
    b.textContent = 'Link copied. Send it to your person.';
    b.style.background = '#eefaf0'; b.style.borderColor = '#a9d8ae'; b.style.color = '#2f6b36';
    b.classList.add('on');
    setTimeout(() => { b.classList.remove('on'); b.style.background = ''; b.style.borderColor = ''; b.style.color = ''; }, 2600);
  } catch (e) {
    document.getElementById('banner').textContent = 'Copy this: ' + url;
    document.getElementById('banner').classList.add('on');
  }
});

/* ================================================================== JOIN SCREEN WIRING */
function nameFromInput() {
  const v = (document.getElementById('nameInput').value || '').trim().slice(0, 14);
  return v || 'Bubu';
}

document.getElementById('startBtn').addEventListener('click', async () => {
  myName = nameFromInput();
  document.getElementById('startBtn').textContent = 'opening...';
  await initAudio();
  await requestMic();    // ask now, while we still have the tap, so voice is ready before we connect
  connectHost();
});

document.getElementById('joinBtn').addEventListener('click', async () => {
  const code = (document.getElementById('joinCode').value || '').trim().toUpperCase();
  if (code.length < 4) { setStatus('That code looks short. It is four letters.', true); return; }
  myName = nameFromInput();
  document.getElementById('joinBtn').textContent = 'joining...';
  await initAudio();
  await requestMic();
  connectGuest(code);
});

// a room code in the link means someone sent you here: join without typing
(function autoJoin() {
  const m = location.search.match(/[?&]room=([A-Za-z0-9]{4})/);
  if (m) {
    const code = m[1].toUpperCase();
    document.getElementById('joinCode').value = code;
    setStatus('Opening room ' + code + '...');
    setTimeout(() => document.getElementById('joinBtn').click(), 500);
  }
})();

// browsers want a gesture before audio can play; resume on the first tap anywhere
document.addEventListener('pointerdown', () => { if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume(); }, { once: false });

/* ================================================================== LOOP */
let lastT = performance.now();
let frames = 0;

// one simulation step. the browser drives this from requestAnimationFrame;
// the test harness can also drive it directly with a fixed dt.
function step(dt) {
  const t = (performance.now() - startedAt) / 1000;

  if (joined && me) {
    updateLocal(dt, t);
    if (other) {
      if (!remoteFrozen) other.pos.lerp(other.target, Math.min(1, 9 * dt));
      other.group.position.copy(other.pos);
      if (typeof other.ryTarget === 'number') {
        let d = other.ryTarget - other.ry;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        other.ry += d * Math.min(1, 10 * dt);
      }
      other.group.rotation.y = other.ry;
      other.speed = Math.min(3, other.pos.distanceTo(other.target) * 5);
      animateBear(other, dt, t);
    }
    updateCamera(dt);
    updateAudio();
    updateCaption();

    stateTimer += dt;
    if (stateTimer > 0.07) {
      stateTimer = 0;
      send({ t: 'state', x: +me.pos.x.toFixed(2), z: +me.pos.z.toFixed(2), r: +me.ry.toFixed(2) });
    }
  }
}

function loop(now) {
  requestAnimationFrame(loop);
  frames++;
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  step(dt);
  renderer.render(scene, camera);
}

/* ================================================================== RESIZE */
function onResize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = w < 480 ? 68 : 58;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', onResize);
window.addEventListener('orientationchange', () => setTimeout(onResize, 220));

document.getElementById('loading').classList.add('hidden');
requestAnimationFrame(loop);

/* ================================================================== DEBUG HOOKS
   Small surface so the build can be tested from outside: move the bears, read the gain. */
window.GAME = {
  get joined() { return joined; },
  get kind() { return myKind; },
  get room() { return roomCode; },
  get connected() { return netConnected; },
  get me() { return me ? { kind: me.kind, name: me.name, x: +me.pos.x.toFixed(2), z: +me.pos.z.toFixed(2), ry: +me.ry.toFixed(2) } : null; },
  get other() { return other ? { kind: other.kind, name: other.name, x: +other.pos.x.toFixed(2), z: +other.pos.z.toFixed(2) } : null; },
  put(x, z) { if (!me) return; me.pos.set(x, 0, z); me.vel.set(0, 0, 0); me.group.position.copy(me.pos); },
  putOther(x, z) { if (!other) return; other.target.set(x, 0, z); other.pos.set(x, 0, z); other.group.position.copy(other.pos); },
  face(ry) { if (me) { me.ry = ry; me.group.rotation.y = ry; } },
  setCam(yaw, pitch) { cam.yaw = yaw; cam.pitch = pitch; cam.manualUntil = performance.now() + 99999; },
  zoom(d) { cam.dist = d; cam.curDist = d; cam.manualUntil = performance.now() + 99999; },
  gain() { return +proximityGain().toFixed(4); },
  gainAt(d) { return +distanceGain(d).toFixed(4); },
  wallBlocked() { return me && other ? segmentHitsWall(me.pos.x, me.pos.z, other.pos.x, other.pos.z, 0.05) : null; },
  audio() {
    return {
      hasRemoteStream: !!remoteStream,
      remoteTracks: remoteStream ? remoteStream.getAudioTracks().length : 0,
      trackState: remoteStream && remoteStream.getAudioTracks()[0] ? remoteStream.getAudioTracks()[0].readyState : 'none',
      gain: +lastGain.toFixed(4),
      level: +lastLevel.toFixed(3),
      db: lastDb === -Infinity ? 'silent' : +lastDb.toFixed(1),
      ctx: audioCtx ? audioCtx.state : 'none',
      micDenied, micMuted
    };
  },
  chat(t) { sendChat(t); },
  paintings() { return paintings.map(p => ({ title: p.title, x: p.pos.x, z: p.pos.z })); },
  nearestPainting() {
    if (!me) return null;
    let best = null, bd = 99;
    for (const p of paintings) { const d = Math.hypot(me.pos.x - p.pos.x, me.pos.z - p.pos.z); if (d < bd) { bd = d; best = p.title; } }
    return { title: best, dist: +bd.toFixed(2) };
  },
  captionOn() { return document.getElementById('caption').classList.contains('on'); },
  captionText() { return document.getElementById('capTitle').textContent; },
  setKind(k) { setKind(k); },
  frames() { return frames; },
  freezeRemote(on) { remoteFrozen = !!on; },
  calls() { return callLog.slice(); },
  localDb() { const db = rmsOf(localAnalyser, localData); return db === -Infinity ? 'silent' : +db.toFixed(1); },
  // push a clean 440 Hz tone through the live connection, so the audio path can be measured
  sendTone(freq) {
    if (!audioCtx || !activeCalls.length) return 'no call';
    try {
      const osc = audioCtx.createOscillator();
      osc.frequency.value = freq || 440;
      const dest = audioCtx.createMediaStreamDestination();
      const g = audioCtx.createGain(); g.gain.value = 0.3;
      osc.connect(g); g.connect(dest); osc.start();
      const track = dest.stream.getAudioTracks()[0];
      let n = 0;
      for (const call of activeCalls) {
        const pc = call.peerConnection;
        if (!pc) continue;
        for (const sender of pc.getSenders()) {
          if (sender.track && sender.track.kind === 'audio') { sender.replaceTrack(track); n++; }
        }
      }
      return 'replaced ' + n;
    } catch (e) { return 'err ' + e.message; }
  },
  mic() { return { hasLocal: !!localStream, tracks: localStream ? localStream.getAudioTracks().length : 0, enabled: localStream && localStream.getAudioTracks()[0] ? localStream.getAudioTracks()[0].enabled : null }; },
  net() { return { peerId: peer ? peer.id : null, peerOpen: peer ? peer.open : null, destroyed: peer ? peer.destroyed : null, connOpen: conn ? conn.open : false, remote: conn ? conn.peer : null, connected: netConnected, status: (document.getElementById('joinStatus') || {}).textContent }; },
  tick(n, dt) { for (let i = 0; i < (n || 1); i++) step(dt || 0.016); renderer.render(scene, camera); return frames; },
  gainNode() { return remoteGain ? +remoteGain.gain.value.toFixed(4) : null; },
  camRaw() { return { pos: cam.pos.toArray().map(v=>+v.toFixed(2)), camera: camera.position.toArray().map(v=>+v.toFixed(2)), target: cam.target.toArray().map(v=>+v.toFixed(2)), curDist: +cam.curDist.toFixed(2), yaw: +cam.yaw.toFixed(2), pitch: +cam.pitch.toFixed(2) }; },
  cam() { return { yaw: +cam.yaw.toFixed(2), pitch: +cam.pitch.toFixed(2), dist: +cam.curDist.toFixed(2), pos: [+camera.position.x.toFixed(2), +camera.position.y.toFixed(2), +camera.position.z.toFixed(2)], target: [+cam.target.x.toFixed(2), +cam.target.y.toFixed(2), +cam.target.z.toFixed(2)] }; },
  topView(on) { ceilingMeshes.forEach(c => c.visible = !on); if (on) { cam.dist = 17; cam.pitch = 1.32; cam.yaw = 0; cam.manualUntil = performance.now() + 99999; } else { cam.dist = 4.4; cam.pitch = 0.24; cam.manualUntil = 0; } },
  bearScreenFrac() {
    if (!me) return null;
    const v = new THREE.Vector3();
    const p1 = v.set(me.pos.x, 0, me.pos.z).project(camera).clone();
    const p2 = v.set(me.pos.x, 1.15, me.pos.z).project(camera).clone();
    return +Math.abs(p2.y - p1.y).toFixed(3);
  },
  orbit(dist, pitch, yaw) { cam.dist = dist; if (pitch !== undefined) cam.pitch = pitch; if (yaw !== undefined) cam.yaw = yaw; cam.manualUntil = performance.now() + 99999; },
  look(yaw, pitch) { cam.yaw = yaw; if (pitch !== undefined) cam.pitch = pitch; cam.manualUntil = performance.now() + 99999; },
  forceJoin() { startGame(); }
};
