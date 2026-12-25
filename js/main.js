// KAVRAN - ana dongu, girdi, kamera, arayuz, menuler ve tur akisi
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FLIGHT, CAMERA, WEAPONS, PLAYER, ROUND, TIERS, KEYS, SETTINGS, ENEMIES, T } from './data.js';
import { createWorld } from './world.js';
import { createFx, createAudio } from './fx.js';
import { createPlayer } from './player.js';
import { createExtras } from './extras.js';
import { createCombat } from './combat.js';

const $ = (id) => document.getElementById(id), V3 = THREE.Vector3;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), appr = (c, t, tc, dt) => c + (t - c) * (1 - Math.exp(-dt * 3 / tc));
const Q = new URLSearchParams(location.search);

// ---------- ayarlar (yalnizca ayarlar kaydedilir) ----------
let S = { ...SETTINGS, keys: { ...KEYS } };
try { const s = JSON.parse(localStorage.getItem('kavran.settings') || 'null'); if (s) { if (s.kv !== 2) delete s.keys; S = { ...S, ...s, keys: { ...KEYS, ...(s.keys || {}) } }; } /* kv: tus duzeni surumu (2: Q/E yana dodge) */ } catch (e) { /* kayit yok */ }
if (Q.get('render') === 'cheap') S.tier = 'dusuk';
S.kv = 2;
const save = () => { try { localStorage.setItem('kavran.settings', JSON.stringify(S)); } catch (e) { /* kapali */ } };

// ---------- cekirdek nesneler ----------
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 1, 0.15, 9000); scene.add(camera);
const G = { scene, camera, renderer, settings: S, state: 'load', paused: false, time: 0, cam: { yaw: Math.PI, pitch: -0.2, dist: 4, fov: 85, clip: 4, side: 0.55 }, camKick: 0, trauma: 0, stopT: 0, timers: [], round: {} };
G.shake = (a) => { if (S.shake) G.trauma = Math.min(1, G.trauma + a); };
G.hitstop = (t) => { G.stopT = Math.max(G.stopT, t); };
G.after = (t, fn) => G.timers.push({ t: G.time + t, fn });
G.msg = (text, kind = '') => { const d = document.createElement('div'); d.textContent = text; d.className = kind; const m = $('msgs'); if (m.lastChild && m.lastChild.textContent === text) m.lastChild.remove(); m.appendChild(d); while (m.children.length > 3) m.firstChild.remove(); setTimeout(() => d.remove(), 2400); };

// ---------- girdi: klavye, fare, oyun kolu ----------
const I = G.input = { held_: {}, pressT: {}, moveX: 0, moveZ: 0, wheel: 0, gp: {}, gpMove: [0, 0] };
let rebinding = null;
const nowS = () => performance.now() / 1000;
function keyEvent(code, down) {
  if (rebinding && down) { if (code !== 'Escape') { S.keys[rebinding] = code; save(); } rebinding = null; buildSettings(); return; }
  for (const a in S.keys) if (S.keys[a] === code) { if (down && !I.held_[a]) I.pressT[a] = nowS(); I.held_[a] = down; }
}
I.held = (a) => !!I.held_[a] || !!I.gp[a];
I.consume = (a) => { if (nowS() - (I.pressT[a] ?? -9) <= FLIGHT.inputBuffer) { I.pressT[a] = -9; return true; } return false; };
addEventListener('keydown', (e) => {
  if (e.code === 'Escape' || e.code === 'KeyP') { if (rebinding) { rebinding = null; buildSettings(); } else if (G.state === 'play' && !document.pointerLockElement) togglePause(); return; }
  if (G.state === 'play' || rebinding) { if (e.code === 'Space' || e.code === 'Tab' || e.code.startsWith('Arrow')) e.preventDefault(); if (!e.repeat) keyEvent(e.code, true); }
});
addEventListener('keyup', (e) => keyEvent(e.code, false));
addEventListener('mousedown', (e) => { if (rebinding) { e.preventDefault(); keyEvent('Mouse' + e.button, true); return; } if (G.state === 'play' && !G.paused) { if (!document.pointerLockElement) lock(); keyEvent('Mouse' + e.button, true); } });
addEventListener('mouseup', (e) => keyEvent('Mouse' + e.button, false));
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('wheel', (e) => { if (G.state === 'play') I.wheel = Math.sign(e.deltaY); }, { passive: true });
addEventListener('mousemove', (e) => {
  if (!document.pointerLockElement || G.paused) return;
  const k = 0.0022 * S.sens * (G.player?.aiming ? 0.5 : 1);
  G.cam.yaw -= e.movementX * k; G.cam.pitch = clamp(G.cam.pitch - e.movementY * k * (S.invertY ? -1 : 1), -1.45, 1.45);
});
addEventListener('blur', () => { I.held_ = {}; });
const lock = () => { try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* desteklenmiyor */ } };
let wasLocked = false;
document.addEventListener('pointerlockchange', () => { const l = !!document.pointerLockElement; if (!l && wasLocked && G.state === 'play' && !G.paused) togglePause(true); wasLocked = l; });
const GPMAP = { 0: 'jump', 1: 'dodge', 2: 'reload', 3: 'interact', 4: 'missile', 5: 'cruise', 6: 'aim', 7: 'fire', 10: 'dive', 12: 'weapon1', 13: 'weapon2' };
let gpPause = false;
function pollGamepad(dt) {
  const gp = navigator.getGamepads ? [...navigator.getGamepads()].find((g) => g && g.connected) : null;
  if (!gp) { I.gpMove[0] = I.gpMove[1] = 0; return; }
  const dz = (v) => Math.abs(v) < 0.18 ? 0 : v;
  I.gpMove[0] = dz(gp.axes[0] || 0); I.gpMove[1] = -dz(gp.axes[1] || 0);
  G.cam.yaw -= dz(gp.axes[2] || 0) * 2.8 * S.sens * dt; G.cam.pitch = clamp(G.cam.pitch - dz(gp.axes[3] || 0) * 2 * S.sens * dt * (S.invertY ? -1 : 1), -1.45, 1.45);
  for (const b in GPMAP) { const on = !!gp.buttons[b]?.pressed, a = GPMAP[b]; if (on && !I.gp[a]) I.pressT[a] = nowS(); I.gp[a] = on; }
  const p = !!gp.buttons[9]?.pressed; if (p && !gpPause && G.state === 'play') togglePause(); gpPause = p;
}

