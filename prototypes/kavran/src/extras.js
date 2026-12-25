// KAVRAN - ucusu odullendiren ekler: akim halkalari, yer siyirma, carpma dalgasi, yankilar, kus suruleri
import * as THREE from 'three';
import { tune, POIS, TEXT } from '../config.js';
import { rng } from './terrain.js';

const V3 = THREE.Vector3;

export function createExtras(G) {
  const T = G.terrain, scene = G.scene, rand = rng(4242);
  const X = { rings: [], shards: [], flocks: [], combo: 0, comboT: 0, ringsGot: 0, shardsGot: 0, slams: 0, bestCombo: 0, archesGot: 0 };
  const tmp = new V3(), up = new V3(0, 1, 0), zAxis = new V3(0, 0, 1), dummy = new THREE.Object3D();
  let skimT = 0, skimSaid = false, dustT = 0;

  // ----- akim halkalari: noktalar arasinda dizili; icinden gecince basinc ve hiz verir, zincir kurar -----
  const R = tune.ringRadius, ringGeo = new THREE.TorusGeometry(R, 0.42, 8, 48), innerGeo = new THREE.TorusGeometry(R * 0.8, 0.1, 6, 48);
  const route = [0, 1, 2, 3, 4, 0, 2, 4, 1, 3];
  for (let s = 0; s < route.length - 1; s++) {
    const a = POIS[route[s]], b = POIS[route[s + 1]], dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz), n = Math.floor(len / tune.ringGap);
    for (let i = 1; i < n; i++) {
      const u = i / n, weave = Math.sin(u * Math.PI * 2 + s) * 45, x = a.x + dx * u - dz / len * weave, z = a.z + dz * u + dx / len * weave;
      let ground = T.groundAt(x, z); for (const q of [-30, 30]) ground = Math.max(ground, T.heightAt(x + dx / len * q, z + dz / len * q));
      const mat = new THREE.MeshBasicMaterial({ color: 0x49c2ff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
      const mesh = new THREE.Mesh(ringGeo, mat); mesh.add(new THREE.Mesh(innerGeo, mat));
      const normal = new V3(dx / len, 0, dz / len);
      mesh.position.set(x, Math.min(tune.ceilingWarn - 20, ground + tune.ringHeight + Math.sin(u * 9 + s * 2) * 14), z); mesh.quaternion.setFromUnitVectors(zAxis, normal); scene.add(mesh);
      X.rings.push({ pos: mesh.position, normal, mesh, mat, cool: 0, phase: rand() * 6.28 });
    }
  }

  // ----- yankilar: tepelere sakli parcalar; kalkani ve basinci doldurur -----
  const shardGeo = new THREE.OctahedronGeometry(0.9), shardMat = new THREE.MeshBasicMaterial({ color: 0xffd27a, toneMapped: false });
  const beamGeo = new THREE.CylinderGeometry(0.25, 0.6, 70, 6, 1, true).translate(0, 35, 0);
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xffc860, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  for (let i = 0; i < tune.shardCount; i++) {
    let bx = 0, bz = 0, bh = -1e9;
    for (let k = 0; k < 14; k++) { // rastgele adaylardan en yuksegi, digerlerinden uzakta
      const x = (rand() * 2 - 1) * 1250, z = (rand() * 2 - 1) * 1250, h = T.heightAt(x, z);
      if (h > bh && X.shards.every((s) => Math.hypot(s.pos.x - x, s.pos.z - z) > 260)) { bh = h; bx = x; bz = z; }
    }
    if (bh < -1e8) continue;
    const mesh = new THREE.Mesh(shardGeo, shardMat); mesh.position.set(bx, bh + 3.2, bz); mesh.add(new THREE.Mesh(beamGeo, beamMat)); scene.add(mesh);
    X.shards.push({ pos: mesh.position, baseY: bh + 3.2, mesh, got: false });
  }

  // ----- kus suruleri: yaklasinca dagilir -----
  const birdGeo = new THREE.BufferGeometry();
  birdGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0.35, -0.9, 0.12, -0.3, 0, 0, -0.12, 0, 0, 0.35, 0, 0, -0.12, 0.9, 0.12, -0.3]), 3));
  const birdMat = new THREE.MeshBasicMaterial({ color: 0x2a2622, side: THREE.DoubleSide });
  const FLOCK = 16;
  for (let f = 0; f < tune.flockCount; f++) {
    const x = (rand() * 2 - 1) * 1200, z = (rand() * 2 - 1) * 1200, y = T.heightAt(x, z) + 55 + rand() * 60;
    const mesh = new THREE.InstancedMesh(birdGeo, birdMat, FLOCK); mesh.frustumCulled = false; scene.add(mesh);
    const birds = []; for (let i = 0; i < FLOCK; i++) birds.push({ a: rand() * 6.28, r: 6 + rand() * 16, h: (rand() - 0.5) * 8, sp: 0.5 + rand() * 0.4, ph: rand() * 6.28 });
    X.flocks.push({ c: new V3(x, y, z), home: new V3(x, y, z), ang: rand() * 6.28, mesh, birds, scare: 0 });
  }

  X.reset = () => {
    X.archesGot = 0; X.combo = 0; X.comboT = 0; X.ringsGot = 0; X.shardsGot = 0; X.slams = 0; X.bestCombo = 0; skimT = 0;
    for (const r of X.rings) { r.cool = 0; r.mesh.visible = true; }
    for (const s of X.shards) { s.got = false; s.mesh.visible = true; }
  };

  X.step = (h) => {
    const P = G.player, flying = P.flying(), active = P.state !== 'dead' && P.state !== 'entry';
    // halkalar
    if (X.comboT > 0) { X.comboT -= h; if (X.comboT <= 0) X.combo = 0; }
    for (const r of X.rings) {
      if (r.cool > 0) { r.cool -= h; if (r.cool <= 0) r.mesh.visible = true; continue; }
      if (!active) continue;
      tmp.copy(P.pos).setY(P.pos.y + 1).sub(r.pos); const along = tmp.dot(r.normal), off2 = tmp.lengthSq() - along * along;
      if (Math.abs(along) < Math.max(2.5, P.vel.length() * h * 2) && off2 < (R + 0.5) * (R + 0.5)) {
        r.cool = tune.ringRespawn; r.mesh.visible = false; X.combo = X.comboT > 0 ? X.combo + 1 : 1; X.comboT = tune.comboTime; X.ringsGot++; X.bestCombo = Math.max(X.bestCombo, X.combo);
        P.pressure = Math.min(100, P.pressure + tune.ringPressure + X.combo * tune.comboPressure); P.boostLocked = false;
        if (flying) P.speed = Math.min(tune.diveSpeed, P.speed + tune.ringSpeed);
        G.fx.ring(r.pos, R * 1.4, 0.5, r.normal, 0x7fd8ff); G.fx.sparks(r.pos, 14, [0.5, 0.85, 1], 18, 0.6, 0); G.audio.pick(); G.rig.shake(0.1);
        G.hud.combo(X.combo);
      }
    }
    // kemer gecisi: ucarken altindan gecmek basinc ve hiz verir
    for (const a of G.scenery.arches) {
      if (a.cool > 0) { a.cool -= h; continue; }
      if (!active || !flying) continue;
      tmp.copy(P.pos).setY(P.pos.y + 1).sub(a.pos); const along = tmp.dot(a.normal), off2 = tmp.lengthSq() - along * along;
      if (Math.abs(along) < Math.max(2.5, P.speed * h * 2) && off2 < a.r * a.r) {
        a.cool = 6; X.archesGot++; P.pressure = Math.min(100, P.pressure + tune.archPressure); P.boostLocked = false; P.speed = Math.min(tune.diveSpeed, P.speed + tune.archSpeed);
        G.fx.ring(a.pos, a.r, 0.6, a.normal, 0xffd9a0); G.audio.core(); G.rig.shake(0.2); G.hud.toast(TEXT.arch, 'gold'); G.round.addPoints(150);
      }
    }
    // basinc kristalleri
    for (const c of G.scenery.crystals) {
      if (c.cool > 0) { c.cool -= h; if (c.cool <= 0) c.mesh.visible = true; continue; }
      if (!active || c.pos.distanceToSquared(P.pos) > 20) continue;
      c.cool = tune.crystalRespawn; c.mesh.visible = false; P.pressure = Math.min(100, P.pressure + tune.crystalPressure); P.boostLocked = false;
      G.fx.sparks(c.pos, 14, [0.55, 0.85, 1], 9, 0.5, 4); G.audio.pick(); G.hud.toast(TEXT.crystal, 'good');
    }
    // yer siyirma: alcak ve hizli ucus basinc doldurur
    if (active && flying && P.state !== 'glide' && P.agl < tune.skimHeight && P.speed > tune.skimMinSpeed) {
      skimT += h; dustT += h; P.pressure = Math.min(100, P.pressure + tune.skimGain * h);
      if (dustT > 0.05) { dustT = 0; const water = T.waterAt(P.pos.x, P.pos.z), ground = P.pos.y - P.agl; G.fx.dust(P.pos.x, ground, P.pos.z, 1.6, water > -1e8 && water >= ground - 0.1); }
      if (skimT > 0.8 && !skimSaid) { skimSaid = true; G.hud.toast(TEXT.skim, 'good'); }
    } else { skimT = 0; skimSaid = false; }
    // carpma dalgasi: dalistan yere inis cevreye hasar verir
    if (P.slammed) {
      if (P.slammed > tune.slamMinSpeed) {
        tmp.copy(P.pos).setY(P.pos.y + 0.4); G.fx.explode(tmp, 'M'); G.fx.ring(tmp, tune.slamRadius, 0.6, up, 0xffd9a0);
        G.enemies.area(P.pos, tune.slamRadius, tune.slamDamage, null, 0); G.rig.shake(0.6); G.hitStop = tune.hitStop; X.slams++; G.hud.toast(TEXT.slam, 'good');
      }
      P.slammed = false;
    }
    // yankilar
    for (const s of X.shards) {
      if (s.got || !active || s.pos.distanceToSquared(P.pos) > tune.shardPickup * tune.shardPickup) continue;
      s.got = true; s.mesh.visible = false; X.shardsGot++; P.shield = P.maxShield(); P.pressure = 100;
      G.fx.sparks(s.pos, 20, [1, 0.8, 0.4], 12, 0.7, 2); G.audio.core(); G.hud.toast(`${TEXT.shard} ${X.shardsGot} / ${X.shards.length}`, 'gold');
    }
  };

  // her karede: gorsel hareket
  X.update = (dt, time) => {
    for (const r of X.rings) if (r.mesh.visible) { r.mat.opacity = 0.55 + 0.3 * Math.sin(time * 3 + r.phase); r.mesh.rotateZ(dt * 0.6); }
    for (const s of X.shards) if (!s.got) { s.mesh.rotation.y += dt * 1.5; s.mesh.position.y = s.baseY + Math.sin(time * 2 + s.pos.x) * 0.3; }
    const P = G.player;
    for (const f of X.flocks) {
      const near = f.c.distanceToSquared(P.pos) < 70 * 70; f.scare = Math.max(0, near ? Math.min(1, f.scare + dt * 2) : f.scare - dt * 0.25);
      f.ang += dt * 0.12; f.c.set(f.home.x + Math.cos(f.ang) * 90, f.home.y + Math.sin(f.ang * 2.3) * 12, f.home.z + Math.sin(f.ang) * 90);
      f.mesh.visible = f.c.distanceToSquared(G.camera.position) < 900 * 900; if (!f.mesh.visible) continue;
      f.birds.forEach((b, i) => {
        b.a += dt * b.sp * (1 + f.scare * 2.5); const r = b.r * (1 + f.scare * 2.2);
        dummy.position.set(f.c.x + Math.cos(b.a) * r, f.c.y + b.h * (1 + f.scare * 2) + Math.sin(time * 1.3 + b.ph) * 1.2, f.c.z + Math.sin(b.a) * r);
        dummy.rotation.set(0, -b.a, Math.sin(time * 9 * b.sp + b.ph) * 0.25); dummy.scale.set(1, 1 + Math.sin(time * 11 * b.sp + b.ph) * 2.2, 1); dummy.updateMatrix(); f.mesh.setMatrixAt(i, dummy.matrix);
      });
      f.mesh.instanceMatrix.needsUpdate = true;
    }
  };
  return X;
}
