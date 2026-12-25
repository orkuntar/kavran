// KAVRAN - dunya: arazi, gok, su, kaya, yapilar, ruzgar sutunlari, carpisma sorgulari
import * as THREE from 'three';
import { FLIGHT, T } from './data.js';

// ---------- gurultu ----------
function hash(x, z) {
  let n = (Math.imul(x, 374761393) + Math.imul(z, 668265263)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177); n ^= n >>> 16;
  return (n >>> 0) / 4294967296;
}
export function vnoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, z, oct) {
  let s = 0, a = 0.5, f = 1, n = 0;
  for (let i = 0; i < oct; i++) { s += a * vnoise(x * f, z * f); n += a; a *= 0.5; f *= 2.03; }
  return s / n;
}
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------- yerlesim ----------
export const POIS = [
  { x: -1000, z: 900, h: 62, r1: 70, r2: 210 },   // 1 Inis Sekisi
  { x: -300, z: -200, h: 34, r1: 80, r2: 220 },   // 2 Kirik Yelken
  { x: 800, z: 500, h: 46, r1: 60, r2: 230 },     // 3 Havuz Kubbesi
  { x: 700, z: -900, h: 84, r1: 70, r2: 210 },    // 4 Ikiz Igne
  { x: -900, z: -1000, h: 52, r1: 80, r2: 220 },  // 5 Cikis Kapisi
];
POIS.forEach((p, i) => { p.name = T.poi[i]; p.i = i; });
const POOLS = [
  { x: 870, z: 430, r: 34, y: 45 }, { x: 760, z: 590, r: 26, y: 45 }, { x: 905, z: 560, r: 20, y: 45 },
  { x: 690, z: 420, r: 22, y: 45 }, { x: -120, z: 380, r: 40, y: 0 }, { x: 250, z: -330, r: 30, y: 0 },
  { x: -620, z: 250, r: 28, y: 0 }, { x: 220, z: 1010, r: 36, y: 0 },
];
const WINDS = [
  { x: -620, z: 420, r: 16 }, { x: 150, z: 120, r: 16 }, { x: 360, z: -620, r: 16 }, { x: -520, z: -640, r: 16 },
  { x: 1050, z: -150, r: 16 }, { x: 300, z: 760, r: 16 }, { x: -1150, z: -250, r: 16 },
];
export const SUN = new THREE.Vector3(-0.62, 0.42, 0.66).normalize();

function terr(x, z, ridge) { // sarp basamakli kanyon: duz seki, dik ve oyuklu duvar
  let h = smooth(0.02, 0.22, ridge) * 185 + fbm(x * 0.0042 + 11, z * 0.0042, 3) * 60;
  const st = 26, t = h / st + (fbm(x * 0.009, z * 0.009, 2) - 0.5) * 0.5, ft = Math.floor(t), f = smooth(0.36, 0.64, t - ft);
  const wall = 4 * f * (1 - f), gully = 1 - Math.abs(vnoise(x * 0.035 + 7, z * 0.035) * 2 - 1);
  return (ft + f) * st * 0.9 + h * 0.1 - wall * gully * 9 + (1 - wall) * (fbm(x * 0.05, z * 0.05, 2) - 0.5) * 2.5;
}
function rawHeight(x, z) {
  const w = fbm(x * 0.0011 + 3.1, z * 0.0011 - 7.7, 4);
  const ridge = Math.abs(w * 2 - 1);
  let h = terr(x, z, ridge);
  h += (fbm(x * 0.021, z * 0.021, 3) - 0.5) * 6;
  const m = Math.max(Math.abs(x), Math.abs(z));
  h += smooth(1480, 1820, m) * 230 * (0.55 + 0.6 * fbm(x * 0.002 + 5, z * 0.002 + 9, 3));
  h -= smooth(2500, 3600, m) * 170;
  for (const p of POIS) {
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < p.r2) h = lerp(h, p.h, 1 - smooth(p.r1, p.r2, d));
  }
  for (const p of POOLS) {
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < p.r + 46) {
      if (p.y === 0) p.y = Math.round(rawHeightNoPools(p.x, p.z));
      h = lerp(h, p.y + 0.5, 1 - smooth(p.r + 2, p.r + 46, d));
      h = lerp(h, p.y - 3.2, 1 - smooth(p.r - 9, p.r + 1, d));
    }
  }
  return h;
}
function rawHeightNoPools(x, z) {
  const w = fbm(x * 0.0011 + 3.1, z * 0.0011 - 7.7, 4), ridge = Math.abs(w * 2 - 1);
  return terr(x, z, ridge);
}

// ---------- prosedurel dokular ----------
function makeNoiseTextures() {
  const S = 512, data = new Uint8Array(S * S * 4), H = new Float32Array(S * S);
  const tn = (x, y, per, seed) => {
    const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const w = (a) => ((a % per) + per) % per;
    const a = hash(w(ix) + seed, w(iy) - seed), b = hash(w(ix + 1) + seed, w(iy) - seed);
    const c = hash(w(ix) + seed, w(iy + 1) - seed), d = hash(w(ix + 1) + seed, w(iy + 1) - seed);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  const tf = (x, y, per, oct, seed) => { let s = 0, a = 0.5, n = 0; for (let i = 0; i < oct; i++) { s += a * tn(x * per, y * per, per, seed + i * 17); n += a; a *= 0.5; per *= 2; } return s / n; };
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const u = i / S, v = j / S, k = (j * S + i) * 4;
    const r = tf(u, v, 4, 6, 3), g = tf(u, v, 16, 5, 91);
    const b = 1 - Math.abs(tf(u, v, 8, 5, 47) * 2 - 1);
    data[k] = r * 255; data[k + 1] = g * 255; data[k + 2] = Math.pow(b, 1.5) * 255; data[k + 3] = 255;
    H[j * S + i] = g * 0.5 + Math.pow(b, 6) * 0.9;
  }
  const nd = new Uint8Array(S * S * 4);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const at = (a, b) => H[((b + S) % S) * S + ((a + S) % S)];
    const dx = (at(i + 1, j) - at(i - 1, j)) * 14, dy = (at(i, j + 1) - at(i, j - 1)) * 14;
    const l = Math.hypot(dx, dy, 1), k = (j * S + i) * 4;
    nd[k] = (-dx / l * 0.5 + 0.5) * 255; nd[k + 1] = (-dy / l * 0.5 + 0.5) * 255; nd[k + 2] = (1 / l * 0.5 + 0.5) * 255; nd[k + 3] = 255;
  }
  const mk = (d) => {
    const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true;
    return t;
  };
  return { noise: mk(data), normal: mk(nd) };
}

