// KAVRAN - baslatma ve ana dongu. Oyun mantigi sabit adimla (1/60 sn) yurur; cizim her karede.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { createSuit, SpeedShader } from './suit.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { tune, TUNE, TIERS, SETTINGS, ENEMIES, POIS, TEXT } from '../config.js';
import { loadAssets } from './assets.js';
import { createTerrain } from './terrain.js';
import { createSky, SUN_DIR } from './sky.js';
import { createScenery } from './scenery.js';
import { createFx } from './fx.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { createTouch, isTouch } from './touch.js';
import { createCameraRig } from './camera.js';
import { createPlayer } from './player.js';
import { createArmor } from './armor.js';
import { createWeapons } from './weapons.js';
import { createEnemies } from './enemies.js';
import { createRound } from './round.js';
import { createExtras } from './extras.js';
import { createWorld } from './world.js';
import { createFlora } from './flora.js';
import { createRealm } from './realm.js';
import { createFrontier } from './frontier.js';
import { createAtlas } from './atlas.js';
import { createHud } from './hud.js';
import { createUi } from './ui.js';

const STEP = 1 / 60;
const query = new URLSearchParams(location.search);
const CHEAP = query.get('render') === 'cheap'; // denetim icin: kenar yumusatma, golge ve son isleme yok
const FIGURES = query.get('scene') === 'figures';

const settings = { ...SETTINGS };
try { Object.assign(settings, JSON.parse(localStorage.getItem('kavran2.settings') || '{}')); } catch (e) { /* bozuk kayit: varsayilanlar kullanilir */ }
if (!TIERS[settings.tier]) settings.tier = SETTINGS.tier;
const TOUCH = isTouch();
if (TOUCH && !localStorage.getItem('kavran2.settings')) settings.tier = 'dusuk'; // telefonda ilk acilis: dusuk kalite; ayarlardan yukseltilebilir

const G = { settings, mode: 'loading', time: 0, scripted: false, tune, TUNE };
const canvas = document.getElementById('view');
const tier = () => (CHEAP ? { ...TIERS.dusuk, scale: 0.5 } : TIERS[settings.tier]);