// ---------- dunya ve sistemler ----------
const W = G.world = createWorld(scene, renderer);
G.audio = createAudio(G); G.fx = createFx(G);
const P = G.player = createPlayer(G);
const C = G.combat = createCombat(G);
const EX = G.extras = createExtras(G);
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.32, 0.7, 0.92); composer.addPass(bloom); composer.addPass(new OutputPass());
let bloomOn = false;
function applyQuality() {
  const t = TIERS[S.tier] || TIERS.orta, pr = S.tier === 'enyuksek' ? clamp(devicePixelRatio, 1, t.scale) : t.scale;
  renderer.setPixelRatio(pr); composer.setPixelRatio(pr); renderer.setSize(innerWidth, innerHeight, false); composer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.far = t.far; camera.updateProjectionMatrix();
  const sh = W.sun.shadow; W.sun.castShadow = t.shadow > 0;
  if (t.shadow && sh.mapSize.x !== t.shadow) { sh.mapSize.set(t.shadow, t.shadow); if (sh.map) { sh.map.dispose(); sh.map = null; } }
  bloomOn = Q.get('render') === 'cheap' ? false : S.bloom === 'auto' ? t.bloom : S.bloom === 'on';
  G.fx.q = t.particles; G.audio.volumes();
}
addEventListener('resize', applyQuality);

// hiz cizgileri
const lines = (() => {
  const n = 70, pos = new Float32Array(n * 6), d = [];
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, r = 2.2 + Math.random() * 4.5; d.push({ x: Math.cos(a) * r, y: Math.sin(a) * r, z: -Math.random() * 40 }); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const m = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthTest: false, fog: false })); m.frustumCulled = false; m.renderOrder = 30; camera.add(m);
  return { d, pos, g, m };
})();

