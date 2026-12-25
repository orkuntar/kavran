// KAVRAN - yasayan dunya: akim yarislari, kum firtinasi, gok tasi, yuzen kayalar, duvar siyirma
import * as THREE from 'three';
import { tune, POIS, TEXT } from '../config.js';
import { rng } from './terrain.js';

const V3 = THREE.Vector3;

export function createWorld(G) {
  const T = G.terrain, scene = G.scene, rand = rng(9191);
  const W = { races: [], race: null, raceT: 0, racesWon: 0, storm: 0, stormT: 0, sight: 1, meteor: null, relic: null, relicsGot: 0, rocks: [], wallT: 0 };
  const tmp = new V3(), zAxis = new V3(0, 0, 1), up = new V3(0, 1, 0);
  let stormNext = 0, meteorNext = 0, wallSaid = false, wallPts = 0;
  const baseFog = scene.fog.density;
  const glowMat = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });

  // ----- akim yarislari: baslangic halkasindan gecince sure baslar; her kapi sure ekler -----
  const gateGeo = new THREE.TorusGeometry(tune.raceRadius, 0.5, 8, 40), startGeo = new THREE.TorusGeometry(tune.raceRadius * 1.25, 0.8, 8, 48);
  const starts = [[POIS[1], 0.6], [POIS[3], 2.4], [POIS[4], 4.4]];
  for (const [p, h0] of starts) {
    const pts = []; let x = p.x + Math.sin(h0) * 120, z = p.z + Math.cos(h0) * 120, head = h0;
    for (let i = 0; i <= tune.raceGates; i++) {
      let g = T.groundAt(x, z); for (const q of [-25, 25]) g = Math.max(g, T.heightAt(x + Math.sin(head) * q, z + Math.cos(head) * q));
      pts.push(new V3(x, Math.min(tune.ceilingWarn - 25, g + 24 + (i ? Math.sin(i * 1.7) * 10 : 0)), z));
      head += (rand() - 0.5) * 1.1; x += Math.sin(head) * tune.raceGap; z += Math.cos(head) * tune.raceGap;
      if (Math.abs(x) > 1300 || Math.abs(z) > 1300) { head += Math.PI * 0.7; x += Math.sin(head) * tune.raceGap * 2; z += Math.cos(head) * tune.raceGap * 2; }
    }
    const gates = pts.map((pos, i) => {
      const normal = (pts[i + 1] || pos).clone().sub(pts[i + 1] ? pos : pts[i - 1]).normalize(), mat = glowMat(i ? 0xffc04a : 0xfff0c0, 0.85);
      const mesh = new THREE.Mesh(i ? gateGeo : startGeo, mat); mesh.position.copy(pos); mesh.quaternion.setFromUnitVectors(zAxis, normal); mesh.visible = i === 0; scene.add(mesh);
      return { pos, normal, mesh, mat };
    });
    W.races.push({ gates, best: 0, cool: 0 });
  }
  function endRace(won) {
    const r = W.race; if (!r) return;
    r.gates.forEach((g, i) => { g.mesh.visible = i === 0; }); r.cool = 4; W.race = null;
    if (won) {
      const pts = 300 + Math.round(W.raceT * 40); W.racesWon++; G.round.addPoints(pts); G.player.pressure = 100; G.player.boostLocked = false;
      G.hud.perk(`${TEXT.raceWon} +${pts}`); G.audio.core();
    } else { G.hud.toast(TEXT.raceLost, 'bad'); G.audio.warn(); }
    G.hud.race(null);
  }
  function through(g, P, radius, h) {
    tmp.copy(P.pos).setY(P.pos.y + 1).sub(g.pos); const along = tmp.dot(g.normal), off2 = tmp.lengthSq() - along * along;
    return Math.abs(along) < Math.max(3, P.vel.length() * h * 2) && off2 < radius * radius;
  }

  // ----- yuzen kayalar: havada asili; ustlerinde basinc kristali -----
  const rockGeo = new THREE.IcosahedronGeometry(1, 1), crystalGeo = new THREE.OctahedronGeometry(1.6), crystalMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 1.5, 2.4) });
  { const p = rockGeo.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.78 + rand() * 0.44; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * (p.getY(i) < 0 ? 1.5 : 0.55), p.getZ(i) * k); } rockGeo.computeVertexNormals(); }
  for (let i = 0; i < tune.rockCount; i++) {
    const x = (rand() * 2 - 1) * 1150, z = (rand() * 2 - 1) * 1150, r = 8 + rand() * 7, y = Math.min(tune.ceilingWarn - 40, T.groundAt(x, z) + 70 + rand() * 60);
    if (POIS.some((p) => Math.hypot(p.x - x, p.z - z) < 150)) continue;
    const m = new THREE.Mesh(rockGeo, T.material); m.position.set(x, y, z); m.scale.setScalar(r); m.rotation.y = rand() * 6.28; m.castShadow = true; scene.add(m);
    T.addCollider(x, z, r * 0.8, y - r * 1.1, y + r * 0.45);
    const c = new THREE.Mesh(crystalGeo, crystalMat); c.position.set(x, y + r * 0.55 + 4, z); scene.add(c);
    G.scenery.crystals.push({ pos: c.position, mesh: c, cool: 0 }); W.rocks.push({ mesh: m, crystal: c, baseY: c.position.y });
  }

  // ----- gok tasi: duser, krater birakir; icindeki kalinti odul verir, Bekciler de ona kosar -----
  const meteorMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(2.2, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.3, 0.4) })); meteorMesh.visible = false; scene.add(meteorMesh);
  const relicMesh = new THREE.Mesh(new THREE.OctahedronGeometry(1.3), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.1, 0.3) })); relicMesh.visible = false; scene.add(relicMesh);
  relicMesh.add(new THREE.Mesh(new THREE.CylinderGeometry(0.4, 1.2, 160, 6, 1, true).translate(0, 80, 0), glowMat(0xff9a3c, 0.22)));
  const relicMark = G.hud.marker('core'); relicMark.style.display = 'none';
  const startMarks = W.races.map(() => { const m = G.hud.marker('race'); m.style.display = 'none'; return m; });
  function dropMeteor() {
    const P = G.player, a = Math.random() * 6.28, d = 220 + Math.random() * 220;
    const x = THREE.MathUtils.clamp(P.pos.x + Math.cos(a) * d, -1300, 1300), z = THREE.MathUtils.clamp(P.pos.z + Math.sin(a) * d, -1300, 1300), y = T.groundAt(x, z);
    W.meteor = { to: new V3(x, y, z), from: new V3(x - 260, y + 620, z + 180), t: 0 }; meteorMesh.visible = true;
    G.hud.toast(TEXT.meteor, 'gold'); G.audio.warn();
  }

  W.reset = () => {
    if (W.race) endRace(false); G.hud.race(null);
    for (const r of W.races) { r.cool = 0; r.best = 0; }
    W.racesWon = 0; W.storm = 0; W.stormT = 0; W.sight = 1; stormNext = tune.stormEvery * 0.6; meteorNext = tune.meteorEvery * 0.5; W.meteor = null; W.relic = null; W.relicsGot = 0; W.wallT = 0;
    meteorMesh.visible = relicMesh.visible = false; scene.fog.density = baseFog;
  };

  W.step = (h) => {
    const P = G.player, R = G.round, flying = P.flying(), active = P.state !== 'dead' && P.state !== 'entry' && R.phase !== 'menu' && R.phase !== 'end';
    // yarislar
    if (W.race) {
      const r = W.race; W.raceT -= h;
      if (!active || W.raceT <= 0) endRace(false);
      else if (through(r.gates[r.next], P, tune.raceRadius + 1, h)) {
        const g = r.gates[r.next]; g.mesh.visible = false; G.fx.ring(g.pos, tune.raceRadius * 1.3, 0.4, g.normal, 0xffc04a); G.audio.pick(); r.next++; W.raceT += tune.raceGateTime;
        P.pressure = Math.min(100, P.pressure + 12); P.boostLocked = false;
        if (r.next >= r.gates.length) endRace(true); else { r.gates[r.next].mesh.visible = true; if (r.gates[r.next + 1]) r.gates[r.next + 1].mesh.visible = true; }
      }
      if (W.race) G.hud.race(`${TEXT.race} ${r.next - 1} / ${r.gates.length - 1} · ${W.raceT.toFixed(1)}`);
    } else if (active && flying) {
      for (const r of W.races) {
        if (r.cool > 0) { r.cool -= h; continue; }
        if (!through(r.gates[0], P, tune.raceRadius * 1.25, h)) continue;
        W.race = r; r.next = 1; W.raceT = tune.raceStartTime; r.gates[0].mesh.visible = false; r.gates[1].mesh.visible = true; if (r.gates[2]) r.gates[2].mesh.visible = true;
        G.hud.toast(TEXT.raceGo, 'gold'); G.audio.core(); break;
      }
    }
    if (!active) return;
    // kum firtinasi: gorus duser, Bekciler daha gec fark eder, ucarken basinc dolar
    if (W.stormT > 0) { W.stormT -= h; if (W.stormT <= 0) G.hud.toast(TEXT.stormEnd, 'good'); }
    else if (R.phase === 'cores') { stormNext -= h; if (stormNext <= 0) { stormNext = tune.stormEvery; W.stormT = tune.stormTime; G.hud.toast(TEXT.storm, 'bad'); G.audio.warn(); } }
    W.storm = THREE.MathUtils.clamp(W.storm + (W.stormT > 0 ? h / 4 : -h / 4), 0, 1); W.sight = 1 - W.storm * (1 - tune.stormSight);
    if (W.storm > 0 && flying) { P.pressure = Math.min(100, P.pressure + tune.stormPressure * W.storm * h); if (P.pressure > 30) P.boostLocked = false; }
    // gok tasi
    if (W.meteor) {
      const m = W.meteor; m.t += h / tune.meteorFall;
      if (m.t >= 1) {
        G.fx.explode(m.to, 'L'); G.fx.ring(m.to, 30, 0.9, up, 0xffb060); G.enemies.area(m.to, 26, 320, null, 0);
        const d = P.pos.distanceTo(m.to); if (d < 16) P.damage(70, m.to); G.rig.shake(Math.max(0, 0.9 - d / 400));
        W.relic = { pos: m.to.clone().setY(m.to.y + 2.2), t: tune.relicTime }; relicMesh.position.copy(W.relic.pos); relicMesh.visible = true; meteorMesh.visible = false; W.meteor = null;
        for (const [type, k] of [['kazici', 0], ['kazici', 2.1], ['sapan', 4.2]]) G.enemies.spawn(type, m.to.x + Math.cos(k) * 45, m.to.z + Math.sin(k) * 45, { aware: false });
      }
    } else if (!W.relic && (R.phase === 'cores')) { meteorNext -= h; if (meteorNext <= 0) { meteorNext = tune.meteorEvery; dropMeteor(); } }
    if (W.relic) {
      W.relic.t -= h;
      if (W.relic.pos.distanceToSquared(P.pos) < 30) {
        W.relicsGot++; R.addPoints(500); R.damageBonus += tune.relicBonus; P.pressure = 100; P.boostLocked = false; P.shield = P.maxShield();
        G.fx.sparks(W.relic.pos, 24, [1, 0.6, 0.25], 14, 0.8, 3); G.audio.core(); G.hud.perk(TEXT.relicGot); W.relic = null; relicMesh.visible = false;
      } else if (W.relic.t <= 0) { W.relic = null; relicMesh.visible = false; G.hud.toast(TEXT.relicGone, ''); }
    }
    // duvar siyirma: hizli ucarken kanyon duvarina yakin gecmek
    let near = false;
    if (flying && P.speed > tune.skimMinSpeed && P.agl > tune.skimHeight) {
      const rx = -Math.cos(G.rig.yaw), rz = Math.sin(G.rig.yaw);
      for (const s of [-1, 1]) if (T.heightAt(P.pos.x + rx * s * tune.wallDist, P.pos.z + rz * s * tune.wallDist) > P.pos.y + 1.5) near = true;
    }
    if (near) {
      W.wallT += h; P.pressure = Math.min(100, P.pressure + tune.wallGain * h); wallPts += 30 * h; if (wallPts >= 10) { R.addPoints(10); wallPts -= 10; }
      if (W.wallT > 0.5 && !wallSaid) { wallSaid = true; G.hud.toast(TEXT.wall, 'good'); }
    } else { W.wallT = 0; wallSaid = false; }
  };

  W.update = (dt, time) => {
    const P = G.player;
    scene.fog.density = baseFog * (1 + W.storm * tune.stormFog);
    if (W.storm > 0.05) for (let i = 0; i < 2; i++) G.fx.dust(P.pos.x + (Math.random() - 0.5) * 60, P.pos.y + Math.random() * 14, P.pos.z + (Math.random() - 0.5) * 60, 5 * W.storm, false);
    for (const r of W.races) for (const g of r.gates) if (g.mesh.visible) { g.mat.opacity = (W.race === r && g === r.gates[r.next] ? 0.75 : 0.4) + 0.2 * Math.sin(time * 4); g.mesh.rotateZ(dt * 0.5); }
    for (const k of W.rocks) if (k.crystal.visible) { k.crystal.rotation.y += dt; k.crystal.position.y = k.baseY + Math.sin(time * 1.5 + k.baseY) * 0.6; }
    if (W.meteor) { const m = W.meteor; meteorMesh.position.lerpVectors(m.from, m.to, m.t); G.fx.glow(meteorMesh.position, [1, 0.55, 0.2], 7, 0.9); G.fx.puff(meteorMesh.position, 1, 4, [0.3, 0.26, 0.24], 0.5); }
    if (W.relic) { relicMesh.rotation.y += dt * 2; const d = Math.round(P.pos.distanceTo(W.relic.pos)); if (G.hud.project(tmp.copy(W.relic.pos).setY(W.relic.pos.y + 4), relicMark)) relicMark.lastChild.textContent = `${TEXT.relic} · ${d} m · ${Math.ceil(W.relic.t)} sn`; }
    else relicMark.style.display = 'none';
    W.races.forEach((r, i) => {
      const m = startMarks[i], g = r.gates[0], d = Math.round(P.pos.distanceTo(g.pos));
      if (W.race || d > 700 || d < 30 || G.mode !== 'play') { m.style.display = 'none'; return; }
      if (G.hud.project(tmp.copy(g.pos).setY(g.pos.y + 14), m)) m.lastChild.textContent = `${TEXT.raceStart} · ${d} m`;
    });
  };
  return W;
}
