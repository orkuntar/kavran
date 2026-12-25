// KAVRAN - Bekciler: Kazici (hamle), Siper (agir top, on kalkan), Sapan (cevrede doner), Caylak (dalis)
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { tune, ENEMIES } from '../config.js';
import { clamp } from './terrain.js';

const V3 = THREE.Vector3;
// model malzeme adlarinin Kavran paletindeki karsiligi
const BODY = new Set(['Main', 'Material.001', 'Orange']), TRIM = new Set(['Main2', 'Material.002', 'Edge', 'Material.004']), EYES = /Eye|^Material$|LightGreen/;

export function createEnemies(G, assets) {
  const E = { list: [], orbs: [], kills: 0 };
  const scene = G.scene, T = G.terrain;
  const tmp = new V3(), tmp2 = new V3(), toP = new V3(), pc = new V3();
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x8f8878, roughness: 0.7, metalness: 0.3 }), darkMat = new THREE.MeshStandardMaterial({ color: 0x1c2024, roughness: 0.6, metalness: 0.7 });
  // kenar parlamasi: Bekciler toz, duman ve kaya onunde kirmizi bir hatla secilir
  const rimU = { value: tune.foeRim };
  const rim = (mat, k = 1) => { mat.onBeforeCompile = (s) => { s.uniforms.uRim = rimU; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uRim;').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n  totalEmissiveRadiance += vec3(1.0, 0.24, 0.1) * pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 2.0) * uRim * ${k.toFixed(2)};`); }; return mat; };
  rim(trimMat, 0.8); rim(darkMat);
  const barGeo = new THREE.PlaneGeometry(1, 1), orbGeo = new THREE.IcosahedronGeometry(0.35, 1), orbMat = new THREE.MeshBasicMaterial({ color: 0x8fdcff, toneMapped: false });
  const shieldGeo = new THREE.CylinderGeometry(2.3, 2.3, 3.2, 20, 1, true, -0.9, 1.8);
  const shieldMat = new THREE.MeshBasicMaterial({ color: 0xffb454, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, toneMapped: false });

  // ----- gorsel: iskeletli model, goz parlamasi, can cubugu -----
  const nestGeo = new THREE.IcosahedronGeometry(1, 1), spikeGeo = new THREE.ConeGeometry(0.5, 1, 5).translate(0, 0.5, 0);
  function buildNest(def, g, body, glow) { // Bekci yuvasi: dikenli kabuk, icinde parlayan cekirdek
    const shell = new THREE.Mesh(nestGeo, body); shell.scale.set(def.radius, def.height * 0.5, def.radius); shell.position.y = def.height * 0.3; shell.castShadow = true; g.add(shell);
    const core = new THREE.Mesh(nestGeo, glow); core.scale.setScalar(1.3); core.position.y = def.height * 0.82; g.add(core);
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * 6.283, sp = new THREE.Mesh(spikeGeo, i % 2 ? trimMat : darkMat); sp.castShadow = true;
      sp.position.set(Math.cos(a) * def.radius * 0.8, def.height * 0.35, Math.sin(a) * def.radius * 0.8); sp.scale.set(1.2, 3.5 + (i % 3) * 1.4, 1.2); sp.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5); g.add(sp);
    }
    return core;
  }
  function build(type, elite) {
    const def = ENEMIES[type], src = assets.models[def.kin || type], g = new THREE.Group();
    const body = new THREE.MeshStandardMaterial({ color: elite ? 0x5a2f2a : def.tint ?? 0x2c454a, roughness: 0.55, metalness: 0.6, emissive: 0xff5a2a, emissiveIntensity: 0 }); rim(body, elite ? 1.5 : 1);
    const glow = new THREE.MeshBasicMaterial({ color: 0xffb454, toneMapped: false });
    if (def.still) {
      const core = buildNest(def, g, body, glow), bar = new THREE.Group(); bar.position.y = def.height + 2.4; bar.visible = false;
      const back = new THREE.Mesh(barGeo, new THREE.MeshBasicMaterial({ color: 0x101418, transparent: true, opacity: 0.7, depthTest: false })); back.scale.set(def.radius * 1.3, 0.12, 1);
      const fill = new THREE.Mesh(barGeo, new THREE.MeshBasicMaterial({ color: 0xff7a4a, depthTest: false, toneMapped: false })); fill.position.z = 0.01;
      bar.add(back, fill); bar.renderOrder = 20; g.add(bar);
      return { g, body, glow, mixer: null, actions: {}, current: null, bar, fill, barWidth: def.radius * 1.3, shield: null, core };
    }
    const model = cloneSkinned(src.scene), k = src.unit * def.height;
    model.scale.setScalar(k); model.position.y = def.lift - src.minY * k;
    model.traverse((c) => {
      if (!c.isMesh) return; c.castShadow = true; c.frustumCulled = false;
      const n = c.material.name; c.material = EYES.test(n) ? glow : BODY.has(n) ? body : TRIM.has(n) ? trimMat : darkMat;
    });
    g.add(model);
    const mixer = new THREE.AnimationMixer(model), actions = {};
    for (const clip of src.animations) actions[clip.name.split('|').pop().replace('Dead', 'Death')] = mixer.clipAction(clip);
    for (const n of ['Attack', 'Shoot', 'Death']) if (actions[n]) { actions[n].setLoop(THREE.LoopOnce); actions[n].clampWhenFinished = true; }
    const bar = new THREE.Group(); bar.position.y = def.height + def.lift + 0.7; bar.visible = false;
    const back = new THREE.Mesh(barGeo, new THREE.MeshBasicMaterial({ color: 0x101418, transparent: true, opacity: 0.7, depthTest: false })); back.scale.set(def.radius * 1.3, 0.12, 1);
    const fill = new THREE.Mesh(barGeo, new THREE.MeshBasicMaterial({ color: 0xff7a4a, depthTest: false, toneMapped: false })); fill.position.z = 0.01;
    bar.add(back, fill); bar.renderOrder = 20; g.add(bar);
    let shield = null;
    if (type === 'siper') { shield = new THREE.Mesh(shieldGeo, shieldMat); shield.position.set(0, 1.9, 0); g.add(shield); }
    return { g, body, glow, mixer, actions, current: null, bar, fill, barWidth: def.radius * 1.3, shield };
  }
  function play(e, name, fade = 0.15) {
    const v = e.view, a = v.actions[name] || v.actions.Idle; if (!a || e.dying) return;
    if (v.current === a && (a.loop !== THREE.LoopOnce || a.isRunning())) return;
    a.reset().setEffectiveWeight(1).play(); if (v.current && v.current !== a) v.current.crossFadeTo(a, fade, false); v.current = a;
  }

  E.spawn = (type, x, z, opts = {}) => {
    if (E.list.length >= tune.maxEnemies) return null;
    const base = ENEMIES[type], ground = T.groundAt(x, z), elite = !!opts.elite && !base.still;
    const def = elite ? { ...base, radius: base.radius * tune.eliteScale, height: base.height * tune.eliteScale, damage: base.damage * tune.eliteDamage, drop: base.drop * 2, boom: 'L' } : base;
    const hp = base.hp * tune.enemyHealth * (elite ? tune.eliteHealth : 1);
    const e = {
      elite, stagger: 0, knock: new V3(), flank: (Math.random() < 0.5 ? -1 : 1) * (0.5 + Math.random() * 0.4), evade: 0, spawnT: tune.nestSpawnEvery * (0.5 + Math.random() * 0.5),
      type, def, hp, maxHp: hp, pos: new V3(x, def.air ? ground + (opts.alt ?? 28) : ground, z), center: new V3(), vel: new V3(), yaw: Math.random() * 6.28,
      state: 'idle', t: Math.random() * 2, cool: 1 + Math.random() * 2, aware: !!opts.aware, tele: 0, flash: 0, shots: 0, burst: 0, phase: Math.random() * 6.28,
      home: new V3(x, 0, z), attacking: false, view: build(type, elite), dead: false,
    };
    if (elite) e.view.g.scale.setScalar(tune.eliteScale);
    scene.add(e.view.g); E.list.push(e); sync(e); return e;
  };
  function sync(e) { e.view.g.position.copy(e.pos); e.view.g.rotation.y = e.yaw; e.center.copy(e.pos).setY(e.pos.y + (e.def.air ? 0 : e.def.height * 0.5)); }
  E.dying = [];
  E.clear = () => { for (const e of E.dying) scene.remove(e.view.g); E.dying.length = 0; for (const e of E.list) scene.remove(e.view.g); E.list.length = 0; for (const o of E.orbs) scene.remove(o.mesh); E.orbs.length = 0; E.kills = 0; };

  // ----- hasar -----
  E.damage = (e, amount, point, dir, crit = false) => {
    if (e.dead) return false;
    let blocked = false;
    if (e.type === 'siper' && dir) { // on kalkan: onden gelen atislarin cogu sekmez
      tmp.set(Math.sin(e.yaw), 0, Math.cos(e.yaw));
      if (tmp.dot(tmp2.copy(dir).setY(0).normalize()) < -0.35) { amount *= e.def.frontBlock; if (point) G.fx.sparks(point, 6, [1, 0.75, 0.4], 9, 0.3); e.blockFlash = 0.15; blocked = true; crit = false; }
    }
    if (crit) amount *= tune.critMult;
    amount *= 1 + G.round.damageBonus;
    e.hp -= amount; e.flash = 0.12; e.aware = true; e.view.bar.visible = true;
    if (point) G.fx.sparks(point, crit ? 8 : 3, crit ? [1, 0.9, 0.5] : [1, 0.6, 0.3], crit ? 11 : 7, 0.3);
    G.hud.number(point || e.center, amount, crit);
    const killed = e.hp <= 0; G.hud.hit(killed || crit); G.audio.hit(killed);
    if (killed) { kill(e); return true; }
    // agir vurus sersemletir ve geri iter; Siper yalniz kalkani asilinca sersemler
    if (!e.def.still && amount >= tune.staggerHit * (e.elite ? 2 : 1) && (e.type !== 'siper' || !blocked)) {
      e.stagger = tune.staggerTime; e.attacking = false; e.tele = 0; e.burst = 0; e.state = e.def.air && e.type === 'caylak' ? 'climb' : 'idle'; e.t = 1.2;
      if (dir) e.knock.copy(dir).setY(0).normalize().multiplyScalar(Math.min(16, amount * 0.08));
    }
    if (e.type === 'sapan') { e.evade = 0.35; e.phase += (Math.random() < 0.5 ? -1 : 1) * 0.5; } // vurulan Sapan yer degistirir
    return false;
  };
  E.area = (pos, radius, damage, direct, directDamage = 0) => {
    for (const e of [...E.list]) {
      if (e.dead) continue;
      tmp2.copy(e.center).sub(pos); // patlama disari dogru iter
      if (e === direct && directDamage > 0) { E.damage(e, directDamage, null, null); if (!e.dead) e.knock.copy(tmp2).setY(0).setLength(8); continue; }
      const d = e.center.distanceTo(pos) - e.def.radius; if (d > radius) continue;
      E.damage(e, damage * clamp(1 - d / radius * 0.6, 0.3, 1) * (e.type === 'siper' ? 0.6 : 1), null, null);
      if (!e.dead && !e.def.still && damage >= tune.staggerHit) e.knock.copy(tmp2).setY(0).setLength(8);
    }
  };
  function kill(e) { // once devrilir, kisa sure sonra patlar
    if (e.elite || e.def.still) G.hitStop = tune.hitStop * 1.5;
    e.dead = true; E.kills++; e.attacking = false; G.round.onKill(e);
    G.fx.sparks(e.center, 12, [1, 0.7, 0.35], 12, 0.5); G.fx.flash(e.center, [1, 0.6, 0.35], e.def.height * 2.2, 0.1); G.fx.sphere(e.center, e.def.height * 1.6, 0.28, e.elite ? 0xffd060 : 0xff7a4a);
    if (e.view.actions.Death) { const a = e.view.actions.Death; a.reset().setEffectiveWeight(1).play(); if (e.view.current && e.view.current !== a) e.view.current.crossFadeTo(a, 0.08, false); e.view.current = a; }
    e.dying = e.def.still ? 0.25 : 0.55; e.view.bar.visible = false; E.dying.push(e);
  }
  function burst(e) {
    G.fx.explode(e.center, e.def.boom); G.fx.debris(e.center, e.elite ? 16 : 9, 10, 0.16 + e.def.height * 0.05, e.elite ? [0.4, 0.2, 0.17] : [0.2, 0.3, 0.32]); scene.remove(e.view.g);
    const orb = { mesh: new THREE.Mesh(orbGeo, orbMat), pos: e.center.clone(), amount: e.def.drop, t: 0 }; orb.mesh.position.copy(orb.pos); scene.add(orb.mesh); E.orbs.push(orb);
  }

  // ----- ortak hareket -----
  const turnTo = (e, yaw, rate, h) => { let d = yaw - e.yaw; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; e.yaw += clamp(d, -rate * h, rate * h); };
  const group = (e) => (e.type === 'siper' ? 2 : e.def.air ? 1 : 0); // saldiri sirasi: yakin dovus, hava ve topcu ayri sayilir
  const tokens = (me) => { const k = group(me); let n = 0; for (const e of E.list) if (e.attacking && group(e) === k) n++; return n < (k === 1 ? tune.airTokens : tune.groundTokens); };
  function walk(e, dirX, dirZ, speed, h) { // karada: egimi cok dik yerlere girmez
    let nx = e.pos.x + dirX * speed * h, nz = e.pos.z + dirZ * speed * h, ny = T.groundAt(nx, nz);
    if (ny - e.pos.y > speed * h * 2.2 + 0.3) return false;
    const r = e.def.radius * 0.5, c = T.hitCollider(nx, ny + 1, nz, r);
    if (c) { // engelin disina itilir: cevresinden kayarak dolasir
      const dx = nx - c.x, dz = nz - c.z, d = Math.hypot(dx, dz) || 1, out = c.r + r + 0.01;
      nx = c.x + dx / d * out + -dz / d * speed * h * 0.6; nz = c.z + dz / d * out + dx / d * speed * h * 0.6; ny = T.groundAt(nx, nz);
    }
    e.pos.set(nx, ny, nz); return true;
  }

  // ----- Kazici: yaklasir, gerilir, hamle yapar -----
  function stepKazici(e, h, dist, P) {
    const D = e.def, flat = Math.hypot(toP.x, toP.z) || 1, dx = toP.x / flat, dz = toP.z / flat;
    if (e.state === 'windup') {
      e.t -= h; e.tele = 1 - e.t / D.windup; turnTo(e, Math.atan2(dx, dz), 4, h);
      if (e.t <= 0) { e.state = 'lunge'; e.t = D.lungeTime; e.hitDone = false; e.vel.set(Math.sin(e.yaw), 0, Math.cos(e.yaw)); play(e, 'Attack'); }
    } else if (e.state === 'lunge') {
      e.t -= h; e.tele = 1; walk(e, e.vel.x, e.vel.z, D.lungeSpeed, h);
      if (!e.hitDone && dist < D.radius + 1.2) { e.hitDone = true; P.damage(D.damage, e.center); }
      if (e.t <= 0) { e.state = 'recover'; e.t = 0.9; e.attacking = false; e.tele = 0; }
    } else if (e.state === 'recover') { e.t -= h; if (e.t <= 0) e.state = 'chase'; play(e, 'Idle'); }
    else {
      turnTo(e, Math.atan2(dx, dz) + e.flank * clamp((flat - 16) / 30, 0, 1), 3.5, h); // uzaktayken yandan dolanir
      const reachable = P.agl < 9;
      if (flat > D.lungeRange * 0.75 || !reachable) { if (flat > 4) { walk(e, Math.sin(e.yaw), Math.cos(e.yaw), D.speed * (reachable ? 1 : 0.5), h); play(e, 'Run'); } else play(e, 'Idle'); }
      else if (tokens(e)) { e.state = 'windup'; e.t = D.windup; e.attacking = true; G.audio.telegraph(e.pos); play(e, 'Idle'); }
      else play(e, 'Idle');
    }
  }
  // ----- Siper: agir top; her ucuncu atis ongorulu besli yaylim (tembaku BossAttacks, MIT, uyarlama) -----
  function stepSiper(e, h, dist, P) {
    const D = e.def, flat = Math.hypot(toP.x, toP.z) || 1;
    turnTo(e, Math.atan2(toP.x, toP.z), e.state === 'tele' ? 0.9 : 1.6, h); e.cool -= h;
    if (e.state === 'tele') {
      e.t -= h; e.tele = 1 - e.t / D.telegraph;
      if (e.t <= 0) {
        e.state = 'idle'; e.tele = 0; e.cool = D.fireEvery; e.attacking = false; e.shots++; play(e, 'Shoot');
        tmp.set(e.pos.x + Math.sin(e.yaw) * 2.2, e.pos.y + D.height * 0.62, e.pos.z + Math.cos(e.yaw) * 2.2);
        if (e.shots % D.fanEvery === 0) {
          const time = tmp2.copy(pc).sub(tmp).length() / D.boltSpeed, aim = new V3().copy(pc).addScaledVector(P.vel, time * D.fanLead).sub(tmp).normalize(), side = new V3(aim.z, 0, -aim.x).normalize();
          for (const o of D.fan) G.weapons.enemyBolt(tmp, tmp2.copy(aim).addScaledVector(side, o).normalize().multiplyScalar(D.boltSpeed), D.damage * D.fanDamage, false);
        } else G.weapons.enemyBolt(tmp, tmp2.copy(pc).sub(tmp).normalize().multiplyScalar(D.boltSpeed), D.damage, true, D.splash);
        G.audio.enemyShot(e.pos, true); G.fx.light(tmp, 0xff7a3a, 30, 0.15);
      }
      return;
    }
    if (dist < D.range && e.cool <= 0 && tokens(e)) { e.state = 'tele'; e.t = D.telegraph; e.attacking = true; G.audio.telegraph(e.pos); return; }
    if (flat > D.range * 0.7) { walk(e, Math.sin(e.yaw), Math.cos(e.yaw), D.speed, h); play(e, 'Walk'); } else play(e, 'Idle');
  }
  // ----- Sapan: oyuncunun cevresinde doner, uclu seri atar -----
  function stepSapan(e, h, dist, P) {
    const D = e.def; e.phase += h * 0.55;
    tmp.set(pc.x + Math.cos(e.phase) * D.orbit, 0, pc.z + Math.sin(e.phase) * D.orbit);
    tmp.y = Math.max(pc.y + 7 + Math.sin(e.phase * 2.3) * 3, T.groundAt(tmp.x, tmp.z) + 9);
    tmp2.copy(tmp).sub(e.pos); const d = tmp2.length();
    e.evade -= h; if (d > 0.5) e.pos.addScaledVector(tmp2, Math.min(1, D.speed * (e.evade > 0 ? 3.2 : 1) * h / d));
    turnTo(e, Math.atan2(toP.x, toP.z), 5, h); play(e, 'Idle');
    e.cool -= h;
    if (e.burst > 0) {
      e.t -= h;
      if (e.t <= 0) {
        e.t = 0.13; e.burst--; const time = dist / D.boltSpeed;
        tmp2.copy(pc).addScaledVector(P.vel, time * 0.55).sub(e.center).normalize(); tmp2.x += (Math.random() - 0.5) * 0.06; tmp2.y += (Math.random() - 0.5) * 0.06; tmp2.z += (Math.random() - 0.5) * 0.06;
        G.weapons.enemyBolt(e.center, tmp2.normalize().multiplyScalar(D.boltSpeed), D.damage, false); G.audio.enemyShot(e.pos, false);
        if (e.burst === 0) { e.attacking = false; e.cool = D.burstEvery + Math.random(); }
      }
    } else if (e.cool <= 0 && dist < 90 && tokens(e)) { e.burst = D.burst; e.t = 0.3; e.attacking = true; e.tele = 1; }
    e.tele = Math.max(0, e.tele - h * 2);
  }
  // ----- Ari: dogrudan ustune gelir, yaninda patlar -----
  function stepAri(e, h, dist, P) {
    const D = e.def; tmp.copy(pc).sub(e.pos); const d = tmp.length() || 1;
    tmp.x += Math.cos(e.phase + G.time * 3) * 4; tmp.y += Math.sin(e.phase * 2 + G.time * 4) * 3; // sarmal cizerek yaklasir
    e.pos.addScaledVector(tmp, Math.min(1, D.speed * h / d)); e.pos.y = Math.max(e.pos.y, T.groundAt(e.pos.x, e.pos.z) + 2.5);
    turnTo(e, Math.atan2(toP.x, toP.z), 8, h); play(e, 'Idle'); e.tele = dist < 30 ? 1 : 0.3;
    if (dist < D.blast) { P.damage(D.damage, e.pos); E.damage(e, 99999, null, null); }
  }
  // ----- Caylak: yuksekte doner, isaret verip dalar -----
  function stepCaylak(e, h, dist, P) {
    const D = e.def;
    if (e.state === 'tele') {
      e.t -= h; e.tele = 1 - e.t / D.telegraph; turnTo(e, Math.atan2(toP.x, toP.z), 4, h);
      if (e.t <= 0) { e.state = 'dive'; e.t = 3; e.hitDone = false; e.vel.copy(pc).addScaledVector(P.vel, dist / D.diveSpeed * 0.7).sub(e.pos).normalize(); play(e, 'Attack'); }
    } else if (e.state === 'dive') {
      e.t -= h; e.tele = 1; e.pos.addScaledVector(e.vel, D.diveSpeed * h); e.yaw = Math.atan2(e.vel.x, e.vel.z);
      if (!e.hitDone && dist < D.radius + 1.2) { e.hitDone = true; P.damage(D.damage, e.center); }
      const floor = T.groundAt(e.pos.x, e.pos.z) + 4;
      if (e.pos.y < floor || e.t <= 0 || toP.dot(e.vel) < -12) { e.pos.y = Math.max(e.pos.y, floor); e.state = 'climb'; e.t = 2.2; e.attacking = false; e.tele = 0; }
    } else {
      // tirmanis ve cember
      e.phase += h * D.speed / D.circle;
      tmp.set(pc.x + Math.cos(e.phase) * D.circle, 0, pc.z + Math.sin(e.phase) * D.circle);
      tmp.y = Math.max(pc.y + 34, T.groundAt(tmp.x, tmp.z) + 30);
      tmp2.copy(tmp).sub(e.pos); const d = tmp2.length();
      if (d > 0.5) { e.pos.addScaledVector(tmp2, Math.min(1, D.speed * h / d)); e.yaw = Math.atan2(tmp2.x, tmp2.z); }
      play(e, 'Idle'); e.cool -= h; if (e.state === 'climb') { e.t -= h; if (e.t <= 0) { e.state = 'idle'; e.cool = D.cooldown; } }
      else if (e.cool <= 0 && dist < 140 && tokens(e)) { e.state = 'tele'; e.t = D.telegraph; e.attacking = true; G.audio.telegraph(e.pos); }
    }
  }

  E.step = (h) => {
    const P = G.player; P.center(pc);
    const alive = P.state !== 'dead' && P.state !== 'entry';
    for (const e of E.list) {
      toP.copy(pc).sub(e.center); const dist = toP.length();
      if (!e.aware) { if (alive && dist < tune.sightRange * G.world.sight) e.aware = true; }
      else if (dist > tune.loseRange && !e.keep) { e.aware = false; e.attacking = false; e.state = 'idle'; e.tele = 0; }
      if (e.def.still) { // yuva: uyaninca araliklarla Bekci cikarir
        if (e.aware && alive && dist < 260) {
          e.spawnT -= h; e.tele = e.spawnT < 1.2 ? 1 - e.spawnT / 1.2 : 0;
          if (e.spawnT <= 0) { e.spawnT = tune.nestSpawnEvery; const a = Math.random() * 6.28; E.spawn(['kazici', 'sapan', 'ari'][Math.floor(Math.random() * 3)], e.pos.x + Math.cos(a) * 9, e.pos.z + Math.sin(a) * 9, { aware: true }); G.fx.ring(e.center, 9, 0.5, tmp.set(0, 1, 0), 0xff8a4a); }
        }
        sync(e); continue;
      }
      if (e.def.convoy) { // tasiyici: saldirmaz, hedefine yurur
        if (e.goal) { const dx = e.goal.x - e.pos.x, dz = e.goal.z - e.pos.z, d = Math.hypot(dx, dz); if (d > 2) { walk(e, dx / d, dz / d, e.def.speed * (e.aware ? 1.5 : 1), h); turnTo(e, Math.atan2(dx, dz), 2, h); } }
        play(e, 'Walk'); e.pos.y = T.groundAt(e.pos.x, e.pos.z); sync(e); continue;
      }
      if (e.stagger > 0) { // sersem: saldirmaz, itilir
        e.stagger -= h; const k = e.knock.length();
        if (k > 0.2) { if (e.def.air) e.pos.addScaledVector(e.knock, h); else walk(e, e.knock.x / k, e.knock.z / k, k, h); e.knock.multiplyScalar(Math.max(0, 1 - h * 5)); }
        play(e, 'Idle'); e.yaw += Math.sin(G.time * 40) * 0.02;
        if (!e.def.air) e.pos.y = T.groundAt(e.pos.x, e.pos.z);
        sync(e); continue;
      }
      if (e.aware && alive) {
        if (e.type === 'ari') stepAri(e, h, dist, P); else if (e.type === 'kazici') stepKazici(e, h, dist, P); else if (e.type === 'siper') stepSiper(e, h, dist, P);
        else if (e.type === 'sapan') stepSapan(e, h, dist, P); else stepCaylak(e, h, dist, P);
      } else { // bosta: karadakiler bekler, havadakiler yerinde suzulur
        e.attacking = false; e.tele = 0; play(e, 'Idle');
        if (e.goal) { // devriye: hedef noktaya dogru ilerler
          if (e.def.air) e.home.lerp(e.goal, Math.min(1, h * 0.5));
          else { const dx = e.goal.x - e.pos.x, dz = e.goal.z - e.pos.z, d = Math.hypot(dx, dz); if (d > 5) { walk(e, dx / d, dz / d, e.def.speed * 0.55, h); turnTo(e, Math.atan2(dx, dz), 3, h); play(e, 'Walk'); } }
        }
        if (e.def.air) { e.phase += h * 0.3; e.pos.x = e.home.x + Math.cos(e.phase) * 14; e.pos.z = e.home.z + Math.sin(e.phase) * 14; e.pos.y += (T.groundAt(e.pos.x, e.pos.z) + 26 - e.pos.y) * Math.min(1, h); e.yaw = e.phase + Math.PI / 2; }
      }
      if (e.def.air) e.pos.y += Math.sin(G.time * 2 + e.phase) * 0.4 * h;
      // birbirinin icine girmesinler
      for (const o of E.list) {
        if (o === e || o.def.air !== e.def.air) continue;
        const dx = e.pos.x - o.pos.x, dz = e.pos.z - o.pos.z, d = Math.hypot(dx, dz), min = e.def.radius + o.def.radius;
        if (d < min && d > 0.01) { const push = (min - d) * 0.5 * Math.min(1, h * 6); e.pos.x += dx / d * push; e.pos.z += dz / d * push; }
      }
      if (!e.def.air && e.state !== 'lunge') e.pos.y = T.groundAt(e.pos.x, e.pos.z);
      sync(e);
    }
    E.list = E.list.filter((e) => !e.dead);
    for (const e of E.dying) { e.dying -= h; if (e.def.air) e.pos.y -= 9 * h; else e.view.g.rotation.z += h * 1.5; e.view.g.position.copy(e.pos); if (e.dying <= 0) { e.center.copy(e.pos).setY(e.pos.y + (e.def.air ? 0 : e.def.height * 0.4)); burst(e); e.done = true; } }
    E.dying = E.dying.filter((e) => !e.done);
    // basinc kureleri: yakindaki oyuncuya cekilir
    for (const o of E.orbs) {
      o.t += h; const d = o.pos.distanceTo(pc);
      if (alive && d < 16) o.pos.lerp(pc, Math.min(1, h * (3 + (16 - d) * 0.6)));
      else { const floor = T.groundAt(o.pos.x, o.pos.z) + 1.2; if (o.pos.y > floor) o.pos.y = Math.max(floor, o.pos.y - 6 * h); }
      o.mesh.position.copy(o.pos); o.mesh.position.y += Math.sin(o.t * 4) * 0.15;
      if ((alive && d < 1.6) || o.t > 40) { if (d < 1.6) { P.pressure = Math.min(100, P.pressure + o.amount); P.boostLocked = false; G.audio.pick(); G.fx.sparks(o.pos, 6, [0.55, 0.85, 1], 5, 0.4, 0); } scene.remove(o.mesh); o.done = true; }
    }
    E.orbs = E.orbs.filter((o) => !o.done);
  };

  // her karede: animasyon, parlama, can cubugu
  E.update = (dt) => {
    for (const e of E.dying) { e.view.mixer?.update(dt); e.view.body.emissiveIntensity = 1.2; }
    rimU.value = tune.foeRim * (1 + Math.sin(G.time * 5) * 0.15);
    for (const e of E.list) {
      const v = e.view; v.mixer?.update(dt);
      if (v.core) { v.core.scale.setScalar(1.3 + Math.sin(G.time * 3) * 0.12 + e.tele * 0.5); v.core.rotation.y += dt; }
      e.flash = Math.max(0, e.flash - dt);
      v.body.emissiveIntensity = e.tele * 0.9 + (e.flash > 0 ? 1.6 : 0) + (e.elite ? 0.18 : 0) + (e.stagger > 0 ? 0.3 : 0);
      v.glow.color.setRGB(1, 0.7 - e.tele * 0.45, 0.33 - e.tele * 0.25).multiplyScalar(2.2 + e.tele * 2);
      if (v.bar.visible) { // can cubugu kameraya doner
        const f = Math.max(0, e.hp / e.maxHp);
        v.bar.quaternion.copy(v.g.quaternion).invert().multiply(G.camera.quaternion);
        v.fill.scale.set(Math.max(0.001, v.barWidth * f), 0.08, 1); v.fill.position.x = -v.barWidth * (1 - f) / 2;
      }
      if (v.shield) { e.blockFlash = Math.max(0, (e.blockFlash || 0) - dt); v.shield.scale.setScalar(1 + (e.blockFlash > 0 ? 0.06 : 0)); }
    }
  };
  return E;
}
