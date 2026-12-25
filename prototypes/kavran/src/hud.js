// KAVRAN - gosterge paneli: hedef, isaretler, nisangah, basinc yayi, can, silah, uyarilar
import * as THREE from 'three';
import { tune, TEXT, POIS } from '../config.js';

const $ = (id) => document.getElementById(id);

export function createHud(G) {
  const H = {};
  const el = {};
  for (const id of ['hud', 'objText', 'cores', 'timer', 'markers', 'crosshair', 'hitmark', 'arc', 'arcFill', 'state', 'speed', 'shieldFill', 'armorFill', 'wName', 'wAmmo', 'wAlt', 'missileFill', 'missileText',
    'prompt', 'promptText', 'promptFill', 'toast', 'warn', 'combo', 'damage', 'speedlines']) el[id] = $(id);
  const v = new THREE.Vector3();
  let toastT = 0, hitT = 0, hurtT = 0, comboT = 0, warnText = '', warnHold = 0, promptText = null, promptFrac = 0;

  el.cores.innerHTML = '<i></i>'.repeat(tune.cores);
  // isaretler: bes nokta, cekirdekler, en cok sekiz kilit
  const markers = [], locks = [];
  const marker = (cls) => { const d = document.createElement('div'); d.className = 'marker ' + cls; d.innerHTML = '<i></i><span></span>'; el.markers.appendChild(d); return d; };
  for (const p of POIS) markers.push({ el: marker(p.gate ? 'gate' : p.core ? 'core' : ''), poi: p });
  for (let i = 0; i < 8; i++) { const d = document.createElement('div'); d.className = 'marker lock'; el.markers.appendChild(d); locks.push(d); }

  // dunya noktasini ekrana yansitir; arkadaysa ya da ekran disindaysa false
  function project(pos, target) {
    v.copy(pos).project(G.camera);
    if (v.z > 1 || Math.abs(v.x) > 0.97 || Math.abs(v.y) > 0.95) { target.style.display = 'none'; return false; }
    target.style.display = ''; target.style.left = ((v.x * 0.5 + 0.5) * 100) + '%'; target.style.top = ((-v.y * 0.5 + 0.5) * 100) + '%';
    return true;
  }

  H.show = (on) => el.hud.classList.toggle('hidden', !on);
  H.toast = (text, kind = '') => { el.toast.textContent = text; el.toast.className = kind; el.toast.style.opacity = 1; toastT = 2.2; };
  H.warn = (text) => { if (warnText !== text) G.audio.warn(); warnText = text; warnHold = 0.25; };
  H.hit = (kill) => { hitT = kill ? 0.3 : 0.12; el.hitmark.classList.toggle('kill', kill); };
  H.hurt = (from, amount) => { hurtT = Math.min(1, 0.4 + amount * 0.02); };
  H.combo = (n, label = TEXT.ring) => { el.combo.textContent = n > 1 ? `${label} ×${n}` : label; el.combo.style.opacity = 1; comboT = 1.6; };
  // hasar sayilari: vurulan noktadan yukselir; zayif nokta vurusu sari ve buyuk
  const numbers = [];
  for (let i = 0; i < 18; i++) { const d = document.createElement('div'); d.className = 'dmg'; d.style.display = 'none'; el.markers.appendChild(d); numbers.push({ el: d, t: 0, pos: new THREE.Vector3() }); }
  let numberAt = 0;
  H.number = (pos, amount, crit) => {
    const n = numbers[numberAt]; numberAt = (numberAt + 1) % numbers.length;
    n.pos.copy(pos); n.pos.x += (Math.random() - 0.5) * 0.8; n.t = 0.7; n.el.textContent = Math.round(amount); n.el.classList.toggle('crit', !!crit);
  };
  // cekirdek gelistirmesi: buyuk, kisa bir duyuru
  const perkEl = document.createElement('div'); perkEl.id = 'perk'; el.hud.appendChild(perkEl); let perkT = 0;
  H.perk = (text) => { perkEl.textContent = text; perkEl.style.opacity = 1; perkT = 3; };
  // alarm seviyesi: hedef satirinin altinda bes cizgi
  const alarmEl = document.createElement('div'); alarmEl.id = 'alarm'; alarmEl.innerHTML = `<span>${TEXT.alarm}</span>` + '<i></i>'.repeat(5); document.getElementById('objective').appendChild(alarmEl);
  const nestMarks = []; for (let i = 0; i < 8; i++) { const d = marker('nest'); d.style.display = 'none'; nestMarks.push(d); }
  H.clear = () => { perkT = 0; perkEl.style.opacity = 0; for (const n of numbers) { n.t = 0; n.el.style.display = 'none'; } toastT = 0; comboT = 0; hurtT = 0; warnText = ''; promptText = null; el.toast.style.opacity = 0; };
  H.marker = marker; H.project = (p, m) => project(p, m);
  const raceEl = document.createElement('div'); raceEl.id = 'race'; el.hud.appendChild(raceEl);
  H.race = (text) => { raceEl.textContent = text || ''; raceEl.style.opacity = text ? 1 : 0; };
  H.prompt = (text, frac) => { promptText = text; promptFrac = frac; };

  H.update = (dt) => {
    const P = G.player, W = G.weapons, R = G.round, flying = P.flying() || P.state === 'entry';
    // hedef ve cekirdekler
    el.objText.textContent = R.objective();
    [...el.cores.children].forEach((c, i) => c.classList.toggle('got', i < R.cores));
    el.timer.textContent = R.phase === 'defend' ? Math.ceil(R.defendT) : '';
    // ucus
    el.state.textContent = P.state === 'ground' && !P.grounded ? '' : TEXT.states[P.state] ?? '';
    el.speed.textContent = `${Math.round(P.vel.length() * 3.6)} km/sa · ${Math.max(0, Math.round(P.agl))} m${P.surge > 1 ? ' · AKIM +' + Math.round(P.surge * 3.6) : ''}${P.over > 0.5 ? ' · ART YAKICI' : ''}`;
    el.arcFill.style.strokeDashoffset = 126 * (1 - P.pressure / 100); el.arc.classList.toggle('locked', P.boostLocked);
    el.shieldFill.style.width = Math.min(100, P.shield / tune.shield * 100) + '%'; el.armorFill.style.width = (Math.max(0, P.armor) / tune.armor * 100) + '%';
    // silah
    const mag = W.mag(W.current), other = W.next();
    el.wName.textContent = TEXT.weapons[W.current];
    el.wAmmo.innerHTML = W.reloadT > 0 ? `<small>${TEXT.reloading}</small>` : W.charge > 0 ? `<small>${W.charge >= 1 ? TEXT.ready : TEXT.charging}</small> ${Math.round(W.charge * 100)}` : `${Math.ceil(W.ammo[W.current])} <small>/ ${mag}</small>`;
    el.wAlt.textContent = `${W.order.indexOf(W.current) + 1}/5 · ${TEXT.weapons[other]} ${Math.ceil(W.ammo[other])}`;
    const cd = Math.max(0, W.missileCd); el.missileFill.style.width = ((1 - cd / tune.missileCooldown) * 100) + '%';
    el.missileText.textContent = `${TEXT.weapons.missile} · ${cd > 0 ? Math.ceil(cd) : TEXT.ready}`;
    // nisangah
    el.crosshair.classList.toggle('flying', flying); el.crosshair.style.setProperty('--gap', (4 + W.spread * 900 * (P.aiming ? 0.35 : 1)) + 'px');
    hitT -= dt; el.hitmark.style.opacity = hitT > 0 ? 1 : 0;
    // isaretler
    for (const m of markers) {
      const p = m.poi, core = p.core && G.scenery.cores.find((c) => c.poi === p);
      const here = core ? core.pos : v.set(p.x, p.y + 8, p.z).clone(), d = Math.round(P.pos.distanceTo(here));
      if (d < 45 || (core && core.taken)) { m.el.style.display = 'none'; continue; }
      if (project(here, m.el)) m.el.lastChild.textContent = `${p.name} · ${d} m`;
    }
    locks.forEach((d, i) => { const e = W.locks[i]; if (e && !e.dead) project(e.center, d); else d.style.display = 'none'; });
    // yuvalar: 600 m icindeyken isaretlenir
    let nm = 0;
    for (const e of G.enemies.list) { if (!e.def.still || nm >= nestMarks.length) continue; const d = Math.round(P.pos.distanceTo(e.pos)), m = nestMarks[nm++]; if (d > 600 || d < 40) { m.style.display = 'none'; continue; } if (project(v.copy(e.pos).setY(e.pos.y + 10), m)) m.lastChild.textContent = `${e.def.name} · ${d} m`; }
    for (; nm < nestMarks.length; nm++) nestMarks[nm].style.display = 'none';
    // hasar sayilari
    for (const n of numbers) {
      if (n.t <= 0) continue; n.t -= dt; n.pos.y += dt * 2.2;
      if (n.t <= 0 || !project(n.pos, n.el)) { n.el.style.display = 'none'; continue; }
      n.el.style.opacity = Math.min(1, n.t / 0.3);
    }
    perkT -= dt; if (perkT <= 0) perkEl.style.opacity = 0;
    [...alarmEl.children].forEach((c, i) => { if (i > 0) c.classList.toggle('on', i <= R.alarm); });
    alarmEl.style.visibility = R.phase === 'entry' ? 'hidden' : 'visible';
    // etkilesim
    el.prompt.classList.toggle('hidden', !promptText);
    if (promptText) { el.promptText.innerHTML = `<kbd>G</kbd>${promptText}`; el.promptFill.style.width = (promptFrac * 100) + '%'; }
    // gecici yazilar
    toastT -= dt; if (toastT <= 0) el.toast.style.opacity = 0;
    comboT -= dt; if (comboT <= 0) el.combo.style.opacity = 0;
    warnHold -= dt; if (warnHold <= 0) warnText = ''; el.warn.textContent = warnText;
    hurtT = Math.max(0, hurtT - dt * 1.4); el.damage.style.opacity = Math.max(hurtT, P.armor < tune.armor * 0.3 && P.state !== 'dead' ? 0.35 : 0);
    el.speedlines.style.opacity = flying ? Math.max(0, Math.min(0.9, (P.speed - tune.cruiseSpeed * 1.05) / 30)) : 0;
  };
  return H;
}
