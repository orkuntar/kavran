// KAVRAN - silahlar, mermiler, dort Bekci turu, saldiri sirasi ve baski yonetimi
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { WEAPONS as WP, ENEMIES, AI, ROUND, T } from './data.js';

const V3 = THREE.Vector3, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const appr = (cur, tgt, t, dt) => cur + (tgt - cur) * (1 - Math.exp(-dt * 3 / t));
const rnd = (a = 1) => (Math.random() * 2 - 1) * a;
const HITS = { // yerel x,y,z, yaricap, tur
  kazici: [[0, 1.1, 0.2, 1.35, 'body'], [0, 1.0, 1.7, 0.75, 'body'], [0, 1.85, -0.9, 0.65, 'weak'], [0, 0.4, 0, 1.25, 'limb']],
  siper: [[0, 2.0, 0, 2.1, 'body'], [0, 2.1, 1.7, 2.4, 'body'], [0, 1.9, -1.6, 0.85, 'weak'], [1.5, 0.5, 0, 0.9, 'limb'], [-1.5, 0.5, 0, 0.9, 'limb']],
  sapan: [[0, 0, 0, 1.0, 'body']],
  caylak: [[0, 0, 0.4, 1.2, 'body'], [0, 0, -1.2, 1.0, 'body'], [1.3, 0.1, -0.1, 0.65, 'weak'], [-1.3, 0.1, -0.1, 0.65, 'weak'], [3, 0.1, -1.2, 1.0, 'limb'], [-3, 0.1, -1.2, 1.0, 'limb']],
};
const CY = { kazici: 1.1, siper: 2.0, sapan: 0, caylak: 0 };

