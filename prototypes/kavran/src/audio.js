// KAVRAN - ses: silah, patlama, kirilma ve carpma sesleri kayit dosyalarindan calinir (assets/sfx, CC0).
// Ruzgar ve itici suzulmus gurultudur; bip ve melodi yok. Uzaktaki ses kisik, boguk ve gecikmeli gelir.
const FILES = ['shot1', 'shot2', 'shot3', 'launch', 'missile', 'heavy1', 'heavy2', 'exp1', 'exp2', 'exp3', 'exp4', 'exp5', 'low1', 'low2', 'blast1',
  'glass1', 'glass2', 'glass3', 'break1', 'break2', 'hit1', 'hit2', 'hit3', 'thud1', 'thud2', 'thud3'];

export function createAudio(G) {
  const A = { ctx: null, muted: false };
  const buf = {};
  let master, noiseBuf, wind, windGain, windFilter, engine, engineGain, engineFilter;

  A.init = () => { // tarayici, sesi ancak kullanici hareketinden sonra baslatir
    if (A.ctx) { A.ctx.resume?.(); return; }
    const Ctx = window.AudioContext || window.webkitAudioContext; if (!Ctx) return;
    const ctx = A.ctx = new Ctx();
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 6; comp.connect(ctx.destination);
    master = ctx.createGain(); master.connect(comp); A.setVolume(G.settings.volume);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // ruzgar: suzulmus gurultu, hizla acilir
    wind = ctx.createBufferSource(); wind.buffer = noiseBuf; wind.loop = true;
    windFilter = ctx.createBiquadFilter(); windFilter.type = 'bandpass'; windFilter.frequency.value = 400; windFilter.Q.value = 0.6;
    windGain = ctx.createGain(); windGain.gain.value = 0; wind.connect(windFilter).connect(windGain).connect(master); wind.start();
    // itici: alcak gecirgen gurultu (jet ugultusu)
    engine = ctx.createBufferSource(); engine.buffer = noiseBuf; engine.loop = true; engine.playbackRate.value = 0.5;
    engineFilter = ctx.createBiquadFilter(); engineFilter.type = 'lowpass'; engineFilter.frequency.value = 200; engineFilter.Q.value = 1.2;
    engineGain = ctx.createGain(); engineGain.gain.value = 0; engine.connect(engineFilter).connect(engineGain).connect(master); engine.start(0, 0.7);
    for (const name of FILES) fetch(`assets/sfx/${name}.wav`).then((r) => r.arrayBuffer()).then((a) => ctx.decodeAudioData(a)).then((b) => { buf[name] = b; }).catch(() => { /* dosya yoksa o ses calinmaz */ });
  };
  A.setVolume = (v) => { if (master) master.gain.value = A.muted ? 0 : v * 0.7; };
  A.toggleMute = () => { A.muted = !A.muted; G.settings.muted = A.muted; A.setVolume(G.settings.volume); try { localStorage.setItem('kavran2.settings', JSON.stringify(G.settings)); } catch (e) { /* saklanamadi */ } G.hud?.toast(A.muted ? 'SES KAPALI' : 'SES AÇIK'); };
  A.loaded = () => Object.keys(buf).length;

  const pick = (...names) => names[Math.floor(Math.random() * names.length)];
  // kayit cal: siddet, hiz (perde), gecikme, bogukluk (alcak gecirgen kesim)
  function play(name, vol = 0.5, rate = 1, delay = 0, cutoff = 0) {
    const b = buf[name]; if (!A.ctx || !b || vol < 0.004) return;
    const ctx = A.ctx, t = ctx.currentTime + delay, s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = b; s.playbackRate.value = rate * (0.96 + Math.random() * 0.08); g.gain.value = vol;
    if (cutoff) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff; s.connect(f).connect(g); } else s.connect(g);
    g.connect(master); s.start(t);
  }
  // konumlu ses: uzaklik siddeti dusurur, tizleri keser, sesi geciktirir
  function at(p, name, vol, rate = 1, range = 420) {
    if (!p) { play(name, vol, rate); return; }
    const d = p.distanceTo(G.player.pos), k = Math.max(0, 1 - d / range); if (k <= 0) return;
    play(name, vol * k * k, rate, Math.min(1.2, d / 340), d > 40 ? Math.max(500, 9000 * k * k) : 0);
  }
  // suzulmus gurultu patlamasi: ruzgar hisirtisi, gurleme, surtunme
  function burst(freq, dur, vol = 0.3, type = 'lowpass', q = 0.8, delay = 0) {
    if (!A.ctx) return; const ctx = A.ctx, t = ctx.currentTime + delay, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf; s.loop = true; f.type = type; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(Math.max(40, freq * 0.25), t + dur); f.Q.value = q;
    g.gain.setValueAtTime(0.0008, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(0.04, dur * 0.2)); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    s.connect(f).connect(g).connect(master); s.start(t, Math.random()); s.stop(t + dur + 0.02);
  }
  const near = (p) => (p ? Math.max(0, 1 - p.distanceTo(G.player.pos) / 420) : 1);

  A.shot = (kind) => {
    if (kind === 'rifle') play(pick('shot1', 'shot2', 'shot3'), 0.34, 1.05);
    else if (kind === 'bomb') { play('launch', 0.5, 0.7); play('thud3', 0.3, 0.8); }
    else if (kind === 'shotgun') { play('heavy1', 0.55, 1); play('thud1', 0.3, 1.2); }
    else if (kind === 'rail') { play('heavy2', 0.6, 0.75); play('low2', 0.4, 1.3); }
    else if (kind === 'arc') play(pick('hit1', 'hit2', 'hit3'), 0.2, 1.7);
    else if (kind === 'missile') { play('missile', 0.4, 0.8); burst(1400, 0.6, 0.12, 'bandpass', 1.2); }
  };
  A.enemyShot = (p, heavy) => at(p, heavy ? 'heavy1' : pick('shot1', 'shot2'), 0.3, 0.9);
  A.telegraph = () => {};
  A.explode = (size, p) => {
    if (size === 'L') { at(p, 'exp5', 0.9, 0.85, 700); at(p, 'low1', 0.9, 0.8, 700); }
    else if (size === 'M') { at(p, pick('exp2', 'exp3', 'exp4'), 0.75, 0.95, 560); at(p, 'low2', 0.6, 0.9, 560); }
    else { at(p, pick('exp1', 'blast1'), 0.5, 1, 420); }
  };
  A.hit = (kill) => play(kill ? pick('thud2', 'break1') : pick('hit1', 'hit2', 'hit3'), kill ? 0.3 : 0.12, kill ? 1 : 1.3);
  A.hurt = (armor) => { play(armor ? 'thud1' : 'thud3', 0.5, armor ? 0.8 : 1.1); };
  A.pick = () => play('hit2', 0.18, 1.5);
  A.core = () => play('thud3', 0.3, 0.7);
  A.reload = () => { play('hit3', 0.25, 0.8); play('hit1', 0.25, 1, 0.32); };
  A.dodge = () => burst(1800, 0.22, 0.2, 'bandpass', 1.5);
  A.jump = () => burst(900, 0.12, 0.1, 'bandpass', 1);
  A.land = () => play('thud3', 0.35, 0.9);
  A.crash = () => { play('thud1', 0.7, 0.75); play(pick('break1', 'break2'), 0.4, 0.8); };
  A.ui = () => play('hit2', 0.08, 2);
  A.warn = () => {};
  A.charge = () => {};
  A.boostKick = () => { burst(700, 0.5, 0.45, 'lowpass', 1.2); play('low2', 0.4, 1.5); };
  A.sonic = () => { play('low1', 0.9, 1.1); burst(260, 1.1, 0.6, 'lowpass', 0.5); };
  A.thunder = (p) => at(p, 'low1', 0.8, 0.5, 900);
  A.geyser = (p) => burst(900, 1.4, 0.35 * near(p), 'bandpass', 0.6);
  A.whoosh = () => burst(500, 0.9, 0.4, 'bandpass', 0.8);
  A.lore = () => {};
  // bina cokusu: alcak gurleme, ust uste kirilmalar, uzun moloz hisirtisi
  A.collapse = (p) => {
    const v = near(p); if (v <= 0) return;
    at(p, 'low1', 1, 0.55, 900); at(p, 'exp5', 0.8, 0.6, 900); at(p, 'exp4', 0.6, 0.7, 900);
    for (let i = 0; i < 7; i++) play(pick('break1', 'break2', 'thud1', 'thud2', 'exp1'), 0.35 * v, 0.5 + Math.random() * 0.5, 0.3 + i * 0.4 + Math.random() * 0.3, 2500);
    burst(160, 4.5, 0.7 * v, 'lowpass', 0.6); burst(1800, 3.5, 0.18 * v, 'bandpass', 0.4, 0.4);
  };
  // cephe isabeti: mermi tugla koparir; patlama duvari ya da cami dagitir
  A.impact = (p) => at(p, pick('hit1', 'hit2', 'hit3'), 0.3, 0.9 + Math.random() * 0.4, 160);
  A.rubble = (p, glass) => { at(p, glass ? pick('glass1', 'glass2', 'glass3') : pick('break1', 'break2'), 0.6, glass ? 0.9 : 0.6, 380); if (near(p) > 0.5) burst(1400, 1.2, 0.12, 'bandpass', 0.5, 0.15); };

  A.update = (dt) => {
    if (!A.ctx) return;
    const P = G.player, playing = G.mode === 'play' && P.state !== 'dead', t = A.ctx.currentTime;
    const speed = playing ? P.vel.length() : 0, thrust = playing ? P.thrust : 0;
    windGain.gain.setTargetAtTime(Math.min(0.5, 0.03 + speed * 0.006), t, 0.15); windFilter.frequency.setTargetAtTime(300 + speed * 22, t, 0.15);
    engineGain.gain.setTargetAtTime(thrust * 0.5, t, 0.1); engineFilter.frequency.setTargetAtTime(140 + thrust * 500 + speed * 3, t, 0.1);
  };
  return A;
}
