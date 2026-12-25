// KAVRAN - haritayi dolduran ortu: ot obekleri, calilar, cam korulari, kuru agaclar, kaya sutunlari, taslar, sazlar, ruzgar direkleri
import * as THREE from 'three';
import { POIS, POOLS } from '../config.js';
import { fbm, rng } from './terrain.js';
import { addChunked, cullChunks } from './chunks.js';

export function createFlora(G, shadows, density = 1) {
  const scene = G.scene, T = G.terrain, rand = rng(7771), dummy = new THREE.Object3D(), F = { masts: [] };
  const clear = (x, z, m = 0) => POIS.every((p) => Math.hypot(x - p.x, z - p.z) > p.r1 * 0.6 + m) && POOLS.every((p) => Math.hypot(x - p.x, z - p.z) > p.r + 2 + m);
  const flat = (x, z, min) => T.normalAt(x, z).y > min;
  const colored = (geo, fn) => { const p = geo.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) c.set(fn(p.getX(i), p.getY(i), p.getZ(i)), i * 3); geo.setAttribute('color', new THREE.BufferAttribute(c, 3)); return geo; };
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
  // ruzgarda sallanan malzeme: koklerde sabit, uclarda oynak
  const swayU = { uTime: { value: 0 } };
  const swayMat = (amount, side) => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, side: side || THREE.FrontSide });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = swayU.uTime;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n  float kvW = uTime * 1.7 + instanceMatrix[3].x * 0.21 + instanceMatrix[3].z * 0.17;\n  transformed.x += (sin(kvW) + sin(kvW * 2.3) * 0.4) * ${amount.toFixed(3)} * max(0.0, position.y);\n  transformed.z += cos(kvW * 1.3) * ${(amount * 0.6).toFixed(3)} * max(0.0, position.y);`);
    };
    return m;
  };
  function scatter(geo, material, count, range, accept, place, cast = true, far = Infinity) {
    count = Math.round(count * density);
    const list = []; let n = 0;
    for (let tries = 0; n < count && tries < count * 8; tries++) {
      const x = (rand() * 2 - 1) * range, z = (rand() * 2 - 1) * range; if (!accept(x, z)) continue;
      place(x, T.heightAt(x, z), z); dummy.updateMatrix(); list.push(dummy.matrix.clone()); n++;
    }
    addChunked(scene, geo, material, list, shadows && cast, far < 1000 ? 250 : 500, far); return n;
  }
  const blob = (detail, amp, seed, squash = 1) => { const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), d = 1 + (fbm(x * 1.9 + seed + y, z * 1.9 - seed + y, 3) - 0.5) * amp; p.setXYZ(i, x * d, y * d * squash, z * d); } g.computeVertexNormals(); return g; };
  const join = (parts) => { // [geometri, matris] -> tek geometri
    let n = 0; const gs = parts.map(([g, m]) => { const q = g.index ? g.toNonIndexed() : g.clone(); if (m) q.applyMatrix4(m); n += q.attributes.position.count; return q; });
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3); let o = 0;
    for (const q of gs) { pos.set(q.attributes.position.array, o * 3); nor.set(q.attributes.normal.array, o * 3); col.set(q.attributes.color.array, o * 3); o += q.attributes.position.count; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
  };
  const at = (x, y, z, sx = 1, sy = sx, sz = sx, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, rz)), new THREE.Vector3(sx, sy, sz));

  // ----- ot obekleri: capraz uc yaprak; kumeler halinde -----
  {
    const blade = (ry) => { const g = new THREE.PlaneGeometry(0.9, 0.8, 1, 2).translate(0, 0.4, 0).rotateY(ry); const p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0.7) { p.setX(i, p.getX(i) * 0.25); p.setZ(i, p.getZ(i) * 0.25); } g.computeVertexNormals(); const nn = g.attributes.normal; for (let i = 0; i < nn.count; i++) nn.setXYZ(i, 0, 1, 0); return colored(g, (x, y) => { const k = 0.35 + y * 0.9; return [0.36 * k, 0.33 * k, 0.15 * k]; }); };
    const geo = join([[blade(0)], [blade(Math.PI / 3)], [blade(-Math.PI / 3)]]);
    scatter(geo, swayMat(0.16, THREE.DoubleSide), 26000, 1700, (x, z) => fbm(x * 0.02 + 3, z * 0.02 + 8, 2) > 0.42 && clear(x, z) && flat(x, z, 0.9),
      (x, y, z) => { const s = 0.7 + rand() * 1.1; dummy.position.set(x, y - 0.05, z); dummy.rotation.set(0, rand() * 6.28, 0); dummy.scale.set(s, s * (0.7 + rand() * 0.8), s); }, false, 380);
  }
  // ----- calilar: kirmizimsi ve soluk yesil; duzluklerde benek benek -----
  {
    const tones = [[0.22, 0.1, 0.06], [0.12, 0.15, 0.07], [0.24, 0.19, 0.09]];
    tones.forEach((t, i) => {
      const geo = colored(blob(1, 0.7, 2.5 + i * 3, 0.65), (x, y) => { const k = 0.55 + 0.45 * Math.max(0, y + 0.3); return [t[0] * k, t[1] * k, t[2] * k]; });
      scatter(geo, mat, 2600, 1700, (x, z) => fbm(x * 0.009 + i * 17, z * 0.009 - i * 9, 2) > 0.47 && clear(x, z, 2) && flat(x, z, 0.82),
        (x, y, z) => { const s = 0.35 + rand() * 0.8; dummy.position.set(x, y + s * 0.25, z); dummy.rotation.set(0, rand() * 6.28, 0); dummy.scale.set(s * (1 + rand() * 0.6), s * 0.8, s * (1 + rand() * 0.6)); }, false, 560);
    });
  }
  // ----- cam korulari: sik, koyu; vadi tabanlarini ve sekileri doldurur -----
  {
    const bark = () => [0.16, 0.11, 0.08], leaf = (x, y) => { const k = 0.45 + 0.55 * Math.min(1, Math.max(0, y)); return [0.07 * k + 0.02, 0.15 * k + 0.03, 0.07 * k + 0.02]; };
    const cone = (r, h, y) => [colored(new THREE.ConeGeometry(r, h, 7, 2), (px, py) => leaf(px, (py + h / 2) / h)), at(0, y, 0)];
    const geo = join([[colored(new THREE.CylinderGeometry(0.1, 0.22, 2.2, 6), bark), at(0, 1.1, 0)], cone(1.5, 2.6, 2.6), cone(1.15, 2.3, 4.1), cone(0.75, 2.0, 5.5)]);
    scatter(geo, mat, 5200, 1700, (x, z) => fbm(x * 0.005 + 71, z * 0.005 + 13, 3) > 0.5 && clear(x, z, 10) && flat(x, z, 0.9),
      (x, y, z) => { const s = 0.9 + rand() * 1.6; dummy.position.set(x, y - 0.2, z); dummy.rotation.set((rand() - 0.5) * 0.08, rand() * 6.28, (rand() - 0.5) * 0.08); dummy.scale.set(s, s * (0.85 + rand() * 0.5), s); if (s > 1.9) T.addCollider(x, z, 0.5 * s, y - 1, y + 6 * s); });
  }
  // ----- kuru agaclar: ciplak dallar; yamaclarda ve kurak duzluklerde -----
  {
    const wood = () => [0.3, 0.26, 0.21], limb = (r, len, x, y, ry, rz) => [colored(new THREE.CylinderGeometry(r * 0.4, r, len, 5), wood), at(x, y, 0, 1, 1, 1, ry, rz)];
    const geo = join([limb(0.2, 3.6, 0, 1.8, 0, 0.06), limb(0.1, 2.0, 0.6, 3.1, 0, -0.8), limb(0.09, 1.8, -0.55, 2.7, 1.2, 0.85), limb(0.07, 1.4, 0.2, 4.0, 2.4, 0.5), limb(0.05, 1.0, 1.1, 3.9, 0.4, -1.2)]);
    scatter(geo, mat, 700, 1700, (x, z) => fbm(x * 0.007 - 30, z * 0.007 + 55, 2) > 0.55 && clear(x, z, 6) && flat(x, z, 0.8),
      (x, y, z) => { const s = 0.9 + rand() * 1.4; dummy.position.set(x, y - 0.2, z); dummy.rotation.set((rand() - 0.5) * 0.25, rand() * 6.28, (rand() - 0.5) * 0.25); dummy.scale.setScalar(s); });
  }
  // ----- kaya sutunlari: ust uste binmis bloklar; ucarken aralarindan gecilir -----
  {
    const g1 = colored(blob(2, 0.5, 11, 1), () => [0, 0.9, 1]);
    const geo = join([[g1, at(0, 4, 0, 2.3, 4.6, 2.3)], [g1, at(0.3, 10.5, -0.2, 1.7, 3.2, 1.7, 1.3)], [g1, at(-0.2, 15.2, 0.2, 2.6, 1.7, 2.6, 2.6)], [g1, at(0, 17.6, 0, 1.2, 1.4, 1.2, 0.7)]]);
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
    scatter(geo, T.material, 260, 1650, (x, z) => fbm(x * 0.004 + 5, z * 0.004 - 21, 2) > 0.55 && clear(x, z, 40) && flat(x, z, 0.88),
      (x, y, z) => { const s = 0.8 + Math.pow(rand(), 2) * 2.4; dummy.position.set(x, y - 1, z); dummy.rotation.set(0, rand() * 6.28, 0); dummy.scale.set(s, s * (0.8 + rand() * 0.7), s); T.addCollider(x, z, 2.4 * s, y - 2, y + 18 * s * 0.9); });
  }
  // ----- taslar: her yere serpili kucuk kayalar -----
  scatter(colored(blob(1, 0.6, 21, 0.7), () => [0, 0.9, 1]), T.material, 5200, 1750, (x, z) => clear(x, z, 1) && flat(x, z, 0.6),
    (x, y, z) => { const s = 0.25 + Math.pow(rand(), 3) * 1.6; dummy.position.set(x, y + s * 0.2, z); dummy.rotation.set(rand() * 3, rand() * 6.28, rand() * 3); dummy.scale.set(s * (0.8 + rand() * 0.7), s * (0.5 + rand() * 0.5), s * (0.8 + rand() * 0.7)); }, false, 460);
  // ----- sazlar: su kiyilarinda -----
  {
    const reed = colored(new THREE.CylinderGeometry(0.015, 0.04, 2.2, 4).translate(0, 1.1, 0), (x, y) => [0.3 + y * 0.08, 0.34 + y * 0.04, 0.14]);
    const geo = join([[reed, at(0, 0, 0)], [reed, at(0.18, 0, 0.1, 1, 0.8, 1, 0, 0.12)], [reed, at(-0.14, 0, 0.16, 1, 1.15, 1, 0, -0.1)], [reed, at(0.05, 0, -0.2, 1, 0.65, 1, 0, 0.06)]]);
    const count = Math.round(1500 * density), mesh = new THREE.InstancedMesh(geo, swayMat(0.07), count); mesh.frustumCulled = false; mesh.receiveShadow = true; let n = 0;
    for (let tries = 0; n < count && tries < count * 6; tries++) {
      const p = POOLS[Math.floor(rand() * POOLS.length)], a = rand() * 6.28, r = p.r + 0.5 + rand() * 7, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r, y = T.heightAt(x, z);
      if (y < p.y - 1.2 || y > p.y + 2.5) continue;
      const s = 0.7 + rand() * 0.8; dummy.position.set(x, y - 0.1, z); dummy.rotation.set(0, rand() * 6.28, 0); dummy.scale.setScalar(s); dummy.updateMatrix(); mesh.setMatrixAt(n++, dummy.matrix);
    }
    mesh.count = n; scene.add(mesh);
  }
  // ----- ruzgar direkleri: sirtlarda donen eski turbinler -----
  {
    const metal = new THREE.MeshStandardMaterial({ color: 0x4a4f55, roughness: 0.6, metalness: 0.7 }), rust = new THREE.MeshStandardMaterial({ color: 0x7d452f, roughness: 0.7, metalness: 0.5 });
    const mastGeo = new THREE.CylinderGeometry(0.35, 0.8, 26, 8).translate(0, 13, 0), hubGeo = new THREE.BoxGeometry(1.4, 1.4, 3.2), bladeGeo = new THREE.BoxGeometry(0.25, 9, 0.9).translate(0, 4.8, 0);
    for (let i = 0, tries = 0; i < Math.round(22 * density) && tries < 2000; tries++) {
      const x = (rand() * 2 - 1) * 1500, z = (rand() * 2 - 1) * 1500; if (!clear(x, z, 60) || !flat(x, z, 0.93) || F.masts.some((m) => Math.hypot(m.x - x, m.z - z) < 160)) continue;
      const y = T.heightAt(x, z), g = new THREE.Group(); g.position.set(x, y - 0.5, z); g.rotation.y = rand() * 6.28;
      const mast = new THREE.Mesh(mastGeo, metal), hub = new THREE.Mesh(hubGeo, rust), rotor = new THREE.Group(); hub.position.y = 26; rotor.position.set(0, 26, 1.8);
      for (let b = 0; b < 3; b++) { const bl = new THREE.Mesh(bladeGeo, metal); bl.rotation.z = b * Math.PI * 2 / 3; bl.castShadow = shadows; rotor.add(bl); }
      mast.castShadow = shadows; g.add(mast, hub, rotor); scene.add(g); T.addCollider(x, z, 1.2, y - 1, y + 27);
      F.masts.push({ x, z, rotor, speed: 0.5 + rand() * 0.9 }); i++;
    }
  }
  F.update = (dt, time) => { swayU.uTime.value = time; cullChunks(G.camera.position, density); const k = 1 + (G.world ? G.world.storm * 3 : 0); for (const m of F.masts) m.rotor.rotation.z += dt * m.speed * k; };
  return F;
}