async function boot() {
  const loadFill = document.getElementById('loadFill'), loadText = document.getElementById('loadText');
  loadText.textContent = TEXT.loading;
  const assets = G.assets = await loadAssets((f) => { loadFill.style.width = (f * 70) + '%'; });
  const nextFrame = () => new Promise((r) => setTimeout(r, 0));

  const renderer = G.renderer = new THREE.WebGLRenderer({ canvas, antialias: !CHEAP, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.62;
  renderer.shadowMap.enabled = tier().shadow > 0; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = G.scene = new THREE.Scene();
  const camera = G.camera = new THREE.PerspectiveCamera(60, 1, 0.3, 30000);

  G.sky = createSky(scene, renderer, tier().shadow);
  loadFill.style.width = '75%'; await nextFrame();
  G.terrain = createTerrain(scene, assets.textures, SUN_DIR);
  loadFill.style.width = '88%'; await nextFrame();
  G.audio = createAudio(G); G.audio.muted = settings.muted;
  G.input = createInput(G, canvas);
  G.rig = createCameraRig(G);
  G.fx = createFx(G, tier().particles);
  G.scenery = createScenery(G, tier().shadow > 0);
  G.flora = createFlora(G, tier().shadow > 0, tier().particles);
  G.realm = createRealm(G, tier().shadow > 0, tier().particles);
  G.player = createPlayer(G);
  G.armor = createArmor(G, assets, tier().subdiv); scene.add(G.armor.group);
  G.weapons = createWeapons(G);
  G.enemies = createEnemies(G, assets);
  G.extras = createExtras(G);
  G.round = createRound(G);
  G.hud = createHud(G);
  G.world = createWorld(G);
  G.frontier = createFrontier(G, tier().shadow > 0);
  G.atlas = createAtlas(G);
  if (TOUCH) G.touch = createTouch(G);
  G.ui = createUi(G);
  loadFill.style.width = '100%';

  // ----- son isleme -----
  // kenar yumusatma: ara hedef 4 ornekli
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: tier().scale >= 1 ? 4 : 0 }));
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.3, 0.55, 1.35); composer.addPass(bloom);
  const speedPass = new ShaderPass(SpeedShader); composer.addPass(speedPass);
  composer.addPass(new OutputPass());
  G.suit = createSuit(G); G.suit.attach(speedPass);
  let dyn = 1, slowT = 0, fastT = 0; // kare hizi dusunce cozunurluk kademe kademe iner
  function resize() {
    const w = innerWidth, h = innerHeight, ratio = Math.min(devicePixelRatio, 2) * tier().scale * dyn;
    renderer.setPixelRatio(CHEAP ? 0.5 : ratio); renderer.setSize(w, h, false); composer.setPixelRatio(CHEAP ? 0.5 : ratio); composer.setSize(w, h);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);
  G.applyTier = () => { bloom.enabled = tier().bloom; resize(); }; // golge ve model ayrintisi sayfa yenilenince degisir
  G.applyTier();

  if (FIGURES) setupFigures(); else { G.player.place(POIS[0].x, POIS[0].z + 30, Math.PI); G.ui.toMenu(); }

  // ----- dongu -----
  const focus = new THREE.Vector3(), orbitFrom = new THREE.Vector3(), orbitTo = new THREE.Vector3(), photoPos = new THREE.Vector3(); let photoYaw = 0, photoPitch = 0;
  const photoTip = document.createElement('div'); photoTip.textContent = TEXT.photo; photoTip.style.cssText = 'position:fixed;left:50%;bottom:18px;transform:translateX(-50%);font:500 12px system-ui;letter-spacing:.1em;color:#fff;text-shadow:0 1px 4px #000;opacity:.75;display:none;pointer-events:none'; document.body.appendChild(photoTip);
  function step(h) { // bir sabit adim
    G.time += h; G.input.tick();
    G.player.step(h); G.weapons.step(h); G.enemies.step(h); G.round.step(h); G.extras.step(h); G.world.step(h); G.frontier.step(h);
  }
  function draw(dt) {
    const P = G.player;
    if (G.touch) G.touch.update();
    if (G.mode === 'play') G.atlas.update(dt);
    // fotograf modu: oyun durur, kamera serbest ucar
    if ((G.mode === 'play' || G.photo) && G.input.take('photo')) { G.photo = !G.photo; G.hud.show(!G.photo); if (G.photo) { photoPos.copy(camera.position); photoYaw = G.rig.yaw; photoPitch = G.rig.pitch; G.hud.toast(TEXT.photo, ''); photoTip.style.display = ''; } else photoTip.style.display = 'none'; }
    if (G.photo) {
      const I = G.input, sens = tune.mouseSens * settings.sens, sp = (I.held('cruise') ? 90 : 22) * dt;
      photoYaw -= I.lookX * sens; photoPitch = Math.max(-1.5, Math.min(1.5, photoPitch - I.lookY * sens)); I.lookX = I.lookY = 0;
      focus.set(Math.sin(photoYaw) * Math.cos(photoPitch), Math.sin(photoPitch), Math.cos(photoYaw) * Math.cos(photoPitch));
      photoPos.addScaledVector(focus, ((I.held('forward') ? 1 : 0) - (I.held('back') ? 1 : 0)) * sp); photoPos.x += -Math.cos(photoYaw) * ((I.held('right') ? 1 : 0) - (I.held('left') ? 1 : 0)) * sp; photoPos.z += Math.sin(photoYaw) * ((I.held('right') ? 1 : 0) - (I.held('left') ? 1 : 0)) * sp;
      photoPos.y += ((I.held('jump') ? 1 : 0) - (I.held('dive') ? 1 : 0)) * sp; photoPos.y = Math.max(photoPos.y, G.terrain.heightAt(photoPos.x, photoPos.z) + 0.6);
      G.rig.frame(photoPos, orbitTo.copy(photoPos).add(focus), 55);
      G.realm.update(0, G.time); G.sky.update(0, G.time, P.center(focus), camera);
      if (CHEAP || !tier().bloom) renderer.render(scene, camera); else composer.render();
      return;
    }
    if (G.mode === 'figures') { /* sabit kamera */ }
    else if (G.mode === 'menu') { // menude: inis sekisinin cevresinde yavas tur
      const p = POIS[0], a = performance.now() * 0.00005;
      G.rig.frame(orbitFrom.set(p.x + Math.cos(a) * 95, p.y + 34, p.z + Math.sin(a) * 95), orbitTo.set(p.x, p.y + 10, p.z), 55);
    } else if (G.freeCam) { const c = G.freeCam; G.rig.frame(orbitFrom.set(P.pos.x + c[0], P.pos.y + c[1], P.pos.z + c[2]), orbitTo.set(P.pos.x, P.pos.y + (c[3] ?? 1), P.pos.z), 40); } // denetim icin serbest kamera
    else G.rig.update(dt);
    if (G.mode !== 'pause') { if (G.mode !== 'figures') { G.armor.update(dt); G.suit.update(dt, G.time); } G.enemies.update(dt); G.extras.update(dt, G.time); if (G.mode !== 'figures') G.world.update(dt, G.time); G.scenery.update(dt, G.time); G.flora.update(dt, G.time); G.realm.update(dt, G.time); if (G.mode !== 'figures') G.frontier.update(dt, G.time); G.fx.update(dt); }
    G.sky.update(dt, G.time, P.center(focus), camera);
    if (G.mode === 'play' || G.mode === 'end') G.hud.update(dt);
    G.audio.update(dt);
    if (CHEAP || !tier().bloom) renderer.render(scene, camera); else composer.render();
  }
  let last = performance.now(), acc = 0, frames = 0, fpsT = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    frames++; fpsT += dt;
    if (fpsT >= 1) {
      G.fps = Math.round(frames / fpsT); frames = 0; fpsT = 0;
      if (G.mode === 'play' && !G.scripted && !document.hidden && !CHEAP) { // otomatik kalite
        if (G.fps < 34) { fastT = 0; if (++slowT >= 3 && dyn > 0.55) { dyn = Math.max(0.55, dyn - 0.12); slowT = 0; resize(); } }
        else if (G.fps > 57) { slowT = 0; if (++fastT >= 8 && dyn < 1) { dyn = Math.min(1, dyn + 0.12); fastT = 0; resize(); } } else { slowT = 0; fastT = 0; }
        G.dyn = dyn;
      }
    }
    if (G.hitStop > 0) G.hitStop -= dt; // vurus duraksamasi: agir vuruslarda oyun bir an durur
    else if (G.mode === 'play' && !G.scripted && !G.photo) { acc += dt; let n = 0; while (acc >= STEP && n++ < 5) { step(STEP); acc -= STEP; } if (n > 5) acc = 0; }
    if (G.mode !== 'play') { G.input.lookX = G.input.lookY = 0; if (G.photo) { G.photo = false; photoTip.style.display = 'none'; } }
    draw(dt);
  }
  requestAnimationFrame(frame);

  // ----- denetim kancasi: oyunu disaridan adim adim surmek icin -----
  window.game = {
    G,
    get scene() { return G.mode === 'figures' ? 'figures' : 'play'; },
    get state() {
      const P = G.player, R = G.round;
      return { mode: G.mode, phase: R.phase, player: { state: P.state, x: +P.pos.x.toFixed(1), y: +P.pos.y.toFixed(1), z: +P.pos.z.toFixed(1), speed: +P.vel.length().toFixed(1), agl: +P.agl.toFixed(1),
        pressure: Math.round(P.pressure), shield: Math.round(P.shield), armor: Math.round(P.armor) }, weapon: G.weapons.current, ammo: { ...G.weapons.ammo }, cores: R.cores, enemies: G.enemies.list.length,
        kills: G.enemies.kills, rings: G.extras.ringsGot, time: +R.time.toFixed(1), fps: G.fps };
    },
    press(name) { G.input.press(name); },
    hold(name, on = true) { G.input.hold(name, on); },
    look(yaw, pitch) { G.rig.look(yaw, pitch); },
    step(n = 1) { G.scripted = true; for (let i = 0; i < n; i++) if (G.mode === 'play') step(STEP); draw(STEP); },
    start(skipEntry) { G.scripted = true; G.ui.play(); if (skipEntry) { G.player.place(POIS[0].x, POIS[0].z + 30, Math.PI); G.rig.look(Math.PI, 0); G.round.onLanded(); } },
  };
  if (query.get('nointro')) window.game.start(true), G.scripted = false;
}

