// KAVRAN - harita ekrani (M), pusula seridi ve kendi isaretin (B ya da haritada sol tik)
import * as THREE from 'three';
import { POIS, POOLS, BIOMES, TEXT } from '../config.js';

export function createAtlas(G) {
  const A = { open: false, way: null }, T = G.terrain, HALF = 1800, SIZE = 640;
  const hud = document.getElementById('hud');
  const wrap = document.createElement('div'); wrap.id = 'atlas';
  wrap.style.cssText = `position:absolute;left:50%;top:50%;width:${SIZE}px;height:${SIZE}px;max-height:86vh;max-width:86vh;aspect-ratio:1;transform:translate(-50%,-50%);border:1px solid rgba(180,225,255,.55);background:#0b1014;box-shadow:0 0 60px rgba(0,0,0,.7);display:none;pointer-events:none`;
  const cv = document.createElement('canvas'); cv.width = cv.height = SIZE; cv.style.cssText = 'width:100%;height:100%;display:block'; wrap.appendChild(cv); hud.appendChild(wrap);
  const hint = document.createElement('div'); hint.style.cssText = 'position:absolute;left:0;right:0;bottom:-26px;text-align:center;font:500 12px system-ui;color:#cfe3ee;letter-spacing:.08em'; hint.textContent = TEXT.mapHint; wrap.appendChild(hint);
  const ctx = cv.getContext('2d');
  // zemin resmi: yukseklik, egim golgesi, bolge rengi; bir kez cizilir
  const base = document.createElement('canvas'); base.width = base.height = 320;
  {
    const c = base.getContext('2d'), img = c.createImageData(320, 320), d = img.data, cell = HALF * 2 / 320;
    for (let j = 0; j < 320; j++) for (let i = 0; i < 320; i++) {
      const x = -HALF + (i + 0.5) * cell, z = -HALF + (j + 0.5) * cell, h = T.heightAt(x, z), sh = (T.heightAt(x - 14, z - 14) - T.heightAt(x + 14, z + 14)) * 0.012, k = Math.min(1, Math.max(0, h / 260));
      let r = 96 + k * 110, g = 74 + k * 96, b = 56 + k * 80;
      for (const bm of BIOMES) { const w = Math.max(0, 1 - Math.hypot(x - bm.x, z - bm.z) / bm.r) * 1.6; if (w > 0) { const q = Math.min(0.6, w); r += (bm.fog[0] * 190 - r) * q; g += (bm.fog[1] * 190 - g) * q; b += (bm.fog[2] * 190 - b) * q; } }
      if (h > 227) { r = 225; g = 232; b = 240; }
      if (T.waterAt(x, z) > -1e8) { r = 40; g = 120; b = 140; }
      const l = Math.min(1.35, Math.max(0.45, 1 + sh)), o = (j * 320 + i) * 4; d[o] = r * l; d[o + 1] = g * l; d[o + 2] = b * l; d[o + 3] = 255;
    }
    c.putImageData(img, 0, 0);
  }
  // pusula
  const strip = document.createElement('div'); strip.id = 'compass';
  strip.style.cssText = 'position:absolute;left:50%;top:8px;width:460px;height:26px;transform:translateX(-50%);overflow:hidden;font:600 12px system-ui;color:#e8f4fa;text-shadow:0 1px 3px #000;pointer-events:none;mask-image:linear-gradient(90deg,transparent,#000 18%,#000 82%,transparent);-webkit-mask-image:linear-gradient(90deg,transparent,#000 18%,#000 82%,transparent)';
  hud.appendChild(strip);
  const dirs = ['K', '·', 'KD', '·', 'D', '·', 'GD', '·', 'G', '·', 'GB', '·', 'B', '·', 'KB', '·'].map((t, i) => { const d = document.createElement('span'); d.textContent = t; d.style.cssText = `position:absolute;top:4px;transform:translateX(-50%);opacity:${t === '·' ? 0.5 : 1}`; strip.appendChild(d); return { el: d, b: i * Math.PI / 8 }; });
  const tick = document.createElement('i'); tick.style.cssText = 'position:absolute;left:50%;top:0;width:1px;height:5px;background:#fff'; strip.appendChild(tick);
  const dots = []; for (let i = 0; i < 3; i++) { const d = document.createElement('i'); d.style.cssText = 'position:absolute;top:17px;width:7px;height:7px;transform:translateX(-50%) rotate(45deg);border:1.5px solid #fff'; strip.appendChild(d); dots.push(d); }
  const wayMark = G.hud.marker('gate'); wayMark.style.display = 'none';
  const cur = { x: 0, z: 0 }, v = new THREE.Vector3(), aim = new THREE.Vector3();
  const toMap = (x) => (x + HALF) / (HALF * 2) * SIZE;
  const wrapA = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

  A.reset = () => { A.way = null; A.open = false; wrap.style.display = 'none'; };
  function dot(x, z, color, r = 3, label) { const px = toMap(x), pz = toMap(z); ctx.fillStyle = color; ctx.beginPath(); ctx.arc(px, pz, r, 0, 6.28); ctx.fill(); if (label) { ctx.fillStyle = '#fff'; ctx.fillText(label, px + r + 3, pz + 4); } }
  function diamond(x, z, color, r = 5, fill) { const px = toMap(x), pz = toMap(z); ctx.beginPath(); ctx.moveTo(px, pz - r); ctx.lineTo(px + r, pz); ctx.lineTo(px, pz + r); ctx.lineTo(px - r, pz); ctx.closePath(); ctx.strokeStyle = color; ctx.lineWidth = 1.5; if (fill) { ctx.fillStyle = color; ctx.fill(); } ctx.stroke(); }
  function draw() {
    const P = G.player, F = G.frontier, R = G.realm;
    ctx.imageSmoothingEnabled = true; ctx.drawImage(base, 0, 0, SIZE, SIZE); ctx.font = '600 11px system-ui';
    for (const j of F.jets) if (j.seen) { ctx.strokeStyle = 'rgba(143,230,255,.85)'; ctx.lineWidth = 2; ctx.setLineDash([6, 5]); ctx.beginPath(); ctx.moveTo(toMap(j.a.x), toMap(j.a.z)); ctx.lineTo(toMap(j.b.x), toMap(j.b.z)); ctx.stroke(); ctx.setLineDash([]); }
    for (const d of F.drafts) if (d.seen) { ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.beginPath(); ctx.arc(toMap(d.x), toMap(d.z), d.r / (HALF * 2) * SIZE, 0, 6.28); ctx.stroke(); }
    for (const g of F.gas) if (g.seen) dot(g.x, g.z, 'rgba(170,210,60,.9)', 4);
    for (const g of F.geysers) if (g.seen) dot(g.x, g.z, '#bfe8ff', 2.5);
    for (const c of F.pillars) if (c.seen && !c.down) dot(c.x, c.z, '#ffb060', 2);
    for (const t of R.tunnels) if (t.seen) diamond(t.x, t.z, '#d9d0bd', 4, true);
    for (const l of R.landmarks) if (l.seen) dot(l.x, l.z, '#fff', 4, l.name);
    for (const t of F.towers) if (t.seen || t.on) diamond(t.x, t.z, t.on ? '#8fe6ff' : '#ffb454', 6, t.on);
    for (const o of F.outposts) if (o.seen) { diamond(o.x, o.z, o.owned ? '#8fe6ff' : '#ff5a4a', 7, true); ctx.fillStyle = '#fff'; ctx.fillText(o.name, toMap(o.x) + 10, toMap(o.z) + 4); }
    for (const l of F.logs) if (!l.got && l.seen) dot(l.x, l.z, '#8fe6ff', 2.5);
    for (const e of G.enemies.list) if (e.def.still) diamond(e.pos.x, e.pos.z, '#ff5a4a', 4);
    for (const p of POIS) { dot(p.x, p.z, p.gate ? '#fff' : p.core ? '#ffb454' : '#bfe8ff', 5, p.name); }
    const c = F.cell; ctx.fillStyle = 'rgba(40,30,70,.55)'; ctx.beginPath(); ctx.arc(toMap(c.x), toMap(c.z), c.r / (HALF * 2) * SIZE, 0, 6.28); ctx.fill(); ctx.fillStyle = '#d9ccff'; ctx.fillText(TEXT.cellName, toMap(c.x) - 20, toMap(c.z) + 4);
    if (A.way) diamond(A.way.x, A.way.z, '#fff', 8);
    // oyuncu oku
    const px = toMap(P.pos.x), pz = toMap(P.pos.z), yaw = G.rig.yaw; ctx.save(); ctx.translate(px, pz); ctx.rotate(Math.atan2(Math.sin(yaw), -Math.cos(yaw)));
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#0b1014'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(7, 8); ctx.lineTo(0, 4); ctx.lineTo(-7, 8); ctx.closePath(); ctx.stroke(); ctx.fill(); ctx.restore();
    // imlec
    const cx = toMap(cur.x), cz = toMap(cur.z); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(cx - 9, cz); ctx.lineTo(cx + 9, cz); ctx.moveTo(cx, cz - 9); ctx.lineTo(cx, cz + 9); ctx.stroke();
    ctx.fillStyle = '#cfe3ee'; ctx.fillText(G.realm.zone || '', 10, 18);
  }

  // her karede, kameradan once cagrilir: harita acikken fare imleci surer
  A.update = (dt) => {
    const I = G.input, P = G.player;
    if (G.mode !== 'play') { if (A.open) { A.open = false; wrap.style.display = 'none'; } return; }
    if (I.take('map')) { A.open = !A.open; wrap.style.display = A.open ? '' : 'none'; cur.x = P.pos.x; cur.z = P.pos.z; G.audio.ui(); }
    if (I.take('mark')) { // nisan alinan yere isaret
      G.rig.forward(aim); const d = T.rayHit(v.copy(G.camera.position), aim, 2500);
      if (d > 0) { A.way = new THREE.Vector3().copy(G.camera.position).addScaledVector(aim, d); A.way.y += 6; G.audio.ui(); } else A.way = null;
    }
    if (A.open) {
      const k = HALF * 2 / SIZE * 1.1; cur.x = Math.max(-HALF, Math.min(HALF, cur.x + I.lookX * k)); cur.z = Math.max(-HALF, Math.min(HALF, cur.z + I.lookY * k)); I.lookX = 0; I.lookY = 0;
      if (I.take('fire')) { I.hold('fire', false); const near = A.way && Math.hypot(A.way.x - cur.x, A.way.z - cur.z) < 40; A.way = near ? null : new THREE.Vector3(cur.x, T.heightAt(cur.x, cur.z) + 8, cur.z); G.audio.ui(); }
      draw();
    }
    // pusula
    const yaw = G.rig.yaw, head = Math.atan2(Math.sin(yaw), -Math.cos(yaw)), W = 460, per = W / 2.2;
    for (const d of dirs) { const a = wrapA(d.b - head); d.el.style.left = (W / 2 + a * per) + 'px'; }
    const bearing = (x, z) => wrapA(Math.atan2(x - P.pos.x, -(z - P.pos.z)) - head);
    const R = G.round, core = G.scenery.cores.find((c) => !c.taken), goal = R.phase === 'cores' && R.cores === 0 && core ? core.pos : POIS[4];
    const targets = [[goal.x, goal.z, '#ffb454'], A.way ? [A.way.x, A.way.z, '#fff'] : null, null];
    const t = G.frontier.towers.filter((q) => !q.on).sort((a, b) => Math.hypot(a.x - P.pos.x, a.z - P.pos.z) - Math.hypot(b.x - P.pos.x, b.z - P.pos.z))[0]; if (t) targets[2] = [t.x, t.z, '#8fe6ff'];
    dots.forEach((d, i) => { const q = targets[i]; if (!q) { d.style.display = 'none'; return; } d.style.display = ''; d.style.left = (W / 2 + Math.max(-1.05, Math.min(1.05, bearing(q[0], q[1]))) * per) + 'px'; d.style.borderColor = q[2]; });
    if (A.way) { const d = Math.round(P.pos.distanceTo(A.way)); if (d < 25) A.way = null; else if (G.hud.project(A.way, wayMark)) wayMark.lastChild.textContent = `${TEXT.wayName} · ${d} m`; } else wayMark.style.display = 'none';
  };
  return A;
}
