// KAVRAN - arazi: basamakli kanyon yukseklik alani, fotograf dokulu kaya ve kum, carpisma sorgulari
import * as THREE from 'three';
import { POIS, POOLS, BIOMES } from '../config.js';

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
export function fbm(x, z, octaves) {
  let sum = 0, amp = 0.5, freq = 1, norm = 0;
  for (let i = 0; i < octaves; i++) { sum += amp * vnoise(x * freq, z * freq); norm += amp; amp *= 0.5; freq *= 2.03; }
  return sum / norm;
}
export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---------- yukseklik ----------
function terraces(x, z, ridge) { // duz sekiler, dik ve oyuklu duvarlar
  const h = smooth(0.02, 0.22, ridge) * 185 + fbm(x * 0.0042 + 11, z * 0.0042, 3) * 60;
  const step = 26, t = h / step + (fbm(x * 0.009, z * 0.009, 2) - 0.5) * 0.5, floor = Math.floor(t), f = smooth(0.36, 0.64, t - floor);
  const wall = 4 * f * (1 - f), gully = 1 - Math.abs(vnoise(x * 0.035 + 7, z * 0.035) * 2 - 1);
  return (floor + f) * step * 0.9 + h * 0.1 - wall * gully * 9 + (1 - wall) * (fbm(x * 0.05, z * 0.05, 2) - 0.5) * 2.5;
}
function baseHeight(x, z) {
  const w = fbm(x * 0.0011 + 3.1, z * 0.0011 - 7.7, 4);
  return terraces(x, z, Math.abs(w * 2 - 1));
}
// sehir: duz zemin; cevresinde ufku kapatan daglar
export const GROUND = 60, CITY = 1440, PITCH = 120, ROAD = 13, WALK = 18; // yol ekseni araligi, yol ve kaldirim yari genisligi
function rawHeight(x, z) {
  const m = Math.max(Math.abs(x), Math.abs(z));
  if (m < CITY + 30) return GROUND;
  let h = GROUND + smooth(CITY + 30, 1850, m) * (baseHeight(x, z) * 0.75 + 70 + 150 * fbm(x * 0.002 + 5, z * 0.002 + 9, 3));
  h -= smooth(2500, 3600, m) * 170;
  return h;
}

// ---------- yardimci dokular ----------
function noiseTextures() {
  const S = 512, data = new Uint8Array(S * S * 4), H = new Float32Array(S * S);
  const tile = (x, y, per, seed) => {
    const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const w = (a) => ((a % per) + per) % per;
    const a = hash(w(ix) + seed, w(iy) - seed), b = hash(w(ix + 1) + seed, w(iy) - seed), c = hash(w(ix) + seed, w(iy + 1) - seed), d = hash(w(ix + 1) + seed, w(iy + 1) - seed);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  const tfbm = (x, y, per, oct, seed) => { let s = 0, a = 0.5, n = 0; for (let i = 0; i < oct; i++) { s += a * tile(x * per, y * per, per, seed + i * 17); n += a; a *= 0.5; per *= 2; } return s / n; };
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const u = i / S, v = j / S, k = (j * S + i) * 4;
    const r = tfbm(u, v, 4, 6, 3), g = tfbm(u, v, 16, 5, 91), b = 1 - Math.abs(tfbm(u, v, 8, 5, 47) * 2 - 1);
    data[k] = r * 255; data[k + 1] = g * 255; data[k + 2] = Math.pow(b, 1.5) * 255; data[k + 3] = 255;
    H[j * S + i] = g * 0.5 + Math.pow(b, 6) * 0.9;
  }
  const nd = new Uint8Array(S * S * 4);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const at = (a, b) => H[((b + S) % S) * S + ((a + S) % S)];
    const dx = (at(i + 1, j) - at(i - 1, j)) * 14, dy = (at(i, j + 1) - at(i, j - 1)) * 14, l = Math.hypot(dx, dy, 1), k = (j * S + i) * 4;
    nd[k] = (-dx / l * 0.5 + 0.5) * 255; nd[k + 1] = (-dy / l * 0.5 + 0.5) * 255; nd[k + 2] = (1 / l * 0.5 + 0.5) * 255; nd[k + 3] = 255;
  }
  const make = (d) => {
    const tex = new THREE.DataTexture(d, S, S, THREE.RGBAFormat);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.anisotropy = 8; tex.needsUpdate = true;
    return tex;
  };
  return { noise: make(data), normal: make(nd) };
}

