// KAVRAN - gosterge paneli: hedef, isaretler, nisangah, basinc yayi, can, silah, uyarilar
import * as THREE from 'three';
import { tune, TEXT, POIS } from '../config.js';

const W_ORDER = ['rifle', 'bomb', 'shotgun', 'rail', 'arc'];

const $ = (id) => document.getElementById(id);

export function createHud(G) {
  const H = {};
  const el = {};
  for (const id of ['hud', 'objText', 'cores', 'timer', 'markers', 'crosshair', 'hitmark', 'arc', 'arcFill', 'state', 'speed', 'shieldFill', 'armorFill', 'wName', 'wAmmo', 'wAlt', 'missileFill', 'missileText',
    'prompt', 'promptText', 'promptFill', 'warn', 'zone', 'race', 'perk', 'feed', 'foes', 'combo', 'damage', 'speedlines', 'kmh', 'alt', 'surge', 'surgeLabel', 'surgeFill', 'wSlots']) el[id] = $(id);
  const v = new THREE.Vector3();
  let hitT = 0, hurtT = 0, comboT = 0, warnText = '', warnHold = 0, promptText = null, promptFrac = 0;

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
  // bildirim akisi: en cok uc satir alt alta; ayni yazi yeniden gelirse suresi uzar
  const feed = []; for (let i = 0; i < 3; i++) { const d = document.createElement('div'); d.style.display = 'none'; el.feed.appendChild(d); feed.push({ el: d, t: 0, text: '' }); }
  H.toast = (text, kind = '') => {
    let f = feed.find((q) => q.t > 0 && q.text === text);
    if (!f) { f = feed.find((q) => q.t <= 0) || feed.reduce((a, b) => (a.t < b.t ? a : b)); el.feed.appendChild(f.el); f.el.style.animation = 'none'; void f.el.offsetWidth; f.el.style.animation = ''; }
    f.text = text; f.el.textContent = text; f.el.className = kind; f.el.style.display = ''; f.t = 2.8;
  };
  let zoneT = 0; H.zone = (name) => { el.zone.textContent = name; el.zone.style.display = ''; zoneT = 3; };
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
  const perkEl = el.perk; let perkT = 0;
  H.perk = (text) => { perkEl.textContent = text; perkEl.style.display = ''; perkT = 3; };
  // alarm seviyesi: hedef satirinin altinda bes cizgi
  const alarmEl = document.createElement('div'); alarmEl.id = 'alarm'; alarmEl.innerHTML = `<span>${TEXT.alarm}</span>` + '<i></i>'.repeat(5); document.getElementById('objective').appendChild(alarmEl);
  const nestMarks = []; for (let i = 0; i < 8; i++) { const d = marker('nest'); d.style.display = 'none'; nestMarks.push(d); }
  H.clear = () => { perkT = 0; zoneT = 0; for (const f of feed) f.t = 0; for (const n of numbers) { n.t = 0; n.el.style.display = 'none'; } comboT = 0; hurtT = 0; warnText = ''; promptText = null; };
  H.marker = marker; H.project = (p, m) => project(p, m);
  H.race = (text) => { el.race.textContent = text || ''; el.race.style.display = text ? '' : 'none'; };
  for (const k of ['zone', 'race', 'perk', 'warn']) el[k].style.display = 'none';
  // silah yuvalari
  el.wSlots.innerHTML = W_ORDER.map((k, i) => `<i>${i + 1}</i>`).join('');
  // dusman isaretleri: bastaki ok ve can cizgisi; ekran disindaki saldirganlar icin yon oklari
  const foes = [], threats = [];
  for (let i = 0; i < 16; i++) { const d = document.createElement('div'); d.className = 'foe'; d.innerHTML = '<i></i><b><u></u></b>'; d.style.display = 'none'; el.foes.appendChild(d); foes.push(d); }
  for (let i = 0; i < 6; i++) { const d = document.createElement('div'); d.className = 'threat'; d.style.display = 'none'; el.foes.appendChild(d); threats.push(d); }
  const near = [];
  H.prompt = (text, frac) => { promptText = text; promptFrac = frac; };

  const cam = new THREE.Vector3();
  function drawFoes(P) {
    near.length = 0;
    for (const e of G.enemies.list) { if (e.dead || e.def.still || e.civil) continue; const d = e.pos.distanceTo(P.pos); if (d < 380) near.push([e, e.aware ? d * 0.5 : d]); }
    near.sort((a, b) => a[1] - b[1]);
    const w = innerWidth, h = innerHeight; let fi = 0, ti = 0;
    for (const [e] of near) {
      v.copy(e.center); v.y += e.def.height * 0.75 + 0.6; v.project(G.camera);
      const on = v.z < 1 && Math.abs(v.x) < 0.98 && Math.abs(v.y) < 0.96;
      if (on && fi < foes.length) {
        const m = foes[fi++], d = e.pos.distanceTo(P.pos); m.style.display = ''; m.style.left = ((v.x * 0.5 + 0.5) * w) + 'px'; m.style.top = ((-v.y * 0.5 + 0.5) * h) + 'px';
        m.className = 'foe' + (e.elite ? ' elite' : '') + (e.aware ? ' hot' : '') + (d > 160 ? ' far' : '');
        const hurt = e.hp < e.maxHp; m.lastChild.style.display = hurt ? '' : 'none'; if (hurt) m.lastChild.firstChild.style.width = Math.max(0, e.hp / e.maxHp * 100) + '%';
      } else if (!on && e.aware && ti < threats.length && e.pos.distanceTo(P.pos) < 220) {
        cam.copy(e.center).applyMatrix4(G.camera.matrixWorldInverse); const a = Math.atan2(cam.x, -cam.z), m = threats[ti++], r = Math.min(w, h) * 0.3;
        m.style.display = ''; m.style.left = (w / 2 + Math.sin(a) * r) + 'px'; m.style.top = (h / 2 - Math.cos(a) * r) + 'px'; m.style.transform = `translate(-50%,-50%) rotate(${a}rad)`;
        m.style.opacity = Math.max(0.35, 1 - e.pos.distanceTo(P.pos) / 240);
      }
    }
    for (; fi < foes.length; fi++) foes[fi].style.display = 'none';
    for (; ti < threats.length; ti++) threats[ti].style.display = 'none';
  }
  // etiketler birbirine, ortadaki nisangaha ve kenar panellerine binmesin: once gelen kalir, cakisan yalnizca simge olur
  const placed = [], stackEl = document.getElementById('stack');
  function declutter() {
    const w = innerWidth, h = innerHeight; placed.length = 0;
    const sr = stackEl.getBoundingClientRect(); if (sr.height > 4) placed.push({ x: sr.left + sr.width / 2, y: sr.top + sr.height / 2 - 17 + 17, w: sr.width + 30, h: sr.height / 2 + 20 });
    for (const m of el.markers.children) {
      if (!m.classList.contains('marker') || m.classList.contains('lock') || m.style.display === 'none') continue;
      const span = m.lastChild; if (!span || span.tagName !== 'SPAN') continue;
      const x = parseFloat(m.style.left) * w / 100, y = parseFloat(m.style.top) * h / 100, tw = span.textContent.length * 6.6 + 14;
      const panel = y < 112 || y > h - 118 || (x < 290 && y < 190);
      m.style.visibility = panel ? 'hidden' : ''; if (panel) continue;
      const centre = Math.abs(x - w / 2) < 150 && Math.abs(y - h / 2) < 95;
      let clash = centre; if (!clash) for (const p of placed) if (Math.abs(p.x - x) < (p.w + tw) / 2 && Math.abs(p.y - y) < (p.h || 34)) { clash = true; break; }
      span.style.visibility = clash ? 'hidden' : ''; m.style.opacity = centre ? 0.5 : 1;
      if (!clash) placed.push({ x, y, w: tw });
    }
  }

  H.update = (dt) => {
    const P = G.player, W = G.weapons, R = G.round, flying = P.flying() || P.state === 'entry';
    // hedef ve cekirdekler
    el.objText.textContent = R.objective();
    [...el.cores.children].forEach((c, i) => c.classList.toggle('got', i < R.cores));
    el.timer.textContent = R.phase === 'defend' ? Math.ceil(R.defendT) : '';
    // ucus
    el.state.textContent = P.state === 'ground' && !P.grounded ? '' : TEXT.states[P.state] ?? '';
    el.kmh.textContent = Math.round(P.vel.length() * 3.6); el.alt.textContent = `${Math.max(0, Math.round(P.agl))} m`;
    el.speed.textContent = P.over > 0.5 ? TEXT.over : P.jet > 0 ? TEXT.jetOn : '';
    // akim: hiz eki, kalan sure, halka zinciri
    const X = G.extras, sOn = P.surge > 0.5;
    el.surge.style.opacity = sOn || X.combo > 1 ? 1 : 0.28;
    el.surgeLabel.textContent = `${TEXT.ring}${sOn ? ' +' + Math.round(P.surge * 3.6) : ''}${X.combo > 1 ? ' · ×' + X.combo : ''}`;
    el.surgeFill.style.width = (sOn ? (P.surgeT > 0 ? P.surgeT / tune.surgeTime : 0) * 100 : 0) + '%'; el.surge.classList.toggle('fading', sOn && P.surgeT <= 0);
    el.arcFill.style.strokeDashoffset = 126 * (1 - P.pressure / 100); el.arc.classList.toggle('locked', P.boostLocked);
    el.shieldFill.style.width = Math.min(100, P.shield / tune.shield * 100) + '%'; el.armorFill.style.width = (Math.max(0, P.armor) / tune.armor * 100) + '%';
    // silah
    const mag = W.mag(W.current), other = W.next();
    el.wName.textContent = TEXT.weapons[W.current];
    el.wAmmo.innerHTML = W.reloadT > 0 ? `<small>${TEXT.reloading}</small>` : W.charge > 0 ? `<small>${W.charge >= 1 ? TEXT.ready : TEXT.charging}</small> ${Math.round(W.charge * 100)}` : `${Math.ceil(W.ammo[W.current])} <small>/ ${mag}</small>`;
    el.wAlt.textContent = `${TEXT.weapons[other]} ${Math.ceil(W.ammo[other])}`;
    [...el.wSlots.children].forEach((c, i) => { c.classList.toggle('on', W.order[i] === W.current); c.classList.toggle('empty', W.ammo[W.order[i]] <= 0); });
    const cd = Math.max(0, W.missileCd); el.missileFill.style.width = ((1 - cd / tune.missileCooldown) * 100) + '%';
    el.missileText.textContent = `${TEXT.weapons.missile} · ${cd > 0 ? Math.ceil(cd) : TEXT.ready}`;
    // nisangah
    el.crosshair.classList.toggle('flying', flying); el.crosshair.style.setProperty('--gap', (4 + W.spread * 900 * (P.aiming ? 0.35 : 1)) + 'px');
    hitT -= dt; el.hitmark.style.opacity = hitT > 0 ? 1 : 0;
    // isaretler
    for (const m of markers) {
      if (R.phase !== 'entry' || m.poi !== POIS[0]) { m.el.style.display = 'none'; continue; } // serbest dolasim: yalnizca inis sirasinda meydan isaretlenir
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
    perkT -= dt; if (perkT <= 0) perkEl.style.display = 'none';
    [...alarmEl.children].forEach((c, i) => { if (i > 0) c.classList.toggle('on', i <= R.alarm); });
    alarmEl.style.display = 'none'; el.cores.style.display = 'none';
    // etkilesim
    el.prompt.classList.toggle('hidden', !promptText);
    if (promptText) { el.promptText.innerHTML = `<kbd>G</kbd>${promptText}`; el.promptFill.style.width = (promptFrac * 100) + '%'; }
    // gecici yazilar
    for (const f of feed) if (f.t > 0) { f.t -= dt; f.el.style.opacity = Math.min(1, f.t / 0.4); if (f.t <= 0) f.el.style.display = 'none'; }
    zoneT -= dt; if (zoneT <= 0) el.zone.style.display = 'none'; else el.zone.style.opacity = Math.min(1, zoneT / 0.6);
    comboT -= dt; if (comboT <= 0) el.combo.style.opacity = 0;
    warnHold -= dt; if (warnHold <= 0) warnText = ''; el.warn.textContent = warnText; el.warn.style.display = warnText ? '' : 'none';
    hurtT = Math.max(0, hurtT - dt * 1.4); el.damage.style.opacity = Math.max(hurtT, P.armor < tune.armor * 0.3 && P.state !== 'dead' ? 0.35 : 0);
    el.speedlines.style.opacity = flying ? Math.max(0, Math.min(0.9, (P.speed - tune.cruiseSpeed * 1.05) / 30)) : 0;
    drawFoes(P); declutter();
  };
  return H;
}
