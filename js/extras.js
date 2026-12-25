// KAVRAN - ucusu ve acik dunyayi zenginlestiren ekler: akim halkalari, yer siyirma, carpma dalgasi, yankilar, kus suruleri
import * as THREE from 'three';
import { EXTRAS as X, FLIGHT as F, PLAYER } from './data.js';
import { rng } from './world.js';

const V3 = THREE.Vector3;

export function createExtras(G) {
  const W = G.world, P = G.player, scene = G.scene, rand = rng(4242);
  const E = { rings: [], shards: [], flocks: [], combo: 0, comboT: 0, skimT: 0, skimMsg: false, ringsGot: 0, shardsGot: 0, slams: 0, bestCombo: 0 };
  const tmp = new V3(), tmp2 = new V3(), up = new V3(0, 1, 0), zAxis = new V3(0, 0, 1);
  let lastTime = 0, prevState = 'ground', prevSpeed = 0, dustAcc = 0;

  // ---------- akim halkalari: POI'ler arasinda dizili, icinden gecince basinc ve hiz verir, zincir kurar ----------
  const ringGeo = new THREE.TorusGeometry(X.ringR, 0.5, 8, 44), ringIn = new THREE.TorusGeometry(X.ringR * 0.82, 0.1, 6, 44);
  const order = [0, 1, 2, 3, 4, 0, 2, 4, 1, 3];
  for (let s = 0; s < order.length - 1; s++) {
    const a = W.pois[order[s]], b = W.pois[order[s + 1]], dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz), n = Math.floor(len / X.ringGap);
    for (let i = 1; i < n; i++) {
      const u = i / n, side = Math.sin(u * Math.PI * 2 + s) * X.ringWeave, x = a.x + dx * u - dz / len * side, z = a.z + dz * u + dx / len * side;
      let gy = Math.max(W.heightAt(x, z), W.waterAt(x, z)); for (const q of [-30, 30]) gy = Math.max(gy, W.heightAt(x + dx / len * q, z + dz / len * q));
      const y = Math.min(F.ceilingWarn - 20, gy + X.ringAgl + Math.sin(u * 9 + s * 2) * 14);
      const mat = new THREE.MeshBasicMaterial({ color: 0x49c2ff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
      const mesh = new THREE.Mesh(ringGeo, mat); mesh.add(new THREE.Mesh(ringIn, mat));
      const nrm = new V3(dx / len, 0, dz / len); mesh.position.set(x, y, z); mesh.quaternion.setFromUnitVectors(zAxis, nrm); scene.add(mesh);
      E.rings.push({ pos: mesh.position, nrm, mesh, mat, cool: 0, ph: rand() * 6.28 });
    }
  }

  // ---------- yankilar: sirtlara ve tepelere sakli 12 parca; kalkani doldurur ----------
  const shGeo = new THREE.OctahedronGeometry(0.9), shMat = new THREE.MeshBasicMaterial({ color: 0xffd27a });
  const beamGeo = new THREE.CylinderGeometry(0.25, 0.6, 70, 6, 1, true); beamGeo.translate(0, 35, 0);
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xffc860, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  for (let i = 0; i < X.shards; i++) {
    let bx = 0, bz = 0, bh = -1e9;
    for (let k = 0; k < 14; k++) { const x = (rand() * 2 - 1) * 1250, z = (rand() * 2 - 1) * 1250, h = W.heightAt(x, z); if (h > bh && E.shards.every((s) => Math.hypot(s.pos.x - x, s.pos.z - z) > 260)) { bh = h; bx = x; bz = z; } }
    if (bh < -1e8) continue;
    const mesh = new THREE.Mesh(shGeo, shMat); mesh.position.set(bx, bh + 3.2, bz); mesh.add(new THREE.Mesh(beamGeo, beamMat)); scene.add(mesh);
    E.shards.push({ pos: mesh.position, mesh, got: false });
  }

  // ---------- kus suruleri: yaklasinca dagilir ----------
  const birdGeo = new THREE.BufferGeometry();
  birdGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0.35, -0.9, 0.12, -0.3, 0, 0, -0.12, 0, 0, 0.35, 0, 0, -0.12, 0.9, 0.12, -0.3]), 3)); birdGeo.computeVertexNormals();
  const birdMat = new THREE.MeshBasicMaterial({ color: 0x2a2622, side: THREE.DoubleSide });
  const dummy = new THREE.Object3D();
  for (let f = 0; f < X.flocks; f++) {
    const x = (rand() * 2 - 1) * 1200, z = (rand() * 2 - 1) * 1200, y = W.heightAt(x, z) + 55 + rand() * 60;
    const mesh = new THREE.InstancedMesh(birdGeo, birdMat, X.flockSize); mesh.frustumCulled = false; scene.add(mesh);
    const birds = []; for (let i = 0; i < X.flockSize; i++) birds.push({ a: rand() * 6.28, r: 6 + rand() * 16, h: (rand() - 0.5) * 8, sp: 0.5 + rand() * 0.4, ph: rand() * 6.28 });
    E.flocks.push({ c: new V3(x, y, z), home: new V3(x, y, z), ang: rand() * 6.28, mesh, birds, scare: 0 });
  }

  E.reset = () => {
    E.combo = 0; E.comboT = 0; E.ringsGot = 0; E.shardsGot = 0; E.slams = 0; E.bestCombo = 0; E.skimT = 0;
    for (const r of E.rings) { r.cool = 0; r.mesh.visible = true; } for (const s of E.shards) { s.got = false; s.mesh.visible = true; }
  };

  E.update = (dt) => {
    const R = G.round, t = G.time, fl = P.flying(), inPlay = G.state === 'play' && P.state !== 'dead' && P.state !== 'entry';
    if (R && R.time < lastTime - 1) E.reset(); lastTime = R ? R.time : 0;
    // halkalar
    if (E.comboT > 0) { E.comboT -= dt; if (E.comboT <= 0) E.combo = 0; }
    for (const r of E.rings) {
      if (r.cool > 0) { r.cool -= dt; if (r.cool <= 0) r.mesh.visible = true; continue; }
      r.mat.opacity = 0.55 + 0.3 * Math.sin(t * 3 + r.ph); r.mesh.rotateZ(dt * 0.6);
      if (!inPlay) continue;
      tmp.copy(P.pos).setY(P.pos.y + 1).sub(r.pos); const along = tmp.dot(r.nrm), d2 = tmp.lengthSq() - along * along;
      if (Math.abs(along) < Math.max(2.5, P.vel.length() * dt * 2) && d2 < (X.ringR + 0.5) * (X.ringR + 0.5)) {
        r.cool = X.ringRespawn; r.mesh.visible = false; E.combo = E.comboT > 0 ? E.combo + 1 : 1; E.comboT = X.comboTime; E.ringsGot++; E.bestCombo = Math.max(E.bestCombo, E.combo);
        P.pressure = Math.min(100, P.pressure + X.ringPressure + E.combo * X.comboPressure); P.boostLocked = false;
        if (fl) P.speed = Math.min(F.diveSpeed, P.speed + X.ringSpeed);
        G.fx.ring(r.pos, X.ringR * 1.4, 0.5, r.nrm, 0x7fd8ff); G.fx.spark(r.pos, 14, [0.5, 0.85, 1], 18); G.audio.pick(); G.shake(0.12);
        G.msg(E.combo > 1 ? `${X.T.ring} x${E.combo}` : X.T.ring, 'good');
      }
    }
    // yer siyirma: alcak ve hizli ucus basinc doldurur
    const skim = inPlay && fl && P.agl < X.skimAgl && P.speed > X.skimMinSpeed;
    if (skim) {
      E.skimT += dt; P.pressure = Math.min(100, P.pressure + X.skimPressure * dt); dustAcc += dt;
      if (dustAcc > 0.05) { dustAcc = 0; const wy = W.waterAt(P.pos.x, P.pos.z), gy = P.pos.y - P.agl; G.fx.dust(P.pos.x, Math.max(wy, gy), P.pos.z, 1.6, wy > gy); }
      if (E.skimT > 0.8 && !E.skimMsg) { E.skimMsg = true; G.msg(X.T.skim, 'good'); }
    } else { E.skimT = 0; E.skimMsg = false; }
    // carpma dalgasi: dalistan yere hizli inis cevreye hasar verir
    if (inPlay && prevState === 'dive' && P.state !== 'dive' && P.agl < 6 && prevSpeed > X.slamMinSpeed) {
      tmp.copy(P.pos); G.fx.explode(tmp, 'M', { air: false }); G.fx.ring(tmp.setY(P.pos.y - P.agl + 0.3), X.slamRadius, 0.6, up, 0xffd9a0);
      G.combat.area(P.pos, X.slamRadius, X.slamDamage); G.shake(0.6); E.slams++; G.msg(X.T.slam, 'good');
    }
    prevState = P.state; prevSpeed = P.vel.length();
    // yankilar
    for (const s of E.shards) {
      if (s.got) continue; s.mesh.rotation.y += dt * 1.5; s.mesh.position.y += Math.sin(t * 2 + s.pos.x) * dt * 0.4;
      if (inPlay && s.pos.distanceToSquared(P.pos) < X.shardPick * X.shardPick) {
        s.got = true; s.mesh.visible = false; E.shardsGot++; P.shield = PLAYER.shield; P.pressure = 100;
        G.fx.spark(s.pos, 20, [1, 0.8, 0.4], 12); G.audio.core(); G.msg(`${X.T.shard} ${E.shardsGot} / ${E.shards.length}`, 'good');
      }
    }
    // kuslar
    for (const f of E.flocks) {
      const near = f.c.distanceToSquared(P.pos) < 70 * 70; f.scare = Math.max(0, near ? Math.min(1, f.scare + dt * 2) : f.scare - dt * 0.25);
      f.ang += dt * 0.12; f.c.set(f.home.x + Math.cos(f.ang) * 90, f.home.y + Math.sin(f.ang * 2.3) * 12, f.home.z + Math.sin(f.ang) * 90);
      if (f.c.distanceToSquared(G.camera.position) > 900 * 900) { f.mesh.visible = false; continue; } f.mesh.visible = true;
      f.birds.forEach((b, i) => {
        b.a += dt * b.sp * (1 + f.scare * 2.5); const r = b.r * (1 + f.scare * 2.2);
        dummy.position.set(f.c.x + Math.cos(b.a) * r, f.c.y + b.h * (1 + f.scare * 2) + Math.sin(t * 1.3 + b.ph) * 1.2, f.c.z + Math.sin(b.a) * r);
        dummy.rotation.set(0, -b.a, Math.sin(t * 9 * b.sp + b.ph) * 0.25); dummy.scale.set(1, 1 + Math.sin(t * 11 * b.sp + b.ph) * 2.2, 1); dummy.updateMatrix(); f.mesh.setMatrixAt(i, dummy.matrix);
      });
      f.mesh.instanceMatrix.needsUpdate = true;
    }
  };
  return E;
}
