// KAVRAN - sehir: yikilabilir binalar, lambalar, agaclar; sokaklarda yuruyen yayalar ve giden araclar.
// Hedefler (yaya, arac) silahlarin bekledigi arayuzu tasir: list, damage, area. Dusman yoktur; serbest dolasim.
import * as THREE from 'three';
import { DestructibleMesh, FractureOptions } from '../vendor/three-pinata.es.js'; // MIT, govdeyi parcalara boler
import { tune, TEXT, POIS } from '../config.js';
import { rng, smooth, clamp, GROUND, CITY, PITCH, ROAD } from './terrain.js';

const V3 = THREE.Vector3;
const WALL = [0xb8b2a6, 0x9a9690, 0xc9c2b4, 0x7d8288, 0x8f6a56, 0xd8d4cc, 0x6b7780, 0xa89a84], GLASS = [0x6f8ea3, 0x4f6f86, 0x8aa0a8, 0x3d5566, 0x7a8f84];
const SHIRT = [0xc94f4f, 0x3f6fb5, 0xe0d9c8, 0x2f2f35, 0x4f9a63, 0xd9a441, 0x8a5fb0, 0xd0d4d8, 0x2d6f78], PANTS = [0x2a2f3a, 0x3a4a66, 0x5a5348, 0x1c1c20, 0x6b6f75], SKIN = [0xe8c4a0, 0xc99874, 0x9a6b4a, 0x6e4a32, 0xf0d2b6];
const PAINT = [0xc8302c, 0x2d5fa8, 0xe6e6e2, 0x1b1c1f, 0x8a8f96, 0xd9b12f, 0x2f7d58, 0xb5551f, 0x6f7f96];

