// KAVRAN - harita ekrani (M), pusula seridi ve kendi isaretin (B ya da haritada sol tik)
import * as THREE from 'three';
import { POIS, POOLS, BIOMES, TEXT } from '../config.js';

export function createAtlas(G) {
  const A = { open: false, way: null }, T = G.terrain, HALF = 1560, SIZE = 640;
  const hud = document.getElementById('hud');
  const wrap = document.createElement('div'); wrap.id = 'atlas';
  wrap.style.cssText = `position:absolute;left:50%;top:50%;width:${SIZE}px;height:${SIZE}px;max-height:86vh;max-width:86vh;aspect-ratio:1;transform:translate(-50%,-50%);border:1px solid rgba(180,225,255,.55);background:#0b1014;box-shadow:0 0 60px rgba(0,0,0,.7);display:none;pointer-events:none`;
  const cv = document.createElement('canvas'); cv.width = cv.height = SIZE; cv.style.cssText = 'width:100%;height:100%;display:block'; wrap.appendChild(cv); hud.appendChild(wrap);
  const hint = document.createElement('div'); hint.style.cssText = 'position:absolute;left:0;right:0;bottom:-26px;text-align:center;font:500 12px system-ui;color:#cfe3ee;letter-spacing:.08em'; hint.textContent = TEXT.mapHint; wrap.appendChild(hint);
  const ctx = cv.getContext('2d');
  // zemin resmi: sehir plani; bir bina yikilinca yeniden cizilir
  const base = document.createElement('canvas'); base.width = base.height = SIZE;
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
    if (G.city.mapDirty) { G.city.drawMap(base.getContext('2d'), SIZE, HALF); G.city.mapDirty = false; }
    ctx.drawImage(base, 0, 0, SIZE, SIZE); ctx.font = '600 11px system-ui';
    for (const e of G.enemies.list) dot(e.pos.x, e.pos.z, e.ped ? '#ffd9a0' : '#8fe6ff', e.ped ? 1.2 : 2);
    dot(POIS[0].x, POIS[0].z, '#fff', 4, POIS[0].name);
    if (A.way) diamond(A.way.x, A.way.z, '#fff', 8);
    // oyuncu oku
    const px = toMap(P.pos.x), pz = toMap(P.pos.z), yaw = G.rig.yaw; ctx.save(); ctx.translate(px, pz); ctx.rotate(Math.atan2(Math.sin(yaw), -Math.cos(yaw)));
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#0b1014'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(7, 8); ctx.lineTo(0, 4); ctx.lineTo(-7, 8); ctx.closePath(); ctx.stroke(); ctx.fill(); ctx.restore();
    // imlec
    const cx = toMap(cur.x), cz = toMap(cur.z); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(cx - 9, cz); ctx.lineTo(cx + 9, cz); ctx.moveTo(cx, cz - 9); ctx.lineTo(cx, cz + 9); ctx.stroke();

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
    const targets = [null, A.way ? [A.way.x, A.way.z, '#fff'] : null, null];
    dots.forEach((d, i) => { const q = targets[i]; if (!q) { d.style.display = 'none'; return; } d.style.display = ''; d.style.left = (W / 2 + Math.max(-1.05, Math.min(1.05, bearing(q[0], q[1]))) * per) + 'px'; d.style.borderColor = q[2]; });
    if (A.way) { const d = Math.round(P.pos.distanceTo(A.way)); if (d < 25) A.way = null; else if (G.hud.project(A.way, wayMark)) wayMark.lastChild.textContent = `${TEXT.wayName} · ${d} m`; } else wayMark.style.display = 'none';
  };
  return A;
}
