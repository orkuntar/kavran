// KAVRAN - tur: giris, cekirdekleri sokme, kapi savunmasi, kalkis; alarm seviyesi, yuvalar, sandiklar, seri ve puan
import { Vector3 } from 'three';
import { tune, TEXT, SCORE } from '../config.js';
const UP = new Vector3(0, 1, 0);

// cekirdek basinda nobetciler: kacinci alan uyandiysa ona gore buyur
const GUARDS = [
  ['kazici', 'kazici', 'siper'],
  ['kazici', 'kazici', 'siper', 'sapan', 'sapan'],
  ['kazici', 'kazici', 'kazici', 'siper', 'siper', 'sapan', 'sapan', 'caylak'],
];
// alarm seviyesine gore dalga bilesimi (1-5)
const WAVES = [['kazici', 'sapan'], ['kazici', 'kazici', 'sapan'], ['kazici', 'siper', 'sapan', 'sapan'], ['kazici', 'kazici', 'siper', 'caylak'], ['kazici', 'kazici', 'siper', 'sapan', 'sapan', 'caylak']];
const ROAMS = [['sapan'], ['sapan', 'sapan'], ['sapan', 'sapan', 'caylak'], ['sapan', 'sapan', 'caylak', 'caylak'], ['sapan', 'sapan', 'sapan', 'caylak', 'caylak']];
const POINTS = { ari: 30, tasiyici: 300, kazici: 60, siper: 120, sapan: 40, caylak: 110, yuva: 400 };