// figur sahnesi: zirh ve dort Bekci yan yana, adlariyla
function setupFigures() {
  G.mode = 'figures'; G.round.phase = 'menu';
  for (const id of ['loading', 'menu', 'hud']) document.getElementById(id).classList.add('hidden');
  const p = POIS[0], y = p.y + 0.66, types = Object.keys(ENEMIES), labels = document.createElement('div');
  labels.id = 'figureLabels'; labels.style.cssText = 'position:fixed;inset:0;pointer-events:none;font:600 15px system-ui;color:#fff;text-shadow:0 1px 4px #000';
  document.body.appendChild(labels);
  const spots = [{ name: 'Zırh (oyuncu)', x: -8, top: 2.3 }];
  G.armor.pose(p.x - 8, y, p.z, 0);
  types.forEach((type, i) => {
    const x = -3.5 + i * 5.2, e = G.enemies.spawn(type, p.x + x, p.z, { alt: 2.5 });
    e.pos.y = y + (e.def.air ? 2.2 : 0); e.yaw = 0; e.view.g.position.copy(e.pos); e.view.g.rotation.y = 0;
    spots.push({ name: e.def.name, x, top: e.def.height + 0.9 + (e.def.air ? 1 : 0) });
  });
  G.rig.frame(new THREE.Vector3(p.x + 2, y + 4, p.z + 25), new THREE.Vector3(p.x + 2, y + 2.2, p.z), 50);
  G.camera.updateMatrixWorld();
  const v = new THREE.Vector3();
  for (const s of spots) {
    v.set(p.x + s.x, y + s.top, p.z).project(G.camera);
    const d = document.createElement('div'); d.textContent = s.name;
    d.style.cssText = `position:absolute;left:${(v.x * 0.5 + 0.5) * 100}%;top:${(-v.y * 0.5 + 0.5) * 100}%;transform:translate(-50%,-100%)`; labels.appendChild(d);
  }
}

boot().catch((err) => { console.error(err); document.getElementById('loadText').textContent = 'Yüklenemedi: ' + err.message; });
