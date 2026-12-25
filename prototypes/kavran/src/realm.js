// KAVRAN - dunyanin yapisi: bolgeler, bulut denizi ve yuzen adalar, kaburga gecitleri, simge yapilar,
// selaleler ve dereler, su yuzeyi, uzak gok cisimleri
import * as THREE from 'three';
import { POIS, POOLS, WINDS, BIOMES } from '../config.js';
import { fbm, rng, smooth, clamp } from './terrain.js';
import { SUN_DIR } from './sky.js';
import { addChunked } from './chunks.js';

const V3 = THREE.Vector3;

// ---- ortak geometri yardimcilari (frontier.js de kullanir) ----
export function colored(geo, fn) {
  const p = geo.attributes.position, c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) c.set(fn(p.getX(i), p.getY(i), p.getZ(i)), i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3)); return geo;
}
export const rocky = (geo) => colored(geo, () => [0, 0.9, 1]); // arazi malzemesi icin kose rengi
export function join(parts) { // [geometri, matris] -> tek geometri (konum, normal, renk)
  let n = 0; const gs = parts.map(([g, m]) => { const q = g.index ? g.toNonIndexed() : g.clone(); if (m) q.applyMatrix4(m); n += q.attributes.position.count; return q; });
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3); let o = 0;
  for (const q of gs) { pos.set(q.attributes.position.array, o * 3); nor.set(q.attributes.normal.array, o * 3); if (q.attributes.color) col.set(q.attributes.color.array, o * 3); else col.fill(1, o * 3, (o + q.attributes.position.count) * 3); o += q.attributes.position.count; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
}
export const at = (x, y, z, sx = 1, sy = sx, sz = sx, ry = 0, rx = 0, rz = 0) => new THREE.Matrix4().compose(new V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new V3(sx, sy, sz));
export function blob(detail, amp, seed, squash = 1) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), d = 1 + (fbm(x * 1.9 + seed + y, z * 1.9 - seed + y, 3) - 0.5) * amp; p.setXYZ(i, x * d, y * d * squash, z * d); }
  g.computeVertexNormals(); return g;
}
export const biomeWeight = (b, x, z) => 1 - smooth(b.r * 0.72, b.r, Math.hypot(x - b.x, z - b.z));
export function biomeAt(x, z) { let best = null, w = 0.45; for (const b of BIOMES) { const k = biomeWeight(b, x, z); if (k > w) { w = k; best = b; } } return best; }