// ---------- arayuz ----------
const marks = { lock: [], arrow: [], goal: [], label: [] };
for (const [k, n] of [['lock', 6], ['arrow', 10], ['goal', 6], ['label', 6]]) for (let i = 0; i < n; i++) { const d = document.createElement('div'); d.className = 'mk ' + k + ' hidden'; $('marks').appendChild(d); marks[k].push(d); }
const pv = new V3(), pv2 = new V3();
function project(v) { pv.copy(v).applyMatrix4(camera.matrixWorldInverse); const behind = pv.z > 0; pv.applyMatrix4(camera.projectionMatrix); return { x: pv.x, y: pv.y, behind }; }
const place = (el, nx, ny, extra = '') => { el.classList.remove('hidden'); el.style.transform = `translate(${(nx * 0.5 + 0.5) * innerWidth}px, ${(-ny * 0.5 + 0.5) * innerHeight}px) ${extra}`; };
const hudT = { p: 0, w: 0, v: 0 }; let vigA = 0, hitA = 0, lastP = 100;
G.hud = {
  hurt: (from, broken) => { const v = $('vig'); v.className = 'layer' + (broken ? '' : ' sh'); vigA = 0.9; },
  flash: () => { $('vig').className = 'layer heal'; vigA = 0.6; },
  hitmark: (kind) => { const h = $('hit'); hitA = 1; h.style.color = kind === 'kill' ? '#ff4a3a' : kind === 'weak' ? '#ffb040' : kind === 'block' ? '#7fa8c0' : kind === 'limb' ? '#b8b8b8' : '#ffffff'; h.style.transform = `scale(${kind === 'kill' ? 1.5 : kind === 'weak' ? 1.2 : kind === 'block' ? 0.7 : 1})`; },
};
const keyName = (c) => c.replace('Key', '').replace('Digit', '').replace('Mouse0', 'Sol tık').replace('Mouse2', 'Sağ tık').replace('Mouse1', 'Orta tık').replace('ShiftLeft', 'Shift').replace('ControlLeft', 'Ctrl').replace('Space', 'Boşluk');
function updateHud(dt) {
  const R = G.round, st = P.state === 'hover' && P.gliding ? 'glide' : P.state;
  $('sname').textContent = T.states[st] || ''; $('sinfo').textContent = `${Math.round(P.vel.length() * 3.6)} km/sa · ${Math.round(P.agl)} m`;
  // basinc yayi
  const pr = P.pressure; $('arcv').setAttribute('stroke-dasharray', `${pr} 100`); $('arcv').setAttribute('stroke', P.boostLocked ? '#ff8a3a' : pr < 25 ? '#ffd27a' : '#49b4ff');
  if (Math.abs(pr - lastP) > 0.01 || pr < 99.5) hudT.p = 0; else hudT.p += dt; lastP = pr; $('arc').style.opacity = hudT.p > 3 ? 0.15 : 1;
  $('shield').firstChild.style.width = (P.shield / PLAYER.shield * 100) + '%'; $('armor').firstChild.style.width = (P.armor / PLAYER.armor * 100) + '%';
  hudT.v = P.shield < PLAYER.shield || P.armor < PLAYER.armor ? 0 : hudT.v + dt; $('vitals').style.opacity = hudT.v > 3 ? 0.35 : 1;
  const w = WEAPONS[C.weapon], o = C.weapon === 'rifle' ? 'launcher' : 'rifle';
  $('wname').textContent = w.name; $('ammo').innerHTML = C.reloadT > 0 ? `<small>${T.reloading}</small>` : `${C.ammo[C.weapon]}<small> / ${w.mag}</small>`;
  $('wother').textContent = `${WEAPONS[o].name} ${C.ammo[o]}`;
  const mc = Math.max(0, C.missileCd); $('mis').textContent = `${WEAPONS.missile.name} · ${mc > 0 ? mc.toFixed(0) + ' sn' : T.ready}`; $('misbar').firstChild.style.width = (100 - mc / WEAPONS.missile.cooldown * 100) + '%';
  hudT.w = I.held('fire') || C.reloadT > 0 || mc > 0 ? 0 : hudT.w + dt; $('weapon').style.opacity = hudT.w > 3 ? 0.4 : 1;
  $('cross').style.opacity = P.state === 'boost' ? 0.35 : 1;
  // hedef ve gorev
  let obj = T.objEntry, timer = '';
  if (R.phase !== 'entry') { if (R.defending) { obj = T.objDefend; timer = Math.ceil(R.defendT) + ''; } else if (R.defended) obj = T.objLaunch; else if (W.gate.open) obj = T.objGate; else obj = T.objCores; }
  $('obj').textContent = obj; $('timer').textContent = timer;
  [...$('pips').children].forEach((b, i) => b.classList.toggle('on', i < R.cores));
  vigA = Math.max(0, vigA - dt * 1.6); $('vig').style.opacity = vigA + (P.armor < 40 && P.state !== 'dead' ? 0.25 : 0);
  hitA = Math.max(0, hitA - dt * 5); $('hit').style.opacity = hitA;
  $('storm').style.opacity = clamp(P.storm, 0, 1) * 0.45;
  $('plasma').style.opacity = P.state === 'entry' ? clamp((P.pos.y - 1650) / 500, 0, 1) * 0.9 : 0;
  $('white').style.opacity = G.whiteT > 0 ? Math.min(1, G.whiteT) : P.state === 'entry' ? clamp(1 - Math.abs(P.pos.y - 1250) / 260, 0, 1) : 0;
  // isaretler
  for (const k in marks) for (const m of marks[k]) m.classList.add('hidden');
  if (G.state !== 'play') return;
  if (C.missileCd <= 0 && P.canMissile()) C.locks.forEach((e, i) => { const s = project(C.center(e, pv2)); if (!s.behind) place(marks.lock[i], s.x, s.y, 'rotate(45deg)'); });
  let ai = 0; const edge = (v, red) => {
    if (ai >= marks.arrow.length) return; const s = project(v); let x = s.x, y = s.y;
    if (!s.behind && Math.abs(x) < 0.96 && Math.abs(y) < 0.96) return;
    if (s.behind) { x = -x; y = -y; } const m = Math.max(Math.abs(x), Math.abs(y)) || 1; x = x / m * 0.92; y = y / m * 0.9;
    const el = marks.arrow[ai++]; el.classList.toggle('red', !!red); place(el, x, y, `rotate(${Math.atan2(x * innerWidth, y * innerHeight)}rad)`);
  };
  for (const b of C.bolts) if (b.heavy) edge(b.pos, true);
  for (const e of C.enemies) if (e.st === 'dive' || e.st === 'tele' || e.st === 'windup') edge(C.center(e, pv2), true);
  for (const e of C.enemies) if (e.aware === 'combat' && e.dist < 160) edge(C.center(e, pv2), false);
  let gi = 0; const goal = (v, name) => {
    const s = project(v); let x = s.x, y = s.y; if (s.behind) { x = -x; y = -1; } x = clamp(x, -0.86, 0.86); y = clamp(y, -0.5, 0.8);
    const el = marks.goal[gi++]; el.textContent = `${name} · ${Math.round(v.distanceTo(P.pos))} m`; place(el, x, y);
  };
  if (R.phase !== 'entry') {
    for (const c of W.cores) if (!c.taken) goal(c.pos, c.poi.name);
    if (W.gate.open) goal(pv2.copy(W.gate.pos).setY(W.gate.pos.y + 6), T.poi[4]);
    for (const d of R.drops) goal(d.pos, T.coreDropped);
  }
}
function prompt(text, k) { const p = $('prompt'); if (!text) { p.classList.add('hidden'); return; } p.classList.remove('hidden'); $('ptext').innerHTML = `<kbd>${keyName(S.keys.interact)}</kbd>${text}`; $('pbar').firstChild.style.width = (k * 100) + '%'; }

