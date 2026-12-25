// KAVRAN - ses: tamami Web Audio ile uretilir (dosya yok). Ruzgar ve itici surekli, digerleri tek seferlik.
export function createAudio(G) {
  const A = { ctx: null, muted: false };
  let master, noiseBuf, wind, windGain, windFilter, engine, engineGain, engineFilter;

  A.init = () => { // tarayici, sesi ancak kullanici hareketinden sonra baslatir
    if (A.ctx) { A.ctx.resume?.(); return; }
    const Ctx = window.AudioContext || window.webkitAudioContext; if (!Ctx) return;
    const ctx = A.ctx = new Ctx();
    master = ctx.createGain(); master.connect(ctx.destination); A.setVolume(G.settings.volume);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // ruzgar: suzulmus gurultu, hizla acilir
    wind = ctx.createBufferSource(); wind.buffer = noiseBuf; wind.loop = true;
    windFilter = ctx.createBiquadFilter(); windFilter.type = 'bandpass'; windFilter.frequency.value = 400; windFilter.Q.value = 0.6;
    windGain = ctx.createGain(); windGain.gain.value = 0; wind.connect(windFilter).connect(windGain).connect(master); wind.start();
    // itici: alcak testere disi ugultu
    engine = ctx.createOscillator(); engine.type = 'sawtooth'; engine.frequency.value = 60;
    engineFilter = ctx.createBiquadFilter(); engineFilter.type = 'lowpass'; engineFilter.frequency.value = 300;
    engineGain = ctx.createGain(); engineGain.gain.value = 0; engine.connect(engineFilter).connect(engineGain).connect(master); engine.start();
  };
  A.setVolume = (v) => { if (master) master.gain.value = A.muted ? 0 : v * 0.6; };
  A.toggleMute = () => { A.muted = !A.muted; G.settings.muted = A.muted; A.setVolume(G.settings.volume); try { localStorage.setItem('kavran2.settings', JSON.stringify(G.settings)); } catch (e) { /* saklanamadi */ } G.hud?.toast(A.muted ? 'SES KAPALI' : 'SES AÇIK', ''); };

  // tek seferlik ton: baslangic ve bitis frekansi, sure, dalga bicimi, siddet
  function tone(f0, f1, dur, type = 'sine', vol = 0.2, delay = 0) {
    if (!A.ctx) return; const ctx = A.ctx, t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.02);
  }
  // tek seferlik gurultu patlamasi: suzgec frekansi, sure, siddet
  function burst(freq, dur, vol = 0.3, type = 'lowpass', q = 0.8) {
    if (!A.ctx) return; const ctx = A.ctx, t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf; s.loop = true; f.type = type; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(Math.max(40, freq * 0.25), t + dur); f.Q.value = q;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    s.connect(f).connect(g).connect(master); s.start(t, Math.random()); s.stop(t + dur + 0.02);
  }
  const near = (p) => (p ? Math.max(0.08, 1 - p.distanceTo(G.player.pos) / 260) : 1);

  A.shot = (kind) => {
    if (kind === 'rifle') { burst(2600, 0.07, 0.22, 'bandpass', 1.2); tone(520, 140, 0.07, 'square', 0.07); }
    else if (kind === 'bomb') { burst(500, 0.22, 0.4); tone(160, 50, 0.2, 'sine', 0.3); }
    else if (kind === 'shotgun') { burst(1500, 0.16, 0.5, 'lowpass', 0.6); tone(240, 60, 0.14, 'square', 0.16); burst(5200, 0.05, 0.18, 'highpass', 0.7); }
    else if (kind === 'rail') { burst(3800, 0.5, 0.42, 'bandpass', 0.7); tone(1900, 70, 0.45, 'sawtooth', 0.2); tone(90, 40, 0.5, 'sine', 0.4); }
    else if (kind === 'arc') { burst(4200 + Math.random() * 2500, 0.09, 0.13, 'bandpass', 3); tone(110 + Math.random() * 30, 100, 0.09, 'sawtooth', 0.05); }
    else if (kind === 'missile') { burst(1400, 0.4, 0.16, 'bandpass', 2); tone(300, 900, 0.3, 'sawtooth', 0.04); }
  };
  A.enemyShot = (p, heavy) => { const v = near(p); if (heavy) { tone(220, 60, 0.3, 'sawtooth', 0.14 * v); burst(700, 0.2, 0.16 * v); } else tone(900, 400, 0.08, 'square', 0.05 * v); };
  A.telegraph = (p) => tone(300, 1100, 0.5, 'triangle', 0.06 * near(p));
  A.explode = (size, p) => { const k = size === 'L' ? 1 : size === 'M' ? 0.7 : 0.4, v = near(p); burst(900 * k + 200, 0.5 + k * 0.7, 0.55 * k * v + 0.05); tone(110, 30, 0.5 + k * 0.4, 'sine', 0.4 * k * v); };
  A.hit = (kill) => { tone(kill ? 900 : 1400, kill ? 300 : 1100, kill ? 0.16 : 0.04, 'triangle', kill ? 0.14 : 0.06); };
  A.hurt = (armor) => { burst(armor ? 300 : 1200, 0.18, 0.3); tone(armor ? 140 : 260, 60, 0.18, 'sawtooth', 0.12); };
  A.pick = () => { tone(660, 990, 0.12, 'sine', 0.14); tone(990, 1480, 0.16, 'sine', 0.1, 0.07); };
  A.core = () => { [392, 523, 659, 784].forEach((f, i) => tone(f, f, 0.5, 'triangle', 0.12, i * 0.09)); };
  A.reload = () => { tone(180, 120, 0.06, 'square', 0.08); tone(240, 320, 0.06, 'square', 0.08, 0.35); };
  A.dodge = () => burst(1800, 0.22, 0.2, 'bandpass', 1.5);
  A.jump = () => burst(900, 0.12, 0.1, 'bandpass', 1);
  A.land = () => { burst(260, 0.16, 0.22); };
  A.crash = () => { burst(500, 0.4, 0.5); tone(90, 40, 0.35, 'square', 0.2); };
  A.ui = () => tone(700, 900, 0.06, 'sine', 0.08);
  A.warn = () => tone(440, 440, 0.12, 'square', 0.05);

  A.tone = tone; A.burst = burst;
  A.charge = (k) => tone(260 + k * 900, 300 + k * 1000, 0.07, 'triangle', 0.035 + k * 0.03);
  A.boostKick = () => { burst(700, 0.45, 0.5, 'lowpass', 1.2); tone(90, 240, 0.35, 'sawtooth', 0.14); };
  A.sonic = () => { burst(260, 1.1, 0.9, 'lowpass', 0.5); tone(70, 28, 0.9, 'sine', 0.6); burst(3000, 0.12, 0.3, 'highpass', 0.6); };
  A.thunder = (p) => { const v = near(p); burst(1800, 0.12, 0.5 * v, 'highpass', 0.5); burst(180, 1.6, 0.8 * v, 'lowpass', 0.6); tone(60, 30, 1.2, 'sine', 0.3 * v); };
  A.geyser = (p) => burst(900, 1.4, 0.35 * near(p), 'bandpass', 0.6);
  A.whoosh = () => { burst(500, 0.9, 0.4, 'bandpass', 0.8); tone(180, 520, 0.7, 'sine', 0.08); };
  A.lore = () => { [523, 659, 784, 1046].forEach((f, i) => tone(f, f * 1.01, 0.7, 'sine', 0.07, i * 0.12)); };
  A.collapse = (p) => { const v = near(p); burst(240, 1.5, 0.8 * v, 'lowpass', 0.7); tone(55, 30, 1.1, 'square', 0.2 * v); };
  A.update = (dt) => {
    if (!A.ctx) return;
    const P = G.player, playing = G.mode === 'play' && P.state !== 'dead', t = A.ctx.currentTime;
    const speed = playing ? P.vel.length() : 0, thrust = playing ? P.thrust : 0;
    windGain.gain.setTargetAtTime(Math.min(0.5, 0.03 + speed * 0.006), t, 0.15); windFilter.frequency.setTargetAtTime(300 + speed * 22, t, 0.15);
    engineGain.gain.setTargetAtTime(thrust * 0.09, t, 0.1); engine.frequency.setTargetAtTime(48 + thrust * 70 + speed * 0.5, t, 0.1); engineFilter.frequency.setTargetAtTime(200 + thrust * 900, t, 0.1);
  };
  return A;
}