export function createRound(G) {
  const R = { phase: 'menu', cores: 0, time: 0, hold: 0, defendT: 0, score: 0, perks: 0, damageBonus: 0, alarm: 1, points: 0, streak: 0, streakT: 0, bestStreak: 0, nests: 0, nestsTotal: 0, elites: 0, best: 0, total: 0, newBest: false };
  let woken = 0, roamT = 0, waveT = 0, waveN = 0, target = null, landedAt = 0, alarmSaid = 1;
  try { R.best = +localStorage.getItem('kavran2.best') || 0; } catch (e) { /* kayit okunamadi */ }

  function spawnGroup(types, cx, cz, radius, aware, keep) {
    const eliteAt = R.alarm >= 3 && Math.random() < tune.eliteChance ? Math.floor(Math.random() * types.length) : -1; // yuksek alarmda gruptan biri zirhli gelir
    types.forEach((type, i) => {
      const a = i / types.length * 6.28 + Math.random(), r = radius * (0.6 + Math.random() * 0.5);
      const e = G.enemies.spawn(type, cx + Math.cos(a) * r, cz + Math.sin(a) * r, { aware, elite: i === eliteAt }); if (e && keep) e.keep = true;
    });
  }

  R.start = () => {
    R.perks = 0; R.damageBonus = 0; // silah ve oyuncu sifirlanirken okunur
    G.scenery.reset(); G.enemies.clear(); G.weapons.reset(); G.player.reset(); G.extras.reset(); G.world.reset(); G.atlas.reset();
    R.phase = 'entry'; R.cores = 0; R.time = 0; R.hold = 0; R.defendT = 0; R.score = 0; woken = 0; roamT = tune.roamEvery; waveT = 0; waveN = 0;
    R.alarm = 1; alarmSaid = 1; R.points = 0; R.streak = 0; R.streakT = 0; R.bestStreak = 0; R.nests = 0; R.elites = 0; landedAt = 0;
    for (const c of G.scenery.cores) c.woken = false;
    for (const q of G.scenery.nestSpots) G.enemies.spawn('yuva', q.x, q.z, {});
    R.nestsTotal = G.scenery.nestSpots.length;
    G.hud.clear(); G.player.startEntry();
  };
  const start0 = R.start; R.start = () => { start0(); G.frontier.reset(); }; // devriye ve karakollar, Bekciler temizlendikten sonra kurulur
  R.onLanded = () => { if (R.phase === 'entry') { R.phase = 'cores'; landedAt = R.time; } };
  R.addPoints = (n) => { R.points += n; };

  // Bekci oldu: puan, seri, yuva odulu
  R.onKill = (e) => {
    R.points += (POINTS[e.type] || 50) * (e.elite ? 3 : 1);
    if (G.player.flying()) G.player.addSurge(tune.surgeKill); // havada oldurmek akimi besler
    if (e.elite) R.elites++;
    if (e.type === 'yuva') {
      R.nests++; R.damageBonus += tune.nestBonus; G.player.armor = tune.armor; G.hud.toast(TEXT.nestDown, 'gold'); G.audio.core();
      return;
    }
    R.streak = R.streakT > 0 ? R.streak + 1 : 1; R.streakT = tune.streakTime; R.bestStreak = Math.max(R.bestStreak, R.streak);
    if (R.streak > 1) { // art arda oldurme: basinc ve puan
      const P = G.player; P.pressure = Math.min(100, P.pressure + tune.streakPressure * Math.min(5, R.streak)); P.boostLocked = false;
      R.points += 25 * R.streak; G.hud.combo(R.streak, TEXT.streak);
    }
  };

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
    if (R.streakT > 0) { R.streakT -= h; if (R.streakT <= 0) R.streak = 0; }
    if (R.phase === 'entry' || P.state === 'dead') { R.hold = 0; P.interacting = false; G.hud.prompt(null, 0); return; }
    const canInteract = P.state === 'ground' || P.state === 'hover';

    // alarm: her cekirdek ve gecen sure Bekcileri kalabaliklastirir
    R.alarm = Math.min(5, 1 + R.cores + Math.floor((R.time - landedAt) / tune.alarmEvery));
    if (R.alarm > alarmSaid) { alarmSaid = R.alarm; G.hud.toast(`${TEXT.alarm} ${R.alarm}`, 'bad'); G.audio.warn(); }

    // nobetciler: oyuncu yaklasinca uyanir
    for (const c of S.cores) {
      if (c.taken || c.woken || P.pos.distanceTo(c.pos) > tune.guardWake) continue;
      c.woken = true; spawnGroup(GUARDS[Math.min(woken++, GUARDS.length - 1)], c.pos.x, c.pos.z, 34, false, false);
    }
    // gezginler: alarm 2'den sonra havadan gelir
    if (R.alarm >= 2 && R.phase === 'cores') {
      roamT -= h;
      if (roamT <= 0) { roamT = tune.roamEvery; spawnGroup(ROAMS[R.alarm - 1], P.pos.x, P.pos.z, 150, true, false); }
    }

    // cekirdek sokme
    if (R.phase === 'cores' && canInteract) {
      for (const c of S.cores) {
        if (c.taken || P.pos.distanceTo(c.pos) > tune.extractRange) continue;
        if (holdAction(TEXT.extract, tune.extractTime, h)) {
          S.takeCore(c); R.cores++; R.score = SCORE[R.cores]; G.audio.core(); G.hud.toast(R.cores === 1 ? TEXT.gateOpen : TEXT.coreTaken, 'gold');
          G.fx.explode(c.pos, 'S'); G.fx.ring(c.pos, 14, 0.8, UP, 0xffb454); S.openGate();
          // her cekirdek bir gelistirme kazandirir
          R.perks = R.cores; G.hud.perk(TEXT.perks[R.cores - 1]);
          if (R.cores === 1) G.weapons.refill();
          if (R.cores === 3) P.shield = P.maxShield();
          spawnGroup(WAVES[Math.min(R.alarm, WAVES.length - 1)], c.pos.x, c.pos.z, 90, true, false);
        }
        break;
      }
    }
    // ikmal sandiklari
    if (canInteract && !target) {
      for (const c of S.caches) {
        if (c.opened || P.pos.distanceToSquared(c.pos) > 36) continue;
        if (holdAction(TEXT.cache, tune.cacheTime, h)) { S.openCache(c); P.armor = tune.armor; P.shield = P.maxShield(); G.weapons.refill(); G.hud.toast(TEXT.cacheGot, 'good'); G.audio.core(); R.points += 50; }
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
      if (waveT <= 0) { waveT = tune.waveEvery; spawnGroup(WAVES[Math.min(R.alarm - 1 + Math.floor(waveN++ / 2), WAVES.length - 1)], g.pos.x, g.pos.z, 105, true, true); }
      if (R.defendT <= 0) { R.phase = 'launch'; G.hud.toast(TEXT.objLaunch, 'gold'); G.audio.core(); }
    } else if (R.phase === 'launch' && nearGate) {
      if (holdAction(TEXT.gateLaunch, 1, h)) { R.phase = 'end'; R.finish(); G.ui.showEnd(); }
    }
    if (!target) R.hold = 0;
    P.interacting = R.hold > 0;
    G.hud.prompt(target, R.hold);
  };

  // tur sonu puani: cekirdekler belirleyicidir; sure ve olum dusurur
  R.finish = () => {
    const X = G.extras;
    R.total = Math.max(0, Math.round(SCORE[R.cores] * 1000 + R.points + X.ringsGot * 20 + X.shardsGot * 100 - G.player.stats.deaths * 300 - R.time));
    R.newBest = R.total > R.best;
    if (R.newBest) { R.best = R.total; try { localStorage.setItem('kavran2.best', String(R.best)); } catch (e) { /* saklanamadi */ } }
  };

  R.objective = () => (R.phase === 'entry' ? TEXT.objEntry : R.phase === 'defend' ? TEXT.objDefend : R.phase === 'launch' ? TEXT.objLaunch : R.cores > 0 ? TEXT.objGate : TEXT.objCores);
  return R;
}
