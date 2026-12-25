// KAVRAN - kesif ve yasayan dunya: kesif kuleleri, ruzgar tunelleri, kayitlar ve gizli yerler, karakollar,
// devriyeler ve konvoy, gayzerler, hava bosluklari, gaz cepleri, simsek hucresi, yikilabilir sutunlar, yan hedefler
import * as THREE from 'three';
import { tune, TEXT, POIS, POOLS, WINDS, BIOMES, LORE, QUESTS } from '../config.js';
import { rng, clamp } from './terrain.js';
import { rocky, join, at, blob } from './realm.js';

const V3 = THREE.Vector3;

export function createFrontier(G, shadows) {
  const scene = G.scene, T = G.terrain, R = G.realm, rand = rng(4242);
  const F = { towers: [], jets: [], logs: [], outposts: [], geysers: [], drafts: [], gas: [], pillars: [], patrols: [], quests: [], cell: null,
    logsGot: 0, secretsGot: 0, towersGot: 0, outpostsGot: 0, convoys: 0, pillarsDown: 0, jetsRidden: 0, tunnelsRun: 0, landmarksGot: 0, airKills: 0, questsDone: 0 };
  const tmp = new V3(), tmp2 = new V3(), up = new V3(0, 1, 0);
  const metal = new THREE.MeshStandardMaterial({ color: 0x41474d, roughness: 0.55, metalness: 0.8 }), rust = new THREE.MeshStandardMaterial({ color: 0x7d452f, roughness: 0.72, metalness: 0.5 });
  const glow = (r, g, b) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), toneMapped: false });
  const soft = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  const add = (geo, material, x, y, z, cast = true) => { const m = new THREE.Mesh(geo, material); m.position.set(x, y, z); m.castShadow = shadows && cast; m.receiveShadow = true; scene.add(m); return m; };
  const clear = (x, z, m = 0) => POIS.every((p) => Math.hypot(x - p.x, z - p.z) > p.r1 + m) && POOLS.every((p) => Math.hypot(x - p.x, z - p.z) > p.r + 4 + m) && WINDS.every((p) => Math.hypot(x - p.x, z - p.z) > p.r + m);
  const taken = [];
  function spot(minNy, margin, gap, range = 1250, test, own) { // duz, bos ve digerlerinden uzak bir nokta; own: yalnizca kendi turune uzaklik aranir
    for (let i = 0; i < 3000; i++) {
      const x = (rand() * 2 - 1) * range, z = (rand() * 2 - 1) * range;
      if (!clear(x, z, margin) || T.normalAt(x, z).y < minNy || taken.some((t) => Math.hypot(t[0] - x, t[1] - z) < (own ? 45 : gap)) || (own && own.some((t) => Math.hypot(t[0] - x, t[1] - z) < gap)) || (test && !test(x, z))) continue;
      taken.push([x, z]); if (own) own.push([x, z]); return [x, z, T.heightAt(x, z)];
    }
    return null;
  }
  for (const l of R.landmarks) taken.push([l.x, l.z]);

  // ---------- gosterge parcalari ----------
  const hudEl = document.getElementById('hud');
  const mk = (id, css) => { const d = document.createElement('div'); d.id = id; d.style.cssText = css; hudEl.appendChild(d); return d; };
  const zoneEl = mk('zone', 'position:absolute;left:50%;top:15%;transform:translateX(-50%);font:300 30px system-ui;letter-spacing:.5em;color:#fff;text-shadow:0 2px 14px #000;opacity:0;transition:opacity .8s;white-space:nowrap;pointer-events:none');
  const loreEl = mk('lore', 'position:absolute;left:50%;bottom:21%;transform:translateX(-50%);max-width:640px;font:italic 400 17px Georgia,serif;color:#dff3ff;text-align:center;text-shadow:0 1px 8px #000;opacity:0;transition:opacity .6s;pointer-events:none');
  const questEl = mk('quests', 'position:absolute;left:22px;top:118px;font:500 12px system-ui;color:#cfe3ee;text-shadow:0 1px 4px #000;line-height:1.75;pointer-events:none');
  let zoneT = 0, loreT = 0;
  G.hud.zone = (name) => { zoneEl.textContent = name; zoneEl.style.opacity = 1; zoneT = 3.2; };
  G.hud.lore = (text) => { loreEl.textContent = text; loreEl.style.opacity = 1; loreT = 7; };
  const marks = { tower: [], outpost: [], log: [] };
  for (let i = 0; i < 3; i++) { for (const k of ['tower', 'outpost', 'log']) { const d = G.hud.marker(k === 'outpost' ? 'nest' : k === 'tower' ? 'core' : ''); d.style.display = 'none'; marks[k].push(d); } }

  // ---------- kesif kuleleri: tepesine konunca cevredeki her seyi haritaya acar ----------
  {
    const geo = join([[new THREE.CylinderGeometry(1.1, 2.2, 46, 8), at(0, 23, 0)], [new THREE.CylinderGeometry(6.4, 5.2, 0.9, 16), at(0, 46, 0)], [new THREE.CylinderGeometry(0.25, 0.25, 9, 6), at(0, 51, 0)],
      ...[0, 1, 2].map((i) => [new THREE.CylinderGeometry(0.3, 0.3, 30, 5), at(Math.cos(i * 2.094) * 4.5, 14, Math.sin(i * 2.094) * 4.5, 1, 1, 1, 0, Math.sin(i * 2.094) * 0.3, -Math.cos(i * 2.094) * 0.3)])]);
    for (let i = 0; i < 6; i++) {
      const s = spot(0.94, 40, 560, 1300, (x, z) => T.heightAt(x, z) > 70); if (!s) break;
      const [x, z, y] = s; add(geo, metal, x, y - 1, z);
      const lamp = add(new THREE.SphereGeometry(1.1, 10, 8), glow(2.4, 1.3, 0.4), x, y + 55.5, z, false), beam = add(new THREE.CylinderGeometry(0.5, 0.5, 260, 6, 1, true), soft(0xffb060, 0.16), x, y + 185, z, false);
      T.addCollider(x, z, 2, y - 2, y + 43.5); T.addPlatform(x, z, 6, y + 45.5);
      F.towers.push({ x, z, y: y + 45.5, lamp, beam, on: false, seen: false, pos: new V3(x, y + 50, z) });
    }
  }

  // ---------- ruzgar tunelleri: icine girince akinti seni ucurur ----------
  {
    const ringGeo = new THREE.TorusGeometry(13, 0.3, 6, 36), ringMat = soft(0x8fe6ff, 0.75);
    const lines = [[-1150, 520, -150, 1180], [-420, -1180, 760, -1080], [1150, -820, 1080, 520], [-1180, -520, -820, 620], [-520, 60, 520, 420]];
    for (const [x0, z0, x1, z1] of lines) {
      const len = Math.hypot(x1 - x0, z1 - z0), dir = new V3((x1 - x0) / len, 0, (z1 - z0) / len); let top = 0;
      for (let s = 0; s <= len; s += 25) top = Math.max(top, T.heightAt(x0 + dir.x * s, z0 + dir.z * s));
      const y = Math.min(top + 48, R.cloudY - 26), a = new V3(x0, y, z0), rings = [];
      for (let s = 0; s <= len; s += 70) { const m = add(ringGeo, ringMat, x0 + dir.x * s, y, z0 + dir.z * s, false); m.rotation.y = Math.atan2(dir.x, dir.z); rings.push(m); }
      F.jets.push({ a, dir, len, y, rings, inside: false, enteredAt: 0, seen: false, x: x0 + dir.x * len / 2, z: z0 + dir.z * len / 2, b: new V3(x1, y, z1) });
    }
  }

  // ---------- kayitlar: acik yerdekiler isikli; gizli yerdekiler ancak bulunursa ----------
  {
    const tabGeo = new THREE.BoxGeometry(0.55, 0.85, 0.09), tabMat = glow(0.6, 1.9, 2.4), secretMat = glow(2.4, 1.6, 0.5), beamGeo = new THREE.CylinderGeometry(0.22, 0.22, 44, 6, 1, true), beamMat = soft(0x8fe6ff, 0.22);
    const place = (pos, secret, kind) => {
      const mesh = add(tabGeo, secret ? secretMat : tabMat, pos.x, pos.y, pos.z, false), beam = secret ? null : add(beamGeo, beamMat, pos.x, pos.y + 22, pos.z, false);
      F.logs.push({ pos: pos.clone(), mesh, beam, secret, kind, got: false, seen: false, x: pos.x, z: pos.z });
    };
    for (const s of R.secrets) place(s.pos, true, s.kind);
    for (let i = 0; i < 14; i++) { const s = spot(0.9, 20, 240, 1350); if (s) place(new V3(s[0], s[2] + 1.5, s[1]), false, 'acik'); }
  }

  // ---------- karakollar: Bekcileri temizle, G ile ele gecir; yeniden dogma ve ikmal noktasi olur ----------
  {
    const geo = join([[new THREE.CylinderGeometry(12, 13, 1.4, 6), at(0, 0.3, 0)], [new THREE.CylinderGeometry(0.5, 0.7, 16, 8), at(0, 8, 0)], [new THREE.BoxGeometry(5, 3, 3.4), at(6, 2.3, 3, 1, 1, 1, 0.5)], [new THREE.BoxGeometry(3, 2.2, 3), at(-6, 1.9, -4, 1, 1, 1, 1.1)],
      ...[0, 1, 2, 3, 4, 5].map((i) => [new THREE.BoxGeometry(1.2, 5, 1.2), at(Math.cos(i * 1.047) * 11.4, 2.6, Math.sin(i * 1.047) * 11.4)])]);
    const names = ['Kuzey Karakolu', 'Vadi Karakolu', 'Sırt Karakolu'], posts = [];
    for (let i = 0; i < 3; i++) {
      const s = spot(0.955, 170, 600, 1250, null, posts); if (!s) break;
      const [x, z, y] = s; add(geo, rust, x, y, z);
      const lamp = add(new THREE.SphereGeometry(1.5, 12, 10), glow(2.4, 0.5, 0.3), x, y + 17, z, false);
      T.addCollider(x, z, 1, y - 1, y + 16);
      F.outposts.push({ name: names[i], x, z, y, lamp, guards: null, owned: false, hold: 0, supplyT: 0, seen: false, pos: new V3(x, y + 12, z) });
    }
  }

  // ---------- gayzerler: araliklarla puskurur; ustunden gecen yukari firlar ----------
  {
    const ventGeo = rocky(new THREE.CylinderGeometry(1.4, 3.2, 1.8, 10, 1, true).translate(0, 0.7, 0)), core = soft(0xbfe8ff, 0.5);
    for (let i = 0; i < 9; i++) {
      const b = BIOMES[2], s = spot(0.95, 20, 200, 1300, i < 4 ? (x, z) => Math.hypot(x - b.x, z - b.z) < b.r * 0.9 : null); if (!s) continue;
      const [x, z, y] = s; add(ventGeo, T.material, x, y, z); const jet = add(new THREE.CylinderGeometry(1.2, 2.6, 70, 10, 1, true).translate(0, 35, 0), core, x, y, z, false); jet.visible = false;
      F.geysers.push({ x, z, y, jet, phase: rand() * 9, on: false, said: false, seen: false, pos: new V3(x, y + 1, z) });
    }
  }
  // ---------- hava bosluklari: asagi ceker ----------
  for (let i = 0; i < 4; i++) { const s = spot(0.5, 60, 420, 1200); if (s) F.drafts.push({ x: s[0], z: s[1], y: s[2], r: 75, seen: false }); }
  // ---------- gaz cepleri: kukurt golcuklerinin ustunde; basinci emer ----------
  {
    const geo = blob(2, 0.5, 8.8, 0.6), m = new THREE.MeshBasicMaterial({ color: 0x9fc23a, transparent: true, opacity: 0.2, depthWrite: false });
    for (const p of R.sulfur.slice(0, 7)) { const mesh = add(geo, m, p.x, p.y + 7, p.z, false); mesh.scale.setScalar(p.r + 9); F.gas.push({ x: p.x, z: p.z, y: p.y, r: p.r + 9, mesh, seen: false }); }
  }
  // ---------- simsek hucresi: haritada gezen kara bulut; altina yildirim duser ----------
  {
    const g = new THREE.Group(), geo = blob(2, 0.6, 12.5, 0.45), m = new THREE.MeshBasicMaterial({ color: 0x1b1e26, transparent: true, opacity: 0.92, fog: true });
    for (let i = 0; i < 7; i++) { const c = new THREE.Mesh(geo, m); c.position.set((rand() - 0.5) * 220, (rand() - 0.5) * 22, (rand() - 0.5) * 220); c.scale.setScalar(60 + rand() * 70); g.add(c); }
    scene.add(g); F.cell = { g, x: 0, z: 0, y: 0, r: 190, t: 0, strike: null, phase: rand() * 6.28 };
  }
  // ---------- yikilabilir sutunlar: patlamayla coker, altindaki Bekcileri ezer ----------
  {
    const g1 = rocky(blob(2, 0.5, 31, 1)), geo = join([[g1, at(0, 5, 0, 2.6, 5.6, 2.6)], [g1, at(0.3, 13, -0.2, 2, 4, 2, 1.3)], [g1, at(-0.2, 19.5, 0.2, 3.2, 2.2, 3.2, 2.6)]]), crack = glow(2.2, 0.9, 0.3);
    for (let i = 0; i < 18; i++) {
      const s = spot(0.93, 26, 150, 1300); if (!s) continue;
      const [x, z, y] = s, sc = 1 + rand() * 0.8, grp = new THREE.Group(); grp.position.set(x, y - 1, z); grp.rotation.y = rand() * 6.28;
      const body = new THREE.Mesh(geo, T.material); body.castShadow = shadows; body.receiveShadow = true; body.scale.setScalar(sc); grp.add(body);
      const band = new THREE.Mesh(new THREE.TorusGeometry(2.5 * sc, 0.14, 5, 18).rotateX(Math.PI / 2), crack); band.position.y = 9.6 * sc; grp.add(band); scene.add(grp);
      F.pillars.push({ x, z, y, sc, grp, col: null, down: false, fall: 0, axis: rand() * 6.28, seen: false, pos: new V3(x, y + 10 * sc, z) });
    }
    const explode = G.fx.explode;
    G.fx.explode = (p, size) => { explode(p, size); const r = size === 'L' ? 16 : size === 'M' ? 10 : 6; for (const c of F.pillars) if (!c.down && Math.hypot(p.x - c.x, p.z - c.z) < r + 2.5 * c.sc && p.y < c.y + 24 * c.sc && p.y > c.y - 6) topple(c); };
  }
  function topple(c) {
    c.down = true; c.fall = 0.001; F.pillarsDown++; if (c.col) { T.removeCollider(c.col); c.col = null; }
    G.audio.collapse(c.pos); G.rig.shake(0.5 * Math.max(0.1, 1 - c.pos.distanceTo(G.player.pos) / 160)); G.round.addPoints(120); G.hud.toast(TEXT.pillar, 'gold');
    tmp.set(c.x + Math.sin(c.axis) * 12 * c.sc, c.y + 2, c.z + Math.cos(c.axis) * 12 * c.sc); G.enemies.area(tmp, 15 * c.sc, 320, null, 0);
    for (let i = 0; i < 6; i++) { tmp2.copy(tmp).lerp(c.pos, i / 6); G.fx.puff(tmp2, 3, 3.5, [0.62, 0.52, 0.42], 0.5, 1.5, 4); }
  }

  // ---------- devriyeler ve konvoy ----------
  const routes = [[[-650, 620], [-150, 250], [250, 620], [-250, 1000]], [[380, -520], [820, -250], [520, 120], [80, -150]], [[-300, -200], [250, -620], [700, -900], [800, 500], [150, 420]]];
  function spawnParty(i, at0) {
    const route = routes[i], convoy = i === 2, w = route[at0 % route.length], types = convoy ? ['tasiyici', 'kazici', 'kazici', 'sapan'] : ['kazici', 'kazici', 'sapan', 'ari', 'ari'];
    const members = types.map((t, k) => G.enemies.spawn(t, w[0] + Math.cos(k * 1.4) * 9, w[1] + Math.sin(k * 1.4) * 9, { elite: !convoy && k === 0 && G.round.alarm >= 2 })).filter(Boolean);
    for (const e of members) e.keep = false;
    return { route, convoy, members, at: (at0 + 1) % route.length, stuck: 0, respawn: 0, carrier: convoy ? members.find((e) => e.type === 'tasiyici') : null, paid: false };
  }

  // ---------- yan hedefler ----------
  const questValue = { air: () => F.airKills, race: () => G.world.racesWon, logs: () => F.logsGot, chain: () => G.player.bestChain, tower: () => F.towersGot, sonic: () => G.player.sonics, convoy: () => F.convoys, outpost: () => F.outpostsGot,
    pillar: () => F.pillarsDown, jet: () => F.jetsRidden, speed: () => Math.round(G.player.topSpeed * 3.6), secret: () => F.secretsGot, tunnel: () => F.tunnelsRun, nest: () => G.round.nests };

  F.reset = () => {
    for (const k of ['logsGot', 'secretsGot', 'towersGot', 'outpostsGot', 'convoys', 'pillarsDown', 'jetsRidden', 'tunnelsRun', 'landmarksGot', 'airKills', 'questsDone']) F[k] = 0;
    for (const t of F.towers) { t.on = false; t.seen = false; t.lamp.material.color.setRGB(2.4, 1.3, 0.4); t.beam.visible = true; }
    for (const l of F.logs) { l.got = false; l.seen = false; l.mesh.visible = true; if (l.beam) l.beam.visible = true; }
    for (const o of F.outposts) { o.owned = false; o.guards = null; o.hold = 0; o.supplyT = 0; o.seen = false; o.lamp.material.color.setRGB(2.4, 0.5, 0.3); }
    for (const c of F.pillars) { c.down = false; c.fall = 0; c.seen = false; c.grp.rotation.set(0, c.grp.rotation.y, 0); c.grp.position.y = c.y - 1; c.grp.visible = true; if (!c.col) { T.addCollider(c.x, c.z, 2.6 * c.sc, c.y - 2, c.y + 21 * c.sc); c.col = T.colliders[T.colliders.length - 1]; } }
    for (const l of R.landmarks) l.seen = !!l.big;
    for (const j of F.jets) { j.inside = false; j.seen = false; } for (const g of [...F.geysers, ...F.drafts, ...F.gas]) g.seen = false;
    for (const t of R.tunnels) { t.side = -1; t.seen = false; }
    F.patrols = routes.map((r, i) => spawnParty(i, i));
    const pool = [...QUESTS]; F.quests = []; for (let i = 0; i < 3; i++) F.quests.push({ ...pool.splice(Math.floor(Math.random() * pool.length), 1)[0], done: false });
    lastKills = 0; drawQuests();
  };
  let lastKills = 0, questT = 0;
  function drawQuests() { questEl.innerHTML = `<b style="letter-spacing:.2em;color:#fff">${TEXT.quests}</b><br>` + F.quests.map((q) => { const v = Math.min(q.n, questValue[q.key]()); return `<span style="opacity:${q.done ? 0.5 : 1}">${q.done ? '✓' : '○'} ${q.text} <b>${q.done ? '' : v + '/' + q.n}</b></span>`; }).join('<br>'); }
  const reveal = (x, z, r) => { for (const list of [F.logs.filter((l) => !l.secret), F.towers, F.outposts, F.jets, F.geysers, F.drafts, F.gas, F.pillars, R.landmarks, R.tunnels]) for (const o of list) if (Math.hypot(o.x - x, o.z - z) < r) o.seen = true; };

  // ---------- sabit adim ----------
  F.step = (h) => {
    const P = G.player, Rd = G.round; if (Rd.phase === 'entry' || P.state === 'dead') return;
    const flying = P.flying(), px = P.pos.x, pz = P.pos.z, py = P.pos.y;
    // havada oldurme sayaci
    if (P.grounded && P.state === 'ground') F.airKills = 0; else if (G.enemies.kills > lastKills) F.airKills += G.enemies.kills - lastKills;
    lastKills = G.enemies.kills;

    // kesif kuleleri
    for (const t of F.towers) {
      if (t.on || Math.hypot(px - t.x, pz - t.z) > 8 || Math.abs(py - t.y) > 7) continue;
      t.on = true; t.seen = true; F.towersGot++; t.lamp.material.color.setRGB(0.5, 1.9, 2.4); t.beam.visible = false; reveal(t.x, t.z, 850);
      Rd.addPoints(250); P.pressure = 100; P.boostLocked = false; G.hud.toast(TEXT.tower, 'gold'); G.audio.core(); G.fx.ring(t.pos.clone(), 40, 1.1, up.clone(), 0x8fe6ff); if (G.suit) G.suit.shock(t.pos, 1.2);
    }
    // ruzgar tunelleri
    for (const j of F.jets) {
      tmp.copy(P.pos).sub(j.a); const s = tmp.dot(j.dir), off = Math.sqrt(Math.max(0, tmp.lengthSq() - s * s));
      const inside = flying && s > -6 && s < j.len + 6 && off < 15;
      if (inside) {
        const fwd = P.dir.dot(j.dir) >= 0 ? 1 : -1; P.jet = 0.3; P.jetDir.copy(j.dir).multiplyScalar(fwd);
        tmp2.copy(j.a).addScaledVector(j.dir, clamp(s, 0, j.len)).sub(P.pos); P.pos.addScaledVector(tmp2, Math.min(1, h * 1.6)); // akintinin ortasina ceker
        if (!j.inside) { j.inside = true; j.seen = true; j.from = s; G.hud.toast(TEXT.jet, 'good'); G.audio.whoosh(); P.addSurge(tune.surgeStep); P.boostLocked = false; }
        if (Math.random() < 0.6) { tmp.copy(P.pos).addScaledVector(P.jetDir, 30 + Math.random() * 40); tmp.x += (Math.random() - 0.5) * 22; tmp.y += (Math.random() - 0.5) * 22; tmp.z += (Math.random() - 0.5) * 22; G.fx.trail(tmp, tmp2.copy(P.jetDir).multiplyScalar(-60), [0.7, 0.95, 1], 0.5, 0.3); }
      } else if (j.inside) { j.inside = false; if (Math.abs(s - j.from) > j.len * 0.6) { F.jetsRidden++; P.trick(TEXT.jetDone, 150); } }
    }
    // kaburga gecitleri
    for (const t of R.tunnels) {
      tmp.copy(t.b).sub(t.a); const len = tmp.length(); tmp.divideScalar(len); tmp2.copy(P.pos).sub(t.a); const s = tmp2.dot(tmp), off = Math.sqrt(Math.max(0, tmp2.lengthSq() - s * s));
      const inside = flying && s > -4 && s < len + 4 && off < 12;
      if (inside) { if (t.side < 0) t.side = s < len / 2 ? 0 : 1; t.seen = true; }
      else { if (t.side >= 0 && ((t.side === 0 && s >= len) || (t.side === 1 && s <= 0))) { F.tunnelsRun++; P.trick(TEXT.ribs, 200); P.addSurge(tune.surgeStep * 1.5); P.pressure = Math.min(100, P.pressure + 30); } t.side = -1; }
    }
    // kayitlar
    for (const l of F.logs) {
      if (l.got || l.pos.distanceToSquared(P.pos) > (flying ? 81 : 30)) continue;
      l.got = true; l.mesh.visible = false; if (l.beam) l.beam.visible = false; F.logsGot++; G.audio.lore(); G.hud.lore(`“${LORE[(F.logsGot - 1) % LORE.length]}”`);
      if (l.secret) { F.secretsGot++; Rd.addPoints(300); P.pressure = 100; P.shield = P.maxShield(); G.hud.toast(`${TEXT.secret} · ${F.logsGot}/${F.logs.length}`, 'gold'); } else { Rd.addPoints(100); G.hud.toast(`${TEXT.log} ${F.logsGot}/${F.logs.length}`, 'good'); }
      G.fx.sparks(l.pos, 16, [0.6, 0.9, 1], 8, 0.6, 0);
    }
    // simge yapilar: ilk yaklasmada kesfedilir
    for (const l of R.landmarks) if (!l.got && Math.hypot(px - l.x, pz - l.z) < 190) { l.got = true; l.seen = true; F.landmarksGot++; Rd.addPoints(150); G.hud.zone(l.name.toLocaleUpperCase('tr')); G.audio.pick(); }

    // karakollar
    for (const o of F.outposts) {
      const d = Math.hypot(px - o.x, pz - o.z);
      if (d < 420) o.seen = true;
      if (!o.owned) {
        if (!o.guards && d < 330) o.guards = ['kazici', 'kazici', 'siper', 'sapan', 'ari'].map((t, k) => { const e = G.enemies.spawn(t, o.x + Math.cos(k * 1.26) * 16, o.z + Math.sin(k * 1.26) * 16, { elite: k === 2 }); if (e) e.keep = true; return e; }).filter(Boolean);
        const left = o.guards ? o.guards.filter((e) => !e.dead).length : 1;
        if (o.guards && left === 0 && d < 15 && Math.abs(py - o.y) < 8) {
          G.hud.prompt(TEXT.capture, o.hold); P.interacting = true;
          if (G.input.held('interact')) o.hold += h / 2; else o.hold = Math.max(0, o.hold - h * 2);
          if (o.hold >= 1) { o.owned = true; o.hold = 0; F.outpostsGot++; o.lamp.material.color.setRGB(0.5, 1.9, 2.4); P.spawns.push({ x: o.x, z: o.z, name: o.name }); P.armor = tune.armor; P.shield = P.maxShield(); G.weapons.refill(); Rd.addPoints(500); G.hud.perk(TEXT.captured); G.audio.core(); G.fx.ring(o.pos.clone(), 30, 1, up.clone(), 0x8fe6ff); }
        } else { o.hold = 0; if (o.guards && left > 0 && d < 60) G.hud.warn(`${TEXT.guards} ${left}`); }
      } else { o.supplyT -= h; if (d < 12 && o.supplyT <= 0 && (P.armor < tune.armor || G.weapons.order.some((k) => G.weapons.ammo[k] < G.weapons.mag(k)))) { o.supplyT = 40; P.armor = tune.armor; P.shield = P.maxShield(); G.weapons.refill(); G.hud.toast(TEXT.cacheGot, 'good'); G.audio.pick(); } }
    }

    // devriyeler ve konvoy
    F.patrols.forEach((p, i) => {
      const alive = p.members.filter((e) => !e.dead);
      if (p.convoy && p.carrier && p.carrier.dead && !p.paid) { p.paid = true; F.convoys++; P.armor = tune.armor; G.weapons.refill(); Rd.addPoints(300); G.hud.perk(TEXT.convoy); G.audio.core(); }
      if (!alive.length) { p.respawn += h; if (p.respawn > 110) { const w = p.route[p.at]; if (Math.hypot(px - w[0], pz - w[1]) > 420) F.patrols[i] = spawnParty(i, p.at); } return; }
      const lead = p.carrier && !p.carrier.dead ? p.carrier : alive[0], w = p.route[p.at], d = Math.hypot(lead.pos.x - w[0], lead.pos.z - w[1]);
      p.stuck += h; if (d < 16 || p.stuck > 55) { p.at = (p.at + 1) % p.route.length; p.stuck = 0; }
      alive.forEach((e, k) => { if (!e.goal) e.goal = new V3(); if (e === lead) e.goal.set(w[0], 0, w[1]); else e.goal.set(lead.pos.x + Math.cos(k * 2.1) * 10, 0, lead.pos.z + Math.sin(k * 2.1) * 10); });
    });

    // gayzerler
    for (const g of F.geysers) {
      const k = (G.time + g.phase) % 9; g.on = k < 2.8;
      const d = Math.hypot(px - g.x, pz - g.z);
      if (d < 260) g.seen = true;
      if (g.on) {
        if (k < h * 1.5 && d < 400) G.audio.geyser(g.pos);
        if (d < 300) { tmp.copy(g.pos); G.fx.trail(tmp, tmp2.set((Math.random() - 0.5) * 5, 34 + Math.random() * 16, (Math.random() - 0.5) * 5), [0.85, 0.95, 1], 1.6, 1.3); if (Math.random() < 0.4) { tmp.y += 55 + Math.random() * 15; G.fx.puff(tmp, 1, 5, [0.9, 0.95, 1], 0.3, 3, 4); } }
        if (d < 8 && py > g.y - 1 && py < g.y + 95) {
          if (P.state === 'ground') { P.grounded = false; P.setState('hover'); }
          if (flying) { P.pos.y += 34 * h; P.addSurge(h * 30); } else P.vel.y = Math.max(P.vel.y, 30);
          P.pressure = Math.min(100, P.pressure + 40 * h); P.boostLocked = false; if (!g.said) { g.said = true; G.hud.toast(TEXT.geyser, 'good'); }
        } else g.said = false;
      }
    }
    // hava bosluklari
    for (const d of F.drafts) { if (Math.hypot(px - d.x, pz - d.z) < d.r && py < d.y + 260 && (flying || P.state === 'hover')) { d.seen = true; P.pos.y -= 13 * h; G.hud.warn(TEXT.draft); if (Math.random() < 0.5) { tmp.set(px + (Math.random() - 0.5) * 40, py + 14 + Math.random() * 14, pz + (Math.random() - 0.5) * 40); G.fx.trail(tmp, tmp2.set(0, -55, 0), [0.8, 0.85, 0.9], 0.4, 0.4); } } }
    // gaz cepleri
    for (const g of F.gas) { if (Math.hypot(px - g.x, pz - g.z) < g.r && py < g.y + g.r) { g.seen = true; P.pressure = Math.max(0, P.pressure - 20 * h); G.hud.warn(TEXT.gas); } }
    // simsek hucresi
    {
      const c = F.cell, a = G.time * 0.012 + c.phase; c.x = Math.cos(a) * 780 + Math.sin(a * 2.3) * 220; c.z = Math.sin(a) * 780 + Math.cos(a * 1.7) * 220; c.y = T.heightAt(c.x, c.z) + 210;
      const d = Math.hypot(px - c.x, pz - c.z), under = d < c.r && py < c.y;
      if (under) G.hud.warn(TEXT.cell);
      c.t -= h;
      if (c.strike) {
        c.strike.t -= h;
        if (c.strike.t <= 0) {
          const p = c.strike.p; tmp.set(c.x + (Math.random() - 0.5) * 60, c.y - 20, c.z + (Math.random() - 0.5) * 60);
          G.fx.bolt(tmp, p, 0xffffff, 0.5, 9, 0.22); G.fx.bolt(tmp, p, 0xb9a6ff, 1.3, 12, 0.14); G.fx.light(p, 0xcbbcff, 160, 0.3); G.fx.glow(p, [0.9, 0.85, 1], 9, 0.2); G.fx.sparks(p, 24, [0.85, 0.8, 1], 20, 0.6);
          G.audio.thunder(p); if (G.suit && p.distanceTo(P.pos) < 300) G.suit.shock(p, 0.9);
          if (Math.hypot(px - p.x, pz - p.z) < 10 && py < c.y) P.damage(34, p); G.enemies.area(p, 10, 150, null, 0);
          c.strike = null;
        }
      } else if (c.t <= 0 && d < 900) {
        c.t = under ? 1.9 : 2.6 + Math.random() * 2; const r = under ? 30 : c.r, a2 = Math.random() * 6.28, q = Math.sqrt(Math.random()) * r;
        const sx = (under ? px + P.vel.x * 0.6 : c.x) + Math.cos(a2) * q, sz = (under ? pz + P.vel.z * 0.6 : c.z) + Math.sin(a2) * q, p = new V3(sx, under && py - T.heightAt(sx, sz) > 12 ? py : T.heightAt(sx, sz) + 0.5, sz);
        c.strike = { p, t: 0.75 }; G.fx.ring(p, 10, 0.75, up.clone(), 0xb9a6ff);
      }
    }

    // yan hedefler
    questT -= h;
    if (questT <= 0) {
      questT = 0.5;
      for (const q of F.quests) if (!q.done && questValue[q.key]() >= q.n) { q.done = true; F.questsDone++; Rd.addPoints(400); P.pressure = 100; P.boostLocked = false; G.hud.perk(`${TEXT.questDone} · ${q.text}`); G.audio.core(); }
      drawQuests();
    }
  };

  // ---------- kare guncellemesi ----------
  F.update = (dt, time) => {
    const P = G.player;
    zoneT -= dt; if (zoneT <= 0) zoneEl.style.opacity = 0; loreT -= dt; if (loreT <= 0) loreEl.style.opacity = 0;
    for (const l of F.logs) if (!l.got) { l.mesh.rotation.y += dt * 1.6; l.mesh.position.y = l.pos.y + Math.sin(time * 2 + l.pos.x) * 0.25; }
    for (const j of F.jets) for (let i = 0; i < j.rings.length; i++) { const s = 1 + Math.sin(time * 3 - i * 0.9) * 0.08; j.rings[i].scale.set(s, s, 1); }
    for (const g of F.geysers) { g.jet.visible = g.on; if (g.on) g.jet.scale.set(1 + Math.sin(time * 30) * 0.12, 0.85 + Math.sin(time * 9) * 0.1, 1 + Math.cos(time * 27) * 0.12); }
    F.cell.g.position.set(F.cell.x, F.cell.y, F.cell.z); F.cell.g.rotation.y += dt * 0.03;
    for (const c of F.pillars) if (c.fall > 0 && c.fall < 1) { // devrilir, sonra topraga gomulur
      c.fall = Math.min(1, c.fall + dt / 1.2); const k = c.fall * c.fall;
      c.grp.rotation.x = Math.cos(c.axis - c.grp.rotation.y) * k * 1.45; c.grp.rotation.z = -Math.sin(c.axis - c.grp.rotation.y) * k * 1.45; c.grp.position.y = c.y - 1 - k * 2.5 * c.sc;
      if (c.fall >= 1) { G.fx.puff(c.pos, 8, 5, [0.6, 0.5, 0.4], 0.5, 1.2, 9); G.rig.shake(0.35 * Math.max(0, 1 - c.pos.distanceTo(P.pos) / 140)); }
    }
    // isaretler: en yakin acilmamis kule, karakol, gorulmus kayit
    const near = (list, ok, max) => list.filter(ok).map((o) => [o, Math.hypot(o.x - P.pos.x, o.z - P.pos.z)]).filter((q) => q[1] < max && q[1] > 14).sort((a, b) => a[1] - b[1]);
    const show = (els, items, label) => els.forEach((el, i) => { const q = items[i]; if (!q) { el.style.display = 'none'; return; } if (G.hud.project(q[0].pos, el)) el.lastChild.textContent = `${label(q[0])} · ${Math.round(q[1])} m`; });
    show(marks.tower, near(F.towers, (t) => !t.on, 700), () => TEXT.towerName);
    show(marks.outpost, near(F.outposts, (o) => !o.owned && o.seen, 800), (o) => o.name);
    show(marks.log, near(F.logs, (l) => !l.got && (l.seen || !l.secret), 260), () => TEXT.logName);
  };
  return F;
}