// ---------- tur akisi ----------
const dropGeo = new THREE.IcosahedronGeometry(0.8, 1), dropMat = new THREE.MeshStandardMaterial({ color: 0x06202e, emissive: 0x48b4ff, emissiveIntensity: 5, flatShading: true });
function startRound() {
  C.reset(); for (const d of G.round.drops || []) scene.remove(d.mesh);
  G.round = { phase: 'entry', cores: 0, defending: false, defended: false, defendT: 0, hold: 0, time: 0, drops: [] };
  for (const c of W.cores) { c.taken = false; c.group.visible = true; } W.gate.open = false;
  const e = W.entryPos; P.place(e.x, e.y, e.z - 4.3, Math.PI); P.lastPoi = W.pois[0]; P.deaths = 0; P.startEntry();
  G.cam.yaw = Math.PI; G.cam.pitch = -0.95; G.cam.dist = 5; G.cam.clip = 5; G.time = 0; G.timers.length = 0; G.whiteT = 0;
  G.state = 'play'; G.paused = false; show('hud'); $('msgs').innerHTML = '';
}
G.onEntryEnd = () => { G.round.phase = 'cores'; G.msg(T.objCores); };
G.onDeath = () => {
  const R = G.round; C.calm(); G.audio.boom('M', 5);
  if (R.cores > 0) { // tasinan son cekirdek yere duser
    R.cores--; const pos = P.pos.clone(); pos.y = W.heightAt(pos.x, pos.z) + 1.2; const mesh = new THREE.Mesh(dropGeo, dropMat); mesh.position.copy(pos); scene.add(mesh); R.drops.push({ pos, mesh }); G.msg(T.coreDropped, 'warn');
  }
};
G.onRespawn = () => { G.cam.pitch = -0.15; };
function roundUpdate(dt) {
  const R = G.round; R.time += dt; if (P.state === 'dead' || P.state === 'entry') { prompt(null); return; }
  const hold = I.held('interact'); let text = null, need = 1, act = null;
  for (const c of W.cores) if (!c.taken && c.pos.distanceTo(P.pos) < ROUND.extractRange) { text = T.extract; need = ROUND.extractTime; act = () => takeCore(c); }
  const g = W.gate, gd = g.pos.distanceTo(P.pos);
  if (!text && gd < 9) {
    if (!g.open) text = T.needCore, need = 0;
    else if (!R.defending && !R.defended) { text = T.gateStart; need = 1; act = () => { R.defending = true; R.defendT = ROUND.defendTime; C.startDefense(); G.msg(T.objDefend, 'warn'); G.audio.core(); }; }
    else if (R.defended) { text = T.gateLaunch; need = 1.5; act = win; }
  }
  if (text && need && hold) { R.hold += dt; if (R.hold >= need) { R.hold = 0; I.held_.interact = false; act(); } } else R.hold = 0;
  prompt(text, need ? R.hold / need : 0);
  if (R.defending) {
    const far = Math.hypot(P.pos.x - g.poi.x, P.pos.z - g.poi.z) > ROUND.defendRadius;
    if (far) { if (Math.floor(R.time) !== Math.floor(R.time - dt)) G.msg(T.outside, 'warn'); } else R.defendT -= dt;
    if (R.defendT <= 0) { R.defending = false; R.defended = true; G.msg(T.objLaunch, 'good'); G.audio.core(); }
  }
  for (let i = R.drops.length - 1; i >= 0; i--) { const d = R.drops[i]; d.mesh.rotation.y += dt * 2; if (d.pos.distanceTo(P.pos) < 3.5) { scene.remove(d.mesh); R.drops.splice(i, 1); R.cores++; G.msg(T.corePicked, 'good'); G.audio.pick(); } }
  if (P.ceilingWarn > 0) { G.trauma = Math.max(G.trauma, P.ceilingWarn * 0.35 * (S.shake ? 1 : 0)); if (Math.floor(R.time * 2) !== Math.floor((R.time - dt) * 2)) { G.audio.warn(); if (P.ceilingWarn > 0.5) G.msg(T.ceiling, 'warn'); } }
  if (P.storm > 0.05) { if (Math.floor(R.time / 1.5) !== Math.floor((R.time - dt) / 1.5)) G.msg(T.storm, 'warn'); for (let i = 0; i < 3; i++) G.fx.smoke.add(camera.position.x + (Math.random() - 0.5) * 40, camera.position.y + (Math.random() - 0.5) * 16, camera.position.z + (Math.random() - 0.5) * 40, -Math.sign(P.pos.x) * 30, 0, -Math.sign(P.pos.z) * 30, 0.8, 3, 7, 0.78, 0.68, 0.5, 0.25 * P.storm, 0, 0, 0.2); }
}
function takeCore(c) {
  const R = G.round; c.taken = true; c.group.visible = false; R.cores++;
  G.fx.explode(c.pos, 'L', { blue: true, air: false }); G.audio.core(); G.msg(T.coreTaken, 'good'); C.onCore(c.poi);
  if (!W.gate.open) { W.gate.open = true; G.after(2.2, () => G.msg(T.gateOpen, 'good')); }
}
function win() {
  const R = G.round; G.state = 'end'; G.whiteT = 0.01; prompt(null); if (document.pointerLockElement) document.exitPointerLock();
  P.setState('boost'); P.dir.set(0, 1, 0); P.speed = 80; G.audio.boost(); G.audio.core();
  const mm = Math.floor(R.time / 60), ss = Math.floor(R.time % 60);
  $('estats').innerHTML = `${T.endCores}<b>${R.cores} / ${ROUND.cores}</b><br>${T.endScore}<b>${ROUND.score[R.cores]}</b><br>${T.endTime}<b>${mm}:${String(ss).padStart(2, '0')}</b><br>${T.endKills}<b>${C.kills}</b><br>${T.endDeaths}<b>${P.deaths}</b><br>Akım halkası<b>${EX.ringsGot}</b><br>Yankı<b>${EX.shardsGot} / ${EX.shards.length}</b>`;
  setTimeout(() => { if (G.state === 'end') show('end'); }, 2200);
}

