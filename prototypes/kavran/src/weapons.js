// KAVRAN - silahlar: tufek (isin), bomba atar (egik atis), omuz fuzesi (gudumlu) ve Bekci mermileri
import * as THREE from 'three';
import { tune, TEXT } from '../config.js';
import { clamp } from './terrain.js';

const V3 = THREE.Vector3;

const ORDER = ['rifle', 'bomb', 'shotgun', 'rail', 'arc'];
const RELOAD = { rifle: 'rifleReload', bomb: 'bombReload', shotgun: 'shotgunReload', rail: 'railReload', arc: 'arcReload' };

export function createWeapons(G) {
  const W = { current: 'rifle', order: ORDER, ammo: { rifle: 0, bomb: 0, shotgun: 0, rail: 0, arc: 0 }, reloadT: 0, cooldown: 0, spread: 0, missileCd: 0, locks: [], shots: [], meleeCd: 0, meleeHit: 0, charge: 0, arcT: 0 };
  // sarjor boyu: ilk cekirdegin kazandirdigi gelistirmeyle buyur
  W.mag = (kind) => { const base = tune[kind + 'Mag'], perk = G.round.perks >= 1; return kind === 'bomb' ? base + (perk ? 2 : 0) : kind === 'rail' ? base + (perk ? 1 : 0) : Math.round(base * (perk ? tune.perkMag : 1)); };
  W.refill = () => { for (const k of ORDER) W.ammo[k] = W.mag(k); W.reloadT = 0; W.missileCd = 0; };
  W.next = () => ORDER[(ORDER.indexOf(W.current) + 1) % ORDER.length];
  const scene = G.scene, T = G.terrain;
  const camPos = new V3(), aim = new V3(), muzzle = new V3(), hitPoint = new V3(), tmp = new V3(), tmp2 = new V3(), up = new V3(0, 1, 0);
  let noFireToast = 0, queue = []; // queue: sirayla atilacak fuzeler

  // ----- mermi gorselleri: tur basina havuz -----
  const glowMat = (c) => new THREE.MeshBasicMaterial({ color: c, toneMapped: false });
  const shapes = {
    bomb: () => new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), glowMat(0xffc27a)),
    missile: () => { const g = new THREE.Group(); const body = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.5, 8).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xd9d2c2, roughness: 0.5, metalness: 0.4 })); const tip = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.16, 8).rotateX(Math.PI / 2), glowMat(0xffb454)); tip.position.z = 0.33; g.add(body, tip); return g; },
    bolt: () => new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.9, 3, 6).rotateX(Math.PI / 2), glowMat(0xff6a3c)),
    heavy: () => new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), glowMat(0xff8a4a)),
  };
  const pools = { bomb: [], missile: [], bolt: [], heavy: [] };
  function spawn(kind, look) {
    const mesh = pools[look].pop() || shapes[look](); mesh.visible = true; mesh.frustumCulled = false; scene.add(mesh);
    const s = { kind, look, mesh, pos: new V3(), vel: new V3(), life: 5, age: 0 }; W.shots.push(s); return s;
  }
  function retire(s) { s.mesh.visible = false; scene.remove(s.mesh); pools[s.look].push(s.mesh); s.dead = true; }

  W.reset = () => {
    W.current = 'rifle'; for (const k of ORDER) W.ammo[k] = W.mag(k); W.charge = 0; W.arcT = 0; W.meleeCd = 0; W.meleeHit = 0; W.reloadT = 0; W.cooldown = 0; W.spread = 0; W.missileCd = 0; W.locks = []; queue = [];
    for (const s of W.shots) retire(s); W.shots.length = 0;
  };

  // nisan isini: kameradan bakis yonune; oyuncunun arkasindaki seyleri atlar
  function aimRay(spread) {
    camPos.copy(G.camera.position); G.rig.forward(aim);
    if (spread > 0) { aim.x += (Math.random() * 2 - 1) * spread; aim.y += (Math.random() * 2 - 1) * spread; aim.z += (Math.random() * 2 - 1) * spread; aim.normalize(); }
  }
  // isinin vurdugu ilk sey: { enemy, dist } ; hitPoint doldurulur
  function trace(range) {
    const skip = G.rig.dist + 0.5;
    let dist = T.rayHit(tmp.copy(camPos).addScaledVector(aim, skip), aim, range); dist = dist < 0 ? range : dist + skip;
    let enemy = null, crit = false; // crit: isin govdenin tam ortasindan gecti (zayif nokta)
    for (const e of G.enemies.list) {
      if (e.dead) continue;
      tmp.copy(e.center).sub(camPos); const along = tmp.dot(aim); if (along < skip || along > dist) continue;
      const off2 = tmp.lengthSq() - along * along, r = e.def.radius; if (off2 > r * r) continue;
      const d = along - Math.sqrt(r * r - off2); if (d < dist) { dist = Math.max(skip, d); enemy = e; crit = off2 < r * r * tune.critZone * tune.critZone; }
    }
    hitPoint.copy(camPos).addScaledVector(aim, dist);
    return { enemy, dist, crit };
  }

  function fireRifle() {
    const P = G.player;
    aimRay(W.spread * (P.aiming ? 0.35 : 1) + (P.state === 'hover' ? 0.004 : 0));
    const hit = trace(tune.rifleRange);
    G.armor.muzzle(muzzle); G.fx.tracer(muzzle, hitPoint); G.fx.light(muzzle, 0x9fd8ff, 10, 0.06); G.fx.flash(muzzle, [0.65, 0.88, 1], 0.9, 0.05);
    if (hit.enemy) {
      const fall = clamp(1 - (hit.dist - tune.rifleFalloffStart) / (tune.rifleFalloffEnd - tune.rifleFalloffStart), 0, 1);
      G.enemies.damage(hit.enemy, tune.rifleDamage * mult() * (tune.rifleFalloffMin + (1 - tune.rifleFalloffMin) * fall), hitPoint, aim, hit.crit);
    } else if (hit.dist < tune.rifleRange) impact(hitPoint, [1, 0.85, 0.6], 1);
    casing();
    W.ammo.rifle--; W.cooldown = 60 / tune.rifleRpm; W.spread = Math.min(tune.rifleSpreadMax, W.spread + tune.rifleSpreadGrow);
    G.rig.kick(tune.rifleKick * (0.6 + Math.random() * 0.8), (Math.random() * 2 - 1) * tune.rifleKick * 0.5);
    P.firing = 0.4; P.recoil = 1; P.flash = 0.05; G.audio.shot('rifle');
  }
  // hasar carpani: ucarken ve sapan cikisinda vuruslar agirlasir
  const mult = () => { const P = G.player; return (P.flying() ? tune.airDamage : 1) * (P.sling > 0 ? tune.slingDamage : 1); };
  const nrm = new V3(), side = new V3(), p2 = new V3(), p3 = new V3();
  // yuzeye isabet: kivilcim, toz, halka
  function impact(p, c, size) {
    if (G.city) G.city.hit(p, size * tune.cityBullet); // binalar ve sokak esyalari da hasar alir
    G.fx.sparks(p, Math.round(5 * size), c, 6 + size * 3, 0.35); G.fx.puff(p, 1, 0.5 * size, [0.7, 0.62, 0.5], 0.3, 0.8);
    if (p.y - T.heightAt(p.x, p.z) < 1.5) G.fx.ring(p2.copy(p).addScaledVector(T.normalAt(p.x, p.z, nrm), 0.15), 0.9 * size, 0.22, nrm.clone(), 0xffe2b0);
    G.fx.glow(p, c, 0.5 * size, 0.08); G.fx.flash(p, c, 0.9 * size, 0.06);
  }
  function casing() { G.rig.right(side); G.fx.sparks(p2.copy(muzzle).addScaledVector(side, 0.12).addScaledVector(aim, -0.45), 1, [1, 0.78, 0.3], 3.5, 0.5, 16); }
  // sacma: yakin mesafede genis yelpaze
  function fireShotgun() {
    const P = G.player; G.armor.muzzle(muzzle); let shown = 0;
    for (let i = 0; i < tune.shotgunPellets; i++) {
      aimRay(tune.shotgunSpread * (P.aiming ? 0.6 : 1)); const hit = trace(tune.shotgunRange);
      G.fx.tracer(muzzle, hitPoint, 0xffd9a0, 0.022, 0.09);
      if (hit.enemy) G.enemies.damage(hit.enemy, tune.shotgunDamage * mult() * clamp(1.5 - hit.dist / tune.shotgunRange * 1.1, 0.4, 1.2), hitPoint, aim, hit.crit);
      else if (hit.dist < tune.shotgunRange && shown++ < 4) impact(hitPoint, [1, 0.8, 0.5], 0.8);
    }
    G.rig.forward(aim); casing(); G.fx.puff(muzzle, 3, 0.45, [0.75, 0.72, 0.68], 0.3, 0.6, 0.5); G.fx.light(muzzle, 0xffc890, 26, 0.09); G.fx.flash(muzzle, [1, 0.8, 0.5], 2.4, 0.07);
    G.fx.sparks(p2.copy(muzzle).addScaledVector(aim, 0.4), 10, [1, 0.8, 0.45], 22, 0.14, 0);
    W.ammo.shotgun--; W.cooldown = 1 / tune.shotgunRate; G.rig.kick(0.034, (Math.random() * 2 - 1) * 0.012); G.rig.shake(0.3);
    P.firing = 0.5; P.recoil = 2.4; P.flash = 0.08; G.audio.shot('shotgun');
    if (P.state === 'hover') P.vel.addScaledVector(aim, -3);
  }
  // ray tufegi: dolunca birakilir; isin yolundaki butun Bekcileri deler
  function fireRail() {
    const P = G.player; aimRay(0); G.armor.muzzle(muzzle);
    const skip = G.rig.dist + 0.5; let dist = T.rayHit(tmp.copy(camPos).addScaledVector(aim, skip), aim, tune.railRange); const wall = dist >= 0; dist = wall ? dist + skip : tune.railRange;
    let n = 0;
    for (const e of [...G.enemies.list]) {
      if (e.dead) continue;
      tmp.copy(e.center).sub(camPos); const along = tmp.dot(aim); if (along < skip || along > dist + e.def.radius) continue;
      const off = Math.sqrt(Math.max(0, tmp.lengthSq() - along * along)); if (off > e.def.radius + tune.railWidth) continue;
      p2.copy(camPos).addScaledVector(aim, along); n++;
      G.enemies.damage(e, tune.railDamage * mult(), p2, aim, off < e.def.radius * tune.critZone); G.fx.ring(p2, 2.4, 0.3, aim.clone(), 0xd9b8ff); G.fx.sparks(p2, 14, [0.85, 0.7, 1], 18, 0.4);
    }
    hitPoint.copy(camPos).addScaledVector(aim, dist);
    G.fx.tracer(muzzle, hitPoint, 0xffffff, 0.07, 0.45); G.fx.tracer(muzzle, hitPoint, 0xb48cff, 0.26, 0.3); G.fx.tracer(muzzle, hitPoint, 0x6a4cff, 0.6, 0.16);
    // isinin cevresinde sarmal
    G.rig.right(side); p3.crossVectors(aim, side);
    const len = Math.min(dist, 240);
    for (let d = 2; d < len; d += 3.2) { const a = d * 0.55; p2.copy(muzzle).addScaledVector(aim, d).addScaledVector(side, Math.cos(a) * 0.5).addScaledVector(p3, Math.sin(a) * 0.5); G.fx.glow(p2, [0.75, 0.6, 1], 0.32, 0.35 + d / len * 0.35); }
    G.fx.ring(p2.copy(muzzle).addScaledVector(aim, 0.8), 1.6, 0.25, aim.clone(), 0xd9b8ff); G.fx.ring(p2.copy(muzzle).addScaledVector(aim, 2.2), 2.6, 0.32, aim.clone(), 0x9a7cff);
    G.fx.light(muzzle, 0xb48cff, 60, 0.2); if (G.suit) G.suit.shock(muzzle, 0.7); G.fx.flash(muzzle, [0.75, 0.6, 1], 5, 0.16); G.fx.sphere(muzzle, 2.6, 0.22, 0xb48cff); G.fx.flash(hitPoint, [0.8, 0.65, 1], 4, 0.14);
    if (wall) { G.fx.explode(hitPoint, 'S'); impact(hitPoint, [0.85, 0.7, 1], 2.2); G.enemies.area(hitPoint, 4, tune.railDamage * 0.3, null, 0); }
    if (n > 1) G.hud.toast(`${TEXT.pierce} ×${n}`, 'gold');
    W.ammo.rail--; W.cooldown = 0.5; W.charge = 0; G.rig.kick(0.05, (Math.random() * 2 - 1) * 0.01); G.rig.shake(0.55);
    P.firing = 0.7; P.recoil = 3; P.flash = 0.12; G.audio.shot('rail');
    if (P.state === 'hover' || P.state === 'ground') P.vel.addScaledVector(aim, -7);
  }
  // simsek: surekli isin; ilk hedeften yakindaki Bekcilere atlar
  const arcHit = [];
  function fireArc(dt) {
    const P = G.player; aimRay(0); G.armor.muzzle(muzzle); const hit = trace(tune.arcRange);
    let first = hit.enemy;
    if (!first) { // isin tam degmese de yakinindaki Bekciye yapisir
      let best = 0.972;
      for (const e of G.enemies.list) { if (e.dead) continue; tmp.copy(e.center).sub(camPos); const d = tmp.length(); if (d > tune.arcRange + G.rig.dist) continue; const c = tmp.dot(aim) / d; if (c > best) { best = c; first = e; } }
    }
    const dmg = tune.arcDamage * dt * mult();
    if (first) {
      arcHit.length = 0; arcHit.push(first); let from = first, k = 1;
      G.fx.bolt(muzzle, first.center, 0xbfe8ff, 0.07, 1.1); G.fx.bolt(muzzle, first.center, 0x6fb4ff, 0.16, 1.6);
      for (let i = 0; i < tune.arcChains; i++) {
        let next = null, nd = tune.arcChainRange;
        for (const e of G.enemies.list) { if (e.dead || arcHit.includes(e)) continue; const d = e.center.distanceTo(from.center); if (d < nd) { nd = d; next = e; } }
        if (!next) break; G.fx.bolt(from.center, next.center, 0x9fd0ff, 0.05, 1.3); arcHit.push(next); from = next;
      }
      for (const e of arcHit) { p2.copy(e.center); G.fx.glow(p2, [0.6, 0.85, 1], 1.1, 0.1); if (Math.random() < 0.5) G.fx.sparks(p2, 2, [0.7, 0.9, 1], 9, 0.25); G.enemies.damage(e, dmg * k, p2, null, false); k *= 0.65; }
      G.fx.light(first.center, 0x8fc8ff, 22, 0.1);
    } else { G.fx.bolt(muzzle, hitPoint, 0xbfe8ff, 0.05, 1.4); if (hit.dist < tune.arcRange) impact(hitPoint, [0.7, 0.9, 1], 0.7); }
    G.fx.light(muzzle, 0x8fc8ff, 14, 0.1); W.ammo.arc = Math.max(0, W.ammo.arc - tune.arcDrain * dt);
    P.firing = 0.4; P.recoil = 0.5; P.flash = 0.05; G.rig.shake(0.05); G.audio.shot('arc');
  }
  function fireBomb() {
    const P = G.player; aimRay(0); const hit = trace(160);
    G.armor.muzzle(muzzle);
    const s = spawn('bomb', 'bomb'); s.pos.copy(muzzle);
    // hedefe varacak sekilde hafif yukari atilir
    const d = hitPoint.distanceTo(muzzle), t = d / tune.bombSpeed;
    s.vel.copy(hitPoint).sub(muzzle).divideScalar(Math.max(0.05, t)); s.vel.y += 0.5 * tune.bombGravity * t; s.life = 4;
    W.ammo.bomb--; W.cooldown = 1 / tune.bombRate; G.rig.kick(0.02); P.firing = 0.5; P.recoil = 2; P.flash = 0.09;
    G.fx.light(muzzle, 0xffb060, 18, 0.1); G.fx.puff(muzzle, 3, 0.5, [0.6, 0.58, 0.55], 0.35); G.fx.flash(muzzle, [1, 0.7, 0.35], 2, 0.08); G.audio.shot('bomb'); G.rig.shake(0.12);
  }
  function startReload() {
    const mag = W.mag(W.current);
    if (W.reloadT > 0 || W.ammo[W.current] >= mag) return;
    W.reloadT = tune[RELOAD[W.current]]; W.charge = 0; G.audio.reload();
  }

  // ----- fuze kilitleri: bakis konisindeki en yakin hedefler -----
  function findLocks() {
    camPos.copy(G.camera.position); G.rig.forward(aim);
    const found = [];
    for (const e of G.enemies.list) {
      if (e.dead || e.ped) continue; // fuzeler yalnizca araclara kilitlenir
      tmp.copy(e.center).sub(camPos); const d = tmp.length(); if (d > tune.missileRange) continue;
      const cos = tmp.dot(aim) / d; if (cos < tune.missileCone) continue;
      found.push({ e, score: cos - d / tune.missileRange * 0.1 });
    }
    found.sort((a, b) => b.score - a.score);
    return found.slice(0, tune.missileLocks).map((f) => f.e);
  }
  function launchMissile(target) {
    const s = spawn('missile', 'missile'); G.armor.podPos(s.pos);
    G.rig.forward(tmp); s.vel.copy(tmp).multiplyScalar(0.6).addScaledVector(up, 0.8).add(tmp2.set(Math.random() - 0.5, 0, Math.random() - 0.5)).normalize().multiplyScalar(tune.missileSpeed);
    s.speed = tune.missileSpeed; s.target = target; s.life = 6; G.audio.shot('missile');
  }

  // Bekci mermisi: heavy ise patlar
  W.enemyBolt = (pos, vel, damage, heavy, splash = 0) => {
    const s = spawn('bolt', heavy ? 'heavy' : 'bolt'); s.pos.copy(pos); s.vel.copy(vel); s.damage = damage; s.heavy = heavy; s.splash = splash; s.life = 6;
    if (!heavy) s.mesh.lookAt(tmp.copy(pos).add(vel));
    return s;
  };

  W.step = (h) => {
    const P = G.player, I = G.input, canFire = (P.state === 'ground' || P.state === 'hover' || P.flying()) && P.stun <= 0 && !P.stunt && !(G.atlas && G.atlas.open); // ucarken de ates edilir
    W.cooldown -= h; W.missileCd -= h; noFireToast -= h; W.spread = Math.max(tune.rifleSpread, W.spread - h * 0.03);

    // silah secimi ve sarjor
    let pick = null; for (let i = 0; i < ORDER.length; i++) if (I.take('weapon' + (i + 1))) pick = ORDER[i];
    if (!pick && I.wheel) pick = ORDER[(ORDER.indexOf(W.current) + Math.sign(I.wheel) + ORDER.length) % ORDER.length]; I.wheel = 0;
    if (pick && pick !== W.current) { W.current = pick; W.reloadT = 0; W.charge = 0; W.cooldown = Math.max(W.cooldown, 0.25); G.audio.ui(); }
    if (I.take('reload')) startReload();
    if (W.reloadT > 0) { W.reloadT -= h; if (W.reloadT <= 0) W.ammo[W.current] = W.mag(W.current); }

    // yakin dovus tekmesi: onundeki Bekcileri iter ve sersemletir
    W.meleeCd -= h;
    if (I.take('melee') && canFire && W.meleeCd <= 0) { W.meleeCd = tune.meleeCooldown; W.meleeHit = 0.16; P.meleeT = 0.5; W.cooldown = Math.max(W.cooldown, 0.45); G.audio.dodge(); }
    if (W.meleeHit > 0) {
      W.meleeHit -= h;
      if (W.meleeHit <= 0) {
        G.rig.flat(aim); P.center(tmp2); let any = false;
        for (const e of [...G.enemies.list]) {
          if (e.dead) continue;
          tmp.copy(e.center).sub(tmp2); const d = tmp.length() - e.def.radius; if (d > tune.meleeRange || Math.abs(tmp.y) > 5) continue;
          tmp.y = 0; if (tmp.lengthSq() > 0.01 && tmp.normalize().dot(aim) < 0.2) continue;
          any = true; hitPoint.copy(e.center).addScaledVector(aim, -e.def.radius * 0.8);
          const dead = G.enemies.damage(e, tune.meleeDamage, hitPoint, aim);
          if (!dead && !e.def.still) { e.knock.copy(aim).multiplyScalar(tune.meleeKnock); e.stagger = Math.max(e.stagger, tune.staggerTime); e.attacking = false; e.tele = 0; if (e.state === 'windup' || e.state === 'lunge' || e.state === 'tele') e.state = 'idle'; }
        }
        if (any) { G.hitStop = tune.hitStop; G.rig.shake(0.35); G.fx.ring(hitPoint, 3, 0.25, aim, 0xffd9a0); G.audio.crash(); }
      }
    }
    if (P.state !== 'dead' && P.state !== 'entry') {
      const firing = I.held('fire') && canFire && W.reloadT <= 0, c = W.current;
      if (firing && W.ammo[c] <= 0) { if (W.cooldown <= 0) startReload(); }
      else if (c === 'rail') { // basili tut: dolar; birak: ates
        if (firing && W.cooldown <= 0) {
          const was = W.charge; W.charge = Math.min(1, W.charge + h / tune.railCharge); P.firing = 0.4;
          G.armor.muzzle(muzzle); G.fx.glow(muzzle, [0.7, 0.55, 1], 0.25 + W.charge * 0.7, 0.05);
          if (Math.floor(W.charge * 9) !== Math.floor(was * 9)) G.audio.charge(W.charge);
          if (W.charge >= 1) G.rig.shake(0.04);
        } else if (W.charge > 0) { if (W.charge >= 1 && canFire && W.reloadT <= 0) fireRail(); else W.charge = 0; }
      } else if (c === 'arc') {
        if (firing) { W.arcT -= h; if (W.arcT <= 0) { W.arcT = 0.07; fireArc(0.07); } }
      } else if (firing && W.cooldown <= 0) { if (c === 'rifle') fireRifle(); else if (c === 'shotgun') fireShotgun(); else fireBomb(); }
      // omuz fuzesi: her durumda atilabilir
      W.locks = W.missileCd <= 0 ? findLocks() : [];
      if (I.take('missile') && W.missileCd <= 0) {
        if (!W.locks.length) G.hud.toast(TEXT.noTarget, '');
        else { queue = W.locks.map((e, i) => ({ target: e, t: i * 0.09 })); W.missileCd = tune.missileCooldown; }
      }
      for (const q of queue) { q.t -= h; if (q.t <= 0 && !q.done) { q.done = true; launchMissile(q.target); } }
      queue = queue.filter((q) => !q.done);
    }

    // ----- mermiler -----
    for (const s of W.shots) {
      s.age += h; s.life -= h;
      if (s.kind === 'bomb') s.vel.y -= tune.bombGravity * h;
      else if (s.kind === 'missile') {
        if (s.target && s.target.dead) s.target = G.enemies.list.find((e) => !e.dead && e.center.distanceTo(s.pos) < 120) || null;
        s.speed = Math.min(tune.missileMaxSpeed, s.speed + 55 * h);
        if (s.target && s.age > 0.15) { // hedefe sinirli hizla doner
          tmp.copy(s.target.center).sub(s.pos).normalize(); tmp2.copy(s.vel).normalize();
          const ang = tmp2.angleTo(tmp), max = tune.missileTurn * Math.PI / 180 * h;
          tmp2.lerp(tmp, ang > 1e-4 ? Math.min(1, max / ang) : 1).normalize(); s.vel.copy(tmp2).multiplyScalar(s.speed);
        } else s.vel.setLength(s.speed);
        G.fx.trail(s.pos, tmp.copy(s.vel).multiplyScalar(-0.04), [1, 0.75, 0.45], 0.32, 0.4);
        s.mesh.lookAt(tmp.copy(s.pos).add(s.vel));
      }
      s.pos.addScaledVector(s.vel, h); s.mesh.position.copy(s.pos);

      let boom = s.life <= 0 || T.solid(s.pos.x, s.pos.y, s.pos.z), direct = null;
      if (s.kind === 'bolt') {
        if (!s.heavy) G.fx.trail(s.pos, tmp.set(0, 0, 0), [1, 0.45, 0.2], 0.22, 0.12);
        else G.fx.trail(s.pos, tmp.set(0, 0, 0), [1, 0.55, 0.25], 0.7, 0.22);
        if (P.state !== 'dead' && P.center(tmp).distanceTo(s.pos) < (s.heavy ? 1.5 : 1.0)) { P.damage(s.damage, s.pos); boom = true; s.hitPlayer = true; }
        if (boom) {
          if (s.heavy) { G.fx.explode(s.pos, 'S'); if (!s.hitPlayer && P.center(tmp).distanceTo(s.pos) < s.splash) P.damage(s.damage * 0.5, s.pos); }
          else G.fx.sparks(s.pos, 4, [1, 0.5, 0.25], 5, 0.3);
          retire(s);
        }
        continue;
      }
      for (const e of G.enemies.list) if (!e.dead && e.center.distanceTo(s.pos) < e.def.radius + 0.4) { boom = true; direct = e; break; }
      if (boom) {
        if (s.kind === 'bomb') { G.fx.explode(s.pos, 'M'); G.enemies.area(s.pos, tune.bombRadius, tune.bombArea, direct, tune.bombDirect); }
        else { G.fx.explode(s.pos, 'S'); if (direct) G.enemies.damage(direct, tune.missileDamage, s.pos, s.vel); G.enemies.area(s.pos, 5, tune.missileDamage * 2, direct, 0); }
        retire(s);
      }
    }
    W.shots = W.shots.filter((s) => !s.dead);
  };
  return W;
}
