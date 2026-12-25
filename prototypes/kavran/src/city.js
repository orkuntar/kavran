// KAVRAN - sehir: yikilabilir binalar, lambalar, agaclar; sokaklarda yuruyen yayalar ve giden araclar.
// Hedefler (yaya, arac) silahlarin bekledigi arayuzu tasir: list, damage, area. Dusman yoktur; serbest dolasim.
import * as THREE from 'three';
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
    { id: 'facade018a', rows: 6, cols: 6, bay: 3.6, glassAll: 0 }, { id: 'facade020a', rows: 6, cols: 6, bay: 3.6, glassAll: 0 },
    { id: 'facade006', rows: 8, cols: 14, bay: 2, glassAll: 0 }, { id: 'facade001', rows: 10, cols: 16, bay: 1.6, glassAll: 0 },
    { id: 'facade021a', rows: 20, cols: 16, bay: 1.8, glassAll: 1 }, { id: 'facade023a', rows: 8, cols: 16, bay: 1.8, glassAll: 1 },
  ];
  const FLOOR = 3.6, NH = 5, uTime = { value: 0 };
  function facadeMat(f) {
    const tx = G.assets.textures.facade[f.id];
    const m = new THREE.MeshStandardMaterial({ map: tx.color, normalMap: tx.normal, roughnessMap: tx.rough, metalnessMap: tx.metal, roughness: 1, metalness: 1, envMapIntensity: 1.25 });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uNight, uTime, uTile: { value: new THREE.Vector4(f.rows, f.cols, FLOOR, f.bay) }, uGlassAll: { value: f.glassAll } });
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>
          attribute vec4 aInfo, aH0, aH1, aH2, aH3, aH4; uniform vec4 uTile;
          flat varying vec4 vInfo, vH0, vH1, vH2, vH3, vH4; flat varying vec3 vSize; varying vec3 vLm, vLN, vWP;`)
        .replace('#include <uv_vertex>', `#include <uv_vertex>
          vSize = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
          float kvSu = abs(normal.x) > 0.5 ? vSize.z : vSize.x;
          vec2 kvRep = vec2(max(1.0, floor(kvSu / uTile.w + 0.5)) / uTile.y, max(1.0, floor(vSize.y / uTile.z + 0.5)) / uTile.x);
          vec2 kvOff = vec2(floor(aInfo.x * uTile.y) / uTile.y, floor(aInfo.x * 7.0 * uTile.x) / uTile.x);
          vec2 kvUv = abs(normal.y) > 0.5 ? vec2(0.01) : uv * kvRep + kvOff;
          vMapUv = kvUv; vNormalMapUv = kvUv; vRoughnessMapUv = kvUv; vMetalnessMapUv = kvUv;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vInfo = aInfo; vH0 = aH0; vH1 = aH1; vH2 = aH2; vH3 = aH3; vH4 = aH4; vLN = normal; vLm = position * vSize;
          vWP = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          flat varying vec4 vInfo, vH0, vH1, vH2, vH3, vH4; flat varying vec3 vSize; varying vec3 vLm, vLN, vWP;
          uniform vec4 uTile; uniform float uNight, uTime, uGlassAll;
          float kvH(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
          float kvVn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(kvH(i), kvH(i + vec2(1.0, 0.0)), f.x), mix(kvH(i + vec2(0.0, 1.0)), kvH(i + vec2(1.0, 1.0)), f.x), f.y); }
          float kvField(vec4 h, vec3 p, float n){ return h.w > 0.0 ? length(p - h.xyz) / h.w + n : 99.0; }
          float kvWall(float a, float d, float w){ float f = a / w; return d < 0.0 ? (floor(f - 0.001) * w - a) / min(d, -1e-4) : ((floor(f + 0.001) + 1.0) * w - a) / max(d, 1e-4); }`)
        .replace('#include <map_fragment>', `#include <map_fragment>
          vec3 kvLn = normalize(vLN); float kvRoof = step(0.5, kvLn.y);
          vec2 kvP2 = abs(kvLn.x) > 0.5 ? vLm.zy : abs(kvLn.z) > 0.5 ? vLm.xy : vLm.xz;
          float kvNz = (kvVn(kvP2 * 0.7) * 0.6 + kvVn(kvP2 * 2.3) * 0.4 - 0.5) * 0.55;
          float kvF = min(min(kvField(vH0, vLm, kvNz), kvField(vH1, vLm, kvNz)), min(kvField(vH2, vLm, kvNz), min(kvField(vH3, vLm, kvNz), kvField(vH4, vLm, kvNz))));
          float kvHole = 1.0 - step(1.0, kvF), kvSoot = 1.0 - smoothstep(1.0, 2.1, kvF + kvNz * 0.6);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.3, 0.31) * (0.7 + 0.5 * kvVn(vLm.xz * 0.9)), kvRoof);
          diffuseColor.rgb *= 1.0 - vInfo.y * 0.4 * kvVn(kvP2 * 0.25);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.035, 0.03, 0.028), kvSoot * 0.88);
          float kvRim = step(1.0, kvF) * (1.0 - smoothstep(1.02, 1.13, kvF));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.19, 0.18) * (0.5 + 0.6 * kvVn(kvP2 * 5.0)), kvRim * 0.85);
          vec3 kvFire = vec3(0.0);
          if (kvHole > 0.5) { // ic mekan: isin katlara, bolme duvarlarina ve arka duvara carptirilir
            vec3 kvRd = normalize(vWP - cameraPosition), kvRo = vLm;
            float kvT = 6.0 / max(0.05, dot(kvRd, -kvLn)); vec3 kvC = vec3(0.1, 0.095, 0.09);
            float kvTy = kvWall(kvRo.y, kvRd.y, uTile.z); if (kvTy < kvT) { kvT = kvTy; kvC = kvRd.y < 0.0 ? vec3(0.3, 0.29, 0.27) : vec3(0.2); }
            float kvPw = uTile.w * 3.0;
            if (abs(kvLn.x) < 0.5) { float t2 = kvWall(kvRo.x, kvRd.x, kvPw); if (t2 < kvT) { kvT = t2; kvC = vec3(0.34, 0.32, 0.3); } }
            if (abs(kvLn.z) < 0.5) { float t3 = kvWall(kvRo.z, kvRd.z, kvPw); if (t3 < kvT) { kvT = t3; kvC = vec3(0.31, 0.3, 0.29); } }
            vec3 kvHp = kvRo + kvRd * kvT;
            kvC *= 0.55 + 0.6 * kvVn(kvHp.xz * 1.3 + kvHp.y * 0.7);
            kvC *= exp(-kvT * 0.16) * (0.35 + 0.65 * smoothstep(0.2, 0.8, kvF));
            float kvSlab = (1.0 - smoothstep(0.035, 0.06, abs(fract(kvRo.y / uTile.z + 0.5) - 0.5))) * (1.0 - kvRoof);
            float kvTan = abs(kvLn.x) > 0.5 ? kvRo.z : kvRo.x;
            float kvCol = (1.0 - smoothstep(0.03, 0.05, abs(fract(kvTan / kvPw + 0.5) - 0.5))) * (1.0 - kvRoof);
            vec3 kvConc = vec3(0.46, 0.44, 0.41) * (0.5 + 0.65 * kvVn(kvP2 * 6.0));
            kvC = mix(kvC, kvConc, max(kvSlab, kvCol) * step(kvVn(kvP2 * 1.7 + 3.0), 0.8));
            float kvHeat = exp(-max(0.0, uTime - vInfo.w) * 0.1) * step(0.001, vInfo.w);
            kvFire = vec3(1.0, 0.36, 0.06) * kvHeat * (0.2 + 0.8 * kvVn(kvHp.xz * 0.8 + vec2(0.0, uTime * 1.7 - kvHp.y))) * (1.0 - smoothstep(0.3, 1.0, kvF)) * 1.5;
            diffuseColor.rgb = kvC;
          }
          float kvFlat = max(kvHole, max(kvSoot, kvRoof));`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 1.0, kvFlat);')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nfloat kvGlassM = max(metalnessFactor, uGlassAll); metalnessFactor *= 1.0 - kvFlat;')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (max(kvHole, kvRoof) > 0.5) normal = nonPerturbedNormal;')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          float kvLit = step(1.0 - uNight * 0.3, kvH(floor(vMapUv * uTile.yx) + floor(vInfo.x * 97.0))) * kvGlassM * (1.0 - kvFlat);
          totalEmissiveRadiance += vec3(1.0, 0.78, 0.48) * kvLit * 0.6 + kvFire;`);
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
    const n = Math.max(1, counts[k]), geo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), info = new Float32Array(n * 4), hits = [];
    geo.setAttribute('aInfo', new THREE.InstancedBufferAttribute(info, 4).setUsage(THREE.DynamicDrawUsage));
    for (let q = 0; q < NH; q++) { const a = new Float32Array(n * 4); hits.push(a); geo.setAttribute('aH' + q, new THREE.InstancedBufferAttribute(a, 4).setUsage(THREE.DynamicDrawUsage)); }
    const mesh = new THREE.InstancedMesh(geo, facadeMat(f), n); mesh.count = counts[k]; mesh.castShadow = shadows; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(mesh);
    return { mesh, geo, info, hits };
  });
  function setPart(p, sink = 0, tilt = 0, axis = 0) {
    dummy.position.set(p.x, GROUND + p.y0 - sink, p.z); dummy.rotation.set(Math.cos(axis) * tilt, 0, Math.sin(axis) * tilt); dummy.scale.set(p.hx * 2, Math.max(0.001, p.h), p.hz * 2);
    dummy.updateMatrix(); facs[p.k].mesh.setMatrixAt(p.i, dummy.matrix);
  }
  for (const plan of plans) {
    const vol = plan.hx * plan.hz * 4 * plan.h;
    C.buildings.push({ ...plan, max: clamp(260 + vol * 0.0035, 260, 2600), hp: 0, dead: false, fall: 0, axis: rand() * 6.28 });
  }
  function restore(b) {
    b.hp = b.max; b.dead = false; b.fall = 0;
    if (b.rubble) { T.removeCollider(b.rubble); b.rubble = null; }
    for (const p of b.parts) {
      const f = facs[p.k]; if (p.col) T.removeCollider(p.col);
      p.col = T.addBox(p.x, p.z, p.hx, p.hz, GROUND + p.y0, GROUND + p.y0 + p.h - 0.4); p.col.b = b; p.col.part = p;
      f.info[p.i * 4] = b.seed; f.info[p.i * 4 + 1] = 0; f.info[p.i * 4 + 3] = 0; for (const a of f.hits) a.fill(0, p.i * 4, p.i * 4 + 4);
      setPart(p); f.mesh.setColorAt(p.i, color.setRGB(p.tint, p.tint, p.tint * (0.97 + b.seed * 0.06)));
    }
  }
  for (const b of C.buildings) restore(b);
  const dirty = () => { for (const f of facs) { f.mesh.instanceMatrix.needsUpdate = true; if (f.mesh.instanceColor) f.mesh.instanceColor.needsUpdate = true; for (const k in f.geo.attributes) if (k[0] === 'a') f.geo.attributes[k].needsUpdate = true; } };
  dirty();

  // ---- enkaz: yikilan binadan geriye kalan doseme ve duvar parcalari ----
  const NR = 1500, rubMat = new THREE.MeshStandardMaterial({ roughness: 0.96 });
  rubMat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRw;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRw = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vRw; float rbH(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
      float rbN(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(rbH(i), rbH(i + vec3(1, 0, 0)), f.x), mix(rbH(i + vec3(0, 1, 0)), rbH(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(rbH(i + vec3(0, 0, 1)), rbH(i + vec3(1, 0, 1)), f.x), mix(rbH(i + vec3(0, 1, 1)), rbH(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 0.7 + 0.4 * rbN(vRw * 0.8) + 0.35 * rbN(vRw * 4.0); diffuseColor.rgb *= 1.0 - 0.6 * smoothstep(0.62, 0.7, rbN(vRw * 0.33 + 7.0));');
  };
  const rubMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), rubMat, NR); rubMesh.frustumCulled = false; rubMesh.castShadow = shadows; rubMesh.receiveShadow = true; scene.add(rubMesh);
  for (let i = 0; i < NR; i++) { rubMesh.setMatrixAt(i, ZERO); rubMesh.setColorAt(i, color.set(0x8a8782)); }
  let rubAt = 0;
  const CONC = [0x8f8b85, 0x77736d, 0x5d5a56, 0x9a948a, 0x48423c];
  function pile(b) {
    const m = b.parts[0], rh = clamp(b.h * 0.1, 3.5, 13), n = Math.round(clamp(m.hx * m.hz / 22, 12, 40));
    const put = (x, y, z, sx, sy, sz, rx, ry, rz, hex) => { dummy.position.set(x, y, z); dummy.rotation.set(rx, ry, rz); dummy.scale.set(sx, sy, sz); dummy.updateMatrix(); rubMesh.setMatrixAt(rubAt, dummy.matrix); rubMesh.setColorAt(rubAt, color.set(hex)); rubAt = (rubAt + 1) % NR; };
    put(m.x, GROUND + rh * 0.15, m.z, m.hx * 2.05, rh * 0.5, m.hz * 2.05, 0, 0, 0, 0x6e6a64);
    for (let i = 0; i < n; i++) { // egik dosemeler ve duvar parcalari, ortaya dogru yukselen yigin
      const u = Math.random() * 2 - 1, v = Math.random() * 2 - 1, k = 1 - Math.max(Math.abs(u), Math.abs(v)) * 0.75;
      put(m.x + u * m.hx * 1.05, GROUND + rh * (0.25 + k * 0.7 * Math.random()), m.z + v * m.hz * 1.05, 3 + Math.random() * Math.min(9, m.hx), 0.35 + Math.random() * 0.8, 3 + Math.random() * Math.min(8, m.hz), (Math.random() - 0.5) * 1.1, Math.random() * 3.14, (Math.random() - 0.5) * 1.1, pick(CONC));
    }
    rubMesh.instanceMatrix.needsUpdate = true; rubMesh.instanceColor.needsUpdate = true;
    return rh;
  }

  // ---- yangin: delikten alev ve kara duman cikar ----
  const fires = [];
  function addFire(p, size, out) { if (fires.length >= 14) fires.shift(); fires.push({ p: p.clone().addScaledVector(out, 0.8), size, t: 0, life: 16 + Math.random() * 10 }); }
  function stepFires(dt) {
    for (let i = fires.length - 1; i >= 0; i--) {
      const f = fires[i]; f.t += dt; if (f.t > f.life) { fires.splice(i, 1); continue; }
      const burn = f.t < f.life * 0.55 ? 1 : 0, s = f.size;
      if (burn && Math.random() < dt * 22) G.fx.flame(tmp.set(f.p.x + (Math.random() - 0.5) * s, f.p.y + (Math.random() - 0.6) * s, f.p.z + (Math.random() - 0.5) * s), 0.6 + Math.random() * s * 0.45);
      if (Math.random() < dt * (burn ? 9 : 4)) G.fx.plume(tmp.set(f.p.x + (Math.random() - 0.5) * s * 0.8, f.p.y + s * 0.3, f.p.z + (Math.random() - 0.5) * s * 0.8), 1.6 + s * 0.5, burn ? [0.05, 0.045, 0.04] : [0.16, 0.15, 0.14], burn ? 0.62 : 0.4, 3.5 + Math.random() * 2, 3.5 + Math.random() * 2.5);
    }
  }

  const falling = [], GREY = [0.46, 0.45, 0.44];
  function score(n, text) { G.round.addPoints(n); if (text) G.hud.toast(`${text} +${n}`, 'gold'); }
  // delik: yakindaki delik buyur; yoksa bos yuvaya, o da yoksa en kucugun yerine
  function addHole(part, wp, r) {
    const f = facs[part.k], o = part.i * 4;
    const lx = clamp(wp.x - part.x, -part.hx, part.hx), ly = clamp(wp.y - GROUND - part.y0, 0, part.h), lz = clamp(wp.z - part.z, -part.hz, part.hz);
    let free = -1, small = -1, sw = 1e9;
    for (let q = 0; q < NH; q++) {
      const a = f.hits[q], w = a[o + 3]; if (w <= 0) { if (free < 0) free = q; continue; }
      const d = Math.hypot(a[o] - lx, a[o + 1] - ly, a[o + 2] - lz);
      if (d < (w + r) * 0.85) { const nw = Math.min(13, Math.sqrt(w * w + r * r * (r < 1 ? 0.5 : 1)) * 1.03), k = r / (w + r) * 0.5; a[o] += (lx - a[o]) * k; a[o + 1] += (ly - a[o + 1]) * k; a[o + 2] += (lz - a[o + 2]) * k; a[o + 3] = nw; f.info[o + 3] = G.time + 0.01; return nw; }
      if (w < sw) { sw = w; small = q; }
    }
    const q = free >= 0 ? free : (sw < r ? small : -1); if (q < 0) return 0;
    const a = f.hits[q]; a[o] = lx; a[o + 1] = ly; a[o + 2] = lz; a[o + 3] = r; f.info[o + 3] = G.time + 0.01; return r;
  }
  const outV = new V3(), hitV = new V3();
  function hurtBuilding(b, dmg, p, part) {
    if (b.dead || dmg <= 0) return;
    b.hp -= dmg; part = part || b.parts[0];
    // en yakin yuzey noktasi ve disari yon
    hitV.set(clamp(p.x, part.x - part.hx, part.x + part.hx), clamp(p.y, GROUND + part.y0, GROUND + part.y0 + part.h), clamp(p.z, part.z - part.hz, part.z + part.hz));
    const ex = part.hx - Math.abs(hitV.x - part.x), ez = part.hz - Math.abs(hitV.z - part.z), ey = GROUND + part.y0 + part.h - hitV.y;
    if (ey < Math.min(ex, ez)) outV.set(0, 1, 0); else if (ex < ez) outV.set(Math.sign(hitV.x - part.x) || 1, 0, 0); else outV.set(0, 0, Math.sign(hitV.z - part.z) || 1);
    const big = dmg >= 60, r = big ? clamp(Math.sqrt(dmg) * 0.42, 3.2, 9) : 0.75, got = addHole(part, hitV, r);
    if (big) { // cephe parcalanir: moloz dokulur, toz kalkar, yangin baslar
      const n = Math.round(clamp(r * 2.2, 4, 14));
      for (let i = 0; i < n; i++) gib(tmp.set(hitV.x + (Math.random() - 0.5) * r, hitV.y + (Math.random() - 0.5) * r, hitV.z + (Math.random() - 0.5) * r).addScaledVector(outV, 0.6), [0.3 + Math.random() * 1.3, 0.15 + Math.random() * 0.4, 0.3 + Math.random() * 1.1], pick(CONC), outV, 4 + r);
      G.fx.debris(hitV, 14, 9 + r, 0.22, [0.42, 0.41, 0.4]); G.fx.puff(tmp.copy(hitV).addScaledVector(outV, 1.5), 6, 2.5 + r * 0.6, GREY, 0.4, 1.8, r * 0.6);
      if (got > 0) addFire(hitV, Math.min(5, got * 0.6), outV);
    } else if (dmg > 10) { G.fx.puff(tmp.copy(hitV).addScaledVector(outV, 0.4), 1, 0.9, GREY, 0.35, 1, 0.3); G.fx.debris(hitV, 2, 6, 0.1, [0.42, 0.41, 0.4]); }
    if (b.hp <= 0) { collapse(b); return; }
    const d = clamp(1 - b.hp / b.max, 0, 1); for (const q of b.parts) facs[q.k].info[q.i * 4 + 1] = d;
    dirty();
  }
  function collapse(b) {
    b.dead = true; b.fall = 0.0001; b.dur = 2.2 + b.h * 0.022; falling.push(b); C.stats.buildings++;
    for (const p of b.parts) if (p.col) { T.removeCollider(p.col); p.col = null; }
    tmp.set(b.x, GROUND + Math.min(b.h * 0.3, 30), b.z); G.fx.explode(tmp, 'L'); G.audio.collapse?.(tmp); G.rig.shake(Math.max(0.2, 1 - tmp.distanceTo(G.player.pos) / 300));
    score(Math.round((b.max * 0.5 + b.h * 6) / 10) * 10, TEXT.cityDown);
    if (G.player.flying()) G.player.addSurge(tune.surgeKill);
    C.mapDirty = true;
  }
  function stepFalling(dt) {
    for (let i = falling.length - 1; i >= 0; i--) {
      const b = falling[i]; b.fall += dt / b.dur; const k = Math.min(1, b.fall), kk = k * k * k * 0.6 + k * k * 0.4, m = b.parts[0];
      for (const p of b.parts) { if (p.h <= 0.01) continue; setPart(p, kk * (p.y0 + p.h + 3) + Math.sin(G.time * 70 + p.i) * 0.3 * (1 - k), kk * 0.22 * (p.y0 > 0 ? 1.6 : 1), b.axis); facs[p.k].info[p.i * 4 + 1] = 1; }
      b.puffT = (b.puffT || 0) - dt;
      if (b.puffT <= 0) { // tabandan toz bulutu kabarir, govdeden moloz savrulur
        b.puffT = 0.06; const hNow = Math.max(4, b.h * (1 - kk));
        for (let n = 0; n < 3; n++) { const a = Math.random() * 6.28, rr = 0.6 + Math.random() * 0.9; tmp.set(b.x + Math.cos(a) * m.hx * rr, GROUND + 1 + Math.random() * Math.min(18, hNow * 0.4), b.z + Math.sin(a) * m.hz * rr); G.fx.plume(tmp, 6 + Math.random() * 7, [0.5, 0.49, 0.47], 0.5, 1.5 + Math.random() * 2.5, 3.5 + Math.random() * 3, Math.cos(a) * 7, Math.sin(a) * 7); }
        for (let n = 0; n < 2; n++) { const sx = Math.random() < 0.5 ? -1 : 1, onX = Math.random() < 0.5; tmp.set(b.x + (onX ? sx * m.hx : (Math.random() * 2 - 1) * m.hx), GROUND + Math.random() * hNow, b.z + (onX ? (Math.random() * 2 - 1) * m.hz : sx * m.hz)); outV.set(onX ? sx : 0, 0, onX ? 0 : sx); gib(tmp, [0.6 + Math.random() * 2.4, 0.2 + Math.random() * 0.5, 0.6 + Math.random() * 2], pick(CONC), outV, 9); }
      }
      if (k >= 1) { // enkaz yigini kalir
        falling.splice(i, 1);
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
  const treeGeo = merged([[new THREE.CylinderGeometry(0.16, 0.26, 3, 5), mat4(0, 1.5, 0), 0x4a382a], [new THREE.IcosahedronGeometry(1.9, 1), mat4(0, 4.3, 0), 0x3f6a34], [new THREE.IcosahedronGeometry(1.3, 0), mat4(0.7, 5.6, 0.3), 0x4f7d3c]]);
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
  const NG = Math.round(260 * quality), gibMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.7 }), NG), gibs = [];
  gibMesh.frustumCulled = false; gibMesh.castShadow = shadows; gibMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(gibMesh);
  for (let i = 0; i < NG; i++) { gibs.push({ p: new V3(), v: new V3(), r: new THREE.Euler(), w: new V3(), s: [1, 1, 1], life: 0 }); gibMesh.setMatrixAt(i, ZERO); gibMesh.setColorAt(i, color.set(0)); }
  let gibAt = 0;
  function gib(p, size, hex, dir, power) {
    const g = gibs[gibAt]; gibMesh.setColorAt(gibAt, color.set(hex)); gibMesh.instanceColor.needsUpdate = true; gibAt = (gibAt + 1) % NG;
    g.p.copy(p); g.s = size; g.life = 3.5 + Math.random() * 2;
    g.v.set((Math.random() - 0.5) * power, Math.random() * power * 0.9 + 2, (Math.random() - 0.5) * power); if (dir) g.v.addScaledVector(dir, power * 0.8);
    g.r.set(Math.random() * 6, Math.random() * 6, Math.random() * 6); g.w.set((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12);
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
  const bodyMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.66, 0.28).translate(0, 1.2, 0), lambert(), NP);
  const headMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.15, 8, 6).translate(0, 1.72, 0), lambert(), NP);
  const legMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.19, 0.88, 0.2).translate(0, -0.44, 0), lambert(), NP * 2);
  const armMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.13, 0.62, 0.14).translate(0, -0.31, 0), lambert(), NP * 2);
  const carGeo = merged([
    [new THREE.BoxGeometry(1.9, 0.75, 4.4), mat4(0, 0.72, 0), 0xffffff], [new THREE.BoxGeometry(1.7, 0.62, 2.3), mat4(0, 1.38, -0.2), 0x1d242c], [new THREE.BoxGeometry(1.74, 0.1, 2.34), mat4(0, 1.72, -0.2), 0xffffff],
    [new THREE.BoxGeometry(1.5, 0.16, 0.06), mat4(0, 0.82, 2.21), 0xfff6d8], [new THREE.BoxGeometry(1.5, 0.14, 0.06), mat4(0, 0.84, -2.21), 0xb01818],
    ...[[-0.95, 1.4], [0.95, 1.4], [-0.95, -1.4], [0.95, -1.4]].map(([x, z]) => [new THREE.CylinderGeometry(0.36, 0.36, 0.26, 10).rotateZ(Math.PI / 2), mat4(x, 0.36, z), 0x0c0c0e]),
  ]);
  const carMesh = new THREE.InstancedMesh(carGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.35 }), NC);
  for (const m of [bodyMesh, headMesh, legMesh, armMesh, carMesh]) { m.frustumCulled = false; m.castShadow = shadows; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < m.count; i++) { m.setMatrixAt(i, ZERO); m.setColorAt(i, color.set(0xffffff)); } scene.add(m); }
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
      bodyMesh.setColorAt(e.slot, color.set(e.shirt)); headMesh.setColorAt(e.slot, color.set(e.skin));
      for (const k of [0, 1]) { legMesh.setColorAt(e.slot * 2 + k, color.set(e.pants)); armMesh.setColorAt(e.slot * 2 + k, color.set(e.shirt)); }
      for (const q of [bodyMesh, headMesh, legMesh, armMesh]) q.instanceColor.needsUpdate = true;
    } else { const big = Math.random(); e.kind = big < 0.72 ? [1, 1, 1] : big < 0.9 ? [1.08, 1.35, 1.2] : [1.3, 1.9, 2.5]; e.hp = e.maxHp = 140 * e.kind[2]; e.speed = (9 + Math.random() * 7) / Math.sqrt(e.kind[2]); e.paint = pick(PAINT);
      e.def = { ...CAR, radius: 2.3 * Math.max(1, e.kind[2] * 0.75), height: 1.6 * e.kind[1] }; carMesh.setColorAt(e.slot, color.set(e.paint)); carMesh.instanceColor.needsUpdate = true; }
    advance(e, 0); e.yaw = e.goal; E.list.push(e);
  }
  function retire(e) { const i = E.list.indexOf(e); if (i >= 0) E.list.splice(i, 1); if (e.ped) { hidePed(e.slot); pedSlots.push(e.slot); } }
  function hidePed(s) { bodyMesh.setMatrixAt(s, ZERO); headMesh.setMatrixAt(s, ZERO); for (const k of [0, 1]) { legMesh.setMatrixAt(s * 2 + k, ZERO); armMesh.setMatrixAt(s * 2 + k, ZERO); } }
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
      for (let n = 0; n < 5; n++) gib(e.center, [0.4 + Math.random() * 1.2, 0.08 + Math.random() * 0.3, 0.4 + Math.random() * 1.1], n < 2 ? 0x0c0c0e : e.paint, dir, pow * 1.3);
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
  const turn = (a, b, k) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return a + d * k; };
  E.update = (dt) => {
    const k = 1 - Math.exp(-dt * 7);
    for (const e of E.list) {
      e.yaw = turn(e.yaw, e.goal, k);
      if (e.ped) {
        const s = e.slot, z = e.size, run = e.panic > 0, sw = Math.sin(e.phase) * (run ? 0.95 : 0.55), bob = Math.abs(Math.cos(e.phase)) * 0.04, cy = Math.cos(e.yaw), sy = Math.sin(e.yaw);
        dummy.rotation.order = 'YXZ'; dummy.scale.setScalar(z);
        dummy.position.set(e.pos.x, e.pos.y + bob, e.pos.z); dummy.rotation.set(run ? 0.22 : 0.04, e.yaw, 0); dummy.updateMatrix(); bodyMesh.setMatrixAt(s, dummy.matrix); headMesh.setMatrixAt(s, dummy.matrix);
        for (const q of [0, 1]) {
          const side = q ? 1 : -1, a = sw * side;
          dummy.position.set(e.pos.x + cy * side * 0.13 * z, e.pos.y + 0.9 * z + bob, e.pos.z - sy * side * 0.13 * z); dummy.rotation.set(a, e.yaw, 0); dummy.updateMatrix(); legMesh.setMatrixAt(s * 2 + q, dummy.matrix);
          dummy.position.set(e.pos.x + cy * side * 0.32 * z, e.pos.y + 1.5 * z + bob, e.pos.z - sy * side * 0.32 * z); dummy.rotation.set(run ? -2.7 + a * 0.4 : -a * 0.8, e.yaw, side * 0.08); dummy.updateMatrix(); armMesh.setMatrixAt(s * 2 + q, dummy.matrix);
        }
      } else {
        dummy.rotation.order = 'YXZ'; dummy.position.copy(e.pos); dummy.rotation.set(0, e.yaw, 0); dummy.scale.set(e.kind[0], e.kind[1], e.kind[2]); dummy.updateMatrix(); carMesh.setMatrixAt(e.slot, dummy.matrix);
      }
    }
    for (let i = wrecks.length - 1; i >= 0; i--) { // yanan govde: havaya kalkar, duser, bir sure tuter
      const w = wrecks[i]; w.t -= dt; w.vy -= 22 * dt; w.lift = Math.max(0, w.lift + w.vy * dt); if (w.lift <= 0) { w.vy = 0; w.spin = 0; } w.yaw += w.spin * dt;
      if (w.t <= 0) { wrecks.splice(i, 1); carMesh.setMatrixAt(w.slot, ZERO); carSlots.push(w.slot); continue; }
      if (w.t > 22 && Math.random() < dt * 9) G.fx.puff(tmp.copy(w.pos).setY(w.pos.y + w.lift + 1.2), 1, 1.6, [0.12, 0.11, 0.1], 0.4, 3, 0.5);
      dummy.rotation.order = 'YXZ'; dummy.position.set(w.pos.x, w.pos.y + w.lift, w.pos.z); dummy.rotation.set(w.lift * 0.2, w.yaw, w.roll); dummy.scale.set(w.kind[0], w.kind[1] * 0.85, w.kind[2]); dummy.updateMatrix(); carMesh.setMatrixAt(w.slot, dummy.matrix);
    }
    dummy.rotation.order = 'XYZ'; dummy.scale.setScalar(1);
    for (const m of [bodyMesh, headMesh, legMesh, armMesh, carMesh]) m.instanceMatrix.needsUpdate = true;
    stepGibs(dt); stepFalling(dt); stepFires(dt);
    uNight.value = G.sky.night; uTime.value = G.time;
  };
  C.targets = E;

  C.reset = () => {
    E.clear(); falling.length = 0; fires.length = 0; fill = 40;
    for (const b of C.buildings) if (b.dead || b.hp < b.max) restore(b);
    for (let i = 0; i < NR; i++) rubMesh.setMatrixAt(i, ZERO); rubMesh.instanceMatrix.needsUpdate = true; rubAt = 0;
    for (const p of props) if (!p.alive) { p.alive = true; placeProp(p); }
    for (let i = 0; i < NG; i++) { gibs[i].life = 0; gibMesh.setMatrixAt(i, ZERO); } gibMesh.instanceMatrix.needsUpdate = true;
    for (const k in C.stats) C.stats[k] = 0;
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