// ---------- menuler ----------
const SCREENS = ['hud', 'menu', 'settings', 'pause', 'end', 'bye'];
function show(...ids) { for (const s of SCREENS) $(s).classList.toggle('hidden', !ids.includes(s)); }
let settingsBack = 'menu';
function toMenu() {
  G.state = 'menu'; G.paused = false; G.whiteT = 0; if (document.pointerLockElement) document.exitPointerLock();
  C.reset(); for (const d of G.round.drops || []) scene.remove(d.mesh); G.round = { cores: 0, drops: [], phase: 'entry' };
  const e = W.entryPos; P.place(e.x, e.y, e.z - 4.3, Math.PI); P.pressure = 100; show('menu');
  for (const id of ['plasma', 'white', 'storm', 'vig']) $(id).style.opacity = 0;
}
function togglePause(force) {
  if (G.state !== 'play') return; G.paused = force ?? !G.paused; I.held_ = {};
  if (G.paused) { show('hud', 'pause'); if (document.pointerLockElement) document.exitPointerLock(); } else { show('hud'); lock(); }
}
const ROWS = [
  ['head', 'GRAFİK'], ['tier', 'Grafik kademesi', Object.keys(TIERS), (v) => TIERS[v].name],
  ['bloom', 'Işık parlaması (ışın izleme yerine)', ['auto', 'on', 'off'], (v) => ({ auto: 'Kademeye göre', on: 'Açık', off: 'Kapalı' }[v])],
  ['head', 'RAHATLIK'], ['fovFx', 'Hızda görüş açısı genişlemesi'], ['shake', 'Sarsıntı'], ['bank', 'Kamera yatışı'], ['speedLines', 'Hız çizgileri'],
  ['head', 'DENETİM'], ['sens', 'Fare hassasiyeti', 0.3, 2.5], ['invertY', 'Dikey ekseni çevir'], ['cruiseHold', 'Seyir: basılı tut'],
  ['head', 'SES'], ['volMaster', 'Genel', 0, 1], ['volSfx', 'Efekt', 0, 1], ['volMusic', 'Müzik', 0, 1], ['volAmbient', 'Ortam', 0, 1],
  ['head', 'TUŞLAR'],
];
function buildSettings() {
  const box = $('rows'); box.innerHTML = '';
  const row = (label, ctl) => { const r = document.createElement('div'); r.className = 'row'; r.innerHTML = `<span>${label}</span>`; if (ctl) r.appendChild(ctl); box.appendChild(r); return r; };
  const btn = (text, fn) => { const b = document.createElement('button'); b.textContent = text; b.onclick = () => { G.audio.ui(); fn(); }; return b; };
  const changed = () => { save(); applyQuality(); buildSettings(); };
  for (const r of ROWS) {
    const [k, label, a, b] = r;
    if (k === 'head') { row(label).className = 'row head'; continue; }
    if (Array.isArray(a)) row(label, btn(b(S[k]), () => { S[k] = a[(a.indexOf(S[k]) + 1) % a.length]; changed(); }));
    else if (typeof a === 'number') { const s = document.createElement('input'); s.type = 'range'; s.min = a; s.max = b; s.step = 0.05; s.value = S[k]; s.oninput = () => { S[k] = +s.value; save(); G.audio.volumes(); }; row(label, s); }
    else row(label, btn(S[k] ? 'Açık' : 'Kapalı', () => { S[k] = !S[k]; changed(); }));
  }
  for (const a in KEYS) row(T.keyNames[a], btn(rebinding === a ? '…' : keyName(S.keys[a]), () => { rebinding = a; buildSettings(); }));
  row('Tuşları sıfırla', btn('Sıfırla', () => { S.keys = { ...KEYS }; changed(); }));
}
function initUi() {
  $('bquit').textContent = T.quit; $('byet').textContent = T.bye; $('byeb').textContent = T.back; $('byeb').onclick = () => show('menu'); $('bquit').onclick = () => { G.audio.ui(false); window.close(); show('bye'); };
  $('msub').textContent = T.sub; $('bjump').textContent = T.jump; $('bset').textContent = T.settings; $('stitle').textContent = T.settings; $('sback').textContent = T.back;
  $('ptitle').textContent = T.paused; $('presume').textContent = T.resume; $('pset').textContent = T.settings; $('pmenu').textContent = T.toMenu;
  $('etitle').textContent = T.endWin; $('eagain').textContent = T.again; $('emenu').textContent = T.toMenu; $('hskip').textContent = T.skip;
  const k = S.keys, kn = keyName;
  $('keys').innerHTML = [[`${kn(k.forward)} ${kn(k.left)} ${kn(k.back)} ${kn(k.right)}`, 'Hareket'], [kn(k.jump), 'Zıpla · havada asılı kal ve yüksel · seyirde boost'], [kn(k.cruise), 'Seyir aç / kapa'], [kn(k.dive), 'Alçal · basılı tut: dalış (basınç doldurur)'], [`${kn(k.dodgeL)} / ${kn(k.dodgeR)}`, 'Sola / sağa dodge'], [kn(k.shoulder), 'Kamerayı karşı omuza al'],
    [`${kn(k.fire)} / ${kn(k.aim)}`, 'Ateş / nişan'], [`${kn(k.weapon1)} ${kn(k.weapon2)}`, 'Tüfek / bomba atar'], [kn(k.missile), 'Omuz füzesi'], [kn(k.reload), 'Şarjör'], [kn(k.interact), 'Etkileşim (basılı tut)'], ['Esc', 'Duraklat']].map(([a, b]) => `${b}<b>${a}</b>`).join('<br>');
  $('bjump').onclick = () => { G.audio.init(); G.audio.ui(); startRound(); lock(); };
  $('bset').onclick = () => { G.audio.init(); G.audio.ui(); settingsBack = 'menu'; buildSettings(); show('settings'); };
  $('pset').onclick = () => { settingsBack = 'pause'; buildSettings(); show('hud', 'settings'); };
  $('sback').onclick = () => { G.audio.ui(false); rebinding = null; initUi(); if (settingsBack === 'pause') show('hud', 'pause'); else show('menu'); };
  $('presume').onclick = () => togglePause(false); $('pmenu').onclick = toMenu; $('emenu').onclick = toMenu;
  $('eagain').onclick = () => { startRound(); lock(); };
}

