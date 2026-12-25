// KAVRAN - iskeletli aglar icin kenar korumali Loop alt bolumleme: poligon sayisini 4^n kat artirir,
// yumusak yuzeyleri yuvarlar, keskin kenarlari (zirh panelleri) ve ag sinirlarini yerinde birakir.
import * as THREE from 'three';

// geo: BufferGeometry (position, istege bagli skinIndex/skinWeight/uv). Yeni, indekssiz bir geometri dondurur.
export function subdivide(geo, levels = 1, creaseDeg = 42, smoothDeg = 50) {
  const src = geo.index ? geo.toNonIndexed() : geo;
  const P = src.attributes.position, SI = src.attributes.skinIndex, SW = src.attributes.skinWeight, UV = src.attributes.uv;
  // kaynak: konuma gore kaynaklanmis kose noktasi listesi + ucgenler (kose basina uv)
  let verts = [], skins = [], tris = [], uvs = [];
  const key = new Map();
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = Math.round(x * 2e5) + '_' + Math.round(y * 2e5) + '_' + Math.round(z * 2e5);
    let id = key.get(k);
    if (id === undefined) {
      id = verts.length / 3; key.set(k, id); verts.push(x, y, z);
      if (SI) { const s = []; for (let j = 0; j < 4; j++) { const w = SW.getComponent(i, j); if (w > 0) s.push(SI.getComponent(i, j), w); } skins.push(s); }
    }
    tris.push(id); if (UV) uvs.push(UV.getX(i), UV.getY(i));
  }
  const mixSkin = (a, b) => { // iki kosenin kemik agirliklarini ortala, en guclu dordunu tut
    const m = new Map(); for (const s of [a, b]) for (let j = 0; j < s.length; j += 2) m.set(s[j], (m.get(s[j]) || 0) + s[j + 1] * 0.5);
    const e = [...m.entries()].sort((p, q) => q[1] - p[1]).slice(0, 4); let sum = 0; for (const q of e) sum += q[1]; const out = []; for (const q of e) out.push(q[0], q[1] / sum); return out;
  };
  const cosCrease = Math.cos(creaseDeg * Math.PI / 180);

  for (let lv = 0; lv < levels; lv++) {
    const nv = verts.length / 3, nt = tris.length / 3;
    // yuz normalleri
    const fn = new Float32Array(nt * 3);
    for (let t = 0; t < nt; t++) {
      const a = tris[t * 3] * 3, b = tris[t * 3 + 1] * 3, c = tris[t * 3 + 2] * 3;
      const ux = verts[b] - verts[a], uy = verts[b + 1] - verts[a + 1], uz = verts[b + 2] - verts[a + 2], vx = verts[c] - verts[a], vy = verts[c + 1] - verts[a + 1], vz = verts[c + 2] - verts[a + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; fn[t * 3] = nx / l; fn[t * 3 + 1] = ny / l; fn[t * 3 + 2] = nz / l;
    }
    // kenarlar: iki yuzu, karsi koseleri ve keskinligi
    const edges = new Map(), ekey = (a, b) => a < b ? a * nv + b : b * nv + a;
    for (let t = 0; t < nt; t++) for (let e = 0; e < 3; e++) {
      const a = tris[t * 3 + e], b = tris[t * 3 + (e + 1) % 3], o = tris[t * 3 + (e + 2) % 3], k = ekey(a, b);
      let E = edges.get(k); if (!E) { E = { a, b, f: [], o: [], sharp: false, mid: -1 }; edges.set(k, E); } E.f.push(t); E.o.push(o);
    }
    const sharpN = new Int32Array(nv), sharpNb = new Array(nv), nbr = new Array(nv);
    for (let i = 0; i < nv; i++) { nbr[i] = []; sharpNb[i] = []; }
    for (const E of edges.values()) {
      if (E.f.length !== 2) E.sharp = true; else { const p = E.f[0] * 3, q = E.f[1] * 3; E.sharp = fn[p] * fn[q] + fn[p + 1] * fn[q + 1] + fn[p + 2] * fn[q + 2] < cosCrease; }
      nbr[E.a].push(E.b); nbr[E.b].push(E.a);
      if (E.sharp) { sharpN[E.a]++; sharpN[E.b]++; sharpNb[E.a].push(E.b); sharpNb[E.b].push(E.a); }
    }
    // eski koselerin yeni konumu
    const out = new Array(nv * 3);
    for (let i = 0; i < nv; i++) {
      const x = verts[i * 3], y = verts[i * 3 + 1], z = verts[i * 3 + 2];
      if (sharpN[i] === 2) { const p = sharpNb[i][0] * 3, q = sharpNb[i][1] * 3; out[i * 3] = x * 0.75 + (verts[p] + verts[q]) * 0.125; out[i * 3 + 1] = y * 0.75 + (verts[p + 1] + verts[q + 1]) * 0.125; out[i * 3 + 2] = z * 0.75 + (verts[p + 2] + verts[q + 2]) * 0.125; }
      else if (sharpN[i] > 2 || sharpN[i] === 1) { out[i * 3] = x; out[i * 3 + 1] = y; out[i * 3 + 2] = z; }
      else { const n = nbr[i].length, be = n === 3 ? 3 / 16 : 3 / (8 * n); let sx = 0, sy = 0, sz = 0; for (const j of nbr[i]) { sx += verts[j * 3]; sy += verts[j * 3 + 1]; sz += verts[j * 3 + 2]; }
        out[i * 3] = x * (1 - n * be) + sx * be; out[i * 3 + 1] = y * (1 - n * be) + sy * be; out[i * 3 + 2] = z * (1 - n * be) + sz * be; }
    }
    // kenar noktalari
    const nskins = skins.length ? skins.slice() : skins;
    for (const E of edges.values()) {
      const a = E.a * 3, b = E.b * 3; E.mid = out.length / 3;
      if (E.sharp) out.push((verts[a] + verts[b]) * 0.5, (verts[a + 1] + verts[b + 1]) * 0.5, (verts[a + 2] + verts[b + 2]) * 0.5);
      else { const c = E.o[0] * 3, d = E.o[1] * 3; out.push((verts[a] + verts[b]) * 0.375 + (verts[c] + verts[d]) * 0.125, (verts[a + 1] + verts[b + 1]) * 0.375 + (verts[c + 1] + verts[d + 1]) * 0.125, (verts[a + 2] + verts[b + 2]) * 0.375 + (verts[c + 2] + verts[d + 2]) * 0.125); }
      if (skins.length) nskins.push(mixSkin(skins[E.a], skins[E.b]));
    }
    // her ucgen dort ucgene
    const ntris = [], nuvs = [];
    for (let t = 0; t < nt; t++) {
      const a = tris[t * 3], b = tris[t * 3 + 1], c = tris[t * 3 + 2], ab = edges.get(ekey(a, b)).mid, bc = edges.get(ekey(b, c)).mid, ca = edges.get(ekey(c, a)).mid;
      ntris.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
      if (UV) { const u = uvs, i = t * 6, ax = u[i], ay = u[i + 1], bx = u[i + 2], by = u[i + 3], cx = u[i + 4], cy = u[i + 5], abx = (ax + bx) / 2, aby = (ay + by) / 2, bcx = (bx + cx) / 2, bcy = (by + cy) / 2, cax = (cx + ax) / 2, cay = (cy + ay) / 2;
        nuvs.push(ax, ay, abx, aby, cax, cay, abx, aby, bx, by, bcx, bcy, cax, cay, bcx, bcy, cx, cy, abx, aby, bcx, bcy, cax, cay); }
    }
    verts = out; skins = nskins; tris = ntris; uvs = nuvs;
  }

  // cikti: indekssiz, kose normalleri acisi esik altindaki komsu yuzlerden ortalanir
  const nt = tris.length / 3, nv = verts.length / 3, fn = new Float32Array(nt * 3), fa = new Float32Array(nt), adj = new Array(nv);
  for (let i = 0; i < nv; i++) adj[i] = [];
  for (let t = 0; t < nt; t++) {
    const a = tris[t * 3] * 3, b = tris[t * 3 + 1] * 3, c = tris[t * 3 + 2] * 3;
    const ux = verts[b] - verts[a], uy = verts[b + 1] - verts[a + 1], uz = verts[b + 2] - verts[a + 2], vx = verts[c] - verts[a], vy = verts[c + 1] - verts[a + 1], vz = verts[c + 2] - verts[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz) || 1; fn[t * 3] = nx / l; fn[t * 3 + 1] = ny / l; fn[t * 3 + 2] = nz / l; fa[t] = l;
    adj[tris[t * 3]].push(t); adj[tris[t * 3 + 1]].push(t); adj[tris[t * 3 + 2]].push(t);
  }
  const cosS = Math.cos(smoothDeg * Math.PI / 180), pos = new Float32Array(nt * 9), nor = new Float32Array(nt * 9), si = SI ? new Uint16Array(nt * 12) : null, sw = SI ? new Float32Array(nt * 12) : null;
  for (let t = 0; t < nt; t++) for (let e = 0; e < 3; e++) {
    const v = tris[t * 3 + e], o = (t * 3 + e) * 3; pos[o] = verts[v * 3]; pos[o + 1] = verts[v * 3 + 1]; pos[o + 2] = verts[v * 3 + 2];
    let nx = 0, ny = 0, nz = 0; const fx = fn[t * 3], fy = fn[t * 3 + 1], fz = fn[t * 3 + 2];
    for (const q of adj[v]) { if (fn[q * 3] * fx + fn[q * 3 + 1] * fy + fn[q * 3 + 2] * fz > cosS) { nx += fn[q * 3] * fa[q]; ny += fn[q * 3 + 1] * fa[q]; nz += fn[q * 3 + 2] * fa[q]; } }
    const l = Math.hypot(nx, ny, nz) || 1; nor[o] = nx / l; nor[o + 1] = ny / l; nor[o + 2] = nz / l;
    if (si) { const s = skins[v], p = (t * 3 + e) * 4; for (let j = 0; j < 4; j++) { si[p + j] = s[j * 2] || 0; sw[p + j] = s[j * 2 + 1] || 0; } }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  if (si) { g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); }
  if (UV) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvs), 2));
  g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}