export function createRealm(G, shadows, density = 1) {
  const scene = G.scene, T = G.terrain, rand = rng(90210), dummy = new THREE.Object3D();
  const R = { landmarks: [], islands: [], tunnels: [], falls: [], secrets: [], sulfur: [], biome: null };
  const U = T.material.userData.uniforms, timeU = { value: 0 }, fogU = { value: scene.fog.color }, lightU = { value: 1 };
  BIOMES.forEach((b, i) => U.uBio.value[i].set(b.x, b.z, b.r, 0));
  const clear = (x, z, m = 0) => POIS.every((p) => Math.hypot(x - p.x, z - p.z) > p.r1 + m) && POOLS.every((p) => Math.hypot(x - p.x, z - p.z) > p.r + 4 + m) && WINDS.every((p) => Math.hypot(x - p.x, z - p.z) > p.r + m);
  const flat = (x, z, min) => T.normalAt(x, z).y > min;
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x3d4349, roughness: 0.55, metalness: 0.8 });
  const rust = new THREE.MeshStandardMaterial({ color: 0x7d452f, roughness: 0.72, metalness: 0.5 });
  const bone = new THREE.MeshStandardMaterial({ color: 0xd9d0bd, roughness: 0.85, metalness: 0 });
  const amber = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.3, 0.5), toneMapped: false });
  const cyan = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 1.6, 2.2), toneMapped: false });
  const add = (geo, material, x, y, z, cast = true) => { const m = new THREE.Mesh(geo, material); m.position.set(x, y, z); m.castShadow = shadows && cast; m.receiveShadow = true; scene.add(m); return m; };
  function scatter(geo, material, count, accept, place, cast = true, far = Infinity) {
    count = Math.round(count * density);
    const list = []; let n = 0;
    for (let tries = 0; n < count && tries < count * 10; tries++) { const p = accept(); if (!p) continue; place(p[0], T.heightAt(p[0], p[1]), p[1]); dummy.updateMatrix(); list.push(dummy.matrix.clone()); n++; }
    addChunked(scene, geo, material, list, shadows && cast, far < 1000 ? 250 : 500, far); return n;
  }
  const inBiome = (b, k = 0.9) => () => { const a = rand() * 6.28, d = Math.sqrt(rand()) * b.r * k, x = b.x + Math.cos(a) * d, z = b.z + Math.sin(a) * d; return [x, z]; };

  // ---------- akan su malzemesi: selale, dere, adalardan dokulen su ----------
  const flowMat = (speed, stretch, alpha) => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uNoise: { value: T.noiseTex }, uTime: timeU, uFog: fogU, uLight: lightU, uSpeed: { value: speed }, uStretch: { value: stretch }, uAlpha: { value: alpha } },
    vertexShader: 'varying vec2 vUv; varying float vD; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }',
    fragmentShader: `uniform sampler2D uNoise; uniform float uTime, uSpeed, uStretch, uAlpha, uLight; uniform vec3 uFog; varying vec2 vUv; varying float vD;
      void main(){
        float n = texture2D(uNoise, vec2(vUv.x * 0.6, vUv.y * uStretch + uTime * uSpeed)).g, m = texture2D(uNoise, vec2(vUv.x * 1.7 + 0.3, vUv.y * uStretch * 2.3 + uTime * uSpeed * 1.6)).r;
        float a = smoothstep(0.3, 0.75, n * 0.6 + m * 0.55), edge = smoothstep(0.0, 0.2, vUv.x) * smoothstep(1.0, 0.8, vUv.x);
        vec3 c = mix(vec3(0.3, 0.55, 0.62), vec3(0.95, 0.98, 1.0), a) * (0.25 + 0.75 * uLight);
        float f = 1.0 - exp(-vD * vD * 0.00000005);
        gl_FragColor = vec4(mix(c, uFog, f), (0.4 + a * 0.55) * edge * uAlpha * smoothstep(0.0, 0.04, vUv.y));
      }`,
  });
  const fallMat = flowMat(0.55, 0.9, 0.95), riverMat = flowMat(-0.22, 5, 0.85), veilMat = flowMat(0.45, 0.6, 0.6);

  // ---------- su yuzeyi: dalgacik, kiyi kopugu ----------
  if (G.waterMat) {
    G.waterMat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = timeU;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 kvW; varying vec2 kvUv;').replace('#include <begin_vertex>', '#include <begin_vertex>\n kvW = (modelMatrix * vec4(transformed, 1.0)).xyz; kvUv = uv;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 kvW; varying vec2 kvUv; uniform float uTime;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          float kvE = length(kvUv - 0.5) * 2.0 + sin(atan(kvUv.y - 0.5, kvUv.x - 0.5) * 9.0 + uTime * 0.8) * 0.012;
          float kvFoam = smoothstep(0.86, 0.95, kvE) * (0.6 + 0.4 * sin(kvE * 90.0 - uTime * 2.4));
          diffuseColor.rgb = mix(diffuseColor.rgb * mix(0.75, 1.25, smoothstep(0.2, 0.9, kvE)), vec3(0.92, 0.97, 0.96), kvFoam * 0.75); diffuseColor.a = mix(diffuseColor.a, 0.97, kvFoam);`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          vec2 kvQ = kvW.xz * 0.42; float kvT = uTime;
          vec3 kvR = vec3(sin(kvQ.x * 1.7 + kvT * 1.3) + sin(kvQ.y * 2.3 - kvT * 1.1 + kvQ.x) + sin(kvQ.x * 5.1 - kvT * 2.2) * 0.5, 0.0, cos(kvQ.y * 1.9 + kvT * 1.2) + sin(kvQ.x * 2.1 + kvT * 0.9) + cos(kvQ.y * 4.7 + kvT * 1.9) * 0.5);
          normal = normalize(normal + (viewMatrix * vec4(kvR * 0.045, 0.0)).xyz);`);
    };
    G.waterMat.roughness = 0.04; G.waterMat.envMapIntensity = 2.2; G.waterMat.needsUpdate = true;
  }

  // ---------- bulut denizi: iki katman; ustunde yuzen adalar ----------
  const CLOUD_Y = 318;
  const cloudMat = (shift, alpha) => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uNoise: { value: T.noiseTex }, uTime: timeU, uFog: fogU, uLight: lightU, uShift: { value: shift }, uAlpha: { value: alpha }, uCam: { value: new V3() } },
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform sampler2D uNoise; uniform float uTime, uShift, uAlpha, uLight; uniform vec3 uFog, uCam; varying vec3 vW;
      void main(){
        vec2 p = vW.xz * 0.00021 + vec2(uTime * 0.0016 + uShift, uTime * 0.0009);
        float n = texture2D(uNoise, p).r * 0.62 + texture2D(uNoise, p * 3.7 + uShift).g * 0.28 + texture2D(uNoise, p * 11.0).r * 0.1;
        float a = smoothstep(0.47, 0.66, n);
        float d = distance(vW, uCam), near = smoothstep(18.0, 110.0, d) * smoothstep(4.0, 34.0, abs(uCam.y - vW.y)), far = 1.0 - smoothstep(5200.0, 8800.0, d);
        vec3 c = mix(vec3(0.72, 0.74, 0.8), vec3(1.0, 0.99, 0.96), smoothstep(0.5, 0.85, n)) * (0.2 + 0.8 * uLight);
        gl_FragColor = vec4(mix(c, uFog, smoothstep(1500.0, 7000.0, d) * 0.75), a * uAlpha * near * far);
      }`,
  });
  const clouds = [cloudMat(0, 0.86), cloudMat(0.37, 0.6)].map((m, i) => { const mesh = new THREE.Mesh(new THREE.PlaneGeometry(18000, 18000).rotateX(-Math.PI / 2), m); mesh.position.y = CLOUD_Y + i * 26; mesh.frustumCulled = false; mesh.renderOrder = 5; scene.add(mesh); return mesh; });
  R.cloudY = CLOUD_Y;

  // yuzen adalar: duz, otlu tepe; altta sarkan kaya; kenarindan su dokulur
  {
    const rockGeo = (() => { const g = new THREE.IcosahedronGeometry(1, 3), p = g.attributes.position; for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const rad = Math.hypot(x, z), n = fbm(x * 2.3 + 4, z * 2.3 + y * 2, 3); if (y > 0) y = 0.085 * (1 - smooth(0.8, 1, rad)); else { const k = 1 - 0.72 * Math.pow(-y, 0.8); x *= k * (0.8 + n * 0.5); z *= k * (0.8 + n * 0.5); y *= 1.1 + n * 0.7; } p.setXYZ(i, x, y, z); } g.computeVertexNormals(); return rocky(g); })();
    const capGeo = colored(new THREE.CylinderGeometry(0.9, 0.97, 0.03, 40, 1), (x, y, z) => { const k = 0.6 + fbm(x * 5, z * 5, 2) * 0.7; return [0.2 * k, 0.3 * k, 0.11 * k]; });
    const pine = join([[colored(new THREE.CylinderGeometry(0.1, 0.22, 2.2, 6), () => [0.16, 0.11, 0.08]), at(0, 1.1, 0)], ...[[1.5, 2.6, 2.6], [1.15, 2.3, 4.1], [0.75, 2, 5.5]].map(([r, h, y]) => [colored(new THREE.ConeGeometry(r, h, 7, 2), (px, py) => { const k = 0.45 + 0.55 * clamp((py + h / 2) / h, 0, 1); return [0.07 * k + 0.02, 0.16 * k + 0.03, 0.07 * k + 0.02]; }), at(0, y, 0)])]);
    R.pineGeo = pine; R.plantMat = mat;
    const spots = [[-520, 560, 400, 46], [-260, -420, 452, 60], [330, 60, 420, 38], [620, 720, 470, 54], [900, -480, 440, 44], [-860, -420, 500, 50], [60, -980, 410, 42], [-80, 980, 480, 66], [1120, 220, 520, 40], [-1180, 180, 430, 36]];
    const trees = new THREE.InstancedMesh(pine, mat, spots.length * 9); trees.castShadow = shadows; trees.frustumCulled = false; let tn = 0;
    for (const [x, z, y, r] of spots) {
      const top = y + r * 0.085, rock = add(rockGeo, T.material, x, y, z); rock.scale.setScalar(r); rock.rotation.y = rand() * 6.28;
      const cap = add(capGeo, mat, x, top + 0.2, z, false); cap.scale.set(r, 6, r);
      T.addPlatform(x, z, r * 0.84, top + 0.3); T.addCollider(x, z, r * 0.78, y - r * 0.9, top - 1.4);
      for (let i = 0; i < 9; i++) { const a = rand() * 6.28, d = (0.3 + rand() * 0.45) * r, s = 0.9 + rand() * 1.3; dummy.position.set(x + Math.cos(a) * d, top, z + Math.sin(a) * d); dummy.rotation.set(0, rand() * 6.28, 0); dummy.scale.setScalar(s); dummy.updateMatrix(); trees.setMatrixAt(tn++, dummy.matrix); }
      const va = rand() * 6.28, veil = add(new THREE.PlaneGeometry(r * 0.22, 120, 1, 6), veilMat, x + Math.cos(va) * r * 0.86, top - 60, z + Math.sin(va) * r * 0.86, false); veil.rotation.y = -va + Math.PI / 2;
      const crystal = add(new THREE.OctahedronGeometry(1.6, 0), cyan, x, top + 3.2, z, false); crystal.scale.y = 1.9;
      R.islands.push({ x, z, y: top + 0.3, r, crystal });
      R.secrets.push({ pos: new V3(x + Math.cos(va + 2) * r * 0.4, top + 1.6, z + Math.sin(va + 2) * r * 0.4), kind: 'ada' });
    }
    scene.add(trees);
  }

  // ---------- kaburga gecitleri: dev iskeletlerin altindan ucularak gecilir ----------
  {
    const ribGeo = new THREE.TorusGeometry(14, 1.5, 7, 22, Math.PI), spineGeo = new THREE.CylinderGeometry(2.1, 2.1, 1, 8).rotateX(Math.PI / 2);
    const skullGeo = (() => { const g = blob(3, 0.25, 6.6, 0.8); g.scale(1, 1, 1.25); return g; })();
    let made = 0;
    for (let tries = 0; made < 3 && tries < 900; tries++) {
      const x = (rand() * 2 - 1) * 1250, z = (rand() * 2 - 1) * 1250, a = rand() * Math.PI, dx = Math.sin(a), dz = Math.cos(a), len = 170;
      let ok = clear(x, z, 60) && R.tunnels.every((t) => Math.hypot(t.x - x, t.z - z) > 700), h0 = T.heightAt(x, z);
      for (let s = -len / 2; ok && s <= len / 2; s += 17) { const px = x + dx * s, pz = z + dz * s; if (Math.abs(T.heightAt(px, pz) - h0) > 5 || !clear(px, pz, 20) || Math.abs(T.heightAt(px - dz * 15, pz + dx * 15) - h0) > 7 || Math.abs(T.heightAt(px + dz * 15, pz - dx * 15) - h0) > 7) ok = false; }
      if (!ok) continue;
      const n = 11;
      for (let i = 0; i < n; i++) {
        const s = -len / 2 + i * (len / (n - 1)), px = x + dx * s, pz = z + dz * s, y = T.heightAt(px, pz), k = 0.72 + 0.28 * Math.sin(i / (n - 1) * Math.PI);
        const rib = add(ribGeo, bone, px, y - 1, pz); rib.rotation.y = a; rib.scale.set(k, k * 1.05, 1);
        for (const side of [-1, 1]) T.addCollider(px - dz * 14 * k * side, pz + dx * 14 * k * side, 2, y - 3, y + 9 * k);
        T.addCollider(px, pz, 4, y + 12.5 * k, y + 17 * k);
      }
      const spine = add(spineGeo, bone, x, h0 + 14.2, z); spine.rotation.y = a; spine.scale.z = len + 16;
      const skull = add(skullGeo, bone, x + dx * (len / 2 + 15), T.heightAt(x + dx * (len / 2 + 15), z + dz * (len / 2 + 15)) + 9, z + dz * (len / 2 + 15)); skull.rotation.y = a; skull.scale.setScalar(10);
      T.addCollider(skull.position.x, skull.position.z, 9, skull.position.y - 12, skull.position.y + 9);
      for (const e of [-1, 1]) { const eye = add(new THREE.SphereGeometry(1.5, 10, 8), cyan, skull.position.x + dx * 9.5 - dz * 3.6 * e, skull.position.y + 1.8, skull.position.z + dz * 9.5 + dx * 3.6 * e, false); eye.scale.z = 0.5; }
      const A = new V3(x - dx * len / 2, h0 + 6, z - dz * len / 2), B = new V3(x + dx * len / 2, h0 + 6, z + dz * len / 2);
      R.tunnels.push({ x, z, a: A, b: B, mid: new V3(x, h0 + 5, z) }); R.secrets.push({ pos: new V3(x, h0 + 1.6, z), kind: 'iskelet' });
      R.landmarks.push({ name: 'Kaburga Geçidi', x, z, y: h0 + 20 }); made++;
    }
  }

  // ---------- simge yapilar ----------
  { // Kirik Kule: her yerden gorunur; ortasinda halka seki, tepesinde gizli kayit
    const x = 120, z = -520, y = T.heightAt(x, z) - 4, H = 330;
    const parts = []; let r = 21, yy = 0;
    for (let i = 0; i < 7; i++) { const h = H / 7, r2 = r * 0.9; parts.push([new THREE.CylinderGeometry(r2, r, h, 14, 1), at(0, yy + h / 2, 0)]); parts.push([new THREE.CylinderGeometry(r + 1.6, r + 1.6, 2.2, 14), at(0, yy + 1.1, 0)]); r = r2; yy += h; }
    parts.push([new THREE.CylinderGeometry(r * 0.9, r, 46, 14, 1, true, 0.4, 3.9), at(0, yy + 23, 0)]); parts.push([new THREE.CylinderGeometry(34, 30, 3, 20), at(0, 190, 0)]);
    add(join(parts.map(([g, m]) => [colored(g, () => [1, 1, 1]), m])), metal, x, y, z);
    for (let i = 0; i < 36; i++) { const a = (i % 6) * 1.047 + Math.floor(i / 6) * 0.3, hy = 24 + Math.floor(i / 6) * 50 + (i % 3) * 7, rr = 21 * Math.pow(0.9, hy / (H / 7)) + 0.15; const w = add(new THREE.BoxGeometry(1.2, 7, 0.5), amber, x + Math.cos(a) * rr, y + hy, z + Math.sin(a) * rr, false); w.rotation.y = -a + Math.PI / 2; }
    const beacon = add(new THREE.SphereGeometry(3, 12, 10), amber, x, y + H + 8, z, false);
    T.addCollider(x, z, 20, y - 5, y + H - 2); T.addPlatform(x, z, 33, y + 191.6); T.addPlatform(x, z, 9.5, y + H + 0.2);
    R.landmarks.push({ name: 'Kırık Kule', x, z, y: y + H + 20, big: true }); R.secrets.push({ pos: new V3(x, y + H + 1.8, z), kind: 'kule' }); R.tower = { x, z, y: y + H, beacon };
  }
  { // Dev gemi enkazi: ikiye bolunmus govde; yarigin icinden ucularak gecilir
    const x = 430, z = 190, y = T.heightAt(x, z), a = 0.7, dx = Math.sin(a), dz = Math.cos(a);
    const hull = (len) => colored(new THREE.CapsuleGeometry(24, len, 6, 18).rotateX(Math.PI / 2), () => [1, 1, 1]);
    const front = add(hull(120), rust, x + dx * 105, y + 6, z + dz * 105); front.rotation.set(-0.1, a, 0.22); front.scale.set(1, 0.8, 1);
    const back = add(hull(90), rust, x - dx * 95, y + 2, z - dz * 95); back.rotation.set(0.08, a + 0.12, -0.3); back.scale.set(1, 0.8, 1);
    for (let i = 0; i < 6; i++) { const s = -30 + i * 12, rib = add(new THREE.TorusGeometry(23, 1.3, 6, 18, Math.PI), metal, x + dx * s, y + 1, z + dz * s); rib.rotation.y = a; rib.rotation.z = (rand() - 0.5) * 0.2; }
    const fin = add(new THREE.BoxGeometry(3, 46, 30), rust, x - dx * 150, y + 30, z - dz * 150); fin.rotation.set(0.25, a, -0.3);
    for (const e of [-1, 1]) { const eng = add(new THREE.CylinderGeometry(9, 12, 40, 14).rotateX(Math.PI / 2), metal, x - dx * 165 - dz * 22 * e, y + 10, z - dz * 165 + dx * 22 * e); eng.rotation.y = a + 0.12; const glow = add(new THREE.CircleGeometry(8, 14), amber, x - dx * 186 - dz * 22 * e, y + 10, z - dz * 186 + dx * 22 * e, false); glow.rotation.y = a + Math.PI + 0.12; }
    for (let s = 45; s <= 185; s += 20) T.addCollider(x + dx * s, z + dz * s, 21, y - 6, y + 25);
    for (let s = 50; s <= 160; s += 20) T.addCollider(x - dx * s, z - dz * s, 21, y - 6, y + 21);
    G.scenery.arches.push({ pos: new V3(x, y + 13, z), normal: new V3(-dz, 0, dx), r: 22, cool: 0 });
    R.landmarks.push({ name: 'Gemi Enkazı', x, z, y: y + 45, big: true }); R.secrets.push({ pos: new V3(x + dx * 12, y + 1.6, z + dz * 12), kind: 'enkaz' });
  }
  { // Tas Kopru: dogal kemer; altindan gecmek kemer gecisi sayilir
    const x = -150, z = 790, a = 1.9, y = Math.min(T.heightAt(x + Math.sin(a) * 95, z + Math.cos(a) * 95), T.heightAt(x - Math.sin(a) * 95, z - Math.cos(a) * 95)) - 6;
    const g = rocky(new THREE.TorusGeometry(95, 13, 10, 40, Math.PI)); { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const px = p.getX(i), py = p.getY(i), pz = p.getZ(i), k = 1 + (fbm(px * 0.05 + 3, py * 0.05 + pz * 0.08, 3) - 0.5) * 0.3; p.setXYZ(i, px * k, py * k * 0.78, pz * k * 1.5); } g.computeVertexNormals(); }
    const m = add(g, T.material, x, y, z); m.rotation.y = a - Math.PI / 2;
    const dx = Math.sin(a), dz = Math.cos(a);
    for (let s = -60; s <= 60; s += 20) { const top = y + Math.sqrt(Math.max(0, 95 * 95 - s * s)) * 0.78; T.addCollider(x + dx * s, z + dz * s, 15, top - 13, top + 12); }
    for (const e of [-1, 1]) T.addCollider(x + dx * 95 * e, z + dz * 95 * e, 16, y - 10, y + 36);
    T.addPlatform(x, z, 16, y + 95 * 0.78 + 11);
    G.scenery.arches.push({ pos: new V3(x, y + 34, z), normal: new V3(dz, 0, -dx), r: 44, cool: 0 });
    R.landmarks.push({ name: 'Taş Köprü', x, z, y: y + 95, big: true }); R.secrets.push({ pos: new V3(x, y + 95 * 0.78 + 12.6, z), kind: 'kopru' });
  }
  { // Dev Ruzgar Carki: firtinada hizlanir; gobeginin halkasindan gecilebilir
    const x = 520, z = -250, y = T.heightAt(x, z) - 3, a = 0.4;
    add(new THREE.CylinderGeometry(4, 9, 170, 12).translate(0, 85, 0), metal, x, y, z);
    const hub = new THREE.Group(); hub.position.set(x + Math.sin(a) * 12, y + 170, z + Math.cos(a) * 12); hub.rotation.y = a; scene.add(hub);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(20, 2.2, 8, 28), rust); hub.add(ring);
    for (let i = 0; i < 5; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(7, 96, 1.2).translate(0, 70, 0), metal); b.rotation.z = i * Math.PI * 2 / 5; b.castShadow = shadows; hub.add(b); const tip = new THREE.Mesh(new THREE.BoxGeometry(7.4, 4, 1.4).translate(0, 116, 0), amber); tip.rotation.z = b.rotation.z; hub.add(tip); }
    add(new THREE.BoxGeometry(9, 9, 22), rust, x, y + 170, z).rotation.y = a;
    T.addCollider(x, z, 8, y - 5, y + 176);
    G.scenery.arches.push({ pos: hub.position.clone(), normal: new V3(Math.sin(a), 0, Math.cos(a)), r: 17, cool: 0 });
    R.landmarks.push({ name: 'Dev Rüzgâr Çarkı', x, z, y: y + 300, big: true }); R.wheel = hub;
  }

  // ---------- selaleler ve dereler ----------
  {
    const dirs = []; for (let i = 0; i < 12; i++) dirs.push([Math.sin(i * Math.PI / 6), Math.cos(i * Math.PI / 6)]);
    for (let tries = 0; R.falls.length < 10 && tries < 12000; tries++) {
      const x = (rand() * 2 - 1) * 1350, z = (rand() * 2 - 1) * 1350; if (!clear(x, z, 30) || !flat(x, z, 0.93)) continue;
      const h0 = T.heightAt(x, z); if (R.falls.some((f) => Math.hypot(f.x - x, f.z - z) < 380)) continue;
      let best = null; for (const d of dirs) { const drop = h0 - T.heightAt(x + d[0] * 26, z + d[1] * 26); if (drop > 42 && T.heightAt(x + d[0] * 9, z + d[1] * 9) > h0 - 8 && (!best || drop > best.drop)) best = { d, drop }; }
      if (!best) continue;
      const [dx, dz] = best.d; let e = 9; while (e < 30 && T.heightAt(x + dx * e, z + dz * e) > h0 - 6) e += 1.5; // ucurumun kenari
      const fx = x + dx * (e + 4), fz = z + dz * (e + 4), hb = T.heightAt(x + dx * (e + 12), z + dz * (e + 12)), height = h0 - hb + 1;
      const sheet = add(new THREE.PlaneGeometry(11, height, 1, 10), fallMat, fx, hb + height / 2 - 0.5, fz, false); sheet.rotation.y = Math.atan2(dx, dz); sheet.renderOrder = 4;
      const feed = add(new THREE.PlaneGeometry(9, e + 16, 1, 4).rotateX(-Math.PI / 2), riverMat, x + dx * (e / 2 - 6), h0 + 0.35, z + dz * (e / 2 - 6), false); feed.rotation.y = Math.atan2(dx, dz) + Math.PI;
      const base = new V3(x + dx * (e + 9), hb + 0.4, z + dz * (e + 9));
      R.falls.push({ x, z, base, height, dx, dz }); R.secrets.push({ pos: new V3(x + dx * (e + 0.5), hb + 2, z + dz * (e + 0.5)), kind: 'selale' });
      // dere: en dik inisi izler
      const pts = [base.clone()]; let px = base.x, pz = base.z, ph = hb;
      for (let i = 0; i < 60; i++) { let lo = ph - 0.03, nx = 0, nz = 0; for (const d of dirs) { const h = T.heightAt(px + d[0] * 8, pz + d[1] * 8); if (h < lo) { lo = h; nx = px + d[0] * 8; nz = pz + d[1] * 8; } } if (!nx || T.waterAt(nx, nz) > -1e8) break; px = nx; pz = nz; ph = lo; pts.push(new V3(px, ph, pz)); }
      if (pts.length > 3) {
        const n = pts.length, pos = new Float32Array(n * 6), uv = new Float32Array(n * 4), idx = [];
        for (let i = 0; i < n; i++) { const p = pts[i], q = pts[Math.min(n - 1, i + 1)], o = pts[Math.max(0, i - 1)], tx = q.x - o.x, tz = q.z - o.z, l = Math.hypot(tx, tz) || 1, w = 3.2 * (1 - i / n * 0.5);
          for (let s = 0; s < 2; s++) { const sx = p.x + (s ? 1 : -1) * (-tz / l) * w, sz = p.z + (s ? 1 : -1) * (tx / l) * w; pos.set([sx, Math.max(T.heightAt(sx, sz), p.y) + 0.3, sz], i * 6 + s * 3); uv.set([s, i / n], i * 4 + s * 2); }
          if (i < n - 1) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
        const m = new THREE.Mesh(g, riverMat); m.frustumCulled = false; m.renderOrder = 3; scene.add(m);
      }
    }
  }

  // ---------- bolge ortusu ----------
  { // tuz: beyaz tuz dikenleri
    const b = BIOMES[0], geo = colored(new THREE.ConeGeometry(0.5, 2.4, 5).translate(0, 1.1, 0), (x, y) => { const k = 0.7 + y * 0.12; return [0.9 * k, 0.9 * k, 0.88 * k]; });
    scatter(geo, mat, 900, () => { const p = inBiome(b, 0.8)(); return fbm(p[0] * 0.02, p[1] * 0.02, 2) > 0.5 && clear(p[0], p[1], 4) ? p : null; }, (x, y, z) => { const s = 0.4 + Math.pow(rand(), 2) * 2.4; dummy.position.set(x, y - 0.1, z); dummy.rotation.set((rand() - 0.5) * 0.5, rand() * 6.28, (rand() - 0.5) * 0.5); dummy.scale.set(s, s * (0.6 + rand()), s); }, false, 700);
  }
  { // orman: sik, uzun camlar ve egreltiler
    const b = BIOMES[1];
    scatter(R.pineGeo, mat, 1900, () => { const p = inBiome(b, 0.95)(); return clear(p[0], p[1], 10) && flat(p[0], p[1], 0.86) ? p : null; }, (x, y, z) => { const s = 1.4 + rand() * 2.2; dummy.position.set(x, y - 0.3, z); dummy.rotation.set((rand() - 0.5) * 0.08, rand() * 6.28, (rand() - 0.5) * 0.08); dummy.scale.set(s, s * (0.9 + rand() * 0.6), s); if (s > 2.9) T.addCollider(x, z, 0.5 * s, y - 1, y + 6 * s); });
    const fern = colored(blob(1, 0.8, 3.3, 0.45), (x, y) => { const k = 0.5 + 0.6 * Math.max(0, y + 0.3); return [0.08 * k, 0.2 * k, 0.07 * k]; });
    scatter(fern, mat, 2200, () => { const p = inBiome(b, 0.95)(); return clear(p[0], p[1], 2) && flat(p[0], p[1], 0.8) ? p : null; }, (x, y, z) => { const s = 0.5 + rand() * 1.1; dummy.position.set(x, y + 0.1, z); dummy.rotation.set(0, rand() * 6.28, 0); dummy.scale.set(s * 1.4, s * 0.7, s * 1.4); }, false, 420);
  }
  { // kukurt: sari golcukler, buhar bacalari
    const b = BIOMES[2], poolMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.35, 1.25, 0.3), toneMapped: false, transparent: true, opacity: 0.85 });
    for (let tries = 0; R.sulfur.length < 12 && tries < 900; tries++) {
      const [x, z] = inBiome(b, 0.85)(); if (!clear(x, z, 20) || !flat(x, z, 0.96) || R.sulfur.some((s) => Math.hypot(s.x - x, s.z - z) < 70)) continue;
      const r = 7 + rand() * 10, y = T.heightAt(x, z), m = add(new THREE.CircleGeometry(r, 26).rotateX(-Math.PI / 2), poolMat, x, y + 0.25, z, false); m.scale.set(1, 1, 0.7 + rand() * 0.5); m.rotation.y = rand() * 3;
      const rim = add(rocky(new THREE.TorusGeometry(r, 1.3, 6, 22).rotateX(Math.PI / 2)), T.material, x, y + 0.1, z); rim.scale.copy(m.scale); rim.rotation.y = m.rotation.y;
      R.sulfur.push({ x, z, y, r });
    }
    const vent = rocky(new THREE.CylinderGeometry(0.7, 1.6, 2.6, 8, 2, true).translate(0, 1.1, 0));
    scatter(vent, T.material, 160, () => { const p = inBiome(b, 0.9)(); return clear(p[0], p[1], 6) && flat(p[0], p[1], 0.9) ? p : null; }, (x, y, z) => { const s = 0.6 + rand() * 1.6; dummy.position.set(x, y - 0.2, z); dummy.rotation.set(0, rand() * 6.28, 0); dummy.scale.set(s, s * (0.6 + rand() * 0.8), s); });
  }
  { // kizil kanyon: ince kizil kuleler (peribacalari)
    const b = BIOMES[3], g1 = rocky(blob(2, 0.45, 15, 1)), geo = join([[g1, at(0, 6, 0, 2.6, 7, 2.6)], [g1, at(0.2, 15, -0.1, 1.9, 4.5, 1.9, 1.1)], [g1, at(0, 21.5, 0, 3.1, 1.6, 3.1, 2.2)]]);
    scatter(geo, T.material, 150, () => { const p = inBiome(b, 0.9)(); return clear(p[0], p[1], 30) && flat(p[0], p[1], 0.86) ? p : null; }, (x, y, z) => { const s = 0.9 + Math.pow(rand(), 2) * 2.2; dummy.position.set(x, y - 1.5, z); dummy.rotation.set(0, rand() * 6.28, 0); dummy.scale.set(s, s * (0.8 + rand() * 0.9), s); T.addCollider(x, z, 2.4 * s, y - 2, y + 22 * s); });
  }
  { // karli plato: buz dikenleri
    const ice = new THREE.MeshStandardMaterial({ color: 0xcfe6ff, roughness: 0.15, metalness: 0.1, emissive: 0x2a5a8a, emissiveIntensity: 0.35 });
    scatter(new THREE.ConeGeometry(0.8, 4, 5).translate(0, 1.8, 0), ice, 420, () => { const x = (rand() * 2 - 1) * 1750, z = (rand() * 2 - 1) * 1750; return T.heightAt(x, z) > 227 && flat(x, z, 0.9) && clear(x, z, 4) ? [x, z] : null; }, (x, y, z) => { const s = 0.5 + Math.pow(rand(), 2) * 2.6; dummy.position.set(x, y - 0.2, z); dummy.rotation.set((rand() - 0.5) * 0.6, rand() * 6.28, (rand() - 0.5) * 0.6); dummy.scale.set(s, s * (0.7 + rand()), s); });
  }

  // ---------- uzak gok: halkali gezegen, ay, yildizlar ----------
  const vista = new THREE.Group(); scene.add(vista);
  {
    const pm = new THREE.ShaderMaterial({ fog: false, transparent: true, depthWrite: false,
      uniforms: { uSun: { value: SUN_DIR }, uNoise: { value: T.noiseTex }, uA: { value: new THREE.Color(0.78, 0.62, 0.5) }, uB: { value: new THREE.Color(0.5, 0.36, 0.4) }, uSky: { value: new THREE.Color(0.5, 0.63, 0.82) }, uNight: { value: 0 } },
      vertexShader: 'varying vec3 vN; varying vec3 vP; void main(){ vN = normalize(mat3(modelMatrix) * normal); vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform vec3 uSun, uA, uB, uSky; uniform sampler2D uNoise; uniform float uNight; varying vec3 vN; varying vec3 vP;
        void main(){ vec3 n = normalize(vP); float band = texture2D(uNoise, vec2(0.3 + n.x * 0.02, n.y * 0.9)).g + texture2D(uNoise, vec2(n.x * 0.15, n.y * 2.6)).r * 0.4;
          float l = clamp(dot(normalize(vN), uSun) * 1.3 + 0.25, 0.0, 1.0); vec3 c = mix(uA, uB, smoothstep(0.45, 0.8, band)) * l;
          float haze = mix(0.45, 0.1, uNight); gl_FragColor = vec4(mix(c, uSky, haze), mix(0.9 * smoothstep(0.02, 0.45, l), 1.0, uNight)); }` });
    const planet = new THREE.Mesh(new THREE.SphereGeometry(1700, 48, 32), pm); planet.position.set(7000, 6600, -12500); planet.rotation.z = 0.4; vista.add(planet);
    const ringMat = new THREE.ShaderMaterial({ fog: false, transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uNight: pm.uniforms.uNight },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform float uNight; varying vec2 vUv; void main(){ float r = vUv.x; float a = (0.5 + 0.5 * sin(r * 70.0)) * (0.55 + 0.45 * sin(r * 23.0 + 1.0)) * smoothstep(0.0, 0.08, r) * smoothstep(1.0, 0.9, r); gl_FragColor = vec4(vec3(0.92, 0.84, 0.74), a * mix(0.3, 0.7, uNight)); }' });
    const rg = new THREE.RingGeometry(2200, 3600, 96, 1); { const uv = rg.attributes.uv, p = rg.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, (Math.hypot(p.getX(i), p.getY(i)) - 2200) / 1400, 0); }
    const ring = new THREE.Mesh(rg, ringMat); ring.position.copy(planet.position); ring.rotation.set(1.25, 0.2, 0.4); vista.add(ring);
    const moon = new THREE.Mesh(new THREE.SphereGeometry(520, 24, 16), pm.clone()); moon.material.uniforms.uA.value.set(0.82, 0.84, 0.88); moon.material.uniforms.uB.value.set(0.55, 0.58, 0.66); moon.material.uniforms.uSun = pm.uniforms.uSun; moon.material.uniforms.uNoise = pm.uniforms.uNoise; moon.position.set(-9500, 8200, 6500); vista.add(moon);
    const sp = new Float32Array(1800 * 3); for (let i = 0; i < 1800; i++) { const v = new V3(rand() * 2 - 1, rand() * 0.95 + 0.05, rand() * 2 - 1).normalize().multiplyScalar(17000); sp.set([v.x, v.y, v.z], i * 3); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    const stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, fog: false, transparent: true, opacity: 0, depthWrite: false })); stars.frustumCulled = false; vista.add(stars);
    for (const m of vista.children) { m.frustumCulled = false; m.renderOrder = -8; }
    R.vista = { pm, moon, stars };
  }

  // ---------- kare guncellemesi ----------
  const tmp = new V3(), skyBlue = new THREE.Color(0.45, 0.6, 0.85); let splashT = 0, biomeSaid = null;
  R.update = (dt, time) => {
    const P = G.player, cam = G.camera.position, night = G.sky.night ?? 0;
    timeU.value = time; U.uTime.value = time; lightU.value = 1 - night * 0.85;
    for (const c of clouds) { c.material.uniforms.uCam.value.copy(cam); c.position.x = cam.x; c.position.z = cam.z; }
    vista.position.copy(cam);
    R.vista.pm.uniforms.uNight.value = night; R.vista.moon.material.uniforms.uNight.value = night; R.vista.stars.material.opacity = clamp(night * 1.4 - 0.2, 0, 1);
    R.vista.pm.uniforms.uSky.value.copy(scene.fog.color).lerp(skyBlue, 0.6);
    R.vista.moon.material.uniforms.uSky.value.copy(R.vista.pm.uniforms.uSky.value);
    if (R.wheel) R.wheel.rotation.z += dt * (0.25 + (G.world ? G.world.storm * 1.2 : 0));
    for (const i of R.islands) { i.crystal.rotation.y += dt * 0.8; i.crystal.position.y = i.y + 3 + Math.sin(time * 1.3 + i.x) * 0.5; }
    // selale dibinde su tozu
    splashT -= dt;
    if (splashT <= 0) { splashT = 0.12; for (const f of R.falls) if (f.base.distanceToSquared(cam) < 260 * 260) { tmp.copy(f.base); tmp.x += (Math.random() - 0.5) * 9; tmp.z += (Math.random() - 0.5) * 9; G.fx.puff(tmp, 1, 2.6, [0.9, 0.95, 1], 0.22, 2.2, 2.5); } }
    // bolge: pus rengi ve yogunlugu, giriste duyuru
    const b = P.pos.y < CLOUD_Y - 20 ? biomeAt(P.pos.x, P.pos.z) : null, high = !b && P.pos.y > CLOUD_Y + 30, snow = !b && !high && T.heightAt(P.pos.x, P.pos.z) > 227;
    const id = b ? b.name : high ? 'BULUT ÜSTÜ ADALAR' : snow ? 'KARLI PLATO' : null;
    R.biome = b; R.zone = id;
    if (id && id !== biomeSaid && G.mode === 'play' && P.state !== 'entry') { G.hud.zone?.(id); }
    if (id) biomeSaid = id; else if (!b && !high && !snow) biomeSaid = null;
    G.sky.setTint?.(b ? b.fog : snow ? [0.82, 0.88, 0.96] : null, b ? biomeWeight(b, P.pos.x, P.pos.z) : snow ? 0.6 : 0, b && b.id === 'wood' ? 2.4 : b && b.id === 'sulf' ? 1.7 : 1);
  };
  return R;
}