// ---------- kamera ----------
const cfv = new V3(), pivot = new V3(), want = new V3(), rightV = new V3();
function updateCamera(dt) {
  const c = G.cam;
  if (G.dbgCam) { const d = G.dbgCam, an = P.yaw + d.a; camera.position.set(P.pos.x + Math.sin(an) * d.d, P.pos.y + d.h, P.pos.z + Math.cos(an) * d.d); camera.lookAt(P.pos.x, P.pos.y + (d.t ?? 1), P.pos.z); camera.fov = 40; camera.updateProjectionMatrix(); return; } // denetim kamerasi
  if (G.state === 'menu' || G.state === 'figures') {
    const e = G.state === 'menu' ? W.entryPos : pv2.set(W.pois[0].x, W.pois[0].y, W.pois[0].z);
    if (G.state === 'menu') { camera.position.set(e.x - 2.4 + Math.sin(W.time * 0.3) * 0.12, e.y + 2.2, e.z - 0.4); camera.lookAt(e.x + 4, e.y - 7, e.z - 30); }
    else { camera.position.set(e.x + 1, e.y + 4, e.z + 25); camera.lookAt(e.x + 1, e.y + 1.8, e.z); }
    camera.fov = 55; camera.updateProjectionMatrix(); return;
  }
  const st = P.state, key = P.aiming ? 'aim' : st, k = CAMERA[key] || CAMERA.ground, fast = st === 'cruise' || st === 'boost' || st === 'dive' || st === 'entry';
  const fov = !S.fovFx && fast ? CAMERA.hover.fov : k.fov, tc = key === 'boost' ? CAMERA.boostIn : c.fov > fov ? CAMERA.boostOut : key === 'aim' ? 0.15 : 0.3;
  G.camKick = Math.max(0, G.camKick - dt);
  c.dist = appr(c.dist, k.dist - (G.camKick > 0 ? 1.6 : 0), tc, dt); c.fov = appr(c.fov, fov, tc, dt);
  // omuz degistirme: SoldierThirdPersonThreeJS (MIT) CameraRig'indeki gibi isaret cevrilmez, kamera karsi omuza kayar
  if (I.consume('shoulder')) c.shoulder = -(c.shoulder || 1);
  c.side = appr(c.side, (fast || st === 'dead' ? 0 : P.aiming ? 0.7 : 0.55) * (c.shoulder || 1), 0.3, dt);
  cfv.set(Math.sin(c.yaw) * Math.cos(c.pitch), Math.sin(c.pitch), Math.cos(c.yaw) * Math.cos(c.pitch)); rightV.set(-Math.cos(c.yaw), 0, Math.sin(c.yaw));
  pivot.copy(P.pos).setY(P.pos.y + (fast ? 1.1 : 1.6)).addScaledVector(rightV, c.side);
  want.copy(pivot).addScaledVector(cfv, -c.dist); want.y += 0.3;
  let allowed = c.dist; // engel: hizla yaklas, yavasca uzaklas
  for (let i = 1; i <= 8; i++) { const u = i / 8; pv.lerpVectors(pivot, want, u); if (W.heightAt(pv.x, pv.z) + CAMERA.radius + 0.25 > pv.y || W.hitCyl(pv.x, pv.y, pv.z, CAMERA.radius)) { allowed = c.dist * (i - 1) / 8; break; } }
  c.clip = allowed < c.clip ? appr(c.clip, allowed, 0.04, dt) : appr(c.clip, allowed, 0.6, dt);
  camera.position.lerpVectors(pivot, want, clamp(c.clip / Math.max(0.01, c.dist), 0.05, 1));
  G.trauma = Math.max(0, G.trauma - dt * 1.8); const sh = G.trauma * G.trauma * 0.35;
  camera.position.x += (Math.random() - 0.5) * sh; camera.position.y += (Math.random() - 0.5) * sh; camera.position.z += (Math.random() - 0.5) * sh;
  camera.lookAt(pv.copy(camera.position).add(cfv));
  if (S.bank) camera.rotateZ(-P.bank * (CAMERA.maxBank / CAMERA.armorBank));
  camera.fov = 2 * Math.atan(Math.tan(c.fov * Math.PI / 360) / Math.max(1, camera.aspect)) * 180 / Math.PI * (camera.aspect < 1 ? 1 : 1);
  camera.updateProjectionMatrix();
  // hiz cizgileri
  const sp = P.vel.length(), a = S.speedLines && fast ? clamp((sp - 42) / 25, 0, 1) * 0.35 : 0; lines.m.material.opacity = appr(lines.m.material.opacity, a, 0.2, dt);
  if (lines.m.material.opacity > 0.01) { lines.d.forEach((l, i) => { l.z += sp * dt * 0.9; if (l.z > 0) l.z -= 40; const len = sp * 0.035; lines.pos.set([l.x, l.y, l.z, l.x, l.y, l.z - len], i * 6); }); lines.g.attributes.position.needsUpdate = true; }
}

