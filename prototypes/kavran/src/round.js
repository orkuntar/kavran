// KAVRAN - tur: giris, cekirdekleri sokme, kapi savunmasi, kalkis; Bekci dalgalarini da yonetir
import { Vector3 } from 'three';
import { tune, TEXT, SCORE } from '../config.js';
const UP = new Vector3(0, 1, 0);

// cekirdek basinda nobetciler: kacinci alan uyandiysa ona gore buyur
const GUARDS = [
  ['kazici', 'kazici', 'siper'],
  ['kazici', 'kazici', 'siper', 'sapan', 'sapan'],
  ['kazici', 'kazici', 'kazici', 'siper', 'siper', 'sapan', 'sapan', 'caylak'],
];
const WAVES = [['kazici', 'kazici', 'sapan'], ['kazici', 'siper', 'sapan', 'sapan'], ['kazici', 'kazici', 'siper', 'caylak'], ['kazici', 'kazici', 'siper', 'sapan', 'sapan', 'caylak']];

export function createRound(G) {
  const R = { phase: 'menu', cores: 0, time: 0, hold: 0, defendT: 0, score: 0 };
  let woken = 0, roamT = 0, waveT = 0, waveN = 0, target = null;

  function spawnGroup(types, cx, cz, radius, aware, keep) {
    types.forEach((type, i) => {
      const a = i / types.length * 6.28 + Math.random(), r = radius * (0.6 + Math.random() * 0.5);
      const e = G.enemies.spawn(type, cx + Math.cos(a) * r, cz + Math.sin(a) * r, { aware }); if (e && keep) e.keep = true;
    });
  }

  R.start = () => {
    G.scenery.reset(); G.enemies.clear(); G.weapons.reset(); G.player.reset(); G.extras.reset();
    R.phase = 'entry'; R.cores = 0; R.time = 0; R.hold = 0; R.defendT = 0; R.score = 0; woken = 0; roamT = tune.roamEvery; waveT = 0; waveN = 0;
    for (const c of G.scenery.cores) c.woken = false;
    G.hud.clear(); G.player.startEntry();
  };
  R.onLanded = () => { if (R.phase === 'entry') R.phase = 'cores'; };

  // etkilesim: basili tutulunca dolar, birakilinca bosalir
  function holdAction(text, seconds, h) {
    target = text;
    if (G.input.held('interact')) { R.hold += h / seconds; if (R.hold >= 1) { R.hold = 0; return true; } }
    else R.hold = Math.max(0, R.hold - h * 2);
    return false;
  }

  R.step = (h) => {
    const P = G.player, S = G.scenery;
    if (R.phase === 'menu' || R.phase === 'end') return;
    R.time += h; target = null;
    if (R.phase === 'entry' || P.state === 'dead') { R.hold = 0; P.interacting = false; G.hud.prompt(null, 0); return; }
    const canInteract = P.state === 'ground' || P.state === 'hover';

    // nobetciler: oyuncu yaklasinca uyanir
    for (const c of S.cores) {
      if (c.taken || c.woken || P.pos.distanceTo(c.pos) > tune.guardWake) continue;
      c.woken = true; spawnGroup(GUARDS[Math.min(woken++, GUARDS.length - 1)], c.pos.x, c.pos.z, 34, false, false);
    }
    // gezginler: ilk cekirdekten sonra havadan gelir
    if (R.cores > 0 && R.phase === 'cores') {
      roamT -= h;
      if (roamT <= 0) { roamT = tune.roamEvery; spawnGroup(R.cores > 1 ? ['sapan', 'sapan', 'caylak'] : ['sapan', 'sapan'], P.pos.x, P.pos.z, 150, true, false); }
    }

    // cekirdek sokme
    if (R.phase === 'cores' && canInteract) {
      for (const c of S.cores) {
        if (c.taken || P.pos.distanceTo(c.pos) > tune.extractRange) continue;
        if (holdAction(TEXT.extract, tune.extractTime, h)) {
          S.takeCore(c); R.cores++; R.score = SCORE[R.cores]; G.audio.core(); G.hud.toast(R.cores === 1 ? TEXT.gateOpen : TEXT.coreTaken, 'gold');
          G.fx.explode(c.pos, 'S'); G.fx.ring(c.pos, 14, 0.8, UP, 0xffb454); S.openGate();
          spawnGroup(WAVES[Math.min(R.cores - 1, WAVES.length - 1)], c.pos.x, c.pos.z, 90, true, false);
        }
        break;
      }
    }
    // kapi
    const g = S.gate, nearGate = Math.hypot(P.pos.x - g.pos.x, P.pos.z - g.pos.z) < 16 && canInteract;
    if (R.phase === 'cores' && nearGate) {
      if (!g.open) G.hud.warn(TEXT.needCore);
      else if (holdAction(TEXT.gateStart, 1, h)) { R.phase = 'defend'; R.defendT = tune.defendTime; waveT = 2; waveN = 0; G.audio.core(); }
    } else if (R.phase === 'defend') {
      const inside = Math.hypot(P.pos.x - g.pos.x, P.pos.z - g.pos.z) < tune.defendRadius;
      if (inside) R.defendT -= h; else G.hud.warn(TEXT.outside);
      waveT -= h;
      if (waveT <= 0) { waveT = tune.waveEvery; spawnGroup(WAVES[Math.min(waveN++ + R.cores - 1, WAVES.length - 1)], g.pos.x, g.pos.z, 105, true, true); }
      if (R.defendT <= 0) { R.phase = 'launch'; G.hud.toast(TEXT.objLaunch, 'gold'); G.audio.core(); }
    } else if (R.phase === 'launch' && nearGate) {
      if (holdAction(TEXT.gateLaunch, 1, h)) { R.phase = 'end'; G.ui.showEnd(); }
    }
    if (!target) R.hold = 0;
    P.interacting = R.hold > 0;
    G.hud.prompt(target, R.hold);
  };

  R.objective = () => (R.phase === 'entry' ? TEXT.objEntry : R.phase === 'defend' ? TEXT.objDefend : R.phase === 'launch' ? TEXT.objLaunch : R.cores > 0 ? TEXT.objGate : TEXT.objCores);
  return R;
}
