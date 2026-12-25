// KAVRAN - silahlar: tufek (isin), bomba atar (egik atis), omuz fuzesi (gudumlu) ve Bekci mermileri
import * as THREE from 'three';
import { tune, TEXT } from '../config.js';
import { clamp } from './terrain.js';

const V3 = THREE.Vector3;

export function createWeapons(G) {
  const W = { current: 'rifle', ammo: { rifle: 0, bomb: 0 }, reloadT: 0, cooldown: 0, spread: 0, missileCd: 0, locks: [], shots: [], meleeCd: 0, meleeHit: 0 };
  // sarjor boyu: ilk cekirdegin kazandirdigi gelistirmeyle buyur
  W.mag = (kind) => (kind === 'rifle' ? Math.round(tune.rifleMag * (G.round.perks >= 1 ? tune.perkMag : 1)) : tune.bombMag + (G.round.perks >= 1 ? 2 : 0));
  W.refill = () => { W.ammo.rifle = W.mag('rifle'); W.ammo.bomb = W.mag('bomb'); W.reloadT = 0; W.missileCd = 0; };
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
    W.current = 'rifle'; W.ammo.rifle = W.mag('rifle'); W.ammo.bomb = W.mag('bomb'); W.meleeCd = 0; W.meleeHit = 0; W.reloadT = 0; W.cooldown = 0; W.spread = 0; W.missileCd = 0; W.locks = []; queue = [];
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
    G.armor.muzzle(muzzle); G.fx.tracer(muzzle, hitPoint); G.fx.light(muzzle, 0x9fd8ff, 10, 0.06);
    if (hit.enemy) {
      const fall = clamp(1 - (hit.dist - tune.rifleFalloffStart) / (tune.rifleFalloffEnd - tune.rifleFalloffStart), 0, 1);
      G.enemies.damage(hit.enemy, tune.rifleDamage * (tune.rifleFalloffMin + (1 - tune.rifleFalloffMin) * fall), hitPoint, aim, hit.crit);
    } else if (hit.dist < tune.rifleRange) { G.fx.sparks(hitPoint, 5, [1, 0.85, 0.6], 6, 0.35); G.fx.puff(hitPoint, 1, 0.5, [0.7, 0.62, 0.5], 0.3, 0.8); }
    W.ammo.rifle--; W.cooldown = 60 / tune.rifleRpm; W.spread = Math.min(tune.rifleSpreadMax, W.spread + tune.rifleSpreadGrow);
    G.rig.kick(tune.rifleKick * (0.6 + Math.random() * 0.8), (Math.random() * 2 - 1) * tune.rifleKick * 0.5);
    P.firing = 0.4; P.recoil = 1; P.flash = 0.05; G.audio.shot('rifle');
  }
  function fireBomb() {
    const P = G.player; aimRay(0); const hit = trace(160);
    G.armor.muzzle(muzzle);
    const s = spawn('bomb', 'bomb'); s.pos.copy(muzzle);
    // hedefe varacak sekilde hafif yukari atilir
    const d = hitPoint.distanceTo(muzzle), t = d / tune.bombSpeed;
    s.vel.copy(hitPoint).sub(muzzle).divideScalar(Math.max(0.05, t)); s.vel.y += 0.5 * tune.bombGravity * t; s.life = 4;
    W.ammo.bomb--; W.cooldown = 1 / tune.bombRate; G.rig.kick(0.02); P.firing = 0.5; P.recoil = 2; P.flash = 0.09;
    G.fx.light(muzzle, 0xffb060, 18, 0.1); G.fx.puff(muzzle, 3, 0.5, [0.6, 0.58, 0.55], 0.35); G.audio.shot('bomb'); G.rig.shake(0.12);
  }
  function startReload() {
    const mag = W.mag(W.current);
    if (W.reloadT > 0 || W.ammo[W.current] >= mag) return;
    W.reloadT = W.current === 'rifle' ? tune.rifleReload : tune.bombReload; G.audio.reload();
  }

  // ----- fuze kilitleri: bakis konisindeki en yakin hedefler -----
  function findLocks() {
    camPos.copy(G.camera.position); G.rig.forward(aim);
    const found = [];
    for (const e of G.enemies.list) {
      if (e.dead) continue;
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
    const P = G.player, I = G.input, canFire = (P.state === 'ground' || P.state === 'hover') && P.stun <= 0;
    W.cooldown -= h; W.missileCd -= h; noFireToast -= h; W.spread = Math.max(tune.rifleSpread, W.spread - h * 0.03);

    // silah secimi ve sarjor
    const pick = I.take('weapon1') ? 'rifle' : I.take('weapon2') ? 'bomb' : I.wheel ? (W.current === 'rifle' ? 'bomb' : 'rifle') : null; I.wheel = 0;
    if (pick && pick !== W.current) { W.current = pick; W.reloadT = 0; W.cooldown = Math.max(W.cooldown, 0.25); G.audio.ui(); }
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
      if (I.held('fire')) {
        if (!canFire) { if (noFireToast <= 0) { G.hud.toast(TEXT.noFire, ''); noFireToast = 2; } }
        else if (W.reloadT <= 0 && W.cooldown <= 0) {
          if (W.ammo[W.current] <= 0) startReload(); else if (W.current === 'rifle') fireRifle(); else fireBomb();
        }
      }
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
        else { G.fx.explode(s.pos, 'S'); if (direct) G.enemies.damage(direct, tune.missileDamage, s.pos, s.vel); G.enemies.area(s.pos, 3, tune.missileDamage * 0.4, direct, 0); }
        retire(s);
      }
    }
    W.shots = W.shots.filter((s) => !s.dead);
  };
  return W;
}