// ---------- dongu ----------
function step(h) {
  G.time += h;
  for (let i = G.timers.length - 1; i >= 0; i--) if (G.timers[i].t <= G.time) { const t = G.timers[i]; G.timers.splice(i, 1); t.fn(); }
  I.moveX = clamp((I.held_.right ? 1 : 0) - (I.held_.left ? 1 : 0) + I.gpMove[0], -1, 1); I.moveZ = clamp((I.held_.forward ? 1 : 0) - (I.held_.back ? 1 : 0) + I.gpMove[1], -1, 1);
  if (G.state === 'end') { P.pos.y += 90 * h; P.animate(h); G.whiteT += h * 0.6; return; }
  P.update(h);
  C.updateWeapons(h); C.updateEnemies(h); C.director(h); roundUpdate(h); EX.update(h);
}
let last = performance.now(), fpsA = 60;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0.0001, (now - last) / 1000)); last = now; fpsA += (1 / dt - fpsA) * 0.05; G.fps = fpsA;
  pollGamepad(dt);
  let sim = 0;
  if (G.state === 'menu' || G.state === 'figures') { P.grounded = true; P.animate(dt); }
  else if (!G.paused) {
    if (G.stopT > 0) G.stopT -= dt; else { sim = dt; const n = Math.ceil(dt * 120), h = dt / n; for (let i = 0; i < n; i++) step(h); }
  }
  updateCamera(G.paused ? 0.0001 : dt);
  scene.fog.density = W.baseFog + clamp(P.storm, 0, 1.2) * 0.009;
  W.update(G.paused ? 0 : dt, camera, P.pos); G.fx.update(sim);
  if (G.state === 'play' || G.state === 'end') updateHud(dt);
  G.audio.update(dt, { on: G.state === 'play' && !G.paused, thrust: Math.min(1, P.thrust / 1.8 + (P.thrust > 0 ? 0.25 : 0)), speed: P.vel.length(), pressure: P.pressure / 100, alt: P.agl, combat: C.combat, storm: clamp(P.storm, 0, 1) });
  if (bloomOn) composer.render(); else renderer.render(scene, camera);
}