// ---------- kaya ve kum malzemesi: uc yonlu izdusum, katman renkleri, pisirilmis golge ----------
function rockMaterial(tex, textures) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });
  const uniforms = {
    uNoise: { value: tex.noise }, uNorm: { value: tex.normal },
    uRockD: { value: textures.rockD }, uRockN: { value: textures.rockN }, uRockM: { value: textures.rockM },
    uSandD: { value: textures.sandD }, uSandN: { value: textures.sandN }, uSandM: { value: textures.sandM },
    uSand: { value: new THREE.Color(0xdcc49c) }, uRockA: { value: new THREE.Color(0xe7d6b6) }, uRockB: { value: new THREE.Color(0xbd8a63) },
    uRockC: { value: new THREE.Color(0x8a664f) }, uTrav: { value: new THREE.Color(0xd6c096) }, uVarnish: { value: new THREE.Color(0x4f3d31) },
    uTime: { value: 0 }, uBio: { value: [new THREE.Vector4(0, 0, 1, 0), new THREE.Vector4(0, 0, 1, 0), new THREE.Vector4(0, 0, 1, 0), new THREE.Vector4(0, 0, 1, 0)] },
  };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos; varying vec3 vWNormal;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 kvP = vec4(transformed, 1.0); vec3 kvN = objectNormal;
        #ifdef USE_INSTANCING
          kvP = instanceMatrix * kvP; kvN = mat3(instanceMatrix) * kvN;
        #endif
        vWPos = (modelMatrix * kvP).xyz; vWNormal = normalize(mat3(modelMatrix) * kvN);`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>
        varying vec3 vWPos; varying vec3 vWNormal;
        uniform sampler2D uNoise, uNorm, uRockD, uRockN, uRockM, uSandD, uSandN, uSandM;
        uniform vec3 uSand, uRockA, uRockB, uRockC, uTrav, uVarnish; uniform float uTime; uniform vec4 uBio[4];
        float kvBio(vec4 b, vec2 p, float n){ return 1.0 - smoothstep(b.z * 0.72, b.z, length(p - b.xy) + (n - 0.5) * b.z * 0.5); }
        vec4 kvTri(sampler2D t, vec3 p, vec3 bw){ return texture2D(t, p.zy) * bw.x + texture2D(t, p.xz) * bw.y + texture2D(t, p.xy) * bw.z; }
        vec3 kvTriN(sampler2D t, vec3 p, vec3 bw){
          vec3 tx = texture2D(t, p.zy).xyz * 2.0 - 1.0, ty = texture2D(t, p.xz).xyz * 2.0 - 1.0, tz = texture2D(t, p.xy).xyz * 2.0 - 1.0;
          return vec3(0.0, tx.y, tx.x) * bw.x + vec3(ty.x, 0.0, ty.y) * bw.y + vec3(tz.x, tz.y, 0.0) * bw.z;
        }`)
      .replace('#include <color_fragment>', `
        vec3 kvWN = normalize(vWNormal);
        vec3 kvBw = pow(abs(kvWN), vec3(6.0)); kvBw /= (kvBw.x + kvBw.y + kvBw.z);
        float kvFar = smoothstep(50.0, 320.0, vFogDepth);
        vec4 nA = texture2D(uNoise, vWPos.xz * 0.0031);
        vec4 nB = kvTri(uNoise, vWPos * 0.045, kvBw);
        float slope = 1.0 - kvWN.y;
        float rockK = smoothstep(0.08, 0.30, slope + (nB.b - 0.5) * 0.14);
        vec3 rockT = mix(kvTri(uRockD, vWPos * 0.06, kvBw).rgb, kvTri(uRockD, vWPos * 0.013, kvBw).rgb, 0.35 + 0.65 * kvFar);
        vec4 rockM = kvTri(uRockM, vWPos * 0.06, kvBw);
        float hh = vWPos.y + (nA.r - 0.5) * 24.0 + (nB.r - 0.5) * 3.0;
        float s1 = texture2D(uNoise, vec2(0.13, hh * 0.0061)).g, s2 = texture2D(uNoise, vec2(0.71, hh * 0.033)).r;
        vec3 band = mix(uRockA, uRockB, smoothstep(0.36, 0.62, s1)); band = mix(band, uRockC, smoothstep(0.60, 0.70, s2) * 0.6);
        float kvLum = dot(rockT, vec3(0.3, 0.5, 0.2));
        vec3 rock = mix(rockT * 1.25, band * (0.35 + kvLum * 2.4), 0.6);
        float streak = texture2D(uNoise, vec2((vWPos.x + vWPos.z) * 0.021, vWPos.y * 0.0025)).b;
        rock = mix(rock, uVarnish * (0.5 + kvLum * 2.0), smoothstep(0.5, 0.85, streak) * smoothstep(0.3, 0.75, slope) * 0.5);
        vec3 sandT = mix(texture2D(uSandD, vWPos.xz * 0.11).rgb, texture2D(uSandD, vWPos.xz * 0.019).rgb, 0.3 + 0.7 * kvFar);
        vec4 sandM = texture2D(uSandM, vWPos.xz * 0.11);
        float kvSl = dot(sandT, vec3(0.3, 0.5, 0.2));
        vec3 sand = mix(sandT * 1.2, uSand * (0.35 + kvSl * 2.2), 0.5) * (0.85 + 0.3 * nA.g);
        vec3 kvCol = mix(sand, rock, rockK);
        // ---- bolgeler: tuz duzlugu, orman vadisi, kukurt golleri, kizil kanyon; yukseklerde kar ----
        float bSalt = kvBio(uBio[0], vWPos.xz, nA.r), bWood = kvBio(uBio[1], vWPos.xz, nA.g), bSulf = kvBio(uBio[2], vWPos.xz, nA.b), bRed = kvBio(uBio[3], vWPos.xz, nA.r);
        float kvG = dot(kvCol, vec3(0.3, 0.5, 0.2));
        float crack = smoothstep(0.035, 0.0, abs(texture2D(uNoise, vWPos.xz * 0.021).b - 0.5)) * (1.0 - kvFar);
        kvCol = mix(kvCol, vec3(0.86, 0.84, 0.8) * (0.55 + kvG * 1.1) * (1.0 - crack * 0.45), bSalt * (1.0 - rockK * 0.55));
        kvCol = mix(kvCol, mix(vec3(0.16, 0.21, 0.09), vec3(0.25, 0.2, 0.12), nB.g) * (0.5 + kvG * 2.2), bWood * (1.0 - rockK * 0.75));
        kvCol = mix(kvCol, mix(vec3(0.62, 0.56, 0.16), vec3(0.34, 0.4, 0.2), nB.r) * (0.5 + kvG * 1.7), bSulf * 0.8);
        kvCol = mix(kvCol, kvCol * vec3(1.28, 0.74, 0.6), bRed * 0.75);
        // ---- sehir zemini: asfalt yol, serit cizgileri, kaldirim, beton parsel ----
        float kvCity = 1.0 - smoothstep(1440.0, 1475.0, max(abs(vWPos.x), abs(vWPos.z)));
        vec2 kvRd = abs(mod(vWPos.xz + 60.0, 120.0) - 60.0); float kvRm = min(kvRd.x, kvRd.y), kvRx = max(kvRd.x, kvRd.y);
        float kvRoad = 1.0 - smoothstep(12.6, 13.0, kvRm), kvWalk = (1.0 - smoothstep(17.6, 18.0, kvRm)) * (1.0 - kvRoad);
        float kvAlong = kvRd.x < kvRd.y ? vWPos.z : vWPos.x;
        float kvDash = (1.0 - smoothstep(0.14, 0.24, kvRm)) * step(0.5, fract(kvAlong / 9.0)) * step(20.0, kvRx);
        float kvEdge = (1.0 - smoothstep(0.1, 0.2, abs(kvRm - 8.6))) * step(20.0, kvRx) * 0.6;
        float kvZebra = step(13.5, kvRx) * step(kvRx, 17.0) * kvRoad * step(0.5, fract((kvRd.x < kvRd.y ? vWPos.x : vWPos.z) / 1.6));
        vec3 kvAsph = vec3(0.075, 0.078, 0.085) * (0.75 + nB.g * 0.5 + nA.r * 0.3);
        kvAsph = mix(kvAsph, vec3(0.72, 0.7, 0.62), clamp(kvDash + kvEdge + kvZebra * 0.8, 0.0, 1.0) * (0.55 + nB.r * 0.45) * (1.0 - kvFar * 0.6));
        vec2 kvTile = abs(fract(vWPos.xz / 2.0) - 0.5);
        vec3 kvPave = vec3(0.4, 0.39, 0.37) * (0.8 + nB.r * 0.35) * (1.0 - step(0.47, max(kvTile.x, kvTile.y)) * 0.25 * (1.0 - kvFar));
        vec3 kvLot = vec3(0.24, 0.245, 0.25) * (0.8 + nB.g * 0.4 + nA.g * 0.2);
        vec3 kvStreet = mix(mix(kvLot, kvPave, kvWalk), kvAsph, kvRoad);
        kvCol = mix(kvCol, kvStreet, kvCity); rockK *= 1.0 - kvCity;
        // kum dalgalari ve cakil: yakinda zemine ayrinti
        float ripple = sin((vWPos.x * 0.8 + vWPos.z * 0.45) * 2.2 + nA.g * 14.0) * 0.5 + 0.5;
        float pebble = smoothstep(0.71, 0.78, texture2D(uNoise, vWPos.xz * 0.37).g);
        kvCol *= 1.0 - (1.0 - rockK) * (1.0 - kvFar) * (1.0 - kvCity) * (ripple * 0.1 * (1.0 - bWood) + pebble * 0.3);
        float snow = smoothstep(221.0, 231.0, vWPos.y + (nB.r - 0.5) * 8.0 + (nA.b - 0.5) * 12.0) * smoothstep(0.42, 0.12, slope);
        kvCol = mix(kvCol, vec3(0.9, 0.93, 0.98) * (0.75 + kvG * 0.5), snow);
        // bulut golgeleri: yavasca kayar
        float cloudSh = smoothstep(0.52, 0.7, texture2D(uNoise, vWPos.xz * 0.00042 + vec2(uTime * 0.0021, uTime * 0.0012)).r);
        kvCol *= 1.0 - cloudSh * 0.3;
        #ifdef USE_COLOR
          kvCol = mix(kvCol, uTrav * (0.2 + mix(kvSl, kvLum, rockK) * 0.95), vColor.r * 0.6);
          kvCol *= mix(0.5, 1.0, vColor.b) * mix(0.6, 1.0, vColor.g);
        #endif
        kvCol *= mix(1.0, mix(sandM.r, rockM.r, rockK), 0.6 * (1.0 - kvFar) * (1.0 - kvCity));
        diffuseColor.rgb = kvCol;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(clamp(mix(sandM.g, rockM.g, rockK), 0.55, 1.0), 0.78 - kvRoad * 0.18, kvCity);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 kvSn = texture2D(uSandN, vWPos.xz * 0.11).xyz * 2.0 - 1.0;
        vec3 kvPn = mix(vec3(kvSn.x, 0.0, kvSn.y) * (1.1 - kvCity * 0.85), kvTriN(uRockN, vWPos * 0.06, kvBw) * 1.5, rockK) * (1.0 - 0.6 * kvFar)
                  + kvTriN(uRockN, vWPos * 0.013, kvBw) * 0.9 * rockK + kvTriN(uNorm, vWPos * 0.006, kvBw) * 0.4 * rockK;
        normal = normalize((viewMatrix * vec4(normalize(kvWN + kvPn), 0.0)).xyz);`)
      .replace('#include <fog_fragment>', `
        float kvMist = (1.0 - exp(-vFogDepth * 0.0007)) * smoothstep(110.0, -10.0, vWPos.y) * 0.1;
        gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, kvMist);
        #include <fog_fragment>`);
  };
  mat.userData.uniforms = uniforms;
  return mat;
}

