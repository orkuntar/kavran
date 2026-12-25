// KAVRAN - dunyanin ici: su, kaya bloklari, ardiclar, bes noktanin yapilari, cekirdekler, cikis kapisi, ruzgar sutunlari
import * as THREE from 'three';
import { tune, POIS, POOLS, WINDS } from '../config.js';
import { fbm, rng } from './terrain.js';

const V3 = THREE.Vector3;

// puruzlu kure: kaya ve yaprak kumesi
function blob(detail, amp, freq, seed, squash = 1) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const d = 1 + (fbm(x * freq + seed + y * 1.7, z * freq - seed + y * 1.3, 3) - 0.5) * amp;
    p.setXYZ(i, x * d, y * d * squash, z * d);
  }
  g.computeVertexNormals(); return g;
}
function withColor(geo, fn) { // kose rengi ekler: fn(x, y, z) -> [r, g, b]
  const p = geo.attributes.position, c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const v = fn(p.getX(i), p.getY(i), p.getZ(i)); c[i * 3] = v[0]; c[i * 3 + 1] = v[1]; c[i * 3 + 2] = v[2]; }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3)); return geo;
}
function merge(parts) { // [geometri, matris] ciftlerini tek geometride toplar (konum, normal, renk)
  let n = 0; const gs = parts.map(([g, m]) => { const q = g.index ? g.toNonIndexed() : g.clone(); if (m) q.applyMatrix4(m); n += q.attributes.position.count; return q; });
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3); let o = 0;
  for (const q of gs) { pos.set(q.attributes.position.array, o * 3); nor.set(q.attributes.normal.array, o * 3); if (q.attributes.color) col.set(q.attributes.color.array, o * 3); else col.fill(1, o * 3, (o + q.attributes.position.count) * 3); o += q.attributes.position.count; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
const M4 = (x, y, z, sx = 1, sy = sx, sz = sx, ry = 0, rx = 0, rz = 0) => new THREE.Matrix4().compose(new V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new V3(sx, sy, sz));

export function createScenery(G, shadows) {
  const scene = G.scene, T = G.terrain, S = { cores: [], gate: null, arches: [], crystals: [], caches: [], nestSpots: [] };
  const rand = rng(1337), dummy = new THREE.Object3D();
  const free = (x, z, margin = 0) => { // noktalarin ortasi, su ve ruzgar sutunlari bos kalir
    for (const p of POIS) if (Math.hypot(x - p.x, z - p.z) < p.r1 * 0.55 + margin) return false;
    for (const p of POOLS) if (Math.hypot(x - p.x, z - p.z) < p.r + 3 + margin) return false;
    for (const w of WINDS) if (Math.hypot(x - w.x, z - w.z) < w.r + margin) return false;
    return true;
  };

  // ----- su -----
  const waterMat = G.waterMat = new THREE.MeshStandardMaterial({ color: 0x2c6a70, roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.86, envMapIntensity: 1.6 });
  for (const p of POOLS) { const m = new THREE.Mesh(new THREE.CircleGeometry(p.r + 1.5, 48).rotateX(-Math.PI / 2), waterMat); m.position.set(p.x, p.y - 0.6, p.z); m.receiveShadow = true; scene.add(m); }

  // ----- kaya bloklari: arazi malzemesiyle, yamac diplerinde ve duzluklerde -----
  {
    const geo = withColor(blob(2, 0.55, 1.6, 4.2, 0.75), () => [0, 0.9, 1]), count = 620;
    const mesh = new THREE.InstancedMesh(geo, T.material, count); mesh.castShadow = shadows; mesh.receiveShadow = true; mesh.frustumCulled = false;
    let n = 0;
    for (let tries = 0; n < count && tries < count * 12; tries++) {
      const x = (rand() * 2 - 1) * 1750, z = (rand() * 2 - 1) * 1750; if (!free(x, z, 6)) continue;
      const slope = 1 - T.normalAt(x, z).y; if (slope > 0.45 || (slope < 0.03 && rand() < 0.7)) continue; // en cok yamac eteklerinde
      const s = 0.8 + Math.pow(rand(), 2.5) * 7, y = T.heightAt(x, z);
      dummy.position.set(x, y + s * 0.15, z); dummy.rotation.set(rand() * 0.6, rand() * 6.28, rand() * 0.6); dummy.scale.set(s * (0.8 + rand() * 0.6), s * (0.6 + rand() * 0.5), s * (0.8 + rand() * 0.6));
      dummy.updateMatrix(); mesh.setMatrixAt(n++, dummy.matrix);
      if (s > 3.8) T.addCollider(x, z, s * 0.8, y - 2, y + s * 0.8);
    }
    mesh.count = n; scene.add(mesh);
  }

  // ----- ardiclar ve calilar -----
  {
    const bark = [0.2, 0.14, 0.1], leaf = (x, y) => { const k = 0.55 + 0.45 * Math.min(1, Math.max(0, y * 0.5 + 0.5)); return [0.13 * k, 0.2 * k, 0.09 * k]; };
    const trunkGeo = merge([
      [withColor(new THREE.CylinderGeometry(0.16, 0.3, 2.6, 7, 3), () => bark), M4(0, 1.3, 0, 1, 1, 1, 0, 0, 0.08)],
      [withColor(new THREE.CylinderGeometry(0.07, 0.14, 1.6, 6), () => bark), M4(0.45, 2.4, 0.1, 1, 1, 1, 0, 0, -0.75)],
      [withColor(new THREE.CylinderGeometry(0.06, 0.12, 1.4, 6), () => bark), M4(-0.4, 2.2, -0.2, 1, 1, 1, 0, 0.3, 0.7)],
    ]);
    const crownGeo = merge([
      [withColor(blob(2, 0.5, 2.2, 1.1, 0.8), leaf), M4(0, 3.4, 0, 1.5, 1.25, 1.5)],
      [withColor(blob(2, 0.5, 2.2, 5.3, 0.8), leaf), M4(1.1, 2.9, 0.3, 1.0, 0.85, 1.0)],
      [withColor(blob(2, 0.5, 2.2, 9.7, 0.8), leaf), M4(-0.95, 2.7, -0.5, 0.9, 0.8, 0.95)],
      [withColor(blob(2, 0.5, 2.2, 3.9, 0.8), leaf), M4(0.2, 4.2, -0.4, 0.8, 0.7, 0.8)],
    ]);
    const shrubGeo = withColor(blob(2, 0.6, 2.4, 7.7, 0.7), (x, y) => { const k = 0.5 + 0.5 * Math.min(1, Math.max(0, y + 0.4)); return [0.24 * k, 0.25 * k, 0.13 * k]; });
    const plantMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
    const TREES = 520, SHRUBS = 900;
    const trunks = new THREE.InstancedMesh(trunkGeo, plantMat, TREES), crowns = new THREE.InstancedMesh(crownGeo, plantMat, TREES), shrubs = new THREE.InstancedMesh(shrubGeo, plantMat, SHRUBS);
    for (const m of [trunks, crowns, shrubs]) { m.castShadow = shadows; m.receiveShadow = true; m.frustumCulled = false; }
    let n = 0;
    for (let tries = 0; n < TREES && tries < TREES * 14; tries++) {
      const x = (rand() * 2 - 1) * 1700, z = (rand() * 2 - 1) * 1700; if (!free(x, z, 8)) continue;
      if (fbm(x * 0.006 + 40, z * 0.006, 2) < 0.52 || T.normalAt(x, z).y < 0.93) continue; // korular halinde, duzluklerde
      const s = 1.3 + rand() * 1.5, y = T.heightAt(x, z);
      dummy.position.set(x, y - 0.15, z); dummy.rotation.set(0, rand() * 6.28, 0); dummy.scale.set(s, s * (0.85 + rand() * 0.3), s); dummy.updateMatrix();
      trunks.setMatrixAt(n, dummy.matrix); crowns.setMatrixAt(n, dummy.matrix); n++;
      T.addCollider(x, z, 0.45 * s, y - 1, y + 4.6 * s);
    }
    trunks.count = crowns.count = n;
    let m = 0;
    for (let tries = 0; m < SHRUBS && tries < SHRUBS * 10; tries++) {
      const x = (rand() * 2 - 1) * 1750, z = (rand() * 2 - 1) * 1750; if (!free(x, z, 2)) continue;
      if (fbm(x * 0.012 + 9, z * 0.012 + 3, 2) < 0.48 || T.normalAt(x, z).y < 0.85) continue;
      const s = 0.4 + rand() * 0.9;
      dummy.position.set(x, T.heightAt(x, z) + s * 0.3, z); dummy.rotation.set(0, rand() * 6.28, 0); dummy.scale.set(s * (1 + rand() * 0.5), s, s * (1 + rand() * 0.5)); dummy.updateMatrix();
      shrubs.setMatrixAt(m++, dummy.matrix);
    }
    shrubs.count = m; scene.add(trunks, crowns, shrubs);
  }

  // ----- yapilar -----
  const metal = new THREE.MeshStandardMaterial({ color: 0x3a4046, roughness: 0.55, metalness: 0.8 });
  const rust = new THREE.MeshStandardMaterial({ color: 0x7d452f, roughness: 0.7, metalness: 0.55 });
  const bone = new THREE.MeshStandardMaterial({ color: 0xd9d2c2, roughness: 0.75, metalness: 0.1, side: THREE.DoubleSide });
  const amber = new THREE.MeshBasicMaterial({ color: 0xffb454, toneMapped: false });
  const ice = new THREE.MeshBasicMaterial({ color: 0x8fdcff, toneMapped: false });
  amber.color.multiplyScalar(2.2); ice.color.multiplyScalar(2.2);
  const beamMat = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false });
  const add = (geo, mat, x, y, z, parent, cast = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast && shadows; m.receiveShadow = cast; parent.add(m); return m; };
  const site = (p) => { const g = new THREE.Group(); g.position.set(p.x, p.y, p.z); scene.add(g); return g; };

  { // 1 Inis Sekisi: inis pisti ve uc isaret diregi
    const p = POIS[0], g = site(p);
    add(new THREE.CylinderGeometry(15, 16, 0.7, 48), metal, 0, 0.3, 0, g);
    add(new THREE.TorusGeometry(11, 0.18, 8, 64).rotateX(Math.PI / 2), ice, 0, 0.68, 0, g, false);
    add(new THREE.RingGeometry(3.2, 4, 6).rotateX(-Math.PI / 2), ice, 0, 0.67, 0, g, false);
    for (let i = 0; i < 3; i++) {
      const a = i * 2.094 + 0.5, x = Math.cos(a) * 19, z = Math.sin(a) * 19;
      add(new THREE.CylinderGeometry(0.35, 0.6, 14, 8), metal, x, 7, z, g); add(new THREE.BoxGeometry(1.6, 0.3, 1.6), rust, x, 12, z, g);
      add(new THREE.SphereGeometry(0.45, 12, 8), ice, x, 14.3, z, g, false); T.addCollider(p.x + x, p.z + z, 0.7, p.y - 1, p.y + 14.5);
    }
  }
  { // 2 Kirik Yelken: egik, kirik uc dev yelken kanadi ve direk
    const p = POIS[1], g = site(p);
    add(new THREE.CylinderGeometry(0.9, 1.5, 58, 10), metal, 0, 29, 0, g); T.addCollider(p.x, p.z, 1.6, p.y - 2, p.y + 58);
    for (let i = 0; i < 3; i++) {
      const a = i * 2.2 + 0.4, h = 46 - i * 9, sail = new THREE.Group(); sail.position.set(Math.cos(a) * 9, 0, Math.sin(a) * 9); sail.rotation.set(0, -a, 0.16 + i * 0.07); g.add(sail);
      const shape = new THREE.Shape(); shape.moveTo(0, 0); shape.quadraticCurveTo(13, h * 0.35, 4, h); shape.lineTo(1.5, h * 0.82); shape.lineTo(0, h * 0.9); shape.lineTo(0, 0);
      add(new THREE.ExtrudeGeometry(shape, { depth: 0.35, bevelEnabled: false, curveSegments: 18 }), bone, 0, 0, 0, sail);
      for (let r = 1; r < 5; r++) add(new THREE.BoxGeometry(7 - r, 0.3, 0.6), rust, 3 - r * 0.3, h * r / 5.5, 0.18, sail);
      T.addCollider(p.x + Math.cos(a) * 11, p.z + Math.sin(a) * 11, 4.5, p.y - 2, p.y + h * 0.9);
    }
  }
  { // 3 Havuz Kubbesi: su birikintilerinin ustunde kaburgali acik kubbe
    const p = POIS[2], g = site(p);
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4, rib = add(new THREE.TorusGeometry(24, 0.55, 8, 40, Math.PI * (i % 3 === 1 ? 0.34 : 0.5)), i % 2 ? rust : metal, 0, 0, 0, g); rib.rotation.set(0, a, 0);
      add(new THREE.CylinderGeometry(1.1, 1.5, 2.4, 10), metal, Math.cos(a) * 24, 1, -Math.sin(a) * 24, g); T.addCollider(p.x + Math.cos(a) * 24, p.z - Math.sin(a) * 24, 1.6, p.y - 2, p.y + 9);
    }
    add(new THREE.TorusGeometry(5.5, 0.5, 8, 32).rotateX(Math.PI / 2), bone, 0, 23.4, 0, g);
  }
  { // 4 Ikiz Igne: iki ince kule
    const p = POIS[3], g = site(p);
    for (const s of [-1, 1]) {
      const x = s * 15, h = s > 0 ? 82 : 66;
      add(new THREE.CylinderGeometry(0.4, 4.6, h, 12), bone, x, h / 2, 0, g);
      for (let r = 0; r < 4; r++) add(new THREE.TorusGeometry(4.3 - r * 0.9, 0.3, 6, 24).rotateX(Math.PI / 2), r % 2 ? rust : metal, x, 6 + r * h * 0.2, 0, g);
      add(new THREE.SphereGeometry(0.7, 12, 8), amber, x, h + 0.6, 0, g, false); T.addCollider(p.x + x, p.z, 4.2, p.y - 2, p.y + h * 0.5); T.addCollider(p.x + x, p.z, 2.2, p.y + h * 0.5, p.y + h);
    }
  }
  { // 5 Cikis Kapisi: dik halka; acilinca ici dolar
    const p = POIS[4], g = site(p);
    add(new THREE.CylinderGeometry(14, 15.5, 1, 40), metal, 0, 0.4, 0, g);
    const ring = add(new THREE.TorusGeometry(15, 1.5, 12, 64), metal, 0, 17, 0, g);
    add(new THREE.TorusGeometry(15, 0.5, 6, 64), rust, 0, 17, 1.2, g); add(new THREE.TorusGeometry(15, 0.5, 6, 64), rust, 0, 17, -1.2, g);
    for (const s of [-1, 1]) { add(new THREE.BoxGeometry(4.5, 7, 6), metal, s * 14, 3.5, 0, g); T.addCollider(p.x + s * 14, p.z, 3.6, p.y - 2, p.y + 8); T.addCollider(p.x + s * 15.5, p.z, 2, p.y + 8, p.y + 30); }
    const disc = add(new THREE.CircleGeometry(13.6, 48), beamMat(0x8fdcff, 0), 0, 17, 0, g, false);
    const beam = add(new THREE.CylinderGeometry(2, 5, 400, 12, 1, true), beamMat(0x8fdcff, 0), 0, 200, 0, g, false);
    S.gate = { poi: p, pos: new V3(p.x, p.y, p.z), open: false, disc, beam, ring };
  }


  // ----- yer secici: duz, bos ve verilen noktalardan uzak bir yer -----
  const taken = [];
  function pickSpot(minPoi, minOther, range = 1300, flat = 0.965) {
    for (let i = 0; i < 400; i++) {
      const x = (rand() * 2 - 1) * range, z = (rand() * 2 - 1) * range;
      if (!free(x, z, 14) || T.normalAt(x, z).y < flat) continue;
      if (POIS.some((p) => Math.hypot(x - p.x, z - p.z) < minPoi) || taken.some((q) => Math.hypot(x - q.x, z - q.z) < minOther)) continue;
      const q = { x, z, y: T.heightAt(x, z) }; taken.push(q); return q;
    }
    return null;
  }
  const rockColor = () => [0, 0.9, 1];

  // ----- kaya kemerleri: icinden ucularak gecilir (basinc ve hiz verir) -----
  {
    const R = 24, geo = new THREE.TorusGeometry(R, 5, 9, 26, Math.PI), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { // puruzlu, ayaklara dogru kalinlasan kemer
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), d = 1 + (fbm(x * 0.09 + 3, y * 0.09 + z * 0.2, 3) - 0.5) * 0.5, foot = 1 + Math.max(0, 1 - y / 10) * 0.45;
      const cx = x / Math.hypot(x, y) * R, cy = y / Math.hypot(x, y) * R;
      p.setXYZ(i, cx + (x - cx) * d * foot, cy + (y - cy) * d, z * d * foot);
    }
    geo.computeVertexNormals(); withColor(geo, rockColor);
    for (let i = 0; i < tune.archCount; i++) {
      const q = pickSpot(170, 260); if (!q) break;
      const a = rand() * Math.PI, m = new THREE.Mesh(geo, T.material), sc = 0.85 + rand() * 0.5;
      m.position.set(q.x, q.y - 3, q.z); m.rotation.y = a; m.scale.setScalar(sc); m.castShadow = shadows; m.receiveShadow = true; scene.add(m);
      for (const side of [-1, 1]) T.addCollider(q.x + Math.cos(a) * R * sc * side, q.z - Math.sin(a) * R * sc * side, 6.5 * sc, q.y - 4, q.y + 13 * sc);
      S.arches.push({ pos: new V3(q.x, q.y + 9 * sc, q.z), normal: new V3(Math.sin(a), 0, Math.cos(a)), r: 17 * sc, cool: 0 });
    }
  }

  // ----- kaya igneleri: bes tarla -----
  {
    const geo = withColor(blob(3, 0.45, 1.5, 8.8, 1), rockColor), count = 80, mesh = new THREE.InstancedMesh(geo, T.material, count);
    mesh.castShadow = shadows; mesh.receiveShadow = true; mesh.frustumCulled = false; let n = 0;
    for (let f = 0; f < 5; f++) {
      const c = pickSpot(200, 220, 1350, 0.9); if (!c) break;
      for (let i = 0; i < 16 && n < count; i++) {
        const a = rand() * 6.28, r = Math.sqrt(rand()) * 95, x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r; if (!free(x, z, 4)) continue;
        const s = 2 + rand() * 3.5, hgt = s * (3.5 + rand() * 4.5), y = T.heightAt(x, z);
        dummy.position.set(x, y + hgt * 0.35, z); dummy.rotation.set((rand() - 0.5) * 0.25, rand() * 6.28, (rand() - 0.5) * 0.25); dummy.scale.set(s, hgt, s); dummy.updateMatrix(); mesh.setMatrixAt(n++, dummy.matrix);
        T.addCollider(x, z, s * 0.85, y - 2, y + hgt * 1.2);
      }
    }
    mesh.count = n; scene.add(mesh);
  }

  // ----- basinc cekirdekleri -----
  for (const p of POIS) {
    if (!p.core) continue;
    const g = site(p); g.position.x += 26; g.position.z += 14; g.position.y = T.heightAt(g.position.x, g.position.z);
    add(new THREE.CylinderGeometry(2.2, 3, 1.6, 10), metal, 0, 0.8, 0, g); add(new THREE.CylinderGeometry(1.5, 1.5, 0.3, 10), rust, 0, 1.75, 0, g);
    for (let i = 0; i < 3; i++) { const a = i * 2.094, arm = add(new THREE.BoxGeometry(0.35, 3.4, 0.5), metal, Math.cos(a) * 1.9, 3.2, Math.sin(a) * 1.9, g); arm.rotation.set(Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3); }
    const core = add(new THREE.IcosahedronGeometry(0.95, 1), amber, 0, 3.6, 0, g, false);
    const shell = add(new THREE.IcosahedronGeometry(1.35, 1), new THREE.MeshBasicMaterial({ color: 0xffb454, wireframe: true, transparent: true, opacity: 0.5, toneMapped: false }), 0, 3.6, 0, g, false);
    const beam = add(new THREE.CylinderGeometry(0.5, 1.4, 320, 10, 1, true), beamMat(0xffb454, 0.22), 0, 163, 0, g, false);
    T.addCollider(g.position.x, g.position.z, 2.4, g.position.y - 2, g.position.y + 2);
    S.cores.push({ poi: p, pos: g.position.clone().setY(g.position.y + 2), taken: false, core, shell, beam });
  }


  // ----- ikmal sandiklari -----
  const crateGeo = new THREE.BoxGeometry(2.2, 1.3, 1.5), stripeGeo = new THREE.BoxGeometry(2.3, 0.22, 1.6), lampGeo = new THREE.SphereGeometry(0.2, 8, 6);
  function cache(x, z) {
    const g = new THREE.Group(); g.position.set(x, T.heightAt(x, z), z); g.rotation.y = rand() * 6.28; scene.add(g);
    add(crateGeo, metal, 0, 0.65, 0, g); const stripe = add(stripeGeo, amber, 0, 0.9, 0, g, false), lamp = add(lampGeo, ice, 0, 1.6, 0, g, false);
    const beam = add(new THREE.CylinderGeometry(0.15, 0.3, 60, 6, 1, true), beamMat(0x8fdcff, 0.14), 0, 31, 0, g, false);
    S.caches.push({ pos: new V3(x, g.position.y + 1, z), opened: false, stripe, lamp, beam });
  }
  cache(POIS[0].x + 22, POIS[0].z - 8);

  // ----- enkazlar: dusmus tekne govdeleri -----
  {
    const hullMat = new THREE.MeshStandardMaterial({ color: 0x6b4334, roughness: 0.75, metalness: 0.5, side: THREE.DoubleSide });
    for (let i = 0; i < 3; i++) {
      const q = pickSpot(230, 300, 1250); if (!q) break;
      const g = new THREE.Group(); g.position.set(q.x, q.y, q.z); g.rotation.y = rand() * 6.28; scene.add(g);
      const hull = add(new THREE.CylinderGeometry(7, 4.5, 30, 14, 1, true, 0.4, 4.6), hullMat, 0, 3.2, 0, g); hull.rotation.set(0.12, 0, Math.PI / 2 + 0.1);
      for (let r = 0; r < 5; r++) { const rib = add(new THREE.TorusGeometry(7.2 - r * 0.5, 0.35, 6, 20, 4.4), metal, -12 + r * 6, 3.2 + r * 0.1, 0, g); rib.rotation.set(0.5, Math.PI / 2, 0); }
      const fin = add(new THREE.BoxGeometry(9, 0.5, 5), hullMat, 9, 9, -2, g); fin.rotation.set(0.5, 0.3, 0.9);
      add(new THREE.CylinderGeometry(2.4, 3, 5, 10, 1, true), metal, -17, 2.4, 0, g).rotation.z = Math.PI / 2 + 0.25;
      const c = Math.cos(g.rotation.y), sn = Math.sin(g.rotation.y);
      for (const k of [-10, 0, 10]) T.addCollider(q.x + c * k, q.z - sn * k, 6.5, q.y - 2, q.y + 9);
      cache(q.x + sn * 13, q.z + c * 13);
    }
  }

  // ----- harabeler: kirik sutun halkalari -----
  const stone = new THREE.MeshStandardMaterial({ color: 0x8d8370, roughness: 0.9, metalness: 0 });
  for (let i = 0; i < 4; i++) {
    const q = pickSpot(230, 300, 1250); if (!q) break;
    const g = new THREE.Group(); g.position.set(q.x, q.y, q.z); scene.add(g);
    add(new THREE.CylinderGeometry(6, 7, 0.8, 20), stone, 0, 0.3, 0, g);
    let prev = null;
    for (let k = 0; k < 8; k++) {
      const a = k / 8 * 6.283, hgt = k % 3 === 2 ? 3 + rand() * 2 : 9 + rand() * 3, x = Math.cos(a) * 15, z = Math.sin(a) * 15;
      const col = add(new THREE.CylinderGeometry(1.0, 1.3, hgt, 9), stone, x, hgt / 2, z, g); col.rotation.set((rand() - 0.5) * 0.08, 0, (rand() - 0.5) * 0.08);
      add(new THREE.CylinderGeometry(1.5, 1.2, 0.6, 9), stone, x, hgt + 0.2, z, g);
      T.addCollider(q.x + x, q.z + z, 1.5, q.y - 1, q.y + hgt + 1);
      if (prev && prev.hgt > 8 && hgt > 8) { const lin = add(new THREE.BoxGeometry(12.2, 1, 1.6), stone, (x + prev.x) / 2, Math.min(hgt, prev.hgt) + 0.9, (z + prev.z) / 2, g); lin.rotation.y = -Math.atan2(z - prev.z, x - prev.x); }
      prev = { x, z, hgt };
    }
    cache(q.x, q.z);
  }

  // ----- basinc kristalleri: su kiyilarinda ve vadi tabanlarinda; dokununca basinc verir -----
  {
    const geo = new THREE.OctahedronGeometry(1, 0), mat = new THREE.MeshBasicMaterial({ color: 0x8fdcff, toneMapped: false, transparent: true, opacity: 0.9 }); mat.color.multiplyScalar(1.7);
    for (let i = 0; i < tune.crystalCount; i++) {
      let x, z;
      if (i < POOLS.length) { const p = POOLS[i], a = rand() * 6.28; x = p.x + Math.cos(a) * (p.r + 5); z = p.z + Math.sin(a) * (p.r + 5); }
      else { let best = 1e9; for (let k = 0; k < 10; k++) { const cx = (rand() * 2 - 1) * 1300, cz = (rand() * 2 - 1) * 1300, hh = T.heightAt(cx, cz); if (hh < best && free(cx, cz, 6)) { best = hh; x = cx; z = cz; } } if (best > 1e8) continue; }
      const y = T.heightAt(x, z), mesh = new THREE.InstancedMesh(geo, mat, 5);
      for (let k = 0; k < 5; k++) { const a = k * 1.3 + rand(), r = k ? 0.9 + rand() * 0.9 : 0, s = k ? 0.35 + rand() * 0.45 : 0.9; dummy.position.set(x + Math.cos(a) * r, y + s * 1.2, z + Math.sin(a) * r); dummy.rotation.set((rand() - 0.5) * 0.7, rand() * 3, (rand() - 0.5) * 0.7); dummy.scale.set(s * 0.55, s * 1.9, s * 0.55); dummy.updateMatrix(); mesh.setMatrixAt(k, dummy.matrix); }
      scene.add(mesh); S.crystals.push({ pos: new V3(x, y + 1.2, z), cool: 0, mesh });
    }
  }

  // ----- Bekci yuvalarinin yerleri -----
  for (let i = 0; i < tune.nestCount; i++) { const q = pickSpot(330, 420, 1250); if (q) S.nestSpots.push(q); }

  // ----- ruzgar sutunlari: yukari akan cizgili saydam silindir -----
  const windMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vUv; uniform float uTime;
      void main(){ float s = sin((vUv.x * 14.0 + vUv.y * 5.0 - uTime * 0.9) * 6.283); float band = smoothstep(0.75, 1.0, s) * smoothstep(0.0, 0.12, vUv.y) * smoothstep(1.0, 0.45, vUv.y);
        gl_FragColor = vec4(vec3(0.62, 0.86, 1.0) * band * 0.3, 1.0); }`,
  });
  for (const w of WINDS) { const y = T.heightAt(w.x, w.z); const m = new THREE.Mesh(new THREE.CylinderGeometry(w.r * 0.8, w.r, 240, 24, 1, true), windMat); m.position.set(w.x, y + 120, w.z); m.frustumCulled = false; scene.add(m); w.y = y; }

  S.takeCore = (c) => { c.taken = true; c.core.visible = c.shell.visible = c.beam.visible = false; };
  S.openGate = () => { S.gate.open = true; };
  S.openCache = (c) => { c.opened = true; c.stripe.visible = c.lamp.visible = c.beam.visible = false; };
  S.reset = () => {
    for (const c of S.cores) { c.taken = false; c.core.visible = c.shell.visible = c.beam.visible = true; } S.gate.open = false; S.gate.charge = 0;
    for (const c of S.caches) { c.opened = false; c.stripe.visible = c.lamp.visible = c.beam.visible = true; }
    for (const c of S.crystals) { c.cool = 0; c.mesh.visible = true; }
    for (const a of S.arches) a.cool = 0;
  };
  S.update = (dt, time) => {
    windMat.uniforms.uTime.value = time;
    for (const c of S.cores) { if (c.taken) continue; c.core.rotation.y += dt * 1.2; c.shell.rotation.y -= dt * 0.5; c.shell.rotation.x += dt * 0.3; c.core.position.y = 3.6 + Math.sin(time * 1.6 + c.pos.x) * 0.25; c.shell.position.y = c.core.position.y; }
    const g = S.gate, goal = g.open ? 1 : 0; g.glow = (g.glow || 0) + (goal - (g.glow || 0)) * Math.min(1, dt * 2);
    g.disc.material.opacity = g.glow * (0.28 + 0.1 * Math.sin(time * 3)); g.beam.material.opacity = g.glow * 0.2; g.disc.visible = g.beam.visible = g.glow > 0.01;
  };
  S.reset();
  return S;
}
