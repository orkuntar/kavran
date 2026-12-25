import { POIS } from '../config.js';
// KAVRAN - tur: serbest dolasim. Dusman, gorev ve bitis yok; yikim puani tutulur.
import { TEXT } from '../config.js';

export function createRound(G) {
  const R = { phase: 'menu', cores: 0, time: 0, hold: 0, defendT: 0, score: 0, perks: 3, damageBonus: 0, alarm: 0, points: 0, streak: 0, bestStreak: 0, nests: 0, nestsTotal: 0, elites: 0, best: 0, total: 0, newBest: false };
  R.start = () => {
    G.city.reset(); G.weapons.reset(); G.player.reset(); G.atlas.reset();
    R.phase = 'free'; R.time = 0; R.points = 0; G.hud.clear(); G.player.place(POIS[0].x, POIS[0].z + 30, Math.PI); G.rig.look(Math.PI, 0); // oyun yerde, meydanda baslar
  };
  R.onLanded = () => { if (R.phase === 'entry') R.phase = 'free'; };
  R.addPoints = (n) => { R.points += n; };
  R.onKill = () => {};
  R.step = (h) => {
    if (R.phase === 'menu' || R.phase === 'end') return;
    R.time += h;
    // cephane ve fuze kendiliginden dolar: serbest dolasimda ikmal noktasi yok
    if (R.phase === 'free' && Math.floor(R.time / 20) !== Math.floor((R.time - h) / 20)) G.weapons.refill();
    G.hud.prompt(null, 0);
  };
  R.finish = () => { R.total = R.points; };
  R.objective = () => {
    if (R.phase === 'entry') return TEXT.objEntry;
    const s = G.city.stats, n = TEXT.cityStats;
    return `${TEXT.objFree} · ${n[0]} ${R.points.toLocaleString('tr-TR')} · ${n[1]} ${s.buildings} · ${n[2]} ${s.cars} · ${n[3]} ${s.peds}`;
  };
  return R;
}