export const SKY_GLSL = /* glsl */`
uniform vec3 uSun;
vec3 skyBase(vec3 d){
  float y = max(d.y, 0.0);
  vec3 zen = vec3(0.10,0.27,0.58), hor = vec3(0.78,0.72,0.60);
  vec3 c = mix(hor, zen, 1.0 - exp(-y*3.2));
  float sd = max(dot(d,uSun),0.0);
  c += vec3(1.0,0.70,0.40)*pow(sd,6.0)*0.30 + vec3(1.0,0.86,0.62)*pow(sd,90.0)*0.9;
  if(d.y<0.0) c = mix(c, vec3(0.50,0.41,0.29), smoothstep(0.0,-0.22,d.y));
  return c;
}`;
const HAZE = new THREE.Color().setRGB(0.78, 0.72, 0.60);

function rockMaterial(tex) { // Poly Haven fotograf dokulari (CC0) + katman renkleri, uc yonlu izdusum
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });
  const L = new THREE.TextureLoader(), ld = (f, srgb) => { const t = L.load('assets/' + f); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const u = {
    uNoise: { value: tex.noise }, uNorm: { value: tex.normal },
    uRockD: { value: ld('cliff_side_diff_2k.jpg', true) }, uRockN: { value: ld('cliff_side_nor_gl_2k.jpg') }, uRockM: { value: ld('cliff_side_arm_2k.jpg') },
    uSandD: { value: ld('sandy_gravel_02_diff_2k.jpg', true) }, uSandN: { value: ld('sandy_gravel_02_nor_gl_2k.jpg') }, uSandM: { value: ld('sandy_gravel_02_arm_2k.jpg') },
    uSand: { value: new THREE.Color(0xdcc49c) }, uRockA: { value: new THREE.Color(0xe7d6b6) }, uRockB: { value: new THREE.Color(0xbd8a63) },
    uRockC: { value: new THREE.Color(0x8a664f) }, uTrav: { value: new THREE.Color(0xd6c096) }, uVarnish: { value: new THREE.Color(0x4f3d31) },
  };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos; varying vec3 vWNormal;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 kvP = vec4(transformed,1.0); vec3 kvN = objectNormal;
        #ifdef USE_INSTANCING
          kvP = instanceMatrix*kvP; kvN = mat3(instanceMatrix)*kvN;
        #endif
        vWPos = (modelMatrix*kvP).xyz; vWNormal = normalize(mat3(modelMatrix)*kvN);`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>
        varying vec3 vWPos; varying vec3 vWNormal;
        uniform sampler2D uNoise, uNorm, uRockD, uRockN, uRockM, uSandD, uSandN, uSandM; uniform vec3 uSand,uRockA,uRockB,uRockC,uTrav,uVarnish;
        vec4 kvTri(sampler2D t, vec3 p, vec3 bw){ return texture2D(t,p.zy)*bw.x + texture2D(t,p.xz)*bw.y + texture2D(t,p.xy)*bw.z; }
        vec3 kvTriN(sampler2D t, vec3 p, vec3 bw){
          vec3 tx = texture2D(t,p.zy).xyz*2.0-1.0, ty = texture2D(t,p.xz).xyz*2.0-1.0, tz = texture2D(t,p.xy).xyz*2.0-1.0;
          return vec3(0.0,tx.y,tx.x)*bw.x + vec3(ty.x,0.0,ty.y)*bw.y + vec3(tz.x,tz.y,0.0)*bw.z;
        }`)
      .replace('#include <color_fragment>', `
        vec3 kvWN = normalize(vWNormal);
        vec3 kvBw = pow(abs(kvWN), vec3(6.0)); kvBw /= (kvBw.x+kvBw.y+kvBw.z);
        float kvFar = smoothstep(50.0, 320.0, vFogDepth);
        vec4 nA = texture2D(uNoise, vWPos.xz*0.0031);
        vec4 nB = kvTri(uNoise, vWPos*0.045, kvBw);
        float slope = 1.0 - kvWN.y;
        float rockK = smoothstep(0.08, 0.30, slope + (nB.b-0.5)*0.14);
        vec3 rockT = mix(kvTri(uRockD, vWPos*0.06, kvBw).rgb, kvTri(uRockD, vWPos*0.013, kvBw).rgb, 0.35 + 0.65*kvFar);
        vec4 rockM = kvTri(uRockM, vWPos*0.06, kvBw);
        float hh = vWPos.y + (nA.r-0.5)*24.0 + (nB.r-0.5)*3.0;
        float s1 = texture2D(uNoise, vec2(0.13, hh*0.0061)).g, s2 = texture2D(uNoise, vec2(0.71, hh*0.033)).r;
        vec3 band = mix(uRockA, uRockB, smoothstep(0.36,0.62,s1)); band = mix(band, uRockC, smoothstep(0.60,0.70,s2)*0.6);
        float kvLum = dot(rockT, vec3(0.3,0.5,0.2));
        vec3 rock = mix(rockT*1.25, band*(0.35 + kvLum*2.4), 0.6);
        float streak = texture2D(uNoise, vec2((vWPos.x+vWPos.z)*0.021, vWPos.y*0.0025)).b;
        rock = mix(rock, uVarnish*(0.5+kvLum*2.0), smoothstep(0.5,0.85,streak)*smoothstep(0.3,0.75,slope)*0.5);
        vec3 sandT = mix(texture2D(uSandD, vWPos.xz*0.11).rgb, texture2D(uSandD, vWPos.xz*0.019).rgb, 0.3 + 0.7*kvFar);
        vec4 sandM = texture2D(uSandM, vWPos.xz*0.11);
        float kvSl = dot(sandT, vec3(0.3,0.5,0.2));
        vec3 sand = mix(sandT*1.2, uSand*(0.35 + kvSl*2.2), 0.5)*(0.85 + 0.3*nA.g);
        vec3 kvCol = mix(sand, rock, rockK);
        #ifdef USE_COLOR
          kvCol = mix(kvCol, uTrav*(0.2 + mix(kvSl, kvLum, rockK)*0.95), vColor.r*0.6);
          kvCol *= mix(0.55,1.0,vColor.b)*mix(0.6,1.0,vColor.g);
        #endif
        kvCol *= mix(1.0, mix(sandM.r, rockM.r, rockK), 0.6*(1.0-kvFar));
        diffuseColor.rgb = kvCol;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(mix(sandM.g, rockM.g, rockK), 0.55, 1.0);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 kvSn = texture2D(uSandN, vWPos.xz*0.11).xyz*2.0-1.0;
        vec3 kvPn = mix(vec3(kvSn.x,0.0,kvSn.y)*1.1, kvTriN(uRockN, vWPos*0.06, kvBw)*1.5, rockK)*(1.0-0.6*kvFar)
                  + kvTriN(uRockN, vWPos*0.013, kvBw)*0.9*rockK + kvTriN(uNorm, vWPos*0.006, kvBw)*0.4*rockK;
        normal = normalize((viewMatrix*vec4(normalize(kvWN + kvPn),0.0)).xyz);`)
      .replace('#include <fog_fragment>', `
        float kvMist = (1.0-exp(-vFogDepth*0.0011))*smoothstep(110.0,-10.0,vWPos.y)*0.55;
        gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, kvMist);
        #include <fog_fragment>`);
  };
  return m;
}

