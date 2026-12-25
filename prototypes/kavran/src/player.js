// KAVRAN - oyuncu: yer, asili, seyir, boost, dalis, suzulme ve atmosfere giris; hepsi basincla beslenir
import * as THREE from 'three';
import { tune, POIS, WINDS, TEXT } from '../config.js';
import { clamp, lerp } from './terrain.js';

const V3 = THREE.Vector3;
const DEG = Math.PI / 180;
const safe = new THREE.Vector3();
const BODY = 1.0;       // govde merkezinin ayak ustundeki yuksekligi
const FLY_CLEAR = 0.9;  // ucarken yerden en az bu kadar yuksekte kalinir
const approach = (v, goal, rate, h) => v + (goal - v) * (1 - Math.exp(-rate * h));

export function createPlayer(G) {
  const P = {
    pos: new V3(), vel: new V3(), dir: new V3(0, 0, 1), yaw: 0, state: 'ground', stateTime: 0,
    pressure: 100, shield: 0, armor: 0, grounded: true, agl: 0, speed: 0, bank: 0, thrust: 0, boostLocked: false,
    aiming: false, firing: 0, recoil: 0, flash: 0, hurt: 0, iframe: 0, dodgeT: 0, dodgeSide: 0, dodgeCool: 0, perfect: false, roll: 0,
    stunt: null, stuntCool: 0, stuntDone: null, braking: false, brakeTurned: 0, sling: 0, chain: 0, chainT: 0, bestChain: 0,
    stun: 0, deadT: 0, meleeT: 0, airTime: 0, groundTime: 0, shieldWait: 0, slammed: false, moving: 0, interacting: false,
    surge: 0, surgeT: 0, over: 0, kickCool: 0, sonicReady: true, sonics: 0, jet: 0, jetDir: new V3(), topSpeed: 0, spawns: [],
    lastPoi: POIS[0], stats: { deaths: 0 },
  };
  const T = G.terrain, wish = new V3(), fwd = new V3(), right = new V3(), goal = new V3(), tmp = new V3(), nrm = new V3(), dodgeDir = new V3();

  P.flying = () => P.state === 'cruise' || P.state === 'boost' || P.state === 'dive' || P.state === 'glide';
  P.airborne = () => P.state !== 'ground' || !P.grounded;
  P.maxShield = () => tune.shield + (G.round.perks >= 3 ? tune.perkShield : 0);
  P.center = (out) => out.copy(P.pos).setY(P.pos.y + BODY);
  P.setState = (s) => { if (P.state !== s) { P.state = s; P.stateTime = 0; } };

  // akim: halka, kemer, akrobasi ve tunel gecisleri azami hizi gecici olarak yukseltir; ust uste biner
  P.addSurge = (n) => { P.surge = Math.min(tune.surgeMax, P.surge + n); P.surgeT = tune.surgeTime; if (P.flying()) P.speed = Math.min(tune.speedCap, P.speed + n * 0.7); };
  P.reset = () => {
    P.surge = 0; P.surgeT = 0; P.over = 0; P.sonics = 0; P.sonicReady = true; P.jet = 0; P.topSpeed = 0; P.spawns.length = 0;
    P.shield = tune.shield; P.armor = tune.armor; P.pressure = 100; P.boostLocked = false; P.vel.set(0, 0, 0); P.meleeT = 0;
    P.stunt = null; P.chain = 0; P.chainT = 0; P.bestChain = 0; P.sling = 0; P.braking = false; P.stun = 0; P.iframe = 0; P.dodgeT = 0; P.hurt = 0; P.stats.deaths = 0; P.lastPoi = POIS[0];
  };
  P.place = (x, z, yaw = 0) => { P.pos.set(x, T.groundAt(x, z), z); P.vel.set(0, 0, 0); P.yaw = yaw; P.grounded = true; P.setState('ground'); };
  P.startEntry = () => {
    const p = POIS[0];
    P.pos.set(p.x + 260, p.y + tune.entryHeight, p.z + 180); P.vel.set(0, -tune.entrySpeed, 0); P.dir.set(0, -1, 0);
    P.setState('entry'); P.grounded = false;
    G.rig.look(Math.atan2(p.x - 300 - P.pos.x, p.z - 500 - P.pos.z), -1.05);
  };
  P.enterCruise = (speed) => {
    G.rig.forward(P.dir); if (P.grounded) { P.dir.y = Math.max(P.dir.y, 0.35); P.dir.normalize(); P.pos.y += 0.6; }
    P.speed = Math.max(speed ?? P.vel.length(), tune.cruiseSpeed * 0.6); P.grounded = false; P.setState('cruise');
  };

  // ---------- hasar ----------
  P.damage = (amount, from) => {
    if (P.state === 'dead' || P.state === 'entry' || G.mode !== 'play') return false;
    if (P.iframe > 0) { // tam zamaninda dodge: basinc geri gelir
      if (!P.perfect) { P.perfect = true; P.pressure = Math.min(100, P.pressure + tune.dodgeCost + 8); G.hud.toast(TEXT.perfect, 'good'); G.audio.pick(); }
      return false;
    }
    amount *= tune.enemyDamage; P.shieldWait = tune.shieldDelay; P.hurt = 0.3;
    const absorbed = Math.min(P.shield, amount); P.shield -= absorbed; P.armor -= amount - absorbed;
    G.hud.hurt(from, amount); G.rig.shake(0.25 + amount * 0.008); G.audio.hurt(P.shield <= 0);
    if (P.armor <= 0) P.die();
    return true;
  };
  P.die = () => {
    P.armor = 0; P.setState('dead'); P.deadT = tune.respawnTime; P.stats.deaths++; P.vel.set(0, 0, 0);
    G.fx.explode(P.center(tmp), 'M'); G.rig.shake(0.8);
  };
  function respawn() {
    const p = P.lastPoi; P.place(p.x + 6, p.z + 6, G.rig.yaw);
    P.shield = P.maxShield(); P.armor = tune.armor; P.pressure = 70; P.boostLocked = false; P.iframe = 1.5;
  }

  // ---------- dodge ----------
  // ---------- akrobasi: takla (tam halka), ters donus (yarim halka), zincir ----------
  const stuntAxis = new THREE.Vector3(), stuntQ = new THREE.Quaternion();
  P.trick = (name, pts) => {
    P.chain = P.chainT > 0 ? P.chain + 1 : 1; P.chainT = tune.chainTime; P.bestChain = Math.max(P.bestChain, P.chain);
    P.pressure = Math.min(100, P.pressure + tune.chainPressure * Math.min(6, P.chain)); P.boostLocked = false;
    G.round.addPoints(pts * P.chain); P.addSurge(tune.surgeStep * 0.5); G.hud.toast(name, 'gold'); if (P.chain > 1) G.hud.combo(P.chain, TEXT.stunt);
  };
  function startStunt(type) {
    if (P.stunt || P.stuntCool > 0 || P.pressure < tune.stuntCost || P.state === 'glide') return;
    P.pressure -= tune.stuntCost; G.rig.right(stuntAxis);
    P.stunt = { type, t: 0, dur: type === 'loop' ? tune.loopTime : tune.flipTime, angle: 0, total: type === 'loop' ? Math.PI * 2 : Math.PI, yaw0: P.yaw, pitch0: Math.asin(clamp(P.dir.y, -1, 1)) };
    P.iframe = Math.max(P.iframe, P.stunt.dur); P.speed = Math.max(P.speed, tune.cruiseSpeed + 4); G.audio.dodge();
  }
  function stepStunt(h) {
    const s = P.stunt, k = Math.min(h, s.dur - s.t) / s.dur, d = s.total * k; s.t += h; s.angle += d;
    P.dir.applyQuaternion(stuntQ.setFromAxisAngle(stuntAxis, d)).normalize();
    if (s.type === 'flip') G.rig.yaw += Math.PI * k; // kamera da arkaya doner
    P.vel.copy(P.dir).multiplyScalar(P.speed); P.pos.addScaledVector(P.vel, h); P.moving = 1; P.bank = approach(P.bank, 0, 6, h);
    const c = pushOutOfColliders(); if (c) { P.stunt = null; crash(c); return; }
    const ground = T.floorAt(P.pos.x, P.pos.y + 1.2, P.pos.z) + FLY_CLEAR; if (P.pos.y < ground) P.pos.y = ground;
    if (s.t >= s.dur) {
      P.stunt = null; P.stuntCool = tune.stuntCooldown; P.yaw = Math.atan2(P.dir.x, P.dir.z);
      if (s.type === 'loop') { P.speed = Math.min(tune.speedCap, P.speed + 14); P.trick(TEXT.trickLoop, 120); } else { G.rig.pitch = Math.asin(clamp(P.dir.y, -1, 1)); P.trick(TEXT.trickFlip, 100); }
      P.stuntDone = s.type;
    }
  }

  function tryDodge(side) {
    if (P.dodgeCool > 0 || P.pressure < tune.dodgeCost || P.stun > 0) return;
    P.pressure -= tune.dodgeCost; P.dodgeT = tune.dodgeTime; P.dodgeSide = side; P.dodgeCool = tune.dodgeCooldown; P.iframe = tune.dodgeIframe; P.perfect = false;
    if (P.flying()) dodgeDir.set(-P.dir.z, 0, P.dir.x).normalize().multiplyScalar(side); else G.rig.right(dodgeDir).multiplyScalar(side);
    G.audio.dodge(); G.fx.ring(P.center(tmp), 1.6, 0.25, dodgeDir, 0x8fdcff);
    if (P.flying()) P.trick(TEXT.trickRoll, 60);
  }

  // ---------- yer ----------
  function stepGround(h) {
    G.rig.flat(fwd); G.rig.right(right);
    wish.set(0, 0, 0).addScaledVector(fwd, G.input.moveZ).addScaledVector(right, G.input.moveX);
    if (wish.lengthSq() > 1) wish.normalize();
    // Shift basili: iticilerle hizli kosu; zemin ayak altinda parcalanir
    P.sprinting = P.grounded && G.input.held('cruise') && wish.lengthSq() > 0.04 && !P.aiming;
    const control = (P.grounded ? tune.groundAccel : tune.groundAccel * 0.25) * (P.sprinting ? 3 : 1), speed = P.sprinting ? tune.sprintSpeed : tune.groundSpeed * (P.aiming ? 0.6 : 1);
    if (P.sprinting && Math.hypot(P.vel.x, P.vel.z) > tune.groundSpeed * 1.3) { P.crackT = (P.crackT || 0) - h; if (P.crackT <= 0) { P.crackT = 0.045; G.city?.crack(P.pos, P.vel); G.rig.shake(0.05); } }
    P.vel.x = approach(P.vel.x, wish.x * speed, control, h); P.vel.z = approach(P.vel.z, wish.z * speed, control, h);
    P.vel.y -= tune.gravity * h;
    P.moving = Math.hypot(P.vel.x, P.vel.z) / tune.groundSpeed;
    P.yaw = turnAngle(P.yaw, G.rig.yaw, 12 * h); // silah hep hazir: govde bakisi izler
    if (P.grounded) {
      P.groundTime += h;
      if (P.groundTime > tune.groundRegenDelay) P.pressure = Math.min(100, P.pressure + tune.groundRegen * h);
      if (G.input.take('jump')) { P.vel.y = tune.jumpSpeed; P.grounded = false; P.sprinting = false; G.audio.jump(); P.setState('hover'); return; } // Bosluk: kalkis
      G.input.take('cruise');
    } else {
      P.groundTime = 0;
      if (G.input.take('jump') && P.pressure > 5) { P.setState('hover'); return; }
      if (G.input.take('cruise') && P.pressure > 10) { P.enterCruise(tune.cruiseSpeed * 0.7); return; }
    }
    P.pos.addScaledVector(P.vel, h);
    pushOutOfColliders();
    land();
  }
  function land() {
    const ground = T.floorAt(P.pos.x, P.pos.y + 1.2, P.pos.z);
    if (P.pos.y <= ground) {
      if (!P.grounded && P.vel.y < -6) { G.fx.dust(P.pos.x, ground, P.pos.z, 1.2, T.waterAt(P.pos.x, P.pos.z) > -1e8); G.audio.land(); }
      P.pos.y = ground; P.vel.y = 0; P.grounded = true;
    } else if (P.pos.y > ground + 0.25) P.grounded = false;
  }
  function pushOutOfColliders() {
    const c = T.hitCollider(P.pos.x, P.pos.y + BODY, P.pos.z, 0.6); if (!c) { safe.copy(P.pos); return null; }
    if (c.test) { // ici acilmis bina: son serbest konuma, once tek eksende geri al
      if (G.city && P.flying() && P.speed > 40) G.city.ram(c, P.speed);
      for (const ax of ['x', 'z', 'y']) { const keep = P.pos[ax]; P.pos[ax] = safe[ax]; if (!T.hitCollider(P.pos.x, P.pos.y + BODY, P.pos.z, 0.6)) { nrm.set(0, 0, 0); nrm[ax] = Math.sign(safe[ax] - keep) || 1; if (ax === 'y') P.vel.y = 0; return nrm; } P.pos[ax] = keep; }
      nrm.subVectors(safe, P.pos); P.pos.copy(safe); if (nrm.lengthSq() < 1e-6) nrm.set(0, 1, 0); return nrm.normalize();
    }
    if (c.box) { // bina: en yakin yuzden disari; hizli carpma binaya hasar verir
      const bx = P.pos.x - c.x, bz = P.pos.z - c.z, px = c.hx + 0.6 - Math.abs(bx), pz = c.hz + 0.6 - Math.abs(bz);
      if (G.city && P.flying() && P.speed > 40) G.city.ram(c, P.speed);
      if (px < pz) { P.pos.x += (bx < 0 ? -1 : 1) * (px + 0.02); return nrm.set(bx < 0 ? -1 : 1, 0, 0); }
      P.pos.z += (bz < 0 ? -1 : 1) * (pz + 0.02); return nrm.set(0, 0, bz < 0 ? -1 : 1);
    }
    const dx = P.pos.x - c.x, dz = P.pos.z - c.z, d = Math.hypot(dx, dz) || 1, r = c.r + 0.6;
    P.pos.x = c.x + dx / d * r; P.pos.z = c.z + dz / d * r;
    return nrm.set(dx / d, 0, dz / d);
  }

  // ---------- asili ----------
  function stepHover(h) {
    G.rig.flat(fwd); G.rig.right(right);
    wish.set(0, 0, 0).addScaledVector(fwd, G.input.moveZ).addScaledVector(right, G.input.moveX);
    if (wish.lengthSq() > 1) wish.normalize();
    const speed = tune.hoverSpeed * (P.aiming ? 0.7 : 1), vy = G.input.held('jump') ? tune.hoverRise : G.input.held('dive') ? -tune.hoverSink : 0;
    P.vel.x = approach(P.vel.x, wish.x * speed, tune.hoverAccel, h); P.vel.z = approach(P.vel.z, wish.z * speed, tune.hoverAccel, h);
    P.vel.y = approach(P.vel.y, vy, tune.hoverAccel, h);
    P.moving = Math.hypot(P.vel.x, P.vel.z) / tune.hoverSpeed;
    P.yaw = turnAngle(P.yaw, G.rig.yaw, 10 * h);
    P.pressure -= tune.hoverCost * h;
    P.pos.addScaledVector(P.vel, h);
    pushOutOfColliders();
    const ground = T.floorAt(P.pos.x, P.pos.y + 1.2, P.pos.z);
    if (P.pos.y <= ground + 0.05 && P.vel.y <= 0.5) { P.pos.y = ground; P.vel.y = 0; P.grounded = true; P.setState('ground'); return; }
    if (P.pressure <= 0) { P.pressure = 0; P.setState('ground'); return; } // basinc bitti: dusus
    if (G.input.take('cruise') && P.pressure > 10) P.enterCruise(Math.max(tune.cruiseSpeed * 0.7, P.vel.length()));
  }

  // ---------- seyir, boost, dalis, suzulme ----------
  function stepFlight(h) {
    const I = G.input, gliding = P.state === 'glide';
    if (P.stunt) { stepStunt(h); return; }
    if (I.take('loop')) startStunt('loop'); else if (I.take('flip')) startStunt('flip');
    if (P.stunt) { stepStunt(h); return; }
    // hava freni: geri tusu basiliyken yavaslar, cok daha keskin doner
    const wasBraking = P.braking; P.braking = !gliding && I.held('back');
    if (P.braking) P.brakeTurned += Math.abs(P.bank) * h; else { if (wasBraking && P.brakeTurned > 0.45) P.trick(TEXT.trickBrake, 50); P.brakeTurned = 0; }
    G.rig.forward(goal);
    if (P.jet > 0) { P.jet -= h; goal.lerp(P.jetDir, 0.55).normalize(); } // ruzgar tuneli: akinti yonu ceker
    if (gliding) { goal.y = Math.min(goal.y, -0.25); goal.normalize(); }
    // yon, bakis yonune sinirli hizla doner
    const turnRate = (P.state === 'dive' ? tune.diveTurn : tune.cruiseTurn) * (P.braking ? tune.brakeTurn : 1) * DEG * h, angle = P.dir.angleTo(goal);
    const yawBefore = Math.atan2(P.dir.x, P.dir.z);
    if (angle > 1e-4) { P.dir.lerp(goal, Math.min(1, turnRate / angle)).normalize(); }
    let yawDelta = Math.atan2(P.dir.x, P.dir.z) - yawBefore; if (yawDelta > Math.PI) yawDelta -= 2 * Math.PI; else if (yawDelta < -Math.PI) yawDelta += 2 * Math.PI;
    P.bank = approach(P.bank, clamp(-yawDelta / h * 0.5, -1, 1), 6, h);
    P.yaw = Math.atan2(P.dir.x, P.dir.z);

    // durum ve hedef hiz
    let target = tune.cruiseSpeed;
    if (gliding) {
      target = tune.glideSpeed; P.pressure = Math.min(100, P.pressure + 4 * h);
      if (P.pressure > 20 && I.take('cruise')) P.setState('cruise');
    } else {
      const pitchDeg = Math.asin(clamp(P.dir.y, -1, 1)) / DEG, was = P.state;
      if (I.held('dive') && pitchDeg < tune.divePitch) P.setState('dive');
      else if (I.held('jump') && !P.boostLocked && P.pressure > 0) {
        if (was !== 'boost' && P.kickCool <= 0 && P.pressure > tune.kickCost) { // atesleme itisi: boosta girerken ani hiz
          P.kickCool = tune.kickCooldown; P.pressure -= tune.kickCost; P.speed = Math.min(tune.speedCap, P.speed + tune.boostKick); G.rig.shake(0.3); G.audio.boostKick(); P.stuntDone = 'kick';
        }
        P.setState('boost');
      }
      else P.setState('cruise');
      // sapan cikisi: hizli dalistan cikinca hiz bir sure korunur
      if (was === 'dive' && P.state !== 'dive' && P.speed > tune.diveSpeed * 0.82) { P.sling = tune.slingTime; P.trick(TEXT.trickSling, 80); P.stuntDone = 'sling'; }
      if (P.state === 'dive') { target = tune.diveSpeed; P.pressure = Math.min(100, P.pressure + tune.diveGain * h); }
      else if (P.state === 'boost') { // art yakici: boost basili kaldikca hiz ust kademeye tirmanir, yakit artar
        P.over = Math.min(1, P.over + h / tune.overRamp); target = lerp(tune.boostSpeed, tune.overSpeed, P.over);
        P.pressure -= tune.boostCost * (1 + P.over * tune.overCost) * (G.round.perks >= 2 ? tune.perkBoost : 1) * h;
      }
      else P.pressure -= tune.cruiseCost * h;
      if (P.state !== 'boost') P.over = Math.max(0, P.over - h * 1.5);
      target -= P.dir.y * 18; // tirmanis yavaslatir, alcalma hizlandirir
      target += P.surge;
      if (P.jet > 0) { target = Math.max(target, tune.jetSpeed); P.pressure = Math.min(100, P.pressure + 14 * h); }
      if (P.braking) target *= tune.brakeSpeed;
      if (P.pressure <= 0) { P.pressure = 0; if (P.state === 'boost') P.boostLocked = true; P.setState('glide'); G.hud.toast(TEXT.states.glide, 'bad'); }
      if (P.boostLocked && P.pressure >= tune.boostUnlock) P.boostLocked = false;
      if (I.take('cruise')) { P.vel.copy(P.dir).multiplyScalar(P.speed); P.setState('hover'); return; }
    }
    if (P.sling > 0) P.sling -= h;
    P.speed = approach(P.speed, target, P.speed > target ? tune.cruiseAccel * (P.braking ? 2.4 : P.sling > 0 ? 0.12 : 0.45) : (P.state === 'boost' || P.jet > 0 ? tune.boostAccel : tune.cruiseAccel), h);
    P.topSpeed = Math.max(P.topSpeed, P.speed);
    // ses duvari: esigi asinca sok dalgasi
    if (P.speed > tune.sonicSpeed && P.sonicReady) { P.sonicReady = false; P.sonics++; P.sonicBoom = true; G.audio.sonic(); G.rig.shake(0.5); G.hud.toast(TEXT.sonic, 'gold'); G.round.addPoints(150); P.pressure = Math.min(100, P.pressure + 12); }
    else if (P.speed < tune.sonicSpeed - 18) P.sonicReady = true;
    P.vel.copy(P.dir).multiplyScalar(P.speed); if (gliding) P.vel.y -= tune.glideSink;
    P.pos.addScaledVector(P.vel, h);
    P.moving = 1;

    // yapilar: carpma
    const c = pushOutOfColliders();
    if (c) { crash(c); return; }
    // arazi
    const ground = T.floorAt(P.pos.x, P.pos.y + 1.2, P.pos.z) + FLY_CLEAR;
    if (P.pos.y < ground) {
      T.normalAt(P.pos.x, P.pos.z, nrm);
      const into = -P.dir.dot(nrm);
      if (gliding || P.speed < 22) { P.pos.y = ground - FLY_CLEAR; P.vel.set(0, 0, 0); P.grounded = true; P.setState('ground'); G.audio.land(); return; }
      if (P.state === 'dive' && into > 0.35) { // dalistan inis: carpma dalgasi
        P.pos.y = ground - FLY_CLEAR; P.slammed = P.speed; P.vel.set(0, 0, 0); P.grounded = true; P.setState('ground'); return;
      }
      if (into > 0.55 && P.speed > 30) { P.pos.y = ground; crash(nrm); return; }
      // siyirarak kay: yon yuzeye yatirilir
      P.pos.y = ground; P.dir.addScaledVector(nrm, into + 0.04).normalize();
    }
  }
  function crash(normal) {
    P.damage(tune.crashDamage, null); P.stun = tune.stunTime; G.hud.toast(TEXT.crash, 'bad'); G.rig.shake(0.6); G.audio.crash();
    G.fx.sparks(P.center(tmp), 16, [1, 0.8, 0.5], 14); G.fx.dust(P.pos.x, P.pos.y, P.pos.z, 1.5, false);
    P.vel.copy(normal).multiplyScalar(9).setY(4);
    if (P.state !== 'dead') P.setState('hover');
  }

  // ---------- atmosfere giris ----------
  function stepEntry(h) {
    G.rig.flat(fwd); G.rig.right(right);
    wish.set(0, 0, 0).addScaledVector(fwd, G.input.moveZ + 0.35).addScaledVector(right, G.input.moveX);
    P.vel.x = approach(P.vel.x, wish.x * tune.entrySteer, 2, h); P.vel.z = approach(P.vel.z, wish.z * tune.entrySteer, 2, h); P.vel.y = -tune.entrySpeed;
    P.pos.addScaledVector(P.vel, h); P.dir.copy(P.vel).normalize(); P.yaw = G.rig.yaw; P.speed = P.vel.length();
    if (P.agl < tune.entryEndAgl) { G.rig.pitch = Math.max(G.rig.pitch, -0.3); P.enterCruise(tune.cruiseSpeed + 12); G.round.onLanded(); }
  }

  function turnAngle(a, b, k) { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return a + d * Math.min(1, k); }

  // ---------- adim ----------
  P.step = (h) => {
    P.stateTime += h; P.stuntCool -= h; if (P.chainT > 0) { P.chainT -= h; if (P.chainT <= 0) P.chain = 0; }
    if (!P.flying()) { P.stunt = null; P.braking = false; P.sling = 0; }
    P.kickCool -= h; if (P.surgeT > 0) P.surgeT -= h; else P.surge = Math.max(0, P.surge - h * tune.surgeFade);
    P.meleeT -= h; P.dodgeCool -= h; P.iframe -= h; P.firing -= h; P.hurt -= h; P.flash -= h; P.recoil = Math.max(0, P.recoil - h * 7);
    if (P.state === 'dead') { P.deadT -= h; if (P.deadT <= 0) respawn(); return; }
    P.agl = P.pos.y - T.floorAt(P.pos.x, P.pos.y + 1.2, P.pos.z);
    P.aiming = G.input.held('aim') && !P.flying() && P.state !== 'entry';

    if (P.stun > 0) { // carpma sersemligi: kisa sure denetim yok
      P.stun -= h; P.vel.y -= tune.gravity * 0.5 * h; P.pos.addScaledVector(P.vel, h);
      const g = T.floorAt(P.pos.x, P.pos.y + 1.2, P.pos.z); if (P.pos.y < g) { P.pos.y = g; P.vel.set(0, 0, 0); }
    } else {
      if (P.state !== 'entry') { if (G.input.take('dodgeL')) tryDodge(-1); else if (G.input.take('dodgeR')) tryDodge(1); }
      if (P.state === 'ground') stepGround(h);
      else if (P.state === 'hover') stepHover(h);
      else if (P.state === 'entry') stepEntry(h);
      else stepFlight(h);
    }
    // dodge itisi
    if (P.dodgeT > 0) {
      const k = Math.min(h, P.dodgeT); P.dodgeT -= h;
      P.pos.addScaledVector(dodgeDir, tune.dodgeDist / tune.dodgeTime * k);
      P.roll = P.dodgeSide * (1 - Math.max(0, P.dodgeT) / tune.dodgeTime);
      const g = T.floorAt(P.pos.x, P.pos.y + 1.2, P.pos.z) + (P.flying() ? FLY_CLEAR : 0); if (P.pos.y < g) P.pos.y = g;
    } else P.roll = 0;

    // itici gucu (gorsel ve ses)
    const thrustGoal = P.state === 'boost' ? 1 : P.state === 'cruise' ? 0.6 : P.state === 'dive' ? 0.25 : P.state === 'hover' ? 0.45 : P.state === 'entry' ? 0.2 : P.sprinting ? 0.85 : 0;
    P.thrust = approach(P.thrust, thrustGoal, 8, h);
    if (!P.flying()) { P.bank = approach(P.bank, 0, 6, h); P.speed = P.vel.length(); }

    // ruzgar sutunlari: yukseltir ve basinc verir
    if (P.state !== 'ground' || !P.grounded) for (const w of WINDS) {
      if (Math.hypot(P.pos.x - w.x, P.pos.z - w.z) < w.r && P.agl < 240) { P.pos.y += tune.windRise * h; P.pressure = Math.min(100, P.pressure + tune.windGain * h); }
    }
    // tavan ve sinir
    if (P.pos.y > tune.ceilingWarn && P.state !== 'entry') { G.hud.warn(TEXT.ceiling); if (P.pos.y > tune.ceiling) { P.pos.y = tune.ceiling; if (P.flying()) P.dir.y = Math.min(P.dir.y, -0.1); } }
    if (P.state !== 'entry' && Math.max(Math.abs(P.pos.x), Math.abs(P.pos.z)) > tune.bound) { G.hud.warn(TEXT.storm); P.stormT = (P.stormT || 0) + h; if (P.stormT > 0.5) { P.stormT = 0; P.damage(8, null); } }
    // kalkan dolumu
    P.shieldWait -= h; if (P.shieldWait <= 0 && P.shield < P.maxShield()) P.shield = Math.min(P.maxShield(), P.shield + tune.shieldRate * h);
    P.pressure = tune.endlessFlight ? 100 : clamp(P.pressure, 0, 100); P.boostLocked = tune.endlessFlight ? false : P.boostLocked; // serbest dolasim: ucus enerjisi bitmez
    // son ugranan nokta: yeniden dogma yeri
    for (const p of POIS) if (Math.hypot(P.pos.x - p.x, P.pos.z - p.z) < 220) P.lastPoi = p;
    for (const p of P.spawns) if (Math.hypot(P.pos.x - p.x, P.pos.z - p.z) < 160) P.lastPoi = p; // ele gecirilen karakollar
  };
  return P;
}