function merged(parts) { // [geometri, matris, renk] -> tek geometri (konum, normal, kose rengi)
  const pos = [], nor = [], col = [], v = new V3(), n = new V3(), nm = new THREE.Matrix3(), c = new THREE.Color();
  for (const [g0, m, color] of parts) {
    const g = g0.index ? g0.toNonIndexed() : g0, p = g.attributes.position, q = g.attributes.normal; nm.getNormalMatrix(m); c.set(color);
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m); n.fromBufferAttribute(q, i).applyMatrix3(nm).normalize(); pos.push(v.x, v.y, v.z); nor.push(n.x, n.y, n.z); col.push(c.r, c.g, c.b); }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return out;
}
const mat4 = (x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(new V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new V3(s, s, s));

export function createCity(G, shadows, quality = 1) {
  const scene = G.scene, T = G.terrain, rand = rng(9001), K = CITY / PITCH;
  const C = { buildings: [], stats: { buildings: 0, cars: 0, peds: 0, props: 0 } };
  const dummy = new THREE.Object3D(), color = new THREE.Color(), tmp = new V3(), tmp2 = new V3(), bp = new V3(), bq = new V3(), apos = new V3(), pcV = new V3(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
  const uNight = { value: 0 }, pick = (a) => a[Math.floor(Math.random() * a.length)];

  // ================= binalar =================
  // cephe: fotograf dokusu (ambientCG, CC0); kat ve pencere araligi dokunun kendi olcusune oturtulur.
  // isabet: bina basina bes delik tutulur; delikten icerideki katlar, bolme duvarlari ve doseme kesitleri gorunur.
  const FAC = [
    { id: 'facade018a', rows: 6, cols: 6, bay: 3.6, glassAll: 0, cell: [0.5, 0.24] }, { id: 'facade020a', rows: 6, cols: 6, bay: 3.6, glassAll: 0, cell: [0.5, 0.24] },
    { id: 'facade006', rows: 8, cols: 14, bay: 2, glassAll: 0, cell: [0.4, 0.3], shear: 0.4 }, { id: 'facade001', rows: 10, cols: 16, bay: 1.6, glassAll: 0, cell: [0.35, 0.35], shear: 0.6 },
    { id: 'facade021a', rows: 20, cols: 16, bay: 1.8, glassAll: 1, cell: [0.3, 0.3], shear: 0.7 }, { id: 'facade023a', rows: 8, cols: 16, bay: 1.8, glassAll: 1, cell: [0.3, 0.3], shear: 0.7 },
  ];
  const FLOOR = 3.6, uTime = { value: 0 }, BRICKY = (k) => k < 2;
  // hasar haritasi: her hasarli govdeye 1 m cozunurlukte bir karo; mermi ve patlama buraya boyanir, cephe tugla tugla acilir
  const DS = 2048, dmgData = new Uint8Array(DS * DS), dmgTex = new THREE.DataTexture(dmgData, DS, DS, THREE.RedFormat);
  dmgTex.magFilter = dmgTex.minFilter = THREE.LinearFilter; dmgTex.needsUpdate = true;
  const uDmg = { value: dmgTex }; let shelfX = 1, shelfY = 1, shelfH = 0, dmgDirty = false;
  function facadeMat(f) {
    const tx = G.assets.textures.facade[f.id];
    const m = new THREE.MeshStandardMaterial({ map: tx.color, normalMap: tx.normal, roughnessMap: tx.rough, metalnessMap: tx.metal, roughness: 1, metalness: 1, envMapIntensity: 1.25, side: THREE.DoubleSide });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uNight, uTime, uDmg, uCell: { value: new THREE.Vector3(f.cell[0], f.cell[1], f.shear || 0) }, uTile: { value: new THREE.Vector4(f.rows, f.cols, FLOOR, f.bay) }, uGlassAll: { value: f.glassAll } });
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>
          attribute vec4 aInfo, aTile; uniform vec4 uTile;
          flat varying vec4 vInfo, vTile; flat varying vec3 vSize; varying vec3 vLm, vLN, vWP;`)
        .replace('#include <uv_vertex>', `#include <uv_vertex>
          vSize = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
          float kvSu = abs(normal.x) > 0.5 ? vSize.z : vSize.x;
          vec2 kvRep = vec2(max(1.0, floor(kvSu / uTile.w + 0.5)) / uTile.y, max(1.0, floor(vSize.y / uTile.z + 0.5)) / uTile.x);
          vec2 kvOff = vec2(floor(aInfo.x * uTile.y) / uTile.y, floor(aInfo.x * 7.0 * uTile.x) / uTile.x);
          vec2 kvUv = abs(normal.y) > 0.5 ? vec2(0.01) : uv * kvRep + kvOff;
          vMapUv = kvUv; vNormalMapUv = kvUv; vRoughnessMapUv = kvUv; vMetalnessMapUv = kvUv;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vInfo = aInfo; vTile = aTile; vLN = normal; vLm = position * vSize;
          vWP = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          flat varying vec4 vInfo, vTile; flat varying vec3 vSize; varying vec3 vLm, vLN, vWP;
          uniform vec4 uTile; uniform float uNight, uTime, uGlassAll; uniform sampler2D uDmg; uniform vec3 uCell;
          float kvDmg(vec2 q){ return vTile.z < 1.0 ? 0.0 : texture2D(uDmg, (vTile.xy + clamp(q, vec2(0.5), vTile.zw - 0.5)) / 2048.0).r; }
          float kvH(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
          float kvVn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(kvH(i), kvH(i + vec2(1.0, 0.0)), f.x), mix(kvH(i + vec2(0.0, 1.0)), kvH(i + vec2(1.0, 1.0)), f.x), f.y); }
          float kvWall(float a, float d, float w){ float f = a / w; return d < 0.0 ? (floor(f - 0.001) * w - a) / min(d, -1e-4) : ((floor(f + 0.001) + 1.0) * w - a) / max(d, 1e-4); }`)
        .replace('#include <map_fragment>', `#include <map_fragment>
          vec3 kvLn = normalize(vLN); float kvRoof = step(0.5, kvLn.y);
          vec2 kvP2 = abs(kvLn.x) > 0.5 ? vLm.zy : abs(kvLn.z) > 0.5 ? vLm.xy : vLm.xz;
          float kvNz = (kvVn(kvP2 * 0.7) * 0.6 + kvVn(kvP2 * 2.3) * 0.4 - 0.5) * 0.55;
          vec2 kvHs = vSize.xz * 0.5;
          float kvU = kvLn.x > 0.5 ? vLm.z + kvHs.y : kvLn.z > 0.5 ? 2.0 * kvHs.y + kvHs.x - vLm.x : kvLn.x < -0.5 ? 2.0 * kvHs.y + 2.0 * kvHs.x + kvHs.y - vLm.z : 4.0 * kvHs.y + 2.0 * kvHs.x + vLm.x + kvHs.x;
          vec2 kvQ = vec2(kvU, vLm.y);
          float kvRow = floor(kvQ.y / uCell.y), kvSh = 0.5 * mod(kvRow, 2.0), kvSk = uCell.z * (mod(kvRow, 3.0) - 1.0), kvCx = floor((kvQ.x + (kvQ.y - (kvRow + 0.5) * uCell.y) * kvSk) / uCell.x + kvSh); // cam ve panelde egik kesim: kare degil kirik
          vec2 kvQc = vec2((kvCx + 0.5 - kvSh) * uCell.x, (kvRow + 0.5) * uCell.y);
          float kvRn = kvH(vec2(kvCx, kvRow) + vInfo.x * 31.0), kvSide = 1.0 - step(0.5, abs(kvLn.y));
          float kvDc = (kvDmg(kvQc) + (kvRn - 0.5) * 0.3 + kvNz * 0.25) * kvSide, kvDs = kvDmg(kvQ) * kvSide;
          float kvHole = step(0.5, kvDc), kvSoot = smoothstep(0.06, 0.42, kvDs + kvNz * 0.25) * kvSide;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.3, 0.31) * (0.85 + 0.25 * kvVn(vLm.xz * 0.9)), kvRoof);
          diffuseColor.rgb *= 1.0 - vInfo.y * 0.4 * kvVn(kvP2 * 0.25);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.035, 0.03, 0.028), kvSoot * 0.85);
          diffuseColor.rgb *= 1.0 - 0.55 * step(0.36, kvDc) * (0.5 + 0.5 * kvRn); // catlamis, yerinden oynamis tuglalar
          vec3 kvFire = vec3(0.0);
          if (kvHole > 0.5) discard; // delik gercek aciklik: arkasinda gercek doseme ve kolonlar var
          float kvIn = gl_FrontFacing ? 0.0 : 1.0; // govdenin ic yuzu: siva ve is
          if (kvIn > 0.5) diffuseColor.rgb = mix(vec3(0.16, 0.155, 0.15) * (0.6 + 0.5 * kvVn(kvP2 * 1.4)), vec3(0.04), kvSoot * 0.9);
          float kvFlat = max(kvIn, max(kvSoot, kvRoof));`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 1.0, kvFlat);')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nfloat kvGlassM = max(metalnessFactor, uGlassAll); metalnessFactor *= 1.0 - kvFlat;')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (max(kvIn, kvRoof) > 0.5) normal = nonPerturbedNormal;')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          float kvLit = step(1.0 - uNight * 0.3, kvH(floor(vMapUv * uTile.yx) + floor(vInfo.x * 97.0))) * kvGlassM * (1.0 - kvFlat);
          totalEmissiveRadiance += vec3(1.0, 0.78, 0.48) * kvLit * 0.6 + kvFire;`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          if (kvIn > 0.5) { reflectedLight.directSpecular = vec3(0.0); reflectedLight.indirectSpecular = vec3(0.0); reflectedLight.directDiffuse *= 0.3; reflectedLight.indirectDiffuse *= 0.6; } // ic mekan parlamaz, gunes icine az girer`);
    };
    return m;
  }

  // ---- yerlesim: yollarin arasindaki her parsel bir, iki ya da dort binaya bolunur ----
  const plans = [], parks = [], spawn = POIS[0], counts = FAC.map(() => 0);
  const facFor = (h) => { const r = rand(); return h <= 26 ? (r < 0.4 ? 0 : r < 0.75 ? 1 : 2) : h <= 70 ? (r < 0.25 ? 0 : r < 0.5 ? 1 : r < 0.8 ? 2 : 3) : (r < 0.3 ? 3 : r < 0.65 ? 4 : r < 0.92 ? 5 : 2); };
  for (let bi = -K; bi < K; bi++) for (let bj = -K; bj < K; bj++) {
    const cx = (bi + 0.5) * PITCH, cz = (bj + 0.5) * PITCH, L = PITCH / 2 - 19.5;
    if (Math.hypot(cx - spawn.x, cz - spawn.z) < 90 || rand() < 0.06) { parks.push({ x: cx, z: cz, L }); continue; }
    const dn = Math.hypot(cx, cz) / CITY, dn2 = Math.hypot(cx - 660, cz + 540) / 620, dn3 = Math.hypot(cx + 600, cz - 420) / 480;
    const tall = Math.max(16 + 150 * (1 - smooth(0.06, 0.78, dn)), 120 * (1 - smooth(0, 1, dn2)), 90 * (1 - smooth(0, 1, dn3)));
    const r = rand(), lots = [];
    if (r < (tall > 90 ? 0.4 : 0.14)) lots.push([cx, cz, L, L]);
    else if (r < 0.55) { const sx = rand() < 0.5, g = 3; if (sx) lots.push([cx - L / 2 - g / 2, cz, L / 2 - g / 2, L], [cx + L / 2 + g / 2, cz, L / 2 - g / 2, L]); else lots.push([cx, cz - L / 2 - g / 2, L, L / 2 - g / 2], [cx, cz + L / 2 + g / 2, L, L / 2 - g / 2]); }
    else for (const sx of [-1, 1]) for (const sz of [-1, 1]) lots.push([cx + sx * (L / 2 + 1.5), cz + sz * (L / 2 + 1.5), L / 2 - 1.5, L / 2 - 1.5]);
    for (const [x, z, hx0, hz0] of lots) {
      if (rand() < 0.05) continue; // bos parsel
      const hx = hx0 - rand() * Math.min(6, hx0 * 0.25), hz = hz0 - rand() * Math.min(6, hz0 * 0.25);
      const h = Math.max(3, Math.round(clamp(tall * (0.35 + Math.pow(rand(), 1.6) * 1.5), 10, 250) / FLOOR)) * FLOOR;
      const k = facFor(h), tint = 0.82 + rand() * 0.3, seed = rand(), parts = [];
      if (h > 60 && rand() < 0.7) {
        const ph = FLOOR * (3 + Math.floor(rand() * 4)), q = 0.58 + rand() * 0.22;
        parts.push({ x, z, hx, hz, y0: 0, h: ph, k: Math.floor(rand() * 3), tint }, { x, z, hx: hx * q, hz: hz * q, y0: ph, h: h - ph, k, tint });
        if (h > 110 && rand() < 0.6) parts.push({ x, z, hx: hx * q * 0.55, hz: hz * q * 0.55, y0: h, h: FLOOR * (4 + Math.floor(rand() * 6)), k, tint });
      } else {
        parts.push({ x, z, hx, hz, y0: 0, h, k, tint });
        if (h > 14 && rand() < 0.6) parts.push({ x: x + (rand() - 0.5) * hx, z: z + (rand() - 0.5) * hz, hx: hx * 0.22, hz: hz * 0.22, y0: h, h: FLOOR, k: 0, tint: 0.7 }); // cati kulubesi
      }
      for (const p of parts) p.i = counts[p.k]++;
      plans.push({ x, z, hx, hz, h, seed, parts });
    }
  }
  const facs = FAC.map((f, k) => {
    const n = Math.max(1, counts[k]), geo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), info = new Float32Array(n * 4), tile = new Float32Array(n * 4);
    geo.setAttribute('aInfo', new THREE.InstancedBufferAttribute(info, 4).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aTile', new THREE.InstancedBufferAttribute(tile, 4).setUsage(THREE.DynamicDrawUsage));
    const mesh = new THREE.InstancedMesh(geo, facadeMat(f), n); mesh.count = counts[k]; mesh.castShadow = shadows; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(mesh);
    return { mesh, geo, info, tile };
  });
  function setPart(p, sink = 0, tilt = 0, axis = 0) {
    dummy.position.set(p.x, GROUND + p.y0 - sink, p.z); dummy.rotation.set(Math.cos(axis) * tilt, 0, Math.sin(axis) * tilt); dummy.scale.set(p.hx * 2, Math.max(0.001, p.h), p.hz * 2);
    dummy.updateMatrix(); facs[p.k].mesh.setMatrixAt(p.i, dummy.matrix);
  }
  for (const plan of plans) {
    const vol = plan.hx * plan.hz * 4 * plan.h;
    C.buildings.push({ ...plan, max: clamp(tune.cityHp * (1 + vol / 9000), tune.cityHp, tune.cityHp * 7), hp: 0, dead: false, fall: 0, axis: rand() * 6.28 });
  }
  function clearTile(p) { if (!p.tile) return; const t = p.tile; for (let y = 0; y < t.h; y++) dmgData.fill(0, (t.y + y) * DS + t.x, (t.y + y) * DS + t.x + t.w); dmgDirty = true; }
  function tileFor(p) {
    if (p.tile) return p.tile;
    const w = Math.ceil(4 * (p.hx + p.hz)), h = Math.ceil(p.h);
    if (shelfX + w + 1 > DS) { shelfX = 1; shelfY += shelfH + 1; shelfH = 0; }
    if (shelfY + h + 1 > DS) { // harita doldu: eski hasar silinir, bastan dagitilir
      dmgData.fill(0); shelfX = shelfY = 1; shelfH = 0;
      for (const b of C.buildings) for (const q of b.parts) if (q.tile) { q.tile = null; facs[q.k].tile.fill(0, q.i * 4, q.i * 4 + 4); }
    }
    const t = p.tile = { x: shelfX, y: shelfY, w, h }; shelfX += w + 1; shelfH = Math.max(shelfH, h);
    facs[p.k].tile.set([t.x, t.y, w, h], p.i * 4); return t;
  }
  // cevre boyunca acilmis koordinat: +x yuzu, +z, -x, -z
  function paint(p, wp, r, amount) {
    const t = tileFor(p), ly = wp.y - GROUND - p.y0, y0 = Math.max(0, Math.floor(ly - r)), y1 = Math.min(t.h - 1, Math.ceil(ly + r));
    const ph = Math.random() * 6.28, lx = wp.x - p.x, lz = wp.z - p.z, a = 2 * p.hz, b2 = a + 2 * p.hx, c = b2 + 2 * p.hz; let hit = 0;
    for (let u = 0; u < t.w; u++) {
      const q = u + 0.5; let x, z;
      if (q < a) { x = p.hx; z = q - p.hz; } else if (q < b2) { x = p.hx - (q - a); z = p.hz; } else if (q < c) { x = -p.hx; z = p.hz - (q - b2); } else { x = -p.hx + (q - c); z = -p.hz; }
      const dh = (x - lx) * (x - lx) + (z - lz) * (z - lz); if (dh > r * r) continue;
      for (let y = y0; y <= y1; y++) {
        const dy = y + 0.5 - ly, an = Math.atan2(dy, x - lx + z - lz) + ph; const d = Math.sqrt(dh + dy * dy) / (r * (0.72 + 0.2 * Math.sin(an * 3) + 0.12 * Math.sin(an * 7 + 1.3))); if (d >= 1) continue;
        const i = (t.y + y) * DS + t.x + u, add = amount * 255 * (d < 0.55 ? 1 : (1 - d) / 0.45) * (0.75 + Math.random() * 0.5);
        dmgData[i] = Math.min(255, dmgData[i] + add); hit++;
      }
    }
    dmgDirty = true; return hit;
  }
  function restore(b) {
    b.hp = b.max; b.dead = false; b.fall = 0;
    if (b.rubble) { T.removeCollider(b.rubble); b.rubble = null; }
    for (const p of b.parts) {
      const f = facs[p.k]; closePart(p); if (p.col) T.removeCollider(p.col);
      p.col = T.addBox(p.x, p.z, p.hx, p.hz, GROUND + p.y0, GROUND + p.y0 + p.h - 0.4); p.col.b = b; p.col.part = p;
      f.info[p.i * 4] = b.seed; f.info[p.i * 4 + 1] = 0; f.info[p.i * 4 + 3] = 0; clearTile(p); p.rig = null;
      setPart(p); f.mesh.setColorAt(p.i, color.setRGB(p.tint, p.tint, p.tint * (0.97 + b.seed * 0.06)));
    }
  }
  for (const b of C.buildings) restore(b);
  const dirty = () => { for (const f of facs) { f.mesh.instanceMatrix.needsUpdate = true; if (f.mesh.instanceColor) f.mesh.instanceColor.needsUpdate = true; for (const k in f.geo.attributes) if (k[0] === 'a') f.geo.attributes[k].needsUpdate = true; } if (dmgDirty) { dmgTex.needsUpdate = true; dmgDirty = false; } };
  dirty();

  // kirik parca bicimi: koseleri oynatilmis on iki yuzlu (kutu degil)
  function chunkGeo(seed) {
    const g = new THREE.DodecahedronGeometry(0.5, 0), a = g.attributes.position, r = rng(seed);
    const key = new Map(); for (let i = 0; i < a.count; i++) { const k = `${a.getX(i).toFixed(2)},${a.getY(i).toFixed(2)},${a.getZ(i).toFixed(2)}`; if (!key.has(k)) key.set(k, 0.7 + r() * 0.6); const q = key.get(k); a.setXYZ(i, a.getX(i) * q, a.getY(i) * q, a.getZ(i) * q); }
    g.computeVertexNormals(); return g;
  }
  // ---- enkaz: yikilan binadan geriye kalan doseme ve duvar parcalari ----
  const NR = 2600, rubMat = new THREE.MeshStandardMaterial({ roughness: 0.96 });
  rubMat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRw;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRw = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vRw; float rbH(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
      float rbN(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(rbH(i), rbH(i + vec3(1, 0, 0)), f.x), mix(rbH(i + vec3(0, 1, 0)), rbH(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(rbH(i + vec3(0, 0, 1)), rbH(i + vec3(1, 0, 1)), f.x), mix(rbH(i + vec3(0, 1, 1)), rbH(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 0.7 + 0.4 * rbN(vRw * 0.8) + 0.35 * rbN(vRw * 4.0);');
  };
  rubMat.flatShading = true; const rubMesh = new THREE.InstancedMesh(chunkGeo(11), rubMat, NR); rubMesh.frustumCulled = false; rubMesh.castShadow = shadows; rubMesh.receiveShadow = true; scene.add(rubMesh);
  for (let i = 0; i < NR; i++) { rubMesh.setMatrixAt(i, ZERO); rubMesh.setColorAt(i, color.set(0x8a8782)); }
  let rubAt = 0;
  const CONC = [0x6f6b66, 0x5e5a55, 0x4b4845, 0x7a756d, 0x3c3733], BRICK = [0x8a5a48, 0x7a4c3c, 0x9a6a55, 0x6f4436, 0x77736d];
  function pile(b) {
    const m = b.parts[0], rh = clamp(b.h * 0.09, 3, 11);
    const put = (x, y, z, sx, sy, sz, rx, ry, rz, hex) => { dummy.position.set(x, y, z); dummy.rotation.set(rx, ry, rz); dummy.scale.set(sx, sy, sz); dummy.updateMatrix(); rubMesh.setMatrixAt(rubAt, dummy.matrix); rubMesh.setColorAt(rubAt, color.set(hex)); rubAt = (rubAt + 1) % NR; };
    const pal = BRICKY(m.k) ? BRICK : CONC, n2 = Math.round(clamp(m.hx * m.hz / 5, 40, 150));
    for (let i = 0; i < n2; i++) { // kirik beton, tugla obekleri: ortaya dogru yukselen, kenarlardan tasan yigin
      const u = Math.random() * 2 - 1, v = Math.random() * 2 - 1, k = 1 - Math.max(Math.abs(u), Math.abs(v)) * 0.85, big = i % 5 === 0, sz = big ? 2.5 + Math.random() * 3.5 : 0.7 + Math.random() * 1.8;
      put(m.x + u * m.hx * 1.15, GROUND + sz * 0.2 + rh * k * (0.1 + 0.75 * Math.random()), m.z + v * m.hz * 1.15, sz * (0.7 + Math.random() * 0.8), sz * (0.3 + Math.random() * 0.5), sz * (0.7 + Math.random() * 0.8), rs(0.9), Math.random() * 6.28, rs(0.9), pick(big ? CONC : pal));
    }
    rubMesh.instanceMatrix.needsUpdate = true; rubMesh.instanceColor.needsUpdate = true;
    return rh;
  }

  // ---- govde parcalari: birim kutu bir kez Voronoi ile bolunur (three-pinata), yikilan her govde bu parcalarla dagilir ----
  const fragGeos = [];
  {
    const src = new DestructibleMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshBasicMaterial(), new THREE.MeshBasicMaterial());
    const out = src.fracture(new FractureOptions({ fractureMethod: 'voronoi', fragmentCount: quality < 1 ? 40 : 90, seed: 7, voronoiOptions: { mode: '3D' } }));
    for (const f of out) { f.geometry.computeBoundingBox(); fragGeos.push({ geo: f.geometry, c: f.position.clone(), half: f.geometry.boundingBox.getSize(new V3()).multiplyScalar(0.5) }); }
  }
  const innerMat = new THREE.MeshStandardMaterial({ color: 0x8d8983, roughness: 0.95 });
  innerMat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRw;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRw = position * 40.0;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vRw; float ibH(vec3 p){ return fract(sin(dot(floor(p), vec3(12.9898, 78.233, 37.719))) * 43758.5453); }`)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 0.55 + 0.3 * ibH(vRw) + 0.3 * ibH(vRw * 4.0) + 0.15 * ibH(vRw * 13.0);');
  };
  function fragMat() {
    const tx = G.assets.textures.facade[FAC[0].id], u = { uSizeF: { value: new V3(1, 1, 1) }, uTileF: { value: new THREE.Vector4(6, 6, FLOOR, 3.6) }, uSeedF: { value: 0 } };
    const m = new THREE.MeshStandardMaterial({ map: tx.color, normalMap: tx.normal, roughnessMap: tx.rough, metalnessMap: tx.metal, roughness: 1, metalness: 1, envMapIntensity: 1.25 });
    m.userData.u = u;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uSizeF; uniform vec4 uTileF; uniform float uSeedF; varying float vRoofF;')
        .replace('#include <uv_vertex>', `#include <uv_vertex>
          float fSu = abs(normal.x) > 0.5 ? uSizeF.z : uSizeF.x;
          vec2 fRep = vec2(max(1.0, floor(fSu / uTileF.w + 0.5)) / uTileF.y, max(1.0, floor(uSizeF.y / uTileF.z + 0.5)) / uTileF.x);
          vec2 fOff = vec2(floor(uSeedF * uTileF.y) / uTileF.y, floor(uSeedF * 7.0 * uTileF.x) / uTileF.x);
          vec2 fUv = abs(normal.y) > 0.5 ? vec2(0.01) : uv * fRep + fOff;
          vMapUv = fUv; vNormalMapUv = fUv; vRoughnessMapUv = fUv; vMetalnessMapUv = fUv; vRoofF = step(0.5, abs(normal.y));`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vRoofF;')
        .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3), vRoofF);')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1.0 - vRoofF;')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 1.0, vRoofF);');
    };
    return m;
  }
  const rigs = [], NRIG = quality < 1 ? 4 : 8; let rigClock = 0;
  for (let i = 0; i < NRIG; i++) {
    const mat = fragMat(), rig = { mat, frs: [], active: false, used: 0, b: null };
    for (const g of fragGeos) { const mesh = new THREE.Mesh(g.geo, [mat, innerMat]); mesh.visible = false; mesh.castShadow = shadows; mesh.frustumCulled = false; scene.add(mesh); rig.frs.push({ mesh, g, v: new V3(), w: new V3(), out: 0, rest: 0, k: 1 }); }
    rigs.push(rig);
  }
  function takeRig(b, p) {
    let best = null; for (const r of rigs) if (!r.active && (!best || r.used < best.used)) best = r; if (!best) return null;
    const tx = G.assets.textures.facade[FAC[p.k].id], f = FAC[p.k], m = best.mat;
    m.map = tx.color; m.normalMap = tx.normal; m.roughnessMap = tx.rough; m.metalnessMap = tx.metal; m.color.setScalar(p.tint * 0.9);
    m.userData.u.uSizeF.value.set(p.hx * 2, p.h, p.hz * 2); m.userData.u.uTileF.value.set(f.rows, f.cols, FLOOR, f.bay); m.userData.u.uSeedF.value = b.seed;
    best.active = true; best.used = ++rigClock; best.b = b; best.p = p;
    for (const fr of best.frs) {
      const me = fr.mesh, c = fr.g.c; me.visible = true; me.scale.set(p.hx * 2, p.h, p.hz * 2); me.rotation.set(0, 0, 0);
      me.position.set(p.x + c.x * p.hx * 2, GROUND + p.y0 + c.y * p.h, p.z + c.z * p.hz * 2);
      fr.rest = me.position.y; fr.out = 0; fr.k = 1; fr.v.set(0, 0, 0); fr.w.set(0, 0, 0); fr.hh = fr.g.half.y * p.h; fr.crush = Math.random() * Math.min(10, p.h * 0.12); fr.jx = (Math.random() - 0.5); fr.jz = (Math.random() - 0.5);
      // son isabetin yanindaki parcalar hemen kopar
      if (b.last && me.position.distanceTo(b.last) < Math.max(9, p.h * 0.2)) { fr.out = 1; fr.v.subVectors(me.position, b.last).normalize().multiplyScalar(6 + Math.random() * 9).setY(2 + Math.random() * 5); fr.w.set(rs(2), rs(2), rs(2)); }
    }
    return best;
  }
  const rs = (k) => (Math.random() - 0.5) * 2 * k;
  // kopan govde parcasi butun kalmaz: tugla ve beton kirigina dagilir
  function crumble(fr, p, vy) {
    const me = fr.mesh, pal = BRICKY(p.k) ? BRICK : CONC, hx = fr.g.half.x * p.hx * 2, hy = fr.hh, hz = fr.g.half.z * p.hz * 2, n = Math.round((quality < 1 ? 9 : 20) * clamp(hx * hy * hz / 60, 0.5, 1.6));
    for (let i = 0; i < n; i++) {
      const small = i % 3 > 0, sz = small ? 0.25 + Math.random() * 0.45 : 0.8 + Math.random() * 1.9;
      const g = gib(tmp.set(me.position.x + rs(hx), me.position.y + rs(hy), me.position.z + rs(hz)), [sz * (0.7 + Math.random() * 0.7), sz * (0.4 + Math.random() * 0.5), sz * (0.7 + Math.random() * 0.7)], pick(small ? pal : CONC), null, 3 + Math.random() * 4);
      g.v.x += fr.v.x * 0.7; g.v.z += fr.v.z * 0.7; g.v.y = vy + rs(2.5);
    }
    G.fx.plume(tmp.copy(me.position), 5 + Math.random() * 6, [0.52, 0.5, 0.47], 0.4, 0.5 + Math.random() * 1.5, 2.5 + Math.random() * 3, fr.v.x * 0.4, fr.v.z * 0.4);
  }
  function stepRig(rig, t, dt) {
    const p = rig.p, drop = 3.6 * t * t, vdrop = 7.2 * t; let moving = 0;
    for (const fr of rig.frs) {
      const me = fr.mesh;
      if (fr.out === 0) { // govde hala bir arada: asagi coker, catlaklar acilir
        me.position.y = fr.rest - drop; const j = Math.min(0.12, t * 0.05); me.rotation.set(fr.jx * j, 0, fr.jz * j);
        if (me.position.y - fr.hh < GROUND + fr.crush) { fr.out = 1; const a = Math.atan2(me.position.z - p.z, me.position.x - p.x) + rs(0.6), sp = 2 + Math.random() * 7; fr.v.set(Math.cos(a) * sp, -vdrop * 0.4, Math.sin(a) * sp); fr.w.set(rs(1.5), rs(1), rs(1.5)); crumble(fr, p, fr.v.y); }
        moving++; continue;
      }
      if (fr.out === 2) continue;
      if (fr.out === 1 && fr.k === 1) { fr.k = 0.99; if (t < 0.1) crumble(fr, p, fr.v.y); } // ilk patlamada kopanlar
      moving++; fr.v.y -= 21 * dt; me.position.addScaledVector(fr.v, dt); me.rotation.x += fr.w.x * dt; me.rotation.y += fr.w.y * dt; me.rotation.z += fr.w.z * dt;
      fr.k *= Math.exp(-dt * 5); me.scale.set(p.hx * 2 * fr.k, p.h * fr.k, p.hz * 2 * fr.k);
      if (fr.k < 0.06 || me.position.y < GROUND) { fr.out = 2; me.visible = false; }
    }
    return moving;
  }

  // ---- ic yapi: hasar alan govdenin icinde gercek dosemeler ve kolonlar; delikten girilir, icerisi de kirilir ----
  const CS = 3, WALL = 1.3, SLAB = 0.3, COLR = 0.4, NI = Math.round(22000 * quality), opened = []; let innerDirty = false;
  const inGeo = new THREE.BoxGeometry(1, 1, 1), inEdge = new Float32Array(NI * 4); inGeo.setAttribute('aEdge', new THREE.InstancedBufferAttribute(inEdge, 4).setUsage(THREE.DynamicDrawUsage));
  const inMat = new THREE.MeshStandardMaterial({ color: 0x4c4a46, roughness: 0.97, envMapIntensity: 0.3, side: THREE.DoubleSide });
  inMat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aEdge; flat varying vec4 vEdge; flat varying vec3 vS; varying vec3 vL, vW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvEdge = aEdge; vL = position; vS = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)); vW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      flat varying vec4 vEdge; flat varying vec3 vS; varying vec3 vL, vW;
      float inH(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float inN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(inH(i), inH(i + vec2(1.0, 0.0)), f.x), mix(inH(i + vec2(0.0, 1.0)), inH(i + vec2(1.0, 1.0)), f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float inR = 0.1 + 1.7 * (inN(vW.xz * 0.9) * 0.65 + inN(vW.xz * 3.7) * 0.35); // kirik kenar: komsusu kopmus dosemenin kenari duzensiz yenir
        if (vEdge.x > 0.5 && (vL.x + 0.5) * vS.x < inR) discard; if (vEdge.y > 0.5 && (0.5 - vL.x) * vS.x < inR) discard;
        if (vEdge.z > 0.5 && (vL.z + 0.5) * vS.z < inR) discard; if (vEdge.w > 0.5 && (0.5 - vL.z) * vS.z < inR) discard;
        diffuseColor.rgb *= 0.6 + 0.3 * inN(vW.xz * 0.6 + vW.y) + 0.25 * inN(vW.xz * 5.0 + vW.y * 3.0);`);
  };
  const inMesh = new THREE.InstancedMesh(inGeo, inMat, NI); inMesh.count = 0; inMesh.frustumCulled = false; inMesh.receiveShadow = true; scene.add(inMesh);
  const hasCol = (gi, gj) => gi % 2 === 0 && gj % 2 === 0;
  function openPart(p) {
    if (p.inner || !p.col) return;
    const n = Math.max(1, Math.round(p.h / FLOOR)), nx = Math.max(1, Math.round(2 * p.hx / CS)), nz = Math.max(1, Math.round(2 * p.hz / CS));
    p.inner = { n, nx, nz, cx: 2 * p.hx / nx, cz: 2 * p.hz / nz, slab: new Uint8Array((n - 1) * nx * nz).fill(4), col: new Uint8Array(n * (nx + 1) * (nz + 1)).fill(4) };
    p.col.test = (x, y, z, r) => innerSolid(p, x, y, z, r); p.col.floor = (x, y, z) => innerFloor(p, x, y, z);
    opened.push(p); innerDirty = true;
  }
  function closePart(p) { if (!p.inner) return; p.inner = null; const i = opened.indexOf(p); if (i >= 0) opened.splice(i, 1); if (p.col) { p.col.test = null; p.col.floor = null; } innerDirty = true; }
  function dmgAt(p, lx, ly, lz) { // cephe haritasinda en yakin yuz noktasi
    const t = p.tile; if (!t) return 0; const ex = p.hx - Math.abs(lx), ez = p.hz - Math.abs(lz); let u;
    if (ex < ez) u = lx > 0 ? lz + p.hz : 2 * p.hz + 2 * p.hx + p.hz - lz; else u = lz > 0 ? 2 * p.hz + p.hx - lx : 4 * p.hz + 2 * p.hx + lx + p.hx;
    return dmgData[(t.y + clamp(Math.floor(ly), 0, t.h - 1)) * DS + t.x + clamp(Math.floor(u), 0, t.w - 1)] / 255;
  }
  function innerSolid(p, x, y, z, r) {
    const inn = p.inner, lx = x - p.x, lz = z - p.z, ly = y - GROUND - p.y0;
    if (ly > p.h - 0.6) return true; // cati
    if (Math.min(p.hx - Math.abs(lx), p.hz - Math.abs(lz)) < WALL + r * 0.5) return dmgAt(p, lx, ly, lz) < 0.6; // dis duvar: yalnizca delikten gecilir
    const s = Math.round(ly / FLOOR);
    if (s >= 1 && s < inn.n && Math.abs(ly - s * FLOOR) < SLAB + r * 0.6 && inn.slab[((s - 1) * inn.nz + clamp(Math.floor((lz + p.hz) / inn.cz), 0, inn.nz - 1)) * inn.nx + clamp(Math.floor((lx + p.hx) / inn.cx), 0, inn.nx - 1)]) return true;
    const st = clamp(Math.floor(ly / FLOOR), 0, inn.n - 1), gi = Math.round((lx + p.hx) / inn.cx), gj = Math.round((lz + p.hz) / inn.cz);
    if (gi >= 1 && gi < inn.nx && gj >= 1 && gj < inn.nz && hasCol(gi, gj) && Math.abs(lx + p.hx - gi * inn.cx) < COLR + r && Math.abs(lz + p.hz - gj * inn.cz) < COLR + r && inn.col[(st * (inn.nz + 1) + gj) * (inn.nx + 1) + gi]) return true;
    return false;
  }
  function innerFloor(p, x, y, z) { // y: ayak + 1.2. Altindaki ilk saglam doseme
    const inn = p.inner, lx = x - p.x, lz = z - p.z, feet = y - 1.2 - GROUND - p.y0;
    const i = clamp(Math.floor((lx + p.hx) / inn.cx), 0, inn.nx - 1), j = clamp(Math.floor((lz + p.hz) / inn.cz), 0, inn.nz - 1);
    for (let s = Math.min(inn.n - 1, Math.floor((feet + 0.45) / FLOOR)); s >= 1; s--) if (inn.slab[((s - 1) * inn.nz + j) * inn.nx + i]) return GROUND + p.y0 + s * FLOOR + SLAB / 2;
    return -1e9;
  }
  function breakInner(p, wp, r, chip) { // patlama yaricapindaki doseme ve kolonlar kopar; mermi dosemeyi yontar
    const inn = p.inner; if (!inn) return; const lx = wp.x - p.x + p.hx, lz = wp.z - p.z + p.hz, ly = wp.y - GROUND - p.y0; let broke = 0;
    const i0 = clamp(Math.floor((lx - r) / inn.cx), 0, inn.nx - 1), i1 = clamp(Math.floor((lx + r) / inn.cx), 0, inn.nx - 1), j0 = clamp(Math.floor((lz - r) / inn.cz), 0, inn.nz - 1), j1 = clamp(Math.floor((lz + r) / inn.cz), 0, inn.nz - 1);
    for (let s = Math.max(1, Math.ceil((ly - r) / FLOOR)); s <= Math.min(inn.n - 1, Math.floor((ly + r) / FLOOR)); s++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const cx = (i + 0.5) * inn.cx, cz = (j + 0.5) * inn.cz, d = Math.hypot(cx - lx, cz - lz, s * FLOOR - ly), k = ((s - 1) * inn.nz + j) * inn.nx + i;
      if (d > r * (0.8 + 0.4 * Math.random()) || !inn.slab[k]) continue; inn.slab[k] = chip ? inn.slab[k] - 1 : 0; innerDirty = true;
      if (!inn.slab[k] && broke++ < 12) { tmp.set(p.x - p.hx + cx, GROUND + p.y0 + s * FLOOR, p.z - p.hz + cz); for (let q = 0; q < 4; q++) gib(tmp2.set(tmp.x + rs(1.2), tmp.y, tmp.z + rs(1.2)), [0.3 + Math.random() * 0.8, 0.12 + Math.random() * 0.2, 0.3 + Math.random() * 0.7], pick(CONC), null, 3); if (broke % 3 === 1) G.fx.puff(tmp, 2, 2.4, GREY, 0.35, 0.6, 1.5); }
    }
    for (let st = Math.max(0, Math.floor((ly - r) / FLOOR)); st <= Math.min(inn.n - 1, Math.floor((ly + r) / FLOOR)); st++) for (let gj = Math.max(1, j0); gj <= Math.min(inn.nz - 1, j1 + 1); gj++) for (let gi = Math.max(1, i0); gi <= Math.min(inn.nx - 1, i1 + 1); gi++) {
      if (!hasCol(gi, gj)) continue; const k = (st * (inn.nz + 1) + gj) * (inn.nx + 1) + gi, d = Math.hypot(gi * inn.cx - lx, gj * inn.cz - lz, Math.max(0, Math.abs((st + 0.5) * FLOOR - ly) - FLOOR / 2));
      if (d > r * 0.9 || !inn.col[k]) continue; inn.col[k] = chip ? inn.col[k] - 1 : 0; innerDirty = true;
      if (!inn.col[k] && broke++ < 16) { tmp.set(p.x - p.hx + gi * inn.cx, GROUND + p.y0 + (st + 0.5) * FLOOR, p.z - p.hz + gj * inn.cz); for (let q = 0; q < 5; q++) gib(tmp2.set(tmp.x, tmp.y + rs(1.5), tmp.z), [0.25 + Math.random() * 0.4, 0.2 + Math.random() * 0.5, 0.25 + Math.random() * 0.4], pick(CONC), null, 4); }
    }
  }
  function settle(p) { // dayanaksiz kalan parcalar dusser: altinda kolon ya da doseme olmayan kolon, komsusuz doseme
    const inn = p.inner, { nx, nz } = inn, S = inn.slab, slabAt = (s, i, j) => s >= 1 && s < inn.n && i >= 0 && i < nx && j >= 0 && j < nz && S[((s - 1) * nz + j) * nx + i];
    for (let s = 1; s < inn.n; s++) for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = ((s - 1) * nz + j) * nx + i; if (S[k] && !slabAt(s, i - 1, j) && !slabAt(s, i + 1, j) && !slabAt(s, i, j - 1) && !slabAt(s, i, j + 1)) S[k] = 0; }
    for (let gj = 2; gj < nz; gj += 2) for (let gi = 2; gi < nx; gi += 2) for (let st = 1; st < inn.n; st++) {
      const k = (st * (nz + 1) + gj) * (nx + 1) + gi; if (!inn.col[k] || inn.col[k - (nz + 1) * (nx + 1)]) continue;
      if (!slabAt(st, gi - 1, gj - 1) && !slabAt(st, gi, gj - 1) && !slabAt(st, gi - 1, gj) && !slabAt(st, gi, gj)) { inn.col[k] = 0; if (Math.random() < 0.5) gib(tmp.set(p.x - p.hx + gi * inn.cx, GROUND + p.y0 + (st + 0.5) * FLOOR, p.z - p.hz + gj * inn.cz), [0.5, 1.2, 0.5], pick(CONC), null, 1); }
    }
  }
  function rebuildInner() {
    innerDirty = false; let n = 0; for (const p of opened) settle(p);
    const put = (x, y, z, sx, sy, sz, a, b, c, d) => { if (n >= NI) return; dummy.position.set(x, y, z); dummy.rotation.set(0, 0, 0); dummy.scale.set(sx, sy, sz); dummy.updateMatrix(); inMesh.setMatrixAt(n, dummy.matrix); inEdge[n * 4] = a; inEdge[n * 4 + 1] = b; inEdge[n * 4 + 2] = c; inEdge[n * 4 + 3] = d; n++; };
    for (const p of opened) {
      const inn = p.inner, { nx, nz, cx, cz } = inn, bx = p.x - p.hx, bz = p.z - p.hz, by = GROUND + p.y0, S = inn.slab;
      for (let s = 1; s < inn.n; s++) {
        const o = (s - 1) * nx * nz; let whole = true; for (let k = 0; k < nx * nz; k++) if (!S[o + k]) { whole = false; break; }
        if (whole) { put(p.x, by + s * FLOOR, p.z, 2 * p.hx - 0.08, SLAB, 2 * p.hz - 0.08, 0, 0, 0, 0); continue; }
        for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = o + j * nx + i; if (S[k]) put(bx + (i + 0.5) * cx, by + s * FLOOR, bz + (j + 0.5) * cz, cx, SLAB, cz, i > 0 && !S[k - 1] ? 1 : 0, i < nx - 1 && !S[k + 1] ? 1 : 0, j > 0 && !S[k - nx] ? 1 : 0, j < nz - 1 && !S[k + nx] ? 1 : 0); }
      }
      for (let gj = 2; gj < nz; gj += 2) for (let gi = 2; gi < nx; gi += 2) { // kolon: ust uste saglam katlar tek parca cizilir
        let start = -1; for (let st = 0; st <= inn.n; st++) { const alive = st < inn.n && inn.col[(st * (nz + 1) + gj) * (nx + 1) + gi]; if (alive && start < 0) start = st; if (!alive && start >= 0) { put(bx + gi * cx, by + (start + st) / 2 * FLOOR, bz + gj * cz, COLR * 2, (st - start) * FLOOR, COLR * 2, 0, 0, 0, 0); start = -1; } }
      }
    }
    inMesh.count = n; inMesh.instanceMatrix.needsUpdate = true; inGeo.attributes.aEdge.needsUpdate = true;
  }

  // ---- yangin: delikten alev ve kara duman cikar ----
  const fires = [];
  function addFire(p, size, out) { if (fires.length >= 14) fires.shift(); fires.push({ p: p.clone().addScaledVector(out, 0.8), size, t: 0, life: 16 + Math.random() * 10 }); }
  function stepFires(dt) {
    for (let i = fires.length - 1; i >= 0; i--) {
      const f = fires[i]; f.t += dt; if (f.t > f.life) { fires.splice(i, 1); continue; }
      const burn = f.t < f.life * 0.55 ? 1 : 0, s = f.size;
      if (burn && Math.random() < dt * 22) G.fx.flame(tmp.set(f.p.x + (Math.random() - 0.5) * s, f.p.y + (Math.random() - 0.6) * s, f.p.z + (Math.random() - 0.5) * s), 0.6 + Math.random() * s * 0.45);
      if (Math.random() < dt * (burn ? 18 : 7)) { const g = 0.07 + Math.random() * 0.1; G.fx.plume(tmp.set(f.p.x + (Math.random() - 0.5) * s, f.p.y + s * 0.3 + Math.random() * s * 0.5, f.p.z + (Math.random() - 0.5) * s), (0.9 + s * 0.32) * (0.6 + Math.random() * 0.9), [g, g * 0.95, g * 0.9], burn ? 0.36 : 0.22, 3 + Math.random() * 3, 3 + Math.random() * 3, 1.2, 0.5); } // ruzgarla yatan ince duman
    }
  }

  const falling = [], GREY = [0.46, 0.45, 0.44];
  function score(n, text) { G.round.addPoints(n); if (text) G.hud.toast(`${text} +${n}`, 'gold'); }
  const outV = new V3(), hitV = new V3();
  function hurtBuilding(b, dmg, p, part) {
    if (b.dead || dmg <= 0) return;
    b.hp -= dmg < 60 ? dmg * 0.35 : dmg; part = part || b.parts[0]; // mermi cepheyi oyar, tasiyiciyi az yorar
    // en yakin yuzey noktasi ve disari yon
    hitV.set(clamp(p.x, part.x - part.hx, part.x + part.hx), clamp(p.y, GROUND + part.y0, GROUND + part.y0 + part.h), clamp(p.z, part.z - part.hz, part.z + part.hz));
    const ex = part.hx - Math.abs(hitV.x - part.x), ez = part.hz - Math.abs(hitV.z - part.z), ey = GROUND + part.y0 + part.h - hitV.y;
    if (ey < Math.min(ex, ez)) outV.set(0, 1, 0); else if (ex < ez) outV.set(Math.sign(hitV.x - part.x) || 1, 0, 0); else outV.set(0, 0, Math.sign(hitV.z - part.z) || 1);
    const big = dmg >= 60, r = big ? clamp(Math.sqrt(dmg) * 0.42, 3.2, 9) : 1.15, pal = BRICKY(part.k) ? BRICK : CONC;
    (b.last || (b.last = new V3())).copy(hitV);
    const got = paint(part, hitV, big ? r * 1.25 : r, big ? 1 : 0.5);
    openPart(part); breakInner(part, hitV, big ? r * 1.2 : 2.3, !big);
    if (big) { // cephe parcalanir: tuglalar ve beton dokulur, toz kalkar, yangin baslar
      facs[part.k].info[part.i * 4 + 3] = G.time + 0.01;
      G.audio.rubble?.(hitV, !BRICKY(part.k));
      const n = Math.round(clamp(r * 5, 14, 44));
      for (let i = 0; i < n; i++) gib(tmp.set(hitV.x + rs(r * 0.6), hitV.y + rs(r * 0.6), hitV.z + rs(r * 0.6)).addScaledVector(outV, 0.6), i % 5 ? [0.24 + Math.random() * 0.2, 0.14, 0.14 + Math.random() * 0.1] : [0.4 + Math.random() * 0.9, 0.2 + Math.random() * 0.3, 0.4 + Math.random() * 0.8], pick(i % 5 ? pal : CONC), outV, 5 + r);
      G.fx.debris(hitV, 14, 9 + r, 0.22, [0.42, 0.41, 0.4]); G.fx.puff(tmp.copy(hitV).addScaledVector(outV, 1.5), 6, 2.5 + r * 0.6, GREY, 0.4, 1.8, r * 0.6);
      if (got > 0) addFire(hitV, Math.min(5, r * 0.6), outV);
    } else if (dmg > 10) { // mermi: birkac tugla kopar
      G.audio.impact?.(hitV);
      for (let i = 0; i < 3; i++) gib(tmp.copy(hitV).addScaledVector(outV, 0.3), [0.22 + Math.random() * 0.1, 0.11, 0.11], pick(pal), outV, 4);
      G.fx.puff(tmp.copy(hitV).addScaledVector(outV, 0.4), 1, 0.9, GREY, 0.35, 1, 0.3); G.fx.debris(hitV, 2, 6, 0.1, [0.42, 0.41, 0.4]);
    }
    if (b.hp <= 0) { collapse(b); return; }
    const d = clamp(1 - b.hp / b.max, 0, 1); for (const q of b.parts) facs[q.k].info[q.i * 4 + 1] = d;
    dirty();
  }
  function collapse(b) {
    b.dead = true; b.fall = 0.0001; b.ft = 0; b.dur = 2.2 + b.h * 0.022; falling.push(b); C.stats.buildings++;
    b.rigs = []; for (const p of [...b.parts].sort((a, c) => c.hx * c.hz * c.h - a.hx * a.hz * a.h).slice(0, 2)) { const r = takeRig(b, p); if (r) { p.rig = r; b.rigs.push(r); facs[p.k].mesh.setMatrixAt(p.i, ZERO); } }
    for (const p of b.parts) { closePart(p); if (p.col) { T.removeCollider(p.col); p.col = null; } }
    tmp.set(b.x, GROUND + Math.min(b.h * 0.3, 30), b.z); G.fx.explode(tmp, 'L'); G.audio.collapse?.(tmp); G.rig.shake(Math.max(0.2, 1 - tmp.distanceTo(G.player.pos) / 300));
    score(Math.round((b.max * 0.5 + b.h * 6) / 10) * 10, TEXT.cityDown);
    if (G.player.flying()) G.player.addSurge(tune.surgeKill);
    C.mapDirty = true;
  }
  function stepFalling(dt) {
    for (let i = falling.length - 1; i >= 0; i--) {
      const b = falling[i]; b.fall += dt / b.dur; b.ft += dt; let k = Math.min(1, b.fall); const kk = k * k * k * 0.6 + k * k * 0.4, m = b.parts[0];
      let moving = 0; for (const r of b.rigs) moving += stepRig(r, b.ft, dt);
      if (b.rigs.length) k = moving > 0 && b.ft < b.dur + 9 ? Math.min(k, 0.99) : 1;
      for (const p of b.parts) { if (p.h <= 0.01 || p.rig) continue; setPart(p, kk * (p.y0 + p.h + 3) + Math.sin(G.time * 70 + p.i) * 0.3 * (1 - k), kk * 0.22 * (p.y0 > 0 ? 1.6 : 1), b.axis); facs[p.k].info[p.i * 4 + 1] = 1; }
      b.puffT = (b.puffT || 0) - dt;
      if (b.puffT <= 0 && b.fall < 1.15) { // tabandan toz bulutu kabarir, govdeden moloz savrulur
        b.puffT = 0.06; const hNow = Math.max(4, b.h * (1 - kk));
        for (let n = 0; n < 3; n++) { const a = Math.random() * 6.28, rr = 0.6 + Math.random() * 0.9; tmp.set(b.x + Math.cos(a) * m.hx * rr, GROUND + 1 + Math.random() * Math.min(18, hNow * 0.4), b.z + Math.sin(a) * m.hz * rr); G.fx.plume(tmp, 6 + Math.random() * 7, [0.5, 0.49, 0.47], 0.5, 1.5 + Math.random() * 2.5, 3.5 + Math.random() * 3, Math.cos(a) * 7, Math.sin(a) * 7); }
        for (let n = 0; n < 2; n++) { const sx = Math.random() < 0.5 ? -1 : 1, onX = Math.random() < 0.5; tmp.set(b.x + (onX ? sx * m.hx : (Math.random() * 2 - 1) * m.hx), GROUND + Math.random() * hNow, b.z + (onX ? (Math.random() * 2 - 1) * m.hz : sx * m.hz)); outV.set(onX ? sx : 0, 0, onX ? 0 : sx); gib(tmp, [0.6 + Math.random() * 2.4, 0.2 + Math.random() * 0.5, 0.6 + Math.random() * 2], pick(CONC), outV, 9); }
      }
      if (k >= 1) { // enkaz yigini kalir
        falling.splice(i, 1); for (const r of b.rigs) r.active = false;
        for (const p of b.parts) facs[p.k].mesh.setMatrixAt(p.i, ZERO);
        const rh = pile(b); b.rubble = T.addBox(m.x, m.z, m.hx * 1.02, m.hz * 1.02, GROUND, GROUND + rh * 0.45);
        tmp.set(b.x, GROUND + 2, b.z); E.area(tmp, Math.max(b.hx, b.hz) + 8, 260, null, 0, true);
        addFire(tmp.set(b.x + (Math.random() - 0.5) * m.hx, GROUND + rh * 0.5, b.z + (Math.random() - 0.5) * m.hz), 3, outV.set(0, 1, 0));
      }
      dirty();
    }
  }
  const boxDist = (c, p) => Math.hypot(Math.max(Math.abs(p.x - c.x) - c.hx, 0), Math.max(Math.abs(p.z - c.z) - c.hz, 0), Math.max(p.y - c.top, c.base - p.y, 0));
  C.hit = (p, dmg) => { // mermi isabeti
    const c = T.hitCollider(p.x, p.y, p.z, 1.5) || T.hitCollider(p.x, p.y - 1.6, p.z, 1.5);
    if (c && c.b) hurtBuilding(c.b, dmg, p, c.part);
    breakProps(p, 1.8);
  };
  const seen = new Set();
  C.blast = (p0, radius, dmg) => { // patlama: cevredeki her bina ve sokak esyasi
    seen.clear(); const R = radius + 3, p = blastV.copy(p0);
    for (let a = Math.floor((p.x - R) / 100); a <= Math.floor((p.x + R) / 100); a++) for (let b = Math.floor((p.z - R) / 100); b <= Math.floor((p.z + R) / 100); b++) {
      const list = T.grid.get(a * 1000 + b); if (!list) continue;
      for (const c of [...list]) { if (!c.b || seen.has(c.b)) continue; const d = boxDist(c, p); if (d > R) continue; seen.add(c.b); hurtBuilding(c.b, dmg * (1 - d / R * 0.5), p, c.part); }
    }
    breakProps(p, radius + 1.5);
  };
  const blastV = new V3();
  C.ram = (c, speed) => { if (c.b && !(c.b.ramT > G.time)) { c.b.ramT = G.time + 0.5; hurtBuilding(c.b, speed * tune.cityRam, G.player.center(tmp2), c.part); } };

  // ================= sokak esyalari: lamba ve agac =================
  const props = [], propGrid = new Map(), pk = (x, z) => Math.floor(x / 60) * 4096 + Math.floor(z / 60);
  const lampGeo = merged([[new THREE.CylinderGeometry(0.09, 0.14, 7, 5), mat4(0, 3.5, 0), 0x3a3d42], [new THREE.BoxGeometry(0.1, 0.1, 1.6), mat4(0, 6.95, 0.7), 0x3a3d42], [new THREE.BoxGeometry(0.34, 0.12, 0.7), mat4(0, 6.86, 1.35), 0xfff2cf]]);
  // indirilen duragan model -> tek geometri (konum, kose rengi, boya isareti). paint: boyanabilir malzeme adlari
  function bakeStatic(name, scale = 1, paint = []) {
    const src = G.assets.models[name]; if (!src) return null;
    src.scene.updateMatrixWorld(true); const pos = [], col = [], pnt = [], idx = []; let base = 0, hz = 0, hn = 0;
    const cx = (src.box.min.x + src.box.max.x) / 2, cz = (src.box.min.z + src.box.max.z) / 2;
    src.scene.traverse((m) => {
      if (!m.isMesh) return; const a = m.geometry.attributes.position, c = m.material.color, isPaint = paint.includes(m.material.name), head = /headlight/i.test(m.material.name);
      for (let v = 0; v < a.count; v++) { tmp.fromBufferAttribute(a, v).applyMatrix4(m.matrixWorld); pos.push((tmp.x - cx) * scale, (tmp.y - src.minY) * scale, (tmp.z - cz) * scale); if (isPaint) col.push(1, 1, 1); else col.push(c.r, c.g, c.b); pnt.push(isPaint ? 1 : 0); if (head) { hz += tmp.z - cz; hn++; } }
      const ix = m.geometry.index; if (ix) for (let q = 0; q < ix.count; q++) idx.push(base + ix.getX(q)); else for (let q = 0; q < a.count; q++) idx.push(base + q);
      base += a.count;
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aPaint', new THREE.Float32BufferAttribute(pnt, 1)); g.setIndex(idx);
    if (hn && hz < 0) g.rotateY(Math.PI); // farlar one baksin
    g.computeVertexNormals(); return g;
  }
  const treeGeo = bakeStatic('trees/tree3', 1.25) || merged([[new THREE.CylinderGeometry(0.16, 0.26, 3, 5), mat4(0, 1.5, 0), 0x4a382a], [new THREE.IcosahedronGeometry(1.9, 1), mat4(0, 4.3, 0), 0x3f6a34]]);
  const lampSpots = [], treeSpots = [];
  for (let k = -K; k <= K; k++) {
    const greens = rand() < 0.45;
    for (let s = -CITY + 20; s < CITY; s += 20) {
      const m = Math.abs(((s % PITCH) + PITCH) % PITCH - PITCH / 2); if (m > PITCH / 2 - 22) continue; // kavsak bos
      const odd = Math.round(s / 20) % 2 !== 0;
      for (const side of [-1, 1]) for (const ax of [0, 1]) {
        const off = k * PITCH + side * (ROAD + 1.3), x = ax ? off : s, z = ax ? s : off, yaw = ax ? (side > 0 ? -Math.PI / 2 : Math.PI / 2) : (side > 0 ? Math.PI : 0);
        if (Math.abs(off) > CITY + 16) continue;
        if (odd) lampSpots.push([x, z, yaw]); else if (greens && rand() < 0.8) treeSpots.push([ax ? off + side * 3 : s, ax ? s : off + side * 3, rand() * 6.28, 0.75 + rand() * 0.5]);
      }
    }
  }
  for (const p of parks) for (let n = 0; n < 16; n++) treeSpots.push([p.x + (rand() - 0.5) * p.L * 1.9, p.z + (rand() - 0.5) * p.L * 1.9, rand() * 6.28, 0.9 + rand() * 0.9]);
  const propMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
  const lampMesh = new THREE.InstancedMesh(lampGeo, propMat, lampSpots.length), treeMesh = new THREE.InstancedMesh(treeGeo, propMat, treeSpots.length);
  for (const m of [lampMesh, treeMesh]) { m.frustumCulled = false; m.receiveShadow = true; scene.add(m); } treeMesh.castShadow = shadows;
  const addProp = (mesh, i, x, z, yaw, s, h) => { const p = { mesh, i, x, z, yaw, s, h, alive: true }; props.push(p); const key = pk(x, z); if (!propGrid.has(key)) propGrid.set(key, []); propGrid.get(key).push(p); placeProp(p); };
  function placeProp(p) { dummy.position.set(p.x, GROUND, p.z); dummy.rotation.set(0, p.yaw, 0); dummy.scale.setScalar(p.s); dummy.updateMatrix(); p.mesh.setMatrixAt(p.i, dummy.matrix); p.mesh.instanceMatrix.needsUpdate = true; }
  lampSpots.forEach(([x, z, yaw], i) => addProp(lampMesh, i, x, z, yaw, 1, 7));
  treeSpots.forEach(([x, z, yaw, s], i) => addProp(treeMesh, i, x, z, yaw, s, 6 * s));
  function breakProps(p0, r) {
    const p = bq.copy(p0);
    for (let a = Math.floor((p.x - r) / 60); a <= Math.floor((p.x + r) / 60); a++) for (let b = Math.floor((p.z - r) / 60); b <= Math.floor((p.z + r) / 60); b++) {
      const list = propGrid.get(a * 4096 + b); if (!list) continue;
      for (const q of list) {
        if (!q.alive || Math.hypot(q.x - p.x, q.z - p.z) > r || p.y > GROUND + q.h + r || p.y < GROUND - r) continue;
        q.alive = false; q.mesh.setMatrixAt(q.i, ZERO); q.mesh.instanceMatrix.needsUpdate = true; C.stats.props++; G.round.addPoints(5);
        bp.set(q.x, GROUND + q.h * 0.5, q.z);
        if (q.mesh === treeMesh) { G.fx.debris(bp, 7, 8, 0.3, [0.25, 0.4, 0.2]); gib(bp, [0.25, 3 * q.s, 0.25], 0x4a382a, null, 6); }
        else { G.fx.sparks(bp.setY(GROUND + 6.8), 8, [1, 0.9, 0.6], 8, 0.4); gib(bp.setY(GROUND + 3.5), [0.14, 7, 0.14], 0x3a3d42, null, 7); }
      }
    }
  }

  // ================= kopan parcalar =================
  const NG = Math.round(3600 * quality), gibMesh = new THREE.InstancedMesh(chunkGeo(3), new THREE.MeshStandardMaterial({ roughness: 0.85, flatShading: true }), NG), gibs = [];
  gibMesh.frustumCulled = false; gibMesh.castShadow = shadows; gibMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(gibMesh);
  for (let i = 0; i < NG; i++) { gibs.push({ p: new V3(), v: new V3(), r: new THREE.Euler(), w: new V3(), s: [1, 1, 1], life: 0 }); gibMesh.setMatrixAt(i, ZERO); gibMesh.setColorAt(i, color.set(0)); }
  let gibAt = 0;
  function gib(p, size, hex, dir, power) {
    const g = gibs[gibAt]; gibMesh.setColorAt(gibAt, color.set(hex)); gibMesh.instanceColor.needsUpdate = true; gibAt = (gibAt + 1) % NG;
    g.p.copy(p); g.s = size; g.life = 12 + Math.random() * 10;
    g.v.set((Math.random() - 0.5) * power, Math.random() * power * 0.9 + 2, (Math.random() - 0.5) * power); if (dir) g.v.addScaledVector(dir, power * 0.8);
    g.r.set(Math.random() * 6, Math.random() * 6, Math.random() * 6); g.w.set((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12);
    return g;
  }
  function stepGibs(dt) {
    let any = false;
    for (let i = 0; i < NG; i++) {
      const g = gibs[i]; if (g.life <= 0) continue; any = true; g.life -= dt;
      if (g.life <= 0) { gibMesh.setMatrixAt(i, ZERO); continue; }
      g.v.y -= 22 * dt; g.p.addScaledVector(g.v, dt);
      const floor = GROUND + Math.min(g.s[0], g.s[1], g.s[2]) * 0.5;
      if (g.p.y < floor) { g.p.y = floor; if (g.v.y < -3) { g.v.y *= -0.3; g.v.x *= 0.6; g.v.z *= 0.6; g.w.multiplyScalar(0.5); } else { g.v.set(0, 0, 0); g.w.set(0, 0, 0); } }
      g.r.x += g.w.x * dt; g.r.y += g.w.y * dt; g.r.z += g.w.z * dt;
      const k = Math.min(1, g.life / 0.6); dummy.position.copy(g.p); dummy.rotation.copy(g.r); dummy.scale.set(g.s[0] * k, g.s[1] * k, g.s[2] * k); dummy.updateMatrix(); gibMesh.setMatrixAt(i, dummy.matrix);
    }
    if (any) gibMesh.instanceMatrix.needsUpdate = true;
  }

  // ================= yayalar ve araclar =================
  const NP = Math.round(tune.cityPeds * Math.max(0.5, quality)), NC = Math.round(tune.cityCars * Math.max(0.5, quality));
  const lambert = (o) => new THREE.MeshStandardMaterial({ roughness: 0.85, ...o });
  // yayalar: indirilen modeller (Quaternius, CC0). Yuruyus ve kosu kareleri acilista bir kez pisirilir, her kare ornekli cizilir.
  const WF = 8, RF = 6, pedKinds = [], pedMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), pedMeshes = [];
  for (const name of ['man', 'suit', 'dress', 'casual', 'business']) {
    const src = G.assets.models['people/' + name]; if (!src) continue;
    const root = src.scene, mixer = new THREE.AnimationMixer(root), find = (re) => src.animations.find((a) => re.test(a.name));
    const clips = { walk: find(/walk(ing)?$/i), run: find(/(_|\|)run(ning)?$/i) }; if (!clips.walk || !clips.run) continue;
    const skins = []; root.traverse((o) => { if (o.isSkinnedMesh) skins.push(o); });
    const k = 1.75 * src.unit, cx = (src.box.min.x + src.box.max.x) / 2, cz = (src.box.min.z + src.box.max.z) / 2, kind = { walk: [], run: [] };
    for (const [key, n] of [['walk', WF], ['run', RF]]) {
      const act = mixer.clipAction(clips[key]); act.play();
      for (let f = 0; f < n; f++) {
        mixer.setTime(clips[key].duration * f / n); root.updateMatrixWorld(true);
        const pos = [], col = [], idx = []; let base = 0;
        for (const m of skins) {
          m.skeleton.update(); const a = m.geometry.attributes.position, c = m.material.color;
          for (let v = 0; v < a.count; v++) { m.getVertexPosition(v, tmp).applyMatrix4(m.matrixWorld); pos.push((tmp.x - cx) * k, (tmp.y - src.minY) * k, (tmp.z - cz) * k); col.push(c.r, c.g, c.b); }
          const ix = m.geometry.index; if (ix) for (let q = 0; q < ix.count; q++) idx.push(base + ix.getX(q)); else for (let q = 0; q < a.count; q++) idx.push(base + q);
          base += a.count;
        }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
        const mesh = new THREE.InstancedMesh(g, pedMat, NP); mesh.count = 0; mesh.frustumCulled = false; mesh.castShadow = shadows; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.setColorAt(0, color.set(0xffffff)); scene.add(mesh);
        kind[key].push(mesh); pedMeshes.push(mesh);
      }
      act.stop(); mixer.uncacheAction(clips[key]);
    }
    pedKinds.push(kind);
  }
  // araclar: indirilen modeller (Quaternius, CC0); govde boyasi ornek rengiyle degisir, yanan arac kararir
  const carMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.45 });
  carMat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aPaint;')
      .replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb = instanceColor.r + instanceColor.g + instanceColor.b < 0.4 ? color.rgb * 0.1 + instanceColor : mix(color.rgb, vColor.rgb, aPaint);');
  };
  const carMeshes = [];
  for (const [name, paint] of [['car1', ['Blue']], ['car2', ['LightBlue']], ['suv', ['White']], ['sport', ['White']], ['taxi', []]]) {
    const g = bakeStatic('cars/' + name, 1.12, paint); if (!g) continue;
    const m = new THREE.InstancedMesh(g, carMat, NC); m.count = 0; m.frustumCulled = false; m.castShadow = shadows; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.setColorAt(0, color.set(0xffffff)); scene.add(m); carMeshes.push(m);
  }
  const carMesh = { setMatrixAt() {}, setColorAt() {}, instanceColor: {}, instanceMatrix: {} }; // eski yuva arayuzu: cizim artik her karede bastan dolar
  const drawCar = (e, y, rx, rz, sy) => { const m = carMeshes[e.cm]; if (!m) return; const n = m.count++; dummy.rotation.order = 'YXZ'; dummy.position.set(e.pos.x, y, e.pos.z); dummy.rotation.set(rx, e.yaw, rz); dummy.scale.set(e.kind[0], e.kind[1] * sy, e.kind[2]); dummy.updateMatrix(); m.setMatrixAt(n, dummy.matrix); m.setColorAt(n, color.set(e.dead ? 0x161412 : e.paint)); };
  const pedSlots = [...Array(NP).keys()], carSlots = [...Array(NC).keys()], wrecks = [], pending = [];
  const PED = { radius: 0.8, height: 1.8, name: 'Yaya', still: false, air: false }, CAR = { radius: 2.3, height: 1.6, name: 'Araç', still: false, air: false };
  const lane = (ax, dir) => (ax === 0 ? dir : -dir) * 4.6;

  // hareket: yol eksenleri boyunca; kavsakta duz gider ya da doner
  function place(e) { const m = e.m, perp = m.line * PITCH + m.off; if (m.ax === 0) e.pos.set(m.s, GROUND, perp); else e.pos.set(perp, GROUND, m.s); e.center.copy(e.pos).setY(GROUND + e.def.height * 0.55); }
  function advance(e, dist) {
    const m = e.m; m.s += m.dir * dist;
    const j = Math.round(m.s / PITCH);
    if (m.decided !== j && Math.abs(m.s - j * PITCH) < 21) {
      m.decided = j; const opts = [];
      if (j * m.dir < K) opts.push(null, null, null);
      for (const d of [-1, 1]) if (m.line * d < K && Math.abs(j) <= K) opts.push(d);
      const d = opts.length ? pick(opts) : undefined;
      if (d === undefined) { m.dir = -m.dir; if (!e.ped) m.off = lane(m.ax, m.dir); }
      else if (d !== null) { const ax = 1 - m.ax, off = e.ped ? (Math.random() < 0.5 ? -1 : 1) * 15.5 : lane(ax, d); m.turn = { at: j * PITCH + off, ax, dir: d, off, line: j }; }
    }
    if (m.turn && (m.s - m.turn.at) * m.dir >= 0) { const t = m.turn, s = m.line * PITCH + m.off; m.ax = t.ax; m.dir = t.dir; m.off = t.off; m.line = t.line; m.s = s; m.turn = null; m.decided = Math.round(s / PITCH); }
    place(e); e.goal = m.ax === 0 ? (m.dir > 0 ? Math.PI / 2 : -Math.PI / 2) : (m.dir > 0 ? 0 : Math.PI);
  }
  function spawnOne(ped, minD) {
    const P = G.player.pos, slots = ped ? pedSlots : carSlots; if (!slots.length) return;
    const ax = Math.random() < 0.5 ? 0 : 1, along = ax === 0 ? P.x : P.z, perp = ax === 0 ? P.z : P.x, reach = ped ? 2 : 3;
    const line = clamp(Math.round(perp / PITCH) + Math.round((Math.random() * 2 - 1) * reach), -K, K), cell = clamp(Math.floor(along / PITCH) + Math.round((Math.random() * 2 - 1) * reach), -K, K - 1);
    const dir = Math.random() < 0.5 ? -1 : 1, m = { ax, dir, line, off: ped ? (Math.random() < 0.5 ? -1 : 1) * 15.5 : lane(ax, dir), s: (cell + 0.5) * PITCH + (Math.random() - 0.5) * 60, decided: null, turn: null };
    const e = { civil: true, ped, type: ped ? 'yaya' : 'arac', def: ped ? PED : CAR, pos: new V3(), center: new V3(), knock: new V3(), m, dead: false, aware: false, elite: false, yaw: 0, goal: 0, panic: 0, phase: Math.random() * 6 };
    place(e); const d = Math.hypot(e.pos.x - P.x, e.pos.z - P.z); if (d < minD || d > (ped ? 300 : 430)) return;
    e.slot = slots.pop();
    if (ped) { e.hp = e.maxHp = 40; e.speed = 1.2 + Math.random() * 0.8; e.size = 0.9 + Math.random() * 0.22; e.shirt = pick(SHIRT); e.pants = pick(PANTS); e.skin = pick(SKIN);
      e.model = Math.floor(Math.random() * pedKinds.length); e.tint = 0.75 + Math.random() * 0.35;
    } else { const big = Math.random(); const sc = 0.95 + big * 0.15; e.kind = [sc, sc, sc]; e.cm = Math.floor(Math.random() * carMeshes.length); e.hp = e.maxHp = 140 * e.kind[2]; e.speed = (9 + Math.random() * 7) / Math.sqrt(e.kind[2]); e.paint = pick(PAINT);
      e.def = { ...CAR, radius: 2.3 * Math.max(1, e.kind[2] * 0.75), height: 1.6 * e.kind[1] }; carMesh.setColorAt(e.slot, color.set(e.paint)); carMesh.instanceColor.needsUpdate = true; }
    advance(e, 0); e.yaw = e.goal; E.list.push(e);
  }
  function retire(e) { const i = E.list.indexOf(e); if (i >= 0) E.list.splice(i, 1); if (e.ped) pedSlots.push(e.slot); }
  function kill(e, dir, amount) {
    e.dead = true; E.kills++; const pow = clamp(4 + amount * 0.035, 5, 16);
    if (e.ped) { // parcalanir: govde, bas, kollar, bacaklar ayri ayri savrulur
      C.stats.peds++; G.round.addPoints(20); retire(e);
      const c = e.center, z = e.size;
      gib(tmp.copy(c).setY(c.y + 0.25), [0.5 * z, 0.66 * z, 0.28 * z], e.shirt, dir, pow); gib(tmp.copy(c).setY(c.y + 0.75), [0.26 * z, 0.26 * z, 0.26 * z], e.skin, dir, pow * 1.2);
      for (const k of [-1, 1]) { gib(tmp.set(c.x + k * 0.15, c.y - 0.5, c.z), [0.19 * z, 0.88 * z, 0.2 * z], e.pants, dir, pow); gib(tmp.set(c.x + k * 0.3, c.y + 0.3, c.z), [0.13 * z, 0.62 * z, 0.14 * z], e.shirt, dir, pow * 1.1); }
      G.fx.puff(c, 3, 1.1, [0.45, 0.05, 0.05], 0.5, 1.2, 0.6); G.fx.sparks(c, 6, [0.8, 0.1, 0.08], 5, 0.5, 16);
    } else { // patlar, yanik govdesi kalir; yakindakilere zincirleme hasar
      C.stats.cars++; G.round.addPoints(Math.round(80 * e.kind[2])); const i = E.list.indexOf(e); if (i >= 0) E.list.splice(i, 1);
      G.fx.explode(e.center, e.kind[2] > 2 ? 'L' : 'M');
      for (let n = 0; n < 9; n++) gib(e.center, [0.2 + Math.random() * 0.5, 0.06 + Math.random() * 0.15, 0.2 + Math.random() * 0.5], n < 4 ? 0x0c0c0e : e.paint, dir, pow * 1.3);
      carMesh.setColorAt(e.slot, color.set(0x1a1816)); carMesh.instanceColor.needsUpdate = true;
      e.t = 30; e.roll = (Math.random() - 0.5) * 0.5; e.vy = 5 + pow * 0.4; e.lift = 0; e.spin = (Math.random() - 0.5) * 5; wrecks.push(e);
      pending.push({ t: 0.14, p: e.center.clone(), r: 7 * Math.sqrt(e.kind[2]), d: 100 });
      if (G.player.flying()) G.player.addSurge(tune.surgeKill * 0.5);
    }
  }

  // ----- hedef arayuzu: silahlar bunu kullanir -----
  const E = { list: [], kills: 0, dying: [], orbs: [] };
  E.spawn = () => null;
  E.clear = () => { for (const e of [...E.list]) { if (e.ped) retire(e); else { carMesh.setMatrixAt(e.slot, ZERO); carSlots.push(e.slot); } } E.list.length = 0; for (const w of wrecks) { carMesh.setMatrixAt(w.slot, ZERO); carSlots.push(w.slot); } wrecks.length = 0; pending.length = 0; E.kills = 0; };
  E.damage = (e, amount, point, dir, crit = false) => {
    if (e.dead) return false;
    if (crit) amount *= tune.critMult;
    e.hp -= amount; e.panic = 7;
    if (point) G.fx.sparks(point, 3, e.ped ? [0.8, 0.15, 0.1] : [1, 0.7, 0.35], 7, 0.3);
    G.hud.number(point || e.center, amount, crit);
    const dead = e.hp <= 0; G.hud.hit(dead || crit); G.audio.hit(dead);
    if (dead) kill(e, dir ? tmp2.copy(dir).normalize() : null, amount);
    return dead;
  };
  E.area = (pos0, radius, damage, direct, directDamage = 0, onlyTargets = false) => {
    const pos = apos.copy(pos0);
    for (const e of [...E.list]) {
      if (e.dead) continue; const d = e.center.distanceTo(pos) - e.def.radius;
      if (d < radius * 4 + 30) e.panic = Math.max(e.panic, 8);
      if (e === direct && directDamage > 0) { E.damage(e, directDamage, null, tmp.copy(e.center).sub(pos)); continue; }
      if (d > radius) continue;
      E.damage(e, damage * clamp(1 - d / radius * 0.6, 0.3, 1), null, tmp.copy(e.center).sub(pos));
    }
    if (!onlyTargets) C.blast(pos, radius, damage * tune.cityBlast);
  };
  E.step = (h) => {
    const P = G.player, pc = P.center(pcV), spd = P.vel.length();
    // doldur ve uzaklasanlari kaldir
    let peds = 0, cars = 0;
    for (let i = E.list.length - 1; i >= 0; i--) {
      const e = E.list[i], d = Math.hypot(e.pos.x - P.pos.x, e.pos.z - P.pos.z);
      if (d > (e.ped ? 340 : 480)) { if (e.ped) retire(e); else { E.list.splice(i, 1); carMesh.setMatrixAt(e.slot, ZERO); carSlots.push(e.slot); } continue; }
      if (e.ped) peds++; else cars++;
      e.panic = Math.max(0, e.panic - h);
      advance(e, e.speed * (e.panic > 0 ? (e.ped ? 3.4 : 1.7) : 1) * h); e.phase += e.speed * (e.panic > 0 ? 3.4 : 1) * h * 2.6;
      // oyuncu carparsa: hizina gore hasar
      if (spd > 12 && e.center.distanceTo(pc) < e.def.radius + 0.9) E.damage(e, spd * 5, e.center, P.vel);
    }
    for (let n = 0; n < 4 && peds + n < NP; n++) spawnOne(true, fill ? 20 : 70);
    for (let n = 0; n < 3 && cars + n < NC; n++) spawnOne(false, fill ? 30 : 120);
    if (fill > 0) fill--;
    for (let i = pending.length - 1; i >= 0; i--) { const b = pending[i]; b.t -= h; if (b.t <= 0) { pending.splice(i, 1); E.area(b.p, b.r, b.d, null, 0); } }
    // oyuncu sokak esyalarina carparsa devrilir
    if (spd > 8 && P.pos.y < GROUND + 9) breakProps(pc, 1.3);
  };
  let fill = 40;
  // iticili kosu: zemin kaplamasi ayak altinda kirilip kalkar, parcalar ve toz savrulur
  const NCR = 600, crackMesh = new THREE.InstancedMesh(chunkGeo(21), new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true }), NCR); let crackAt = 0;
  crackMesh.frustumCulled = false; crackMesh.receiveShadow = true; scene.add(crackMesh); for (let i = 0; i < NCR; i++) { crackMesh.setMatrixAt(i, ZERO); crackMesh.setColorAt(i, color.set(0x333338)); }
  const clearCracks = () => { for (let i = 0; i < NCR; i++) crackMesh.setMatrixAt(i, ZERO); crackMesh.instanceMatrix.needsUpdate = true; crackAt = 0; };
  C.crack = (p, v) => {
    const sp = Math.hypot(v.x, v.z) || 1, dx = v.x / sp, dz = v.z / sp;
    for (let n = 0; n < 3; n++) {
      const side = rs(1.3), back = Math.random() * 1.6, sz = 0.4 + Math.random() * 0.8;
      dummy.position.set(p.x - dx * back - dz * side, p.y - 0.06 + Math.random() * 0.1, p.z - dz * back + dx * side); dummy.rotation.set(rs(0.4), Math.random() * 6.28, rs(0.4)); dummy.scale.set(sz, 0.1 + Math.random() * 0.16, sz * (0.6 + Math.random() * 0.6)); dummy.updateMatrix();
      crackMesh.setMatrixAt(crackAt, dummy.matrix); crackMesh.setColorAt(crackAt, color.set(pick([0x4a4b52, 0x5a5b62, 0x3e3e44, 0x66676e]))); crackAt = (crackAt + 1) % NCR;
    }
    crackMesh.instanceMatrix.needsUpdate = true; crackMesh.instanceColor.needsUpdate = true;
    for (let n = 0; n < 2; n++) { const g = gib(tmp.set(p.x + rs(0.9), p.y + 0.2, p.z + rs(0.9)), [0.15 + Math.random() * 0.35, 0.06 + Math.random() * 0.1, 0.15 + Math.random() * 0.3], pick([0x4a4b52, 0x5a5b62, 0x66676e]), null, 3); g.v.x -= dx * sp * 0.25; g.v.z -= dz * sp * 0.25; g.v.y = 3 + Math.random() * 5; }
    if (Math.random() < 0.5) G.fx.puff(tmp.set(p.x - dx, p.y + 0.3, p.z - dz), 1, 1.6, [0.4, 0.39, 0.38], 0.3, 0.8, 0.8);
  };
  const turn = (a, b, k) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return a + d * k; };
  E.update = (dt) => {
    const k = 1 - Math.exp(-dt * 7);
    for (const m of pedMeshes) m.count = 0; for (const m of carMeshes) m.count = 0;
    for (const e of E.list) {
      e.yaw = turn(e.yaw, e.goal, k);
      if (e.ped) {
        const kind = pedKinds[e.model]; if (!kind) continue;
        const run = e.panic > 0, list = run ? kind.run : kind.walk, ph = (e.phase / 6.2832) % 1, mesh = list[Math.floor(ph * list.length) % list.length], n = mesh.count++;
        dummy.rotation.order = 'YXZ'; dummy.scale.setScalar(e.size); dummy.position.copy(e.pos); dummy.rotation.set(0, e.yaw, 0); dummy.updateMatrix();
        mesh.setMatrixAt(n, dummy.matrix); mesh.setColorAt(n, color.setScalar(e.tint));
      } else {
        drawCar(e, e.pos.y, 0, 0, 1);
      }
    }
    for (const m of pedMeshes) if (m.count) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
    for (let i = wrecks.length - 1; i >= 0; i--) { // yanan govde: havaya kalkar, duser, bir sure tuter
      const w = wrecks[i]; w.t -= dt; w.vy -= 22 * dt; w.lift = Math.max(0, w.lift + w.vy * dt); if (w.lift <= 0) { w.vy = 0; w.spin = 0; } w.yaw += w.spin * dt;
      if (w.t <= 0) { wrecks.splice(i, 1); carMesh.setMatrixAt(w.slot, ZERO); carSlots.push(w.slot); continue; }
      if (w.t > 22 && Math.random() < dt * 9) G.fx.puff(tmp.copy(w.pos).setY(w.pos.y + w.lift + 1.2), 1, 1.6, [0.12, 0.11, 0.1], 0.4, 3, 0.5);
      drawCar(w, w.pos.y + w.lift, w.lift * 0.2, w.roll, 0.85);
    }
    dummy.rotation.order = 'XYZ'; dummy.scale.setScalar(1);
    for (const m of carMeshes) if (m.count) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
    stepGibs(dt); stepFalling(dt); stepFires(dt); if (innerDirty) rebuildInner();
    uNight.value = G.sky.night; uTime.value = G.time;
  };
  C.targets = E;

  C.reset = () => {
    E.clear(); falling.length = 0; fires.length = 0; fill = 40; for (const r of rigs) { r.active = false; for (const fr of r.frs) fr.mesh.visible = false; }
    for (const b of C.buildings) if (b.dead || b.hp < b.max) restore(b);
    for (let i = 0; i < NR; i++) rubMesh.setMatrixAt(i, ZERO); rubMesh.instanceMatrix.needsUpdate = true; rubAt = 0;
    for (const p of props) if (!p.alive) { p.alive = true; placeProp(p); }
    for (let i = 0; i < NG; i++) { gibs[i].life = 0; gibMesh.setMatrixAt(i, ZERO); } gibMesh.instanceMatrix.needsUpdate = true;
    for (const k in C.stats) C.stats[k] = 0; clearCracks();
    dirty(); C.mapDirty = true;
  };
  C.mapDirty = true;
  // harita: yollar, parseller, ayakta kalan ve yikilan binalar
  C.drawMap = (ctx, size, half) => {
    const s = size / (half * 2), to = (v) => (v + half) * s;
    ctx.fillStyle = '#1b2128'; ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#39424b'; ctx.fillRect(to(-CITY - ROAD), to(-CITY - ROAD), (CITY + ROAD) * 2 * s, (CITY + ROAD) * 2 * s);
    ctx.fillStyle = '#11161b'; for (let k = -K; k <= K; k++) { ctx.fillRect(to(k * PITCH - ROAD), to(-CITY), ROAD * 2 * s, CITY * 2 * s); ctx.fillRect(to(-CITY), to(k * PITCH - ROAD), CITY * 2 * s, ROAD * 2 * s); }
    ctx.fillStyle = '#35553a'; for (const p of parks) ctx.fillRect(to(p.x - p.L), to(p.z - p.L), p.L * 2 * s, p.L * 2 * s);
    for (const b of C.buildings) { const k = Math.min(1, b.h / 160); ctx.fillStyle = b.dead ? '#5a2a22' : `rgb(${110 + k * 110},${118 + k * 105},${128 + k * 100})`; ctx.fillRect(to(b.x - b.hx), to(b.z - b.hz), b.hx * 2 * s, b.hz * 2 * s); }
  };
  return C;
}