function mergeGeos(parts) {
  let n = 0;
  const gs = parts.map((p) => { const g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone(); if (p.m) g.applyMatrix4(p.m); n += g.attributes.position.count; return g; });
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let o = 0;
  gs.forEach((g, i) => {
    const c = g.attributes.position.count, pc = parts[i].color;
    pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3);
    for (let k = 0; k < c; k++) { const y = g.attributes.position.getY(k), sh = parts[i].shade ? 0.75 + 0.25 * Math.min(1, y * parts[i].shade) : 1; col[(o + k) * 3] = pc[0] * sh; col[(o + k) * 3 + 1] = pc[1] * sh; col[(o + k) * 3 + 2] = pc[2] * sh; }
    o += c;
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
function blob(detail, amp, freq, seed, sy = 1) { // puruzlu kure: kaya ve yaprak kumesi
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, nrm = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const d = 1 + (fbm(x * freq + seed + y * 1.7, z * freq - seed + y * 1.3, 3) - 0.5) * amp;
    p.setXYZ(i, x * d, y * d * sy, z * d); nrm.setXYZ(i, x, y / sy, z);
  }
  g.normalizeNormals(); return g;
}
const colArr = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };

// ====================================================================
export function createWorld(scene, renderer) {
  const W = { pois: POIS, pools: POOLS, winds: WINDS, cores: [], cyl: [], grid: new Map(), time: 0 };
  const tex = makeNoiseTextures(); W.tex = tex;
  scene.fog = new THREE.FogExp2(HAZE, 0.00021);
  W.baseFog = 0.00021;

  // ----- yukseklik izgarasi -----
  const HALF = 1900, N = 512, CELL = HALF * 2 / N, NV = N + 1;
  const Hg = new Float32Array(NV * NV);
  for (let j = 0; j < NV; j++) for (let i = 0; i < NV; i++) Hg[j * NV + i] = rawHeight(-HALF + i * CELL, -HALF + j * CELL);
  W.heightAt = (x, z) => {
    if (x <= -HALF || x >= HALF || z <= -HALF || z >= HALF) return rawHeight(x, z);
    const gx = (x + HALF) / CELL, gz = (z + HALF) / CELL, i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, k = j * NV + i;
    const a = Hg[k], b = Hg[k + 1], c = Hg[k + NV], d = Hg[k + NV + 1];
    return fx + fz <= 1 ? a + (b - a) * fx + (c - a) * fz : d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
  };
  const _n = new THREE.Vector3();
  W.normalAt = (x, z, out = _n) => {
    const e = 3; return out.set(W.heightAt(x - e, z) - W.heightAt(x + e, z), 2 * e, W.heightAt(x, z - e) - W.heightAt(x, z + e)).normalize();
  };
  W.waterAt = (x, z) => { for (const p of POOLS) if (Math.hypot(x - p.x, z - p.z) < p.r) return p.y - 0.6; return -1e9; };
  POIS.forEach((p) => { p.y = W.heightAt(p.x, p.z); });

  // ----- arazi orgusu -----
  const rock = rockMaterial(tex); W.rock = rock;
  {
    const pos = new Float32Array(NV * NV * 3), nor = new Float32Array(NV * NV * 3), col = new Float32Array(NV * NV * 3);
    const hg = (i, j) => Hg[Math.min(N, Math.max(0, j)) * NV + Math.min(N, Math.max(0, i))];
    const bil = (x, z) => W.heightAt(x, z);
    for (let j = 0; j < NV; j++) for (let i = 0; i < NV; i++) {
      const k = j * NV + i, x = -HALF + i * CELL, z = -HALF + j * CELL, h = Hg[k];
      pos[k * 3] = x; pos[k * 3 + 1] = h; pos[k * 3 + 2] = z;
      const nx = hg(i - 1, j) - hg(i + 1, j), nz = hg(i, j - 1) - hg(i, j + 1), l = Math.hypot(nx, 2 * CELL, nz);
      nor[k * 3] = nx / l; nor[k * 3 + 1] = 2 * CELL / l; nor[k * 3 + 2] = nz / l;
      let trav = 0;
      for (const p of POOLS) trav = Math.max(trav, 1 - smooth(p.r + 4, p.r + 48, Math.hypot(x - p.x, z - p.z)));
      const lap = (hg(i - 2, j) + hg(i + 2, j) + hg(i, j - 2) + hg(i, j + 2)) / 4 - h;
      const ao = Math.min(1, Math.max(0, 0.8 - lap * 0.035));
      let vis = 1; // pisirilmis gunes golgesi
      for (let t = 14; t < 700 && vis > 0; t += 14 + t * 0.06) {
        const px = x + SUN.x * t, pz = z + SUN.z * t;
        if (Math.abs(px) >= HALF || Math.abs(pz) >= HALF) break;
        vis = Math.min(vis, (h + 1.5 + SUN.y * t - bil(px, pz)) / (t * 0.09) + 0.2);
      }
      col[k * 3] = trav; col[k * 3 + 1] = ao; col[k * 3 + 2] = Math.max(0, vis);
    }
    const idx = new Uint32Array(N * N * 6); let o = 0;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * NV + i, b = a + 1, c = a + NV, d = c + 1; idx[o++] = a; idx[o++] = c; idx[o++] = b; idx[o++] = b; idx[o++] = c; idx[o++] = d; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    const mesh = new THREE.Mesh(g, rock); mesh.receiveShadow = true; mesh.frustumCulled = false; scene.add(mesh);
  }
  { // ufuk: 4 km daha dusuk ayrintili arazi
    const FH = 5900, FN = 118, FC = FH * 2 / FN, FV = FN + 1;
    const pos = new Float32Array(FV * FV * 3), col = new Float32Array(FV * FV * 3);
    for (let j = 0; j < FV; j++) for (let i = 0; i < FV; i++) {
      const k = j * FV + i, x = -FH + i * FC, z = -FH + j * FC, inner = Math.max(Math.abs(x), Math.abs(z)) < HALF - 1;
      pos[k * 3] = x; pos[k * 3 + 1] = inner ? -400 : rawHeight(x, z); pos[k * 3 + 2] = z;
      col[k * 3] = 0; col[k * 3 + 1] = 0.85; col[k * 3 + 2] = 0.9;
    }
    const idx = new Uint32Array(FN * FN * 6); let o = 0;
    for (let j = 0; j < FN; j++) for (let i = 0; i < FN; i++) { const a = j * FV + i, b = a + 1, c = a + FV, d = c + 1; idx[o++] = a; idx[o++] = c; idx[o++] = b; idx[o++] = b; idx[o++] = c; idx[o++] = d; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, rock); mesh.frustumCulled = false; scene.add(mesh);
  }

  // ----- gok -----
  const skyU = { uSun: { value: SUN }, uTime: { value: 0 }, uNoise: { value: tex.noise }, uClouds: { value: 1 } };
  const skyMat = new THREE.ShaderMaterial({
    uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = modelViewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*p; gl_Position.z = gl_Position.w; }',
    fragmentShader: SKY_GLSL + /* glsl */`
      varying vec3 vD; uniform float uTime, uClouds; uniform sampler2D uNoise;
      void main(){
        vec3 d = normalize(vD); vec3 c = skyBase(d);
        float sd = max(dot(d,uSun),0.0);
        if(d.y > 0.0 && uClouds > 0.0){
          vec2 p = d.xz/(d.y+0.10)*0.22 + uTime*vec2(0.0016,0.0007);
          float n = texture2D(uNoise,p).r*0.6 + texture2D(uNoise,p*2.7+0.3).r*0.28 + texture2D(uNoise,p*7.0).g*0.12;
          float n2 = texture2D(uNoise,p - uSun.xz*0.02).r*0.6 + texture2D(uNoise,(p - uSun.xz*0.02)*2.7+0.3).r*0.28;
          float cov = smoothstep(0.50,0.70,n)*smoothstep(0.015,0.16,d.y);
          float lit = clamp(0.5 + (n-n2)*9.0, 0.0, 1.0);
          vec3 cc = mix(vec3(0.52,0.50,0.50), vec3(1.0,0.96,0.88), lit) + vec3(1.0,0.75,0.5)*pow(sd,10.0)*0.6;
          c = mix(c, cc, cov*0.9*uClouds);
          float ci = texture2D(uNoise, d.xz/(d.y+0.3)*vec2(0.05,0.3)+7.1).b;
          c = mix(c, vec3(0.95,0.93,0.9), smoothstep(0.55,0.95,ci)*0.22*smoothstep(0.1,0.5,d.y)*(1.0-cov));
        }
        c += vec3(1.0,0.93,0.8)*smoothstep(0.99955,0.99985,sd)*18.0;
        gl_FragColor = vec4(c,1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), skyMat); sky.scale.setScalar(9000); sky.frustumCulled = false; sky.renderOrder = -10;
  { // gokten ortam aydinlatmasi
    const es = new THREE.Scene(); es.add(sky); skyU.uClouds.value = 0;
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(es, 0, 1, 20000).texture; scene.environmentIntensity = 0.85; pm.dispose();
    skyU.uClouds.value = 1; scene.add(sky);
  }
  const sun = new THREE.DirectionalLight(0xffe6c2, 3.4);
  sun.castShadow = true; sun.shadow.camera.left = -150; sun.shadow.camera.right = 150; sun.shadow.camera.top = 150; sun.shadow.camera.bottom = -150;
  sun.shadow.camera.near = 10; sun.shadow.camera.far = 900; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.6;
  scene.add(sun, sun.target); W.sun = sun;
  const rim = new THREE.DirectionalLight(0x9fc4ff, 0.55); rim.position.set(-SUN.x, 0.5, -SUN.z); scene.add(rim);

  // ----- carpisma silindirleri -----
  const addCyl = (x, z, r, base, top) => {
    const c = { x, z, r, base, top }; W.cyl.push(c);
    const g0 = Math.floor((x - r) / 100), g1 = Math.floor((x + r) / 100), h0 = Math.floor((z - r) / 100), h1 = Math.floor((z + r) / 100);
    for (let a = g0; a <= g1; a++) for (let b = h0; b <= h1; b++) { const k = a * 1000 + b; (W.grid.get(k) || W.grid.set(k, []).get(k)).push(c); }
  };
  W.hitCyl = (x, y, z, r) => {
    const list = W.grid.get(Math.floor(x / 100) * 1000 + Math.floor(z / 100)); if (!list) return null;
    for (const c of list) { if (y > c.top || y < c.base - 3) continue; const dx = x - c.x, dz = z - c.z, rr = c.r + r; if (dx * dx + dz * dz < rr * rr) return c; }
    return null;
  };
  W.solid = (x, y, z) => y < W.heightAt(x, z) || !!W.hitCyl(x, y, z, 0);
  W.rayHit = (o, d, max) => {
    let t = 0, step = 2.5;
    while (t < max) {
      t += step; if (t > 80) step = 6;
      if (W.solid(o.x + d.x * t, o.y + d.y * t, o.z + d.z * t)) {
        let a = t - step, b = t;
        for (let i = 0; i < 6; i++) { const m = (a + b) / 2; if (W.solid(o.x + d.x * m, o.y + d.y * m, o.z + d.z * m)) b = m; else a = m; }
        return a;
      }
    }
    return max;
  };

  // ----- peri bacalari, kayalar, bitki -----
  const R = rng(20261225), dummy = new THREE.Object3D();
  const flatEnough = (x, z, lim) => W.normalAt(x, z).y > lim;
  const nearPool = (x, z, pad) => POOLS.some((p) => Math.hypot(x - p.x, z - p.z) < p.r + pad);
  const nearPoi = (x, z, pad) => POIS.some((p) => Math.hypot(x - p.x, z - p.z) < pad);
  {
    const variants = [0, 1, 2].map((v) => {
      const pts = [];
      for (let i = 0; i <= 14; i++) {
        const y = i / 14; let r = 1 - 0.55 * smooth(0, 0.8, y) + 0.1 * Math.sin(y * 9 + v * 2);
        if (y > 0.8) r = 0.45 + 0.26 * Math.sin((y - 0.8) / 0.2 * Math.PI) * (1.2 - (y - 0.8) * 3);
        if (i === 14) r = 0.02;
        pts.push(new THREE.Vector2(Math.max(0.02, r), y));
      }
      const g = new THREE.LatheGeometry(pts, 16), p = g.attributes.position, c = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x);
        const d = 1 + (fbm(Math.cos(a) * 1.5 + v * 9 + y * 3, Math.sin(a) * 1.5 + y * 4, 3) - 0.5) * 0.5;
        p.setXYZ(i, x * d, y, z * d); c[i * 3] = 0; c[i * 3 + 1] = 0.55 + 0.45 * smooth(0, 0.25, y); c[i * 3 + 2] = 1;
      }
      g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals(); return g;
    });
    const lists = [[], [], []];
    for (let tries = 0, n = 0; tries < 6000 && n < 170; tries++) {
      const x = (R() * 2 - 1) * 1460, z = (R() * 2 - 1) * 1460;
      const p4 = Math.hypot(x - POIS[3].x, z - POIS[3].z);
      const want = fbm(x * 0.003 + 40, z * 0.003 + 40, 2) > 0.6 || (p4 < 330 && R() < 0.6);
      if (!want || nearPoi(x, z, 58) || nearPool(x, z, 12) || !flatEnough(x, z, 0.9)) continue;
      const r = 3 + R() * 5.5, h = r * (3.2 + R() * 3.5), y = W.heightAt(x, z) - 1.5;
      lists[n % 3].push({ x, y, z, r, h, a: R() * 6.28 }); addCyl(x, z, r * 0.72, y, y + h * 0.97); n++;
    }
    lists.forEach((l, v) => {
      const im = new THREE.InstancedMesh(variants[v], rock, l.length); im.castShadow = true; im.receiveShadow = true;
      l.forEach((c, i) => { dummy.position.set(c.x, c.y, c.z); dummy.rotation.set(0, c.a, 0); dummy.scale.set(c.r, c.h, c.r); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix); });
      im.frustumCulled = false; scene.add(im);
    });
  }
  { // kayalar
    const g = blob(2, 0.7, 1.4, 5, 0.7); const c = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < c.length; i += 3) { c[i] = 0; c[i + 1] = 0.6 + 0.4 * smooth(-0.6, 0.3, g.attributes.position.getY(i / 3)); c[i + 2] = 1; }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    const im = new THREE.InstancedMesh(g, rock, 700); im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false;
    for (let i = 0; i < 700; i++) {
      const x = (R() * 2 - 1) * 1500, z = (R() * 2 - 1) * 1500, s = 0.5 + Math.pow(R(), 3) * 5;
      dummy.position.set(x, W.heightAt(x, z) - s * 0.2, z); dummy.rotation.set(R() * 0.4, R() * 6.28, R() * 0.4); dummy.scale.set(s * (0.8 + R() * 0.6), s * (0.6 + R() * 0.5), s);
      dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix);
    }
    scene.add(im);
  }
  { // seyrek bitki: yaprak dokulu kartlardan tac, egri govde
    const cv = document.createElement('canvas'); cv.width = cv.height = 512; const cx = cv.getContext('2d'), LR = rng(77);
    for (let i = 0; i < 520; i++) {
      const a = LR() * 6.28, d = Math.pow(LR(), 0.7) * 215, x = 256 + Math.cos(a) * d, y = 256 + Math.sin(a) * d * 0.8, l = 13 + LR() * 15;
      const hue = 62 + LR() * 34, lit = 17 + LR() * 20 + (1 - y / 512) * 12;
      cx.save(); cx.translate(x, y); cx.rotate(LR() * 6.28); cx.fillStyle = `hsl(${hue},${26 + LR() * 20}%,${lit}%)`;
      cx.beginPath(); cx.ellipse(0, 0, l, l * 0.27, 0, 0, 6.28); cx.fill(); cx.strokeStyle = 'rgba(20,25,10,0.35)'; cx.lineWidth = 1; cx.beginPath(); cx.moveTo(-l, 0); cx.lineTo(l, 0); cx.stroke(); cx.restore();
    }
    const leafTex = new THREE.CanvasTexture(cv); leafTex.colorSpace = THREE.SRGBColorSpace; leafTex.anisotropy = 4;
    const NC = 16, cp = new Float32Array(NC * 18), cn = new Float32Array(NC * 18), cu = new Float32Array(NC * 12), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3();
    const quad = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]];
    for (let c = 0; c < NC; c++) {
      const ox = (LR() - 0.5) * 1.2, oy = (LR() - 0.5) * 0.7, oz = (LR() - 0.5) * 1.2, sc = 0.75 + LR() * 0.5; e.set(LR() * 3.14, LR() * 3.14, LR() * 3.14); q.setFromEuler(e);
      quad.forEach(([a, b], k) => { v.set(a * sc, b * sc, 0).applyQuaternion(q); const i = (c * 6 + k) * 3; cp[i] = v.x + ox; cp[i + 1] = v.y + oy; cp[i + 2] = v.z + oz; v.set(cp[i], cp[i + 1] + 0.9, cp[i + 2]).normalize(); cn[i] = v.x; cn[i + 1] = v.y; cn[i + 2] = v.z; cu[(c * 6 + k) * 2] = a * 0.5 + 0.5; cu[(c * 6 + k) * 2 + 1] = b * 0.5 + 0.5; });
    }
    const crownGeo = new THREE.BufferGeometry(); crownGeo.setAttribute('position', new THREE.BufferAttribute(cp, 3)); crownGeo.setAttribute('normal', new THREE.BufferAttribute(cn, 3)); crownGeo.setAttribute('uv', new THREE.BufferAttribute(cu, 2));
    const leafMat = new THREE.MeshStandardMaterial({ map: leafTex, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.8, metalness: 0 });
    const trunk = new THREE.CylinderGeometry(0.05, 0.22, 1, 8, 10); trunk.translate(0, 0.5, 0);
    const tp = trunk.attributes.position;
    for (let i = 0; i < tp.count; i++) { const y = tp.getY(i); tp.setX(i, tp.getX(i) + Math.sin(y * 2.4) * 0.1 + y * y * 0.14); tp.setZ(i, tp.getZ(i) + Math.sin(y * 3.1 + 1) * 0.05); }
    trunk.computeVertexNormals();
    const barkMat = new THREE.MeshStandardMaterial({ color: 0x5b4a3b, roughness: 0.95, normalMap: tex.normal, normalScale: new THREE.Vector2(1.2, 1.2) }); tex.normal.repeat?.set(1, 1);
    const trees = [];
    for (let t = 0; t < 5000 && trees.length < 130; t++) {
      const p = POOLS[Math.floor(R() * POOLS.length)], a = R() * 6.28, d = p.r + 5 + R() * 80;
      const x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d;
      if (nearPool(x, z, 2) || nearPoi(x, z, 30) || !flatEnough(x, z, 0.93)) continue;
      trees.push({ x, z, s: 0.7 + R() * 1.0, a: R() * 6.28 });
    }
    const tim = new THREE.InstancedMesh(trunk, barkMat, trees.length); tim.castShadow = true; tim.frustumCulled = false;
    const crowns = new THREE.InstancedMesh(crownGeo, leafMat, trees.length * 3 + 1100); crowns.castShadow = true; crowns.receiveShadow = true; crowns.frustumCulled = false;
    const tint = new THREE.Color(); let n = 0;
    trees.forEach((t, i) => {
      const y = W.heightAt(t.x, t.z) - 0.3, hgt = 9.5 * t.s;
      dummy.position.set(t.x, y, t.z); dummy.rotation.set(0, t.a, 0); dummy.scale.set(t.s * 1.5, hgt, t.s * 1.5); dummy.updateMatrix(); tim.setMatrixAt(i, dummy.matrix); addCyl(t.x, t.z, 0.35, 0, y + hgt);
      const lean = 0.14 * t.s * 1.5 + 0.1, tx = t.x + Math.cos(-t.a) * lean, tz = t.z + Math.sin(-t.a) * lean;
      for (const [dx, dy, dz, sc] of [[0, 1.0, 0, 2.6], [1.6, 0.86, 0.8, 1.9], [-1.2, 0.8, -1.1, 1.7]]) {
        dummy.position.set(tx + dx * t.s, y + hgt * dy, tz + dz * t.s); dummy.rotation.set(R() * 0.5, R() * 6.28, R() * 0.5); dummy.scale.set(sc * t.s, sc * t.s * 0.75, sc * t.s); dummy.updateMatrix();
        crowns.setMatrixAt(n, dummy.matrix); crowns.setColorAt(n++, tint.setHSL(0.22 + R() * 0.06, 0.25, 0.5 + R() * 0.15));
      }
    });
    scene.add(tim);
    for (let t = 0; t < 14000 && n < crowns.count; t++) { // kumda kuru calilar
      const x = (R() * 2 - 1) * 1500, z = (R() * 2 - 1) * 1500;
      if (fbm(x * 0.006 + 80, z * 0.006, 2) < 0.5 || nearPool(x, z, 1) || !flatEnough(x, z, 0.95)) continue;
      const s = 0.5 + R() * 0.9; dummy.position.set(x, W.heightAt(x, z) + s * 0.35, z); dummy.rotation.set(0, R() * 6.28, 0); dummy.scale.set(s, s * 0.6, s); dummy.updateMatrix();
      crowns.setMatrixAt(n, dummy.matrix); crowns.setColorAt(n++, tint.setHSL(0.13 + R() * 0.07, 0.3, 0.55 + R() * 0.2));
    }
    crowns.count = n; scene.add(crowns);
  }

  // ----- su -----
  const waterMats = [];
  for (const p of POOLS) {
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uSun: { value: SUN }, uNorm: { value: tex.normal }, uTime: { value: 0 }, uC: { value: new THREE.Vector3(p.x, p.r, p.z) }, uFog: { value: HAZE }, uFogD: { value: 0.00021 } },
      vertexShader: 'varying vec3 vW; varying float vDepth; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; vec4 mv = viewMatrix*w; vDepth = -mv.z; gl_Position = projectionMatrix*mv; }',
      fragmentShader: SKY_GLSL + /* glsl */`
        varying vec3 vW; varying float vDepth; uniform sampler2D uNorm; uniform float uTime, uFogD; uniform vec3 uC, uFog;
        void main(){
          vec2 p = vW.xz;
          vec3 n1 = texture2D(uNorm, p*0.07 + uTime*vec2(0.014,0.009)).xyz*2.0-1.0;
          vec3 n2 = texture2D(uNorm, p*0.23 - uTime*vec2(0.017,0.012)).xyz*2.0-1.0;
          vec3 n = normalize(vec3((n1.x+n2.x)*0.10, 1.0, (n1.y+n2.y)*0.10));
          vec3 v = normalize(cameraPosition - vW);
          float fr = 0.03 + 0.97*pow(1.0-max(dot(n,v),0.0),5.0);
          vec3 r = reflect(-v,n); r.y = abs(r.y);
          float edge = smoothstep(uC.y-11.0, uC.y+1.0, length(p-uC.xz));
          vec3 body = mix(vec3(0.015,0.20,0.24), vec3(0.20,0.62,0.60), edge);
          vec3 c = mix(body, skyBase(r), fr) + vec3(1.0,0.9,0.7)*pow(max(dot(r,uSun),0.0),900.0)*14.0;
          float fog = 1.0 - exp(-uFogD*uFogD*vDepth*vDepth);
          gl_FragColor = vec4(mix(c,uFog,fog), mix(0.94,0.35,edge) + fr*0.5);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new THREE.Mesh(new THREE.CircleGeometry(p.r + 3, 56), m); mesh.rotation.x = -Math.PI / 2; mesh.position.set(p.x, p.y - 0.6, p.z); scene.add(mesh); waterMats.push(m);
  }

  // ----- yapilar -----
  const mk = (color, rough, metal, extra = {}) => { const t = tex.normal; return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, normalMap: t, normalScale: new THREE.Vector2(0.12, 0.12), ...extra }); };
  const mAnth = mk(0x41464c, 0.75, 0.65), mBone = mk(0xb9ae98, 0.9, 0.05), mRust = mk(0x7d4a33, 0.9, 0.5);
  const mSail = mk(0xe9e2d2, 1, 0, { side: THREE.DoubleSide });
  const mGlow = new THREE.MeshStandardMaterial({ color: 0x0a1c2c, emissive: 0x3aa8ff, emissiveIntensity: 3, roughness: 0.4 });
  W.mats = { mAnth, mBone, mRust, mGlow };
  const add = (geo, mat, x, y, z, parent = scene) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; };
  const tri = (a, b, c) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([...a, ...b, ...c]), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1]), 2)); g.computeVertexNormals(); return g; };
  const pad = (p, r) => add(new THREE.CylinderGeometry(r, r + 2, 3, 40), mBone, p.x, p.y - 0.9, p.z);

  { // 1 Inis Sekisi: ince direk ve capraz kol
    const p = POIS[0]; pad(p, 20);
    add(new THREE.CylinderGeometry(0.5, 1.4, 70, 10), mAnth, p.x - 26, p.y + 35, p.z - 8); addCyl(p.x - 26, p.z - 8, 1.6, p.y, p.y + 70);
    add(new THREE.BoxGeometry(22, 1.2, 1.2), mAnth, p.x - 26, p.y + 58, p.z - 8);
    W.beacon = add(new THREE.SphereGeometry(1.3, 12, 8), mGlow.clone(), p.x - 26, p.y + 71, p.z - 8);
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28; add(new THREE.BoxGeometry(1.2, 0.5, 5), mGlow, p.x + Math.cos(a) * 17, p.y + 0.7, p.z + Math.sin(a) * 17).rotation.y = -a + 1.57; }
  }
  { // 2 Kirik Yelken: egik direk, yirtik yelken
    const p = POIS[1]; pad(p, 24);
    const g = new THREE.Group(); g.position.set(p.x - 30, p.y, p.z - 10); g.rotation.z = -0.22; g.rotation.x = 0.08; scene.add(g);
    add(new THREE.CylinderGeometry(1.6, 4, 150, 12), mAnth, 0, 75, 0, g);
    add(new THREE.CylinderGeometry(0.7, 1, 70, 8), mAnth, 0, 96, 30, g).rotation.x = 1.25;
    add(tri([0, 142, 0], [0, 70, 2], [0, 104, 62]), mSail, 0, 0, 0, g);
    add(tri([0, 66, 2], [0, 30, 2], [0, 52, 34]), mSail, 0, 0, 0, g);
    for (let i = 0; i < 12; i++) addCyl(p.x - 30 + i * 2.7, p.z - 10 - i * 1, 3.5, p.y + i * 12 - 4, p.y + i * 12 + 14);
    add(new THREE.CylinderGeometry(1, 1.3, 60, 8), mRust, p.x + 20, p.y + 1.2, p.z + 38).rotation.set(1.57, 0, 0.5);
  }
  { // 3 Havuz Kubbesi: sutunlar ustunde basik kubbe
    const p = POIS[2]; pad(p, 22);
    add(new THREE.SphereGeometry(30, 32, 12, 0, 6.283, 0, 1.2), mBone, p.x, p.y + 8, p.z).material.side = THREE.DoubleSide;
    add(new THREE.TorusGeometry(28.2, 1.4, 8, 40), mAnth, p.x, p.y + 19, p.z).rotation.x = 1.57;
    for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28 + 0.39, x = p.x + Math.cos(a) * 27, z = p.z + Math.sin(a) * 27; add(new THREE.CylinderGeometry(1.5, 2, 20, 10), mBone, x, p.y + 9.5, z); addCyl(x, z, 2.2, p.y, p.y + 20); }
    add(new THREE.CylinderGeometry(0.4, 0.4, 16, 6), mAnth, p.x, p.y + 44, p.z);
  }
  { // 4 Ikiz Igne: kopruyle bagli iki igne
    const p = POIS[3]; pad(p, 24);
    for (const s of [-1, 1]) { add(new THREE.CylinderGeometry(0.4, 4.2, 170, 10), mAnth, p.x + s * 20, p.y + 85, p.z - 14); addCyl(p.x + s * 20, p.z - 14, 3.6, p.y, p.y + 110); add(new THREE.CylinderGeometry(4.6, 5.4, 8, 10), mBone, p.x + s * 20, p.y + 4, p.z - 14); }
    add(new THREE.BoxGeometry(40, 2.2, 3.2), mBone, p.x, p.y + 96, p.z - 14); add(new THREE.BoxGeometry(34, 1, 1), mGlow, p.x, p.y + 94.6, p.z - 14);
  }
  { // 5 Cikis Kapisi: dik dev halka
    const p = POIS[4]; pad(p, 30);
    const ring = add(new THREE.TorusGeometry(38, 3.4, 14, 64), mAnth, p.x, p.y + 46, p.z); ring.rotation.y = 0.6;
    add(new THREE.TorusGeometry(38, 1.2, 8, 64), mBone, p.x, p.y + 46, p.z).rotation.y = 0.6; ring.scale.z = 1.5;
    for (const s of [-1, 1]) { const x = p.x + s * Math.cos(0.6) * 30, z = p.z - s * Math.sin(0.6) * 30; add(new THREE.BoxGeometry(7, 22, 9), mAnth, x, p.y + 9, z).rotation.y = 0.6; addCyl(x, z, 5, p.y, p.y + 24); }
    const disc = new THREE.Mesh(new THREE.CircleGeometry(35, 48), new THREE.MeshBasicMaterial({ color: 0x4db8ff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    disc.position.set(p.x, p.y + 46, p.z); disc.rotation.y = 0.6; scene.add(disc);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 1500, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0x6cc6ff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    beam.position.set(p.x, p.y + 750, p.z); scene.add(beam);
    W.gate = { poi: p, disc, beam, open: false, pos: new THREE.Vector3(p.x, p.y, p.z + 16) };
    add(new THREE.CylinderGeometry(1.2, 1.6, 2.4, 8), mAnth, p.x, p.y + 1.2, p.z + 16); W.gateLamp = add(new THREE.SphereGeometry(0.7, 10, 8), mGlow.clone(), p.x, p.y + 3, p.z + 16);
  }
  // basinc cekirdekleri
  const coreGeo = new THREE.IcosahedronGeometry(1.1, 1), cageGeo = new THREE.TorusGeometry(1.9, 0.14, 6, 24);
  for (const i of [1, 2, 3]) {
    const p = POIS[i], pos = new THREE.Vector3(p.x + 13, p.y + 3.4, p.z + 12);
    const g = new THREE.Group(); g.position.copy(pos); scene.add(g);
    add(new THREE.CylinderGeometry(1.6, 2.4, 2, 10), mAnth, pos.x, p.y + 0.6, pos.z);
    const orb = add(coreGeo, new THREE.MeshStandardMaterial({ color: 0x06202e, emissive: 0x48b4ff, emissiveIntensity: 5, roughness: 0.3, flatShading: true }), 0, 0, 0, g);
    const c1 = add(cageGeo, mAnth, 0, 0, 0, g), c2 = add(cageGeo, mAnth, 0, 0, 0, g); c2.rotation.x = 1.57;
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 400, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0x58baff, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    beam.position.y = 200; g.add(beam);
    W.cores.push({ poi: p, pos, group: g, orb, c1, c2, beam, taken: false });
  }

  // ----- ruzgar sutunlari -----
  const windMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uNoise: { value: tex.noise }, uTime: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'varying vec2 vUv; uniform sampler2D uNoise; uniform float uTime; void main(){ float n = texture2D(uNoise, vec2(vUv.x*2.0 + vUv.y*0.6, vUv.y*3.0 - uTime*0.35)).b; float a = pow(n,3.0)*0.16*smoothstep(0.0,0.08,vUv.y)*smoothstep(1.0,0.5,vUv.y); gl_FragColor = vec4(vec3(1.0,0.95,0.85)*a, a); }',
  });
  for (const w of WINDS) {
    w.base = W.heightAt(w.x, w.z); w.top = w.base + 430;
    const m = new THREE.Mesh(new THREE.CylinderGeometry(w.r * 0.8, w.r, 430, 20, 1, true), windMat); m.position.set(w.x, w.base + 215, w.z); scene.add(m);
  }
  W.windAt = (x, y, z) => { for (const w of WINDS) { if (y < w.top && y > w.base - 2 && (x - w.x) ** 2 + (z - w.z) ** 2 < w.r * w.r) return w; } return null; };

  // ----- ufuktaki dev yelkenler -----
  const farMat = new THREE.MeshBasicMaterial({ color: 0x6f6a66, side: THREE.DoubleSide });
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * 6.28 + 0.3, d = 3300 + R() * 1700, x = Math.cos(a) * d, z = Math.sin(a) * d, h = 520 + R() * 420, y = rawHeight(x, z);
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = R() * 6.28; scene.add(g);
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(4, 16, h, 6), farMat)); g.children[0].position.y = h / 2;
    g.add(new THREE.Mesh(tri([0, h * 0.97, 0], [0, h * 0.3, 0], [h * 0.42, h * 0.38, 0]), farMat));
  }

  // ----- inis gemisi (ana menu sahnesi) -----
  const E = POIS[0]; W.entryPos = new THREE.Vector3(E.x + 60, FLIGHT.entryHeight, E.z + 160);
  {
    const g = new THREE.Group(); g.position.copy(W.entryPos); scene.add(g); W.ship = g;
    const b = (w, h, d, x, y, z, m = mAnth) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); g.add(o); return o; };
    b(7, 0.4, 14, 0, -0.2, 2); b(7, 0.4, 9, 0, 4.2, 5.5); b(0.5, 4.6, 9, -3.4, 2, 5.5); b(0.5, 4.6, 9, 3.4, 2, 5.5); b(7, 4.6, 0.5, 0, 2, 10);
    b(0.25, 0.25, 9, -3.1, 3.7, 5.5, mGlow); b(0.25, 0.25, 9, 3.1, 3.7, 5.5, mGlow);
    for (const s of [-1, 1]) b(0.3, 0.3, 5, s * 3.3, 0.2, -2.3, mBone);
    const l = new THREE.PointLight(0x9fd0ff, 30, 30); l.position.set(0, 3.4, 4); g.add(l);
  }

  // ----- guncelleme -----
  W.update = (dt, cam, focus) => {
    W.time += dt; skyU.uTime.value = W.time; windMat.uniforms.uTime.value = W.time;
    sky.position.copy(cam.position);
    for (const m of waterMats) { m.uniforms.uTime.value = W.time; m.uniforms.uFogD.value = scene.fog.density; }
    sun.target.position.copy(focus); sun.position.copy(focus).addScaledVector(SUN, 400);
    W.beacon.material.emissiveIntensity = 2 + 4 * Math.max(0, Math.sin(W.time * 3));
    for (const c of W.cores) { if (c.taken) continue; c.orb.rotation.y += dt * 1.2; c.c1.rotation.y += dt * 0.7; c.c2.rotation.z += dt * 0.5; c.orb.position.y = Math.sin(W.time * 1.7 + c.pos.x) * 0.25; }
    const g = W.gate, tgt = g.open ? 1 : 0;
    g.disc.material.opacity += ((g.open ? 0.18 + 0.06 * Math.sin(W.time * 2) : 0) - g.disc.material.opacity) * Math.min(1, dt * 2);
    g.beam.material.opacity += (tgt * 0.3 - g.beam.material.opacity) * Math.min(1, dt * 2);
    W.gateLamp.material.emissiveIntensity = g.open ? 4 + 2 * Math.sin(W.time * 4) : 0.2;
  };
  return W;
}