export function createCombat(G) {
  const scene = G.scene, W = G.world, tex = W.tex;
  const C = { enemies: [], shots: [], bolts: [], pickups: [], kills: 0, weapon: 'rifle', ammo: { rifle: WP.rifle.mag, launcher: WP.launcher.mag }, reloadT: 0, reloadDur: 1, fireCd: 0, spread: 0, missileCd: 0, locks: [], queue: [], level: 0, combat: 0 };
  const mk = (color, rough, metal) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, normalMap: tex.normal, normalScale: new THREE.Vector2(0.1, 0.1) });
  const mBody = mk(0x2c454a, 0.6, 0.7), mPlate = mk(0xcfc5ad, 0.8, 0.2), mDark = mk(0x171d1f, 0.6, 0.8);
  mPlate.side = THREE.DoubleSide;
  const mGlow = new THREE.MeshStandardMaterial({ color: 0x220800, emissive: 0xff6a1a, emissiveIntensity: 3.5, roughness: 0.4 });
  const tmp = new V3(), tmp2 = new V3(), pc = new V3();

  // ---------- Bekci modelleri: iskeletli robotlar (CC0); yuklenene kadar kodla cizilen govde gorunur ----------
  const MODEL = { kazici: { h: 2.5, y: 0 }, siper: { h: 4.4, y: 0 }, sapan: { h: 2.3, y: -1.15 }, caylak: { h: 3.6, y: -1.8 } }, glbs = {}, undressed = [];
  const PAL = { Main: 0x2c454a, 'Material.001': 0x2c454a, Orange: 0x2c454a, Main2: 0xcfc5ad, 'Material.002': 0xcfc5ad, Edge: 0xd8cfb8, 'Material.004': 0xd8cfb8, LightGrey: 0x6b7374 };
  function dress(md, type) { // gercek modeli giydir, kodla cizilen govdeyi gizle
    const src = glbs[type]; if (!src || md.rig) return;
    const keep = new Set([md.parts.weak, md.parts.charge]);
    md.g.traverse((c) => { if (c.isMesh && !keep.has(c) && !(type === 'siper' && c.material === mPlate)) c.visible = false; });
    const o = cloneSkinned(src.scene), M = MODEL[type]; o.scale.setScalar(src.k * M.h); o.position.y = M.y - src.minY * src.k * M.h;
    o.traverse((c) => { if (!c.isMesh) return; c.castShadow = true; c.frustumCulled = false; const n = c.material.name;
      c.material = /Eye|^Material$|LightGreen/.test(n) ? md.glow : PAL[n] === 0x2c454a ? md.body : PAL[n] ? (md.mats[n] ||= mk(PAL[n], 0.7, 0.3)) : mDark; });
    md.g.add(o);
    if (type === 'siper') md.g.traverse((c) => { if (c.isMesh && c.material === mPlate) { c.scale.y = 0.7; c.position.y = 1.5; } });
    const mixer = new THREE.AnimationMixer(o), acts = {};
    for (const c of src.animations) { const n = c.name.split('|').pop().replace('Dead', 'Death'); acts[n] = mixer.clipAction(c); }
    for (const n of ['Attack', 'Shoot']) if (acts[n]) { acts[n].setLoop(THREE.LoopOnce); acts[n].clampWhenFinished = true; }
    md.rig = { mixer, acts, cur: null };
  }
  function play(md, n, fade = 0.15) { const r = md.rig; if (!r) return; const a = r.acts[n] || r.acts.Idle; if (r.cur === a && a.loop !== THREE.LoopOnce) return; if (r.cur === a && a.isRunning()) return; a.reset().setEffectiveWeight(1).play(); if (r.cur && r.cur !== a) r.cur.crossFadeTo(a, fade, false); r.cur = a; }
  for (const type of Object.keys(MODEL)) new GLTFLoader().load('assets/models/' + type + '.glb', (g) => {
    g.scene.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(g.scene);
    glbs[type] = { scene: g.scene, animations: g.animations, k: 1 / (bb.max.y - bb.min.y), minY: bb.min.y };
    for (const [md, t] of undressed) if (t === type) dress(md, t);
  });
  function build(type) {
    const g = new THREE.Group(), body = mBody.clone(), glow = mGlow.clone(), parts = {};
    const m = (geo, mat, x, y, z, parent = g) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = true; parent.add(o); return o; };
    const box = (w, h, d, mat, x, y, z, parent) => m(new RoundedBoxGeometry(w, h, d, 3, Math.min(w, h, d) * 0.22), mat, x, y, z, parent);
    if (type === 'kazici') {
      const kb = m(new THREE.CapsuleGeometry(0.62, 1.5, 8, 18), body, 0, 1.1, 0); kb.rotation.x = Math.PI / 2; kb.scale.x = 1.35; box(1.5, 0.5, 1.2, body, 0, 1.0, -0.5); box(1.3, 0.3, 2.0, mPlate, 0, 1.6, 0.2); box(1.1, 0.6, 0.9, body, 0, 1.0, 1.65); box(0.8, 0.1, 0.06, glow, 0, 1.08, 2.12);
      for (const s of [-1, 1]) { const c = m(new THREE.ConeGeometry(0.17, 1, 8), mPlate, s * 0.35, 0.78, 2.4); c.rotation.x = Math.PI / 2; }
      const mot = m(new THREE.CylinderGeometry(0.5, 0.56, 0.75, 12), glow, 0, 1.85, -0.9); m(new THREE.TorusGeometry(0.55, 0.09, 6, 16), mDark, 0, 1.85, -0.9).rotation.x = Math.PI / 2; parts.weak = mot;
      parts.legs = [];
      for (const s of [-1, 1]) for (const f of [-1, 1]) { const lg = new THREE.Group(); lg.position.set(s * 0.9, 1.1, f * 0.85); g.add(lg); const u = box(0.26, 0.95, 0.26, body, s * 0.32, -0.12, 0, lg); u.rotation.z = s * 0.95; const l = box(0.2, 1.1, 0.2, mPlate, s * 0.78, -0.62, 0, lg); l.rotation.z = -s * 0.15; parts.legs.push(lg); }
    } else if (type === 'siper') {
      box(2.6, 2.6, 2.4, body, 0, 1.9, 0); const dome = m(new THREE.SphereGeometry(1.25, 20, 12, 0, 6.283, 0, 1.57), body, 0, 3.1, -0.1); dome.scale.y = 0.5; for (const s of [-1, 1]) box(0.8, 1, 3.2, mDark, s * 1.5, 0.5, 0);
      box(4.6, 3.8, 0.35, mPlate, 0, 2.1, 1.75); for (const s of [-1, 1]) box(1.7, 3.6, 0.3, mPlate, s * 2.9, 2.1, 1.25).rotation.y = -s * 0.6;
      box(2.2, 0.12, 0.06, glow, 0, 3.0, 1.95);
      const can = m(new THREE.CylinderGeometry(0.32, 0.4, 2.8, 10), mDark, 0, 3.55, 0.9); can.rotation.x = Math.PI / 2; parts.tip = new THREE.Object3D(); parts.tip.position.set(0, 3.55, 2.4); g.add(parts.tip);
      parts.charge = m(new THREE.SphereGeometry(0.34, 10, 8), glow, 0, 3.55, 2.35);
      parts.weak = box(1.6, 1.2, 0.5, glow, 0, 1.9, -1.4); for (let i = -2; i <= 2; i++) box(0.1, 1.4, 0.7, mDark, i * 0.36, 1.9, -1.45);
    } else if (type === 'sapan') {
      const o = m(new THREE.OctahedronGeometry(0.72), body, 0, 0, 0); o.scale.y = 0.6;
      parts.ring = m(new THREE.TorusGeometry(0.98, 0.07, 6, 20), mPlate, 0, 0, 0); parts.ring.rotation.x = Math.PI / 2;
      m(new THREE.SphereGeometry(0.2, 8, 6), glow, 0, 0, 0.6); for (let i = 0; i < 3; i++) { const f = box(0.06, 0.5, 0.4, mDark, Math.cos(i * 2.094) * 0.9, -0.2, Math.sin(i * 2.094) * 0.9); f.rotation.y = -i * 2.094; }
    } else {
      const fu = m(new THREE.ConeGeometry(0.72, 4.4, 18), body, 0, 0, 0.2); const tailc = m(new THREE.SphereGeometry(0.72, 18, 10), body, 0, 0, -2.0); tailc.scale.set(1, 1, 1.6); fu.rotation.x = Math.PI / 2;
      for (const s of [-1, 1]) {
        const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.BufferAttribute(new Float32Array([s * 0.4, 0, 1.1, s * 0.4, 0, -1.4, s * 4.4, 0.25, -2.0]), 3)); wg.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1]), 2)); wg.computeVertexNormals();
        m(wg, mPlate, 0, 0, 0); m(new THREE.SphereGeometry(0.45, 10, 8), glow, s * 1.3, 0.1, -0.1); box(0.12, 0.12, 2.6, mDark, s * 2.3, 0.14, -0.9).rotation.y = s * 0.95;
      }
      box(0.1, 1.1, 1, mDark, 0, 0.55, -1.7); m(new THREE.SphereGeometry(0.14, 8, 6), glow, 0, 0.1, 2.3);
    }
    const bg = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0x101010, depthTest: false, transparent: true, opacity: 0.7 })), fg = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xff8a3a, depthTest: false }));
    const by = type === 'siper' ? 5 : type === 'kazici' ? 3 : 1.8;
    bg.position.set(0, by, 0); bg.scale.set(2.4, 0.16, 1); fg.center.set(0, 0.5); fg.position.set(-1.2, by, 0); fg.scale.set(2.4, 0.12, 1); bg.visible = fg.visible = false; bg.renderOrder = 20; fg.renderOrder = 21; g.add(bg, fg);
    g.rotation.order = 'YXZ';
    const md = { g, body, glow, parts, bg, fg, mats: {}, rig: null };
    if (glbs[type]) dress(md, type); else undressed.push([md, type]);
    return md;
  }
  C.build = build;

  C.spawn = (type, x, z, opt = {}) => {
    if (C.enemies.length >= AI.maxEnemies) return null;
    const def = ENEMIES[type], md = build(type), gy = W.heightAt(x, z);
    const e = { type, def, md, pos: new V3(x, def.ground ? gy : (opt.y ?? gy + 22), z), vel: new V3(), yaw: opt.yaw ?? Math.random() * 6.28, hp: def.hp, aware: opt.aware || 'idle', awareT: 0, loseT: 0, searchT: AI.searchTime * 3,
      think: Math.random() * 0.3, home: new V3(x, 0, z), st: 'roam', t: 0, token: false, flash: 0, last: new V3(), seed: Math.random() * 6.28, cd: 1 + Math.random() * 2, vy: 0, hit: false, dir: new V3(), burst: 0, wand: new V3(x, 0, z), wt: 0, dist: 999, tele: 0, dead: false };
    G.player.center(e.last); scene.add(md.g); C.enemies.push(e); return e;
  };
  const center = (e, out) => out.copy(e.pos).setY(e.pos.y + CY[e.type]);
  C.center = center;
  function aggro(e, spread = true) {
    if (e.aware !== 'combat') { e.aware = 'combat'; e.loseT = 0; if (spread) for (const o of C.enemies) if (o !== e && o.aware !== 'combat' && o.pos.distanceToSquared(e.pos) < 80 * 80) aggro(o, false); }
  }
  function kill(e) {
    if (e.dead) return; e.dead = true; center(e, tmp);
    G.fx.explode(tmp, e.def.boom, { air: !e.def.ground });
    if (Math.random() < e.def.drop) C.drop(tmp, e.def.dropAmount);
    scene.remove(e.md.g); C.enemies.splice(C.enemies.indexOf(e), 1); C.kills++;
    G.hud.hitmark('kill'); G.audio.hit('kill');
  }
  C.hurt = (e, dmg, kind, silent) => {
    if (e.dead) return; e.hp -= dmg; e.flash = 0.04; aggro(e);
    if (!silent) { G.hud.hitmark(kind); G.audio.hit(kind); }
    if (e.hp <= 0) kill(e);
  };
  C.rayHit = (o, d, max) => {
    let best = null;
    for (const e of C.enemies) {
      center(e, tmp); tmp.sub(o); const tca = tmp.dot(d), R = e.def.radius + 1.2; if (tca < -R || tca > max + R || tmp.lengthSq() - tca * tca > R * R) continue;
      const s = Math.sin(e.yaw), c = Math.cos(e.yaw); let bt = Infinity, bk = 'body', wt = Infinity;
      for (const h of HITS[e.type]) {
        tmp.set(e.pos.x + h[0] * c + h[2] * s - o.x, e.pos.y + h[1] - o.y, e.pos.z - h[0] * s + h[2] * c - o.z);
        const a = tmp.dot(d), d2 = tmp.lengthSq() - a * a, r = h[4] === 'weak' ? h[3] * 1.15 : h[3]; if (d2 > r * r) continue;
        const th = Math.sqrt(r * r - d2); let t = a - th; if (t < 0) t = a + th; if (t < 0 || t > max) continue;
        if (h[4] === 'weak') wt = Math.min(wt, t); else if (t < bt) { bt = t; bk = h[4]; }
      }
      const weak = wt <= bt + 0.7, t = weak ? wt : bt;
      if (t < Infinity && (!best || t < best.t)) best = { e, t, kind: weak ? 'weak' : bk };
    }
    return best;
  };
  const fwdOf = (e, out) => out.set(Math.sin(e.yaw), 0, Math.cos(e.yaw));
  C.area = (pos, radius, dmg, skip) => {
    for (const e of [...C.enemies]) {
      if (e === skip) continue; center(e, tmp); const d = tmp.distanceTo(pos) - e.def.radius * 0.5; if (d > radius) continue;
      let k = 1 - 0.6 * clamp(d / radius, 0, 1);
      if (e.type === 'siper') { tmp.sub(pos).normalize(); if (tmp.dot(fwdOf(e, tmp2)) < -0.25) k *= e.def.frontArea; }
      C.hurt(e, dmg * k, 'body', true);
    }
  };

  // ---------- oyuncu silahlari ----------
  const bombGeo = new THREE.SphereGeometry(0.16, 10, 8), bombMat = new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xffa040, emissiveIntensity: 2 });
  const misGeo = new THREE.ConeGeometry(0.09, 0.6, 6); misGeo.rotateX(Math.PI / 2);
  const misMat = new THREE.MeshStandardMaterial({ color: 0xddd6c6, emissive: 0x66bbff, emissiveIntensity: 1.5 });
  const cf = new V3(), o = new V3(), hitP = new V3(), muz = new V3();
  function camRay() {
    const cy = G.cam.yaw, cp = G.cam.pitch; cf.set(Math.sin(cy) * Math.cos(cp), Math.sin(cp), Math.cos(cy) * Math.cos(cp));
    G.player.center(pc); const back = Math.max(0, tmp.copy(pc).sub(G.camera.position).dot(cf));
    o.copy(G.camera.position).addScaledVector(cf, back);
  }
  function startReload() {
    const w = WP[C.weapon]; if (C.reloadT > 0 || C.ammo[C.weapon] >= w.mag) return;
    C.reloadT = C.reloadDur = C.ammo[C.weapon] > 0 ? w.reload : w.reloadEmpty; C.seated = false; G.audio.reload();
  }
  function fireRifle() {
    const w = WP.rifle, P = G.player; camRay();
    const sp = (w.spread + C.spread) * (P.aiming ? 0.4 : 1); tmp2.copy(cf); tmp2.x += rnd(sp); tmp2.y += rnd(sp); tmp2.z += rnd(sp); tmp2.normalize();
    const tw = W.rayHit(o, tmp2, w.range), h = C.rayHit(o, tmp2, tw), t = h ? h.t : tw;
    hitP.copy(o).addScaledVector(tmp2, t); P.muzzle(muz); G.fx.tracer(muz, hitP);
    G.fx.add.add(muz.x, muz.y, muz.z, 0, 0, 0, 0.05, 1.3, 0.6, 0.7, 0.85, 1, 1);
    if (h) {
      const dist = pc.distanceTo(hitP); let dmg = w.damage * (dist <= w.falloffStart ? 1 : Math.max(w.falloffMin, 1 - (dist - w.falloffStart) / (w.falloffEnd - w.falloffStart) * (1 - w.falloffMin)));
      let kind = h.kind;
      if (kind === 'weak') dmg *= WP.weakMult; else if (kind === 'limb') dmg *= WP.limbMult;
      if (h.e.type === 'siper' && kind !== 'weak' && tmp2.dot(fwdOf(h.e, tmp)) < -0.25) { dmg *= h.e.def.frontBlock; kind = 'block'; }
      G.fx.spark(hitP, kind === 'block' ? 3 : 6, kind === 'weak' ? [1, 0.5, 0.2] : [1, 0.85, 0.6], 9); C.hurt(h.e, dmg, kind);
    } else if (t < w.range) { G.fx.spark(hitP, 3, [1, 0.85, 0.6], 6); G.fx.puff(hitP, 2, 0.8, [0.75, 0.66, 0.52], 0.4); }
    C.ammo.rifle--; C.fireCd = 60 / w.rpm; C.spread = Math.min(w.spreadMax, C.spread + w.spreadGrow);
    G.cam.pitch += w.kick * (0.6 + Math.random() * 0.8); G.cam.yaw += rnd(w.kick * 0.5); P.firingT = 0.5; P.recoil = 1; P.flashT = 0.05; G.fx.light(muz, 0x9fd8ff, 14, 0.06); G.audio.shot('rifle');
  }
  function fireLauncher() {
    const w = WP.launcher, P = G.player; camRay();
    const tw = W.rayHit(o, cf, 300), h = C.rayHit(o, cf, tw); hitP.copy(o).addScaledVector(cf, h ? h.t : tw);
    P.muzzle(muz); const d = hitP.sub(muz).normalize(); d.y += 0.03; d.normalize();
    const mesh = new THREE.Mesh(bombGeo, bombMat); mesh.position.copy(muz); scene.add(mesh);
    C.shots.push({ kind: 'bomb', pos: muz.clone(), vel: d.multiplyScalar(w.speed).addScaledVector(P.vel, 0.3), life: 6, mesh });
    C.ammo.launcher--; C.fireCd = 1 / w.rate; G.cam.pitch += w.kick; P.firingT = 0.6; P.recoil = 2; P.flashT = 0.09; G.fx.light(muz, 0xffb060, 22, 0.1); G.fx.puff(muz, 3, 0.5, [0.6, 0.58, 0.55], 0.35); G.audio.shot('launcher'); G.shake(0.15);
  }
  C.findLocks = () => {
    const w = WP.missile; camRay(); C.locks.length = 0;
    for (const e of C.enemies) { center(e, tmp).sub(pc); const d = tmp.length(); if (d > w.range) continue; const dot = tmp.dot(cf) / d; if (dot < w.cone) continue; e.lockK = dot - d / 2000; C.locks.push(e); }
    C.locks.sort((a, b) => b.lockK - a.lockK); C.locks.length = Math.min(C.locks.length, w.maxLocks);
  };
  function fireMissiles() {
    if (C.missileCd > 0 || !G.player.canMissile()) return;
    if (!C.locks.length) { G.msg(T.noTarget, 'warn'); G.audio.ui(false); return; }
    for (let i = 0; i < WP.missile.maxLocks; i++) C.queue.push({ t: i * 0.07, target: C.locks[i % C.locks.length], i });
    C.missileCd = WP.missile.cooldown;
  }
  function launchMissile(q) {
    const P = G.player; P.pod(muz); const mesh = new THREE.Mesh(misGeo, misMat); mesh.position.copy(muz); scene.add(mesh);
    const v = new V3(rnd(8), 9 + Math.random() * 5, rnd(8)).addScaledVector(P.vel, 0.8);
    C.shots.push({ kind: 'missile', pos: muz.clone(), vel: v, dir: v.clone().normalize(), speed: WP.missile.speed, life: 5, age: 0, target: q.target, mesh }); G.audio.shot('missile');
  }
  function bombBlast(pos, direct) {
    const w = WP.launcher; G.fx.explode(pos, 'M');
    if (direct) { let k = 1; if (direct.type === 'siper') { center(direct, tmp).sub(pos).normalize(); if (tmp.dot(fwdOf(direct, tmp2)) < -0.25) k = direct.def.frontArea; } C.hurt(direct, w.direct * k, k < 1 ? 'block' : 'body'); }
    C.area(pos, w.radius, w.area, direct);
  }
  C.updateWeapons = (dt) => {
    const P = G.player, I = G.input; C.fireCd -= dt; C.missileCd -= dt; C.spread = Math.max(0, C.spread - dt * 0.03);
    for (let i = C.queue.length - 1; i >= 0; i--) { const q = C.queue[i]; q.t -= dt; if (q.t <= 0) { launchMissile(q); C.queue.splice(i, 1); } }
    if (P.state === 'dead' || P.state === 'entry') { P.aiming = false; return; }
    const sw = I.consume('weapon1') ? 'rifle' : I.consume('weapon2') ? 'launcher' : I.wheel ? (C.weapon === 'rifle' ? 'launcher' : 'rifle') : null; I.wheel = 0;
    if (sw && sw !== C.weapon) { C.weapon = sw; C.reloadT = 0; C.fireCd = Math.max(C.fireCd, 0.25); G.audio.ui(); }
    P.aiming = I.held('aim') && P.canFire();
    C.findLocks(); if (I.consume('missile')) fireMissiles();
    if (I.consume('reload')) startReload();
    if (C.reloadT > 0) {
      C.reloadT -= dt; const w = WP[C.weapon];
      if (!C.seated && C.reloadT < C.reloadDur * 0.3) { C.seated = true; C.ammo[C.weapon] = w.mag; } // sarjor yerine oturdu: dolu sayilir
      if (P.dodgeT > 0) C.reloadT = 0; // dodge her an iptal eder
    }
    if (I.held('fire')) {
      if (!P.canFire()) { if (P.flying() && G.time - (C.warnT || 0) > 2) { C.warnT = G.time; G.msg(T.noFire, 'warn'); } }
      else if (C.reloadT > 0) { /* bekle */ } else if (C.ammo[C.weapon] <= 0) startReload();
      else if (C.fireCd <= 0) { if (C.weapon === 'rifle') fireRifle(); else fireLauncher(); }
    }
  };

  // ---------- mermiler ----------
  const boltGeo = new THREE.SphereGeometry(1, 8, 6), boltMat = new THREE.MeshBasicMaterial({ color: 0xff8a3a }), boltHeavy = new THREE.MeshBasicMaterial({ color: 0xff5a2a });
  const boltPool = [];
  function bolt(pos, vel, dmg, heavy, def) {
    let mesh = boltPool.pop(); if (!mesh) { mesh = new THREE.Mesh(boltGeo, boltMat); scene.add(mesh); }
    mesh.visible = true; mesh.material = heavy ? boltHeavy : boltMat; mesh.scale.setScalar(heavy ? 0.6 : 0.16); mesh.position.copy(pos);
    C.bolts.push({ pos: pos.clone(), vel: vel.clone(), dmg, heavy, def, life: heavy ? 5 : 2.2, mesh, spent: false });
  }
  function updateShots(dt) {
    const P = G.player;
    for (let i = C.shots.length - 1; i >= 0; i--) {
      const s = C.shots[i]; s.life -= dt; let done = s.life <= 0, direct = null;
      if (s.kind === 'bomb') { s.vel.y -= WP.launcher.gravity * dt; if (Math.random() < 0.6) G.fx.smoke.add(s.pos.x, s.pos.y, s.pos.z, 0, 0, 0, 0.4, 0.3, 0.8, 0.4, 0.4, 0.4, 0.3); }
      else {
        s.age += dt; const w = WP.missile;
        if (s.target && s.target.dead) { s.target = null; let bd = 1e9; for (const e of C.enemies) { const d = e.pos.distanceToSquared(s.pos); if (d < bd && d < 150 * 150) { bd = d; s.target = e; } } }
        if (s.age > 0.18) {
          if (s.target) { center(s.target, tmp).addScaledVector(s.target.vel, 0.15).sub(s.pos).normalize(); const ang = Math.acos(clamp(s.dir.dot(tmp), -1, 1)); if (ang > 1e-3) s.dir.lerp(tmp, Math.min(1, w.turn * Math.PI / 180 * dt / ang)).normalize(); }
          s.speed = Math.min(w.maxSpeed, s.speed + w.accel * dt); s.vel.copy(s.dir).multiplyScalar(s.speed);
        } else { s.dir.copy(s.vel).normalize(); }
        tmp.copy(s.pos).add(s.dir); s.mesh.lookAt(tmp);
        G.fx.add.add(s.pos.x, s.pos.y, s.pos.z, rnd(1), rnd(1), rnd(1), 0.25, 0.5, 0.1, 0.5, 0.75, 1, 0.8);
        if (Math.random() < 0.5) G.fx.smoke.add(s.pos.x, s.pos.y, s.pos.z, 0, 0, 0, 0.7, 0.3, 1.1, 0.75, 0.75, 0.75, 0.25);
      }
      const steps = 2;
      for (let k = 0; k < steps && !done; k++) {
        s.pos.addScaledVector(s.vel, dt / steps);
        for (const e of C.enemies) { if (center(e, tmp).distanceToSquared(s.pos) < (e.def.radius * 0.7 + (s.kind === 'missile' ? 1.3 : 0.4)) ** 2) { direct = e; done = true; break; } }
        if (!done && W.solid(s.pos.x, s.pos.y, s.pos.z)) { done = true; s.pos.addScaledVector(s.vel, -dt / steps); }
      }
      s.mesh.position.copy(s.pos);
      if (done) {
        if (s.kind === 'bomb') bombBlast(s.pos, direct); else { G.fx.explode(s.pos, 'S'); if (direct) C.hurt(direct, WP.missile.damage, 'body'); }
        scene.remove(s.mesh); C.shots.splice(i, 1);
      }
    }
    P.center(pc);
    for (let i = C.bolts.length - 1; i >= 0; i--) {
      const b = C.bolts[i]; b.life -= dt; b.pos.addScaledVector(b.vel, dt); b.mesh.position.copy(b.pos); let done = b.life <= 0;
      if (b.heavy) G.fx.add.add(b.pos.x, b.pos.y, b.pos.z, rnd(1), rnd(1), rnd(1), 0.3, 1.2, 0.2, 1, 0.45, 0.15, 0.7);
      if (!b.spent && b.pos.distanceToSquared(pc) < (b.heavy ? 1.7 : 1.1) ** 2) { b.spent = true; if (P.damage(b.dmg, b.pos)) done = true; }
      if (!done && W.solid(b.pos.x, b.pos.y, b.pos.z)) done = true;
      if (done) {
        if (b.heavy) { G.fx.explode(b.pos, 'S'); if (!b.spent && b.pos.distanceTo(pc) < b.def.splashR) P.damage(b.def.splash, b.pos); } else G.fx.spark(b.pos, 3, [1, 0.6, 0.3], 5);
        b.mesh.visible = false; boltPool.push(b.mesh); C.bolts.splice(i, 1);
      }
    }
  }
  // zirhi yalnizca dusmanlardan dusen parcalar onarir
  const pickGeo = new THREE.OctahedronGeometry(0.35), pickMat = new THREE.MeshStandardMaterial({ color: 0xe8e2d4, emissive: 0x58b8ff, emissiveIntensity: 2, roughness: 0.3, metalness: 0.5 });
  C.drop = (pos, amount) => { const mesh = new THREE.Mesh(pickGeo, pickMat); const p = pos.clone(); p.y = Math.max(p.y, W.heightAt(p.x, p.z) + 1); mesh.position.copy(p); scene.add(mesh); C.pickups.push({ pos: p, amount, mesh, life: 45, vy: 4 }); };
  function updatePickups(dt) {
    const P = G.player; P.center(pc);
    for (let i = C.pickups.length - 1; i >= 0; i--) {
      const p = C.pickups[i]; p.life -= dt; const d = p.pos.distanceTo(pc), gy = W.heightAt(p.pos.x, p.pos.z) + 1;
      if (d < 16 && P.state !== 'dead') p.pos.lerp(pc, Math.min(1, dt * (4 + 60 / (d + 1)))); else if (p.pos.y > gy) { p.vy -= 12 * dt; p.pos.y = Math.max(gy, p.pos.y + p.vy * dt); }
      p.mesh.position.copy(p.pos); p.mesh.rotation.y += dt * 3;
      if (d < 1.6 && P.state !== 'dead') { P.heal(p.amount); G.audio.pick(); G.hud.flash('heal'); p.life = 0; }
      if (p.life <= 0) { scene.remove(p.mesh); C.pickups.splice(i, 1); }
    }
  }

  // ---------- Bekci davranisi ----------
  const to = new V3(), des = new V3();
  function turn(e, tgtYaw, rate, dt) { let d = tgtYaw - e.yaw; while (d > Math.PI) d -= 6.2832; while (d < -Math.PI) d += 6.2832; e.yaw += clamp(d, -rate * dt, rate * dt); return Math.abs(d); }
  function walk(e, tx, tz, speed, dt, face = true) {
    const dx = tx - e.pos.x, dz = tz - e.pos.z, d = Math.hypot(dx, dz); if (d < 0.5) { e.vel.set(0, 0, 0); return d; }
    const nx = e.pos.x + dx / d * speed * dt, nz = e.pos.z + dz / d * speed * dt;
    if (W.normalAt(nx, nz, tmp).y > 0.55 || W.heightAt(nx, nz) < e.pos.y) { e.pos.x = nx; e.pos.z = nz; }
    else { e.pos.x += -dz / d * speed * dt * (e.seed > 3.14 ? 1 : -1); e.pos.z += dx / d * speed * dt * (e.seed > 3.14 ? 1 : -1); }
    const c = W.hitCyl(e.pos.x, e.pos.y + 1, e.pos.z, e.def.radius * 0.5); if (c) { const ax = e.pos.x - c.x, az = e.pos.z - c.z, l = Math.hypot(ax, az) || 1; e.pos.x = c.x + ax / l * (c.r + e.def.radius * 0.5 + 0.05); e.pos.z = c.z + az / l * (c.r + e.def.radius * 0.5 + 0.05); }
    e.vel.set(dx / d * speed, 0, dz / d * speed); if (face) turn(e, Math.atan2(dx, dz), 5, dt); return d;
  }
  function fly(e, tgt, speed, dt, tc = 0.5) {
    des.copy(tgt).sub(e.pos); const d = des.length(); if (d > 0.01) des.multiplyScalar(Math.min(speed, d * 2) / d);
    e.vel.x = appr(e.vel.x, des.x, tc, dt); e.vel.y = appr(e.vel.y, des.y, tc, dt); e.vel.z = appr(e.vel.z, des.z, tc, dt);
    e.pos.addScaledVector(e.vel, dt);
    const gy = Math.max(W.heightAt(e.pos.x, e.pos.z), W.heightAt(e.pos.x + e.vel.x * 0.6, e.pos.z + e.vel.z * 0.6)) + (e.type === 'caylak' ? 7 : 4);
    if (e.pos.y < gy) { e.pos.y = appr(e.pos.y, gy, 0.15, dt); if (e.vel.y < 0) e.vel.y = 0; }
    const c = W.hitCyl(e.pos.x, e.pos.y, e.pos.z, 2); if (c) { const ax = e.pos.x - c.x, az = e.pos.z - c.z, l = Math.hypot(ax, az) || 1; e.pos.x += ax / l * 20 * dt; e.pos.z += az / l * 20 * dt; }
    return d;
  }
  function awareness(e, dtT, P, d) {
    const noise = P.state === 'boost' ? AI.hearBoost : P.flying() ? AI.hearCruise : P.state === 'hover' ? AI.hearHover : AI.hearGround;
    const sneak = P.state === 'ground' || (P.agl < 8 && P.vel.length() < 14); // alcak ve yavas ucan gizlenebilir
    const alive = P.state !== 'dead' && P.state !== 'entry' && G.state === 'play', detect = alive && d < Math.max(noise, sneak ? AI.sightSneak : AI.sight);
    if (G.round.defending && alive) { e.aware = 'combat'; e.loseT = 0; }
    if (e.aware === 'idle') { if (detect) { e.aware = 'alert'; e.awareT = AI.alertTime; G.audio.telegraph('alert'); } }
    else if (e.aware === 'alert') { e.awareT -= dtT; if (e.awareT <= 0) { if (detect || d < AI.sight * 1.3) aggro(e); else e.aware = 'idle'; } }
    else if (e.aware === 'combat') { if (!alive) { e.aware = 'search'; e.searchT = 4; } else { P.center(e.last); e.loseT = d > AI.loseDist ? e.loseT + dtT : 0; if (e.loseT > AI.loseTime) { e.aware = 'search'; e.searchT = AI.searchTime; } } }
    else if (e.aware === 'search') { if (detect) aggro(e); else { e.searchT -= dtT; if (e.searchT <= 0) e.aware = 'idle'; } }
  }
  function wander(e, dt, r) { e.wt -= dt; if (e.wt <= 0) { e.wt = 3 + Math.random() * 4; e.wand.set(e.home.x + rnd(r), 0, e.home.z + rnd(r)); } }

  function updKazici(e, dt, P, d) {
    const D = e.def; e.t -= dt; e.cd -= dt;
    if (e.st === 'windup') { turn(e, Math.atan2(pc.x - e.pos.x, pc.z - e.pos.z), 6, dt); e.tele = 1 - e.t / D.windup;
      if (e.t <= 0) { e.st = 'lunge'; e.t = D.lungeTime; e.hit = false; e.dir.set(pc.x - e.pos.x, 0, pc.z - e.pos.z).normalize(); e.vy = clamp((pc.y - e.pos.y) * 3 + 5, 4, 15); } return; }
    if (e.st === 'lunge') {
      e.pos.addScaledVector(e.dir, D.lungeSpeed * dt); e.vy -= 32 * dt; e.pos.y += e.vy * dt; const gy = W.heightAt(e.pos.x, e.pos.z); if (e.pos.y < gy) e.pos.y = gy;
      if (!e.hit && center(e, tmp).distanceTo(pc) < 2.7) { e.hit = true; P.damage(D.damage, e.pos); }
      if (Math.random() < 0.5) G.fx.dust(e.pos.x, gy, e.pos.z, 0.8);
      if (e.t <= 0) { e.st = 'recover'; e.t = 0.9; e.tele = 0; } return;
    }
    const gy = W.heightAt(e.pos.x, e.pos.z); if (e.pos.y > gy + 0.05) { e.vy -= 32 * dt; e.pos.y = Math.max(gy, e.pos.y + e.vy * dt); } else e.pos.y = gy;
    if (e.st === 'recover') { if (e.t <= 0) { e.st = 'roam'; e.cd = 1.2; } return; }
    if (e.aware === 'combat') {
      const hd = Math.hypot(pc.x - e.pos.x, pc.z - e.pos.z);
      if (e.token) {
        if (hd < D.lungeRange && P.agl < 7 && e.cd <= 0) { e.st = 'windup'; e.t = D.windup; G.audio.telegraph('kazici'); }
        else if (hd > 5) walk(e, pc.x, pc.z, D.speed, dt); else turn(e, Math.atan2(pc.x - e.pos.x, pc.z - e.pos.z), 5, dt);
      } else { const a = e.seed + G.time * 0.25; walk(e, pc.x + Math.cos(a) * 24, pc.z + Math.sin(a) * 24, D.speed * 0.8, dt); }
    } else if (e.aware === 'search') walk(e, e.last.x, e.last.z, D.speed * 0.75, dt);
    else if (e.aware === 'alert') turn(e, Math.atan2(pc.x - e.pos.x, pc.z - e.pos.z), 4, dt);
    else { wander(e, dt, 30); walk(e, e.wand.x, e.wand.z, 2.5, dt); }
  }
  function updSiper(e, dt, P, d) {
    const D = e.def; e.cd -= dt; e.pos.y = W.heightAt(e.pos.x, e.pos.z);
    if (e.st === 'tele') {
      e.t -= dt; e.tele = 1 - e.t / D.telegraph; turn(e, Math.atan2(pc.x - e.pos.x, pc.z - e.pos.z), 0.9, dt);
      if (e.t <= 0) { e.st = 'roam'; e.tele = 0; e.cd = D.fireEvery; e.md.parts.tip.getWorldPosition(tmp); e.shotN = (e.shotN || 0) + 1;
        if (e.shotN % D.fanEvery === 0) { // besli yaylim: hedefin gidecegi yere nisan alir (tembaku BossAttacks, MIT, uyarlama)
          const tt = tmp2.copy(pc).sub(tmp).length() / D.boltSpeed, cd = new THREE.Vector3().copy(pc).addScaledVector(P.vel, tt * D.fanLead).sub(tmp).normalize(), rt = new THREE.Vector3(cd.z, 0, -cd.x).normalize();
          for (const o of D.fan) { tmp2.copy(cd).addScaledVector(rt, o).normalize().multiplyScalar(D.boltSpeed); bolt(tmp, tmp2, D.damage * D.fanDamage, false, D); }
        } else { tmp2.copy(pc).sub(tmp).normalize().multiplyScalar(D.boltSpeed); bolt(tmp, tmp2, D.damage, true, D); }
        G.audio.shot('heavy'); }
      return;
    }
    if (e.aware === 'combat') {
      const off = turn(e, Math.atan2(pc.x - e.pos.x, pc.z - e.pos.z), 0.9, dt), hd = Math.hypot(pc.x - e.pos.x, pc.z - e.pos.z);
      if (hd > D.range * 0.85) walk(e, pc.x, pc.z, D.speed, dt, false);
      if (e.token && d < D.range * 1.15 && off < 0.45 && e.cd <= 0) { e.st = 'tele'; e.t = D.telegraph; G.audio.telegraph('siper'); }
    } else if (e.aware === 'search' || e.aware === 'alert') turn(e, Math.atan2(e.last.x - e.pos.x, e.last.z - e.pos.z), 0.7, dt);
  }
  function updSapan(e, dt, P, d) {
    const D = e.def; e.cd -= dt;
    if (e.aware === 'combat') {
      const a = e.seed + G.time * (e.seed > 3.14 ? 0.55 : -0.55), fast = d > 55;
      to.set(pc.x + Math.cos(a) * D.orbit, pc.y + 6 + Math.sin(a * 1.7 + e.seed) * 4, pc.z + Math.sin(a) * D.orbit);
      fly(e, to, fast ? 34 : D.speed, dt, 0.45); turn(e, Math.atan2(pc.x - e.pos.x, pc.z - e.pos.z), 6, dt);
      if (e.token && d < 62) {
        if (e.burst > 0) { e.t -= dt; if (e.t <= 0) { e.t = 0.12; e.burst--; center(e, tmp); const tt = d / D.boltSpeed; tmp2.copy(pc).addScaledVector(P.vel, tt * 0.6).sub(tmp).normalize(); tmp2.x += rnd(0.035); tmp2.y += rnd(0.035); tmp2.z += rnd(0.035); tmp2.normalize().multiplyScalar(D.boltSpeed); bolt(tmp, tmp2, D.damage, false, D); G.audio.shot('enemy'); } }
        else if (e.cd <= 0) { e.burst = D.burst; e.t = 0; e.cd = D.burstEvery; }
      }
    } else if (e.aware === 'search') { to.copy(e.last).setY(e.last.y + 10); fly(e, to, 22, dt); turn(e, Math.atan2(e.vel.x, e.vel.z), 4, dt); }
    else { const a = e.seed + G.time * 0.3; to.set(e.home.x + Math.cos(a) * 14, W.heightAt(e.home.x, e.home.z) + 16 + Math.sin(a * 2) * 3, e.home.z + Math.sin(a) * 14); fly(e, to, 8, dt, 0.8); turn(e, e.aware === 'alert' ? Math.atan2(pc.x - e.pos.x, pc.z - e.pos.z) : Math.atan2(e.vel.x, e.vel.z), 3, dt); }
  }
  function updCaylak(e, dt, P, d) {
    const D = e.def; e.cd -= dt; e.t -= dt;
    if (e.st === 'tele') { e.tele = 1 - e.t / D.telegraph; e.vel.multiplyScalar(Math.max(0, 1 - 3 * dt)); e.pos.addScaledVector(e.vel, dt); turn(e, Math.atan2(pc.x - e.pos.x, pc.z - e.pos.z), 6, dt);
      if (e.t <= 0) { e.st = 'dive'; e.hit = false; center(e, tmp); e.dir.copy(pc).addScaledVector(P.vel, 0.3).sub(tmp); e.t = Math.min(2.6, (e.dir.length() + 30) / D.diveSpeed); e.dir.normalize(); } return; }
    if (e.st === 'dive') {
      e.vel.copy(e.dir).multiplyScalar(D.diveSpeed); e.pos.addScaledVector(e.vel, dt); const gy = W.heightAt(e.pos.x, e.pos.z) + 2.5;
      if (!e.hit && e.pos.distanceTo(pc) < 3.3) { e.hit = true; P.damage(D.damage, e.pos); }
      if (e.pos.y < gy) { e.pos.y = gy; e.dir.y = Math.abs(e.dir.y) * 0.5; e.dir.normalize(); G.fx.dust(e.pos.x, gy - 2, e.pos.z, 2); }
      e.yaw = Math.atan2(e.dir.x, e.dir.z);
      if (e.t <= 0) { e.st = 'pull'; e.t = 1.6; e.tele = 0; e.cd = D.cooldown; } return;
    }
    if (e.st === 'pull') { to.copy(e.pos).addScaledVector(e.dir, 60).setY(e.pos.y + 50); fly(e, to, D.speed, dt, 0.6); turn(e, Math.atan2(e.vel.x, e.vel.z), 4, dt); if (e.t <= 0) e.st = 'roam'; return; }
    if (e.aware === 'combat') {
      const a = e.seed + G.time * 0.6; to.set(pc.x + Math.cos(a) * D.circle, pc.y + 28, pc.z + Math.sin(a) * D.circle);
      fly(e, to, D.speed, dt, 0.7); turn(e, Math.atan2(e.vel.x, e.vel.z), 4, dt);
      if (e.token && e.cd <= 0 && d < 150) { e.st = 'tele'; e.t = D.telegraph; G.audio.telegraph('caylak'); }
    } else if (e.aware === 'search') { to.copy(e.last).setY(e.last.y + 40); fly(e, to, D.speed * 0.8, dt, 0.8); turn(e, Math.atan2(e.vel.x, e.vel.z), 3, dt); }
    else { const a = e.seed + G.time * 0.25; to.set(e.home.x + Math.cos(a) * 90, W.heightAt(e.home.x, e.home.z) + 70, e.home.z + Math.sin(a) * 90); fly(e, to, 26, dt, 1); turn(e, Math.atan2(e.vel.x, e.vel.z), 2, dt); }
  }
  const UPD = { kazici: updKazici, siper: updSiper, sapan: updSapan, caylak: updCaylak };

  C.updateEnemies = (dt) => {
    const P = G.player; P.center(pc); let nc = 0;
    // saldiri sirasi: ayni anda en fazla 2 kara ve 2 hava
    let gt = AI.groundTokens, at = AI.airTokens;
    for (const e of C.enemies) e.dist = center(e, tmp).distanceTo(pc);
    const sorted = [...C.enemies].sort((a, b) => a.dist - b.dist);
    for (const e of sorted) { const busy = e.st === 'windup' || e.st === 'lunge' || e.st === 'tele' || e.st === 'dive'; e.token = false; if (e.aware === 'combat' || busy) { if (e.def.ground) { if (gt > 0) { gt--; e.token = true; } } else if (at > 0) { at--; e.token = true; } } }
    for (const e of [...C.enemies]) {
      if (e.dead) continue;
      e.think -= dt; if (e.think <= 0) { const iv = e.dist < AI.nearDist ? AI.nearThink : AI.farThink; awareness(e, iv, P, e.dist); e.think = iv; }
      if (e.aware === 'combat') nc++;
      UPD[e.type](e, dt, P, e.dist);
      // gorsel
      const g = e.md.g; g.position.copy(e.pos); g.rotation.y = e.yaw;
      if (e.type === 'kazici') { const sp = e.vel.length(), ph = G.time * (4 + sp) + e.seed; e.md.parts.legs.forEach((l, i) => { l.rotation.x = Math.sin(ph + (i % 3 ? Math.PI : 0)) * Math.min(0.7, sp * 0.08 + (e.st === 'lunge' ? 0.7 : 0)); }); g.rotation.x = e.st === 'windup' ? 0.25 * e.tele : e.st === 'lunge' ? -0.3 : 0; }
      else if (e.type === 'sapan') { e.md.parts.ring.rotation.z += dt * 5; g.rotation.z = Math.sin(G.time * 2 + e.seed) * 0.15; }
      else if (e.type === 'caylak') { const sp = e.vel.length(); g.rotation.x = sp > 2 ? -Math.asin(clamp(e.vel.y / sp, -1, 1)) : 0; }
      else if (e.type === 'siper') { e.md.parts.charge.scale.setScalar(0.4 + e.tele * 2.2); }
      if (e.md.rig) { // iskelet animasyonu: durum ve hiza gore klip
        const sp = Math.hypot(e.vel.x, e.vel.z), atk = e.st === 'lunge' || e.st === 'windup' || e.st === 'dive' || e.tele > 0.3;
        play(e.md, atk ? (e.type === 'kazici' || e.type === 'caylak' ? 'Attack' : 'Shoot') : sp > 1.5 ? (e.def.ground ? (sp > 5 ? 'Run' : 'Walk') : 'Run') : 'Idle'); e.md.rig.mixer.update(dt);
      }
      e.md.glow.emissiveIntensity = 3 + e.tele * 10 + (e.aware === 'alert' ? 2 * Math.sin(G.time * 20) : 0);
      if (e.flash > 0) { e.flash -= dt; e.md.body.emissive.setHex(0xffffff); e.md.body.emissiveIntensity = 1.5; } else e.md.body.emissiveIntensity = 0;
      const show = e.hp < e.def.hp; e.md.bg.visible = e.md.fg.visible = show; if (show) e.md.fg.scale.x = 2.4 * Math.max(0, e.hp / e.def.hp);
    }
    // ayni yerde ust uste binmeyi onle
    for (let i = 0; i < C.enemies.length; i++) for (let j = i + 1; j < C.enemies.length; j++) {
      const a = C.enemies[i], b = C.enemies[j]; if (a.st === 'lunge' || b.st === 'lunge' || a.st === 'dive' || b.st === 'dive') continue;
      const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, dy = b.pos.y - a.pos.y, r = (a.def.radius + b.def.radius) * 0.6, d2 = dx * dx + dz * dz + dy * dy;
      if (d2 < r * r && d2 > 0.001) { const d = Math.sqrt(d2), k = (r - d) * 0.5 / d; a.pos.x -= dx * k; a.pos.z -= dz * k; b.pos.x += dx * k; b.pos.z += dz * k; }
    }
    C.combat = appr(C.combat, nc > 0 ? 1 : 0, 1.5, dt);
    updateShots(dt); updatePickups(dt);
  };

  // ---------- baski yonetimi ----------
  const woke = new Set(); let roamT = 14, waveT = 0, wave = 0;
  const around = (x, z, r0, r1) => { for (let i = 0; i < 12; i++) { const a = Math.random() * 6.28, r = r0 + Math.random() * (r1 - r0), px = clamp(x + Math.cos(a) * r, -1450, 1450), pz = clamp(z + Math.sin(a) * r, -1450, 1450); if (W.normalAt(px, pz, tmp).y > 0.8 && !W.hitCyl(px, W.heightAt(px, pz) + 1, pz, 3)) return [px, pz]; } return [x + r0, z]; };
  const group = (list, x, z, r0, r1, opt) => { for (const [type, n] of list) for (let i = 0; i < n; i++) { const [px, pz] = around(x, z, r0, r1); const e = C.spawn(type, px, pz, { ...opt, y: W.heightAt(px, pz) + (type === 'caylak' ? 70 : 18) }); if (e && opt?.hunt) { e.aware = 'search'; e.searchT = 40; G.player.center(e.last); } } };
  C.director = (dt) => {
    const P = G.player, R = G.round; if (G.state !== 'play') return;
    for (const p of W.pois) {
      if (p.i === 0 || woke.has(p.i) || (p.x - P.pos.x) ** 2 + (p.z - P.pos.z) ** 2 > ROUND.guardWake ** 2) continue;
      woke.add(p.i);
      if (p.i === 4) group([['siper', 1], ['kazici', 2]], p.x, p.z, 26, 55); else group([['kazici', 2], ['siper', 1], ['sapan', 5 + (p.i % 2)]], p.x, p.z, 24, 60);
    }
    roamT -= dt;
    if (roamT <= 0 && P.state !== 'entry') { roamT = ROUND.roamEvery; if (C.enemies.filter((e) => e.type === 'caylak').length < Math.min(3, 1 + C.level)) group([['caylak', 1]], P.pos.x, P.pos.z, 300, 380, { hunt: true }); }
    if (R.defending) {
      waveT -= dt;
      if (waveT <= 0) { waveT = ROUND.waveEvery; wave++; const g = W.gate.poi; group([['kazici', 2], ['sapan', 5], [wave % 2 ? 'caylak' : 'siper', 1]], g.x, g.z, 85, 125, { aware: 'combat' }); }
    }
  };
  C.onCore = (p) => { C.level++; group([['kazici', C.level], ['sapan', 5], ['caylak', 1]], p.x, p.z, 110, 150, { hunt: true }); };
  C.startDefense = () => { waveT = 2; wave = 0; };
  C.calm = () => { for (const e of C.enemies) { if (e.st !== 'roam') { e.st = 'roam'; e.tele = 0; } } };
  C.reset = () => {
    for (const e of C.enemies) scene.remove(e.md.g); for (const s of C.shots) scene.remove(s.mesh); for (const b of C.bolts) { b.mesh.visible = false; boltPool.push(b.mesh); } for (const p of C.pickups) scene.remove(p.mesh);
    C.enemies.length = C.shots.length = C.bolts.length = C.pickups.length = C.queue.length = 0; woke.clear(); roamT = 14; C.level = 0; C.kills = 0; C.missileCd = 0; C.reloadT = 0;
    C.ammo.rifle = WP.rifle.mag; C.ammo.launcher = WP.launcher.mag; C.weapon = 'rifle';
  };
  return C;
}