// ---------- baslat ----------
applyQuality(); initUi(); toMenu();
if (Q.get('scene') === 'figures') { // her Bekci turu ve zirh yan yana
  G.state = 'figures'; show(); const p = W.pois[0]; P.place(p.x - 12, p.y, p.z, 0);
  [['kazici', -6], ['siper', 1], ['sapan', 8], ['caylak', 14]].forEach(([t, x], i) => { const m = C.build(t).g; m.position.set(p.x + x, p.y + (ENEMIES[t].ground ? 0 : 2.5), p.z); scene.add(m); G.after(0, () => {}); });
  const names = [['Zırh', -12], ['Kazıcı', -6], ['Siper', 1], ['Sapan', 8], ['Çaylak', 14]];
  const lab = () => { camera.updateMatrixWorld(); names.forEach(([n, x], i) => { const s = project(pv2.set(p.x + x, p.y - 0.6, p.z)); marks.label[i].textContent = n; place(marks.label[i], s.x, s.y); }); requestAnimationFrame(lab); };
  $('hud').classList.remove('hidden'); for (const id of ['arc', 'cross', 'top', 'stat', 'vitals', 'weapon']) $(id).classList.add('hidden'); lab();
} else if (!Q.get('nointro')) { const h = $('hatch'); h.classList.remove('hidden'); h.onclick = () => h.classList.add('skip'); h.querySelector('.half').addEventListener('animationend', (e) => { if (e.animationName === 'openL') h.classList.add('hidden'); }); }
$('load').remove();
requestAnimationFrame(frame);

// denetim ve hata ayiklama kancasi
window.game = {
  G, get scene() { return G.state === 'play' ? 'play' : G.state; },
  get state() { const R = G.round; return { scene: G.state, flight: P.state, pos: P.pos.toArray().map((v) => +v.toFixed(1)), speed: +P.vel.length().toFixed(1), agl: +P.agl.toFixed(1), pressure: +P.pressure.toFixed(1), shield: P.shield, armor: P.armor, cores: R.cores, enemies: C.enemies.length, kills: C.kills, fps: Math.round(G.fps), goal: G.state === 'end' }; },
  start: () => startRound(), press: (a) => { I.pressT[a] = nowS(); }, hold: (a, on = true) => { I.held_[a] = on; if (on) I.pressT[a] = nowS(); },
  step: (n = 1, h = 1 / 120) => { for (let i = 0; i < n; i++) step(h); }, look: (yaw, pitch) => { G.cam.yaw = yaw; G.cam.pitch = pitch; }, view: (a, d = 4, h = 1.2, t = 1) => { G.dbgCam = a == null ? null : { a, d, h, t }; }, cam: (dt = 0.5) => { updateCamera(dt); camera.updateMatrixWorld(true); },
};