function gridGeometry(n, half, heightFn, colorFn) {
  const nv = n + 1, cell = half * 2 / n;
  const pos = new Float32Array(nv * nv * 3), col = new Float32Array(nv * nv * 3);
  for (let j = 0; j < nv; j++) for (let i = 0; i < nv; i++) {
    const k = (j * nv + i) * 3, x = -half + i * cell, z = -half + j * cell;
    pos[k] = x; pos[k + 1] = heightFn(x, z, i, j); pos[k + 2] = z;
    const c = colorFn(x, z, i, j); col[k] = c[0]; col[k + 1] = c[1]; col[k + 2] = c[2];
  }
  const idx = new Uint32Array(n * n * 6); let o = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * nv + i, b = a + 1, c = a + nv, d = c + 1; idx[o++] = a; idx[o++] = c; idx[o++] = b; idx[o++] = b; idx[o++] = c; idx[o++] = d; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeVertexNormals();
  return g;
}

export function createTerrain(scene, textures, sunDir) {
  const T = { colliders: [], grid: new Map() };
  const tex = noiseTextures(); T.noiseTex = tex.noise;

  // ----- yukseklik izgarasi -----
  const HALF = 1900, N = 512, CELL = HALF * 2 / N, NV = N + 1, H = new Float32Array(NV * NV);
  for (let j = 0; j < NV; j++) for (let i = 0; i < NV; i++) H[j * NV + i] = rawHeight(-HALF + i * CELL, -HALF + j * CELL);
  T.heightAt = (x, z) => {
    if (x <= -HALF || x >= HALF || z <= -HALF || z >= HALF) return rawHeight(x, z);
    const gx = (x + HALF) / CELL, gz = (z + HALF) / CELL, i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, k = j * NV + i;
    const a = H[k], b = H[k + 1], c = H[k + NV], d = H[k + NV + 1];
    return fx + fz <= 1 ? a + (b - a) * fx + (c - a) * fz : d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
  };
  const tmpN = new THREE.Vector3();
  T.normalAt = (x, z, out = tmpN) => { const e = 3; return out.set(T.heightAt(x - e, z) - T.heightAt(x + e, z), 2 * e, T.heightAt(x, z - e) - T.heightAt(x, z + e)).normalize(); };
  T.waterAt = (x, z) => { for (const p of POOLS) if (Math.hypot(x - p.x, z - p.z) < p.r) return p.y - 0.6; return -1e9; };
  T.groundAt = (x, z) => Math.max(T.heightAt(x, z), T.waterAt(x, z)); // yuruyen ve dusen her sey icin zemin
  for (const p of POIS) p.y = T.heightAt(p.x, p.z);

  // ----- orgu: kose renkleri (traverten, ortam golgesi, gunes golgesi) pisirilir -----
  const material = rockMaterial(tex, textures); T.material = material;
  const hg = (i, j) => H[Math.min(N, Math.max(0, j)) * NV + Math.min(N, Math.max(0, i))];
  const near = gridGeometry(N, HALF, (x, z, i, j) => H[j * NV + i], (x, z, i, j) => {
    const h = H[j * NV + i];
    let trav = 0; for (const p of POOLS) trav = Math.max(trav, 1 - smooth(p.r + 4, p.r + 48, Math.hypot(x - p.x, z - p.z)));
    const lap = (hg(i - 2, j) + hg(i + 2, j) + hg(i, j - 2) + hg(i, j + 2)) / 4 - h, ao = clamp(0.8 - lap * 0.035, 0, 1);
    let vis = 1;
    for (let t = 14; t < 700 && vis > 0; t += 14 + t * 0.06) {
      const px = x + sunDir.x * t, pz = z + sunDir.z * t;
      if (Math.abs(px) >= HALF || Math.abs(pz) >= HALF) break;
      vis = Math.min(vis, (h + 1.5 + sunDir.y * t - T.heightAt(px, pz)) / (t * 0.09) + 0.2);
    }
    return [trav, ao, Math.max(0, vis)];
  });
  const mesh = new THREE.Mesh(near, material); mesh.receiveShadow = true; mesh.frustumCulled = false; scene.add(mesh);
  // ufuk: dusuk ayrintili dis halka
  const far = gridGeometry(118, 5900, (x, z) => (Math.max(Math.abs(x), Math.abs(z)) < HALF - 1 ? -400 : rawHeight(x, z)), () => [0, 0.85, 0.9]);
  const farMesh = new THREE.Mesh(far, material); farMesh.frustumCulled = false; scene.add(farMesh);

  // ----- carpisma: yapilar ve buyuk kayalar silindir olarak tutulur -----
  T.addCollider = (x, z, r, base, top) => {
    const c = { x, z, r, base, top }; T.colliders.push(c);
    for (let a = Math.floor((x - r) / 100); a <= Math.floor((x + r) / 100); a++) for (let b = Math.floor((z - r) / 100); b <= Math.floor((z + r) / 100); b++) {
      const k = a * 1000 + b; if (!T.grid.has(k)) T.grid.set(k, []); T.grid.get(k).push(c);
    }
    return c;
  };
  // kutu: binalar. Eksenlere hizali; roof: ustune inilen yukseklik
  T.addBox = (x, z, hx, hz, base, top) => {
    const c = { x, z, r: Math.hypot(hx, hz), hx, hz, base, top, roof: top + 0.4, box: true }; T.colliders.push(c);
    for (let a = Math.floor((x - hx - 2) / 100); a <= Math.floor((x + hx + 2) / 100); a++) for (let b = Math.floor((z - hz - 2) / 100); b <= Math.floor((z + hz + 2) / 100); b++) {
      const k = a * 1000 + b; if (!T.grid.has(k)) T.grid.set(k, []); T.grid.get(k).push(c);
    }
    return c;
  };
  T.cell = (x, z) => T.grid.get(Math.floor(x / 100) * 1000 + Math.floor(z / 100));
  T.hitCollider = (x, y, z, r = 0) => {
    const list = T.cell(x, z); if (!list) return null;
    for (const c of list) {
      if (y > c.top || y < c.base - 3) continue; const dx = x - c.x, dz = z - c.z;
      if (c.box) { if (Math.abs(dx) < c.hx + r && Math.abs(dz) < c.hz + r && (!c.test || c.test(x, y, z, r))) return c; continue; } // test: ici acilmis bina (duvar, doseme, kolon)
      const rr = c.r + r; if (dx * dx + dz * dz < rr * rr) return c;
    }
    return null;
  };
  T.removeCollider = (c) => { T.colliders = T.colliders.filter((o) => o !== c); for (const list of T.grid.values()) { const i = list.indexOf(c); if (i >= 0) list.splice(i, 1); } };
  // platformlar: ustune inilebilen duz tepeler (yuzen adalar, kuleler)
  T.platforms = [];
  T.addPlatform = (x, z, r, y) => { const p = { x, z, r, y }; T.platforms.push(p); return p; };
  T.floorAt = (x, y, z) => {
    let g = T.groundAt(x, z);
    const list = T.cell(x, z);
    if (list) for (const c of list) { if (!c.box || Math.abs(x - c.x) >= c.hx || Math.abs(z - c.z) >= c.hz) continue; if (c.roof > g && y >= c.roof - 2.5) g = c.roof; else if (c.floor) { const f = c.floor(x, y, z); if (f > g) g = f; } }
    for (const p of T.platforms) { if (y < p.y - 2.5 || p.y < g) continue; const dx = x - p.x, dz = z - p.z; if (dx * dx + dz * dz < p.r * p.r) g = p.y; }
    return g;
  };
  T.solid = (x, y, z) => y < T.heightAt(x, z) || !!T.hitCollider(x, y, z);
  // isin: once kaba adim, sonra ikiye bolerek carpma uzakligi; carpmazsa -1
  T.inOpen = (x, y, z) => { const list = T.cell(x, z); if (list) for (const c of list) if (c.test && y < c.top + 1 && y > c.base - 1 && Math.abs(x - c.x) < c.hx + 1 && Math.abs(z - c.z) < c.hz + 1) return true; return false; };
  T.rayHit = (o, d, max) => { // ici acilmis binada ince adim: duvar ve doseme atlanmasin
    let t = 0, step = 2.5, fine = false, wasIn = false;
    while (t < max) {
      const st = fine ? 0.35 : step; t += st; if (!fine && t > 80) step = 6;
      const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t;
      if (!fine) { if (T.inOpen(x, y, z)) { t -= st; fine = true; wasIn = false; continue; } }
      else if (T.inOpen(x, y, z)) wasIn = true; else if (wasIn) fine = false;
      if (T.solid(x, y, z)) {
        let a = t - st, b = t;
        for (let i = 0; i < 6; i++) { const m = (a + b) / 2; if (T.solid(o.x + d.x * m, o.y + d.y * m, o.z + d.z * m)) b = m; else a = m; }
        return a;
      }
    }
    return -1;
  };
  return T;
}
