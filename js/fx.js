// KAVRAN - efektler (havuzlu parcacik, 8 katmanli patlama) ve Web Audio ses
import * as THREE from 'three';
import { EXPLOSIONS } from './data.js';

class PSys {
  constructor(scene, cap, additive) {
    this.cap = cap; this.n = 0;
    this.p = new Float32Array(cap * 3); this.v = new Float32Array(cap * 3); this.c = new Float32Array(cap * 4); this.s = new Float32Array(cap);
    this.d = new Float32Array(cap * 8); // life, max, s0, s1, alpha, drag, grav, fadeIn
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aColor', new THREE.BufferAttribute(this.c, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.s, 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { uScale: { value: 600 } },
      vertexShader: 'attribute float aSize; attribute vec4 aColor; varying vec4 vC; uniform float uScale; void main(){ vC = aColor; vec4 mv = modelViewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*mv; gl_PointSize = min(900.0, aSize*uScale/max(0.3,-mv.z)); }',
      fragmentShader: `varying vec4 vC; void main(){ float d = length(gl_PointCoord-0.5); float a = smoothstep(0.5,${additive ? '0.05' : '0.2'},d); gl_FragColor = vec4(vC.rgb, vC.a*a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    });
    this.pts = new THREE.Points(g, this.mat); this.pts.frustumCulled = false; this.pts.renderOrder = additive ? 6 : 5; scene.add(this.pts); this.g = g;
  }
  add(x, y, z, vx, vy, vz, life, s0, s1, r, g, b, a, drag = 0, grav = 0, fadeIn = 0) {
    let i = this.n; if (i >= this.cap) i = Math.floor(Math.random() * this.cap); else this.n++;
    this.p[i * 3] = x; this.p[i * 3 + 1] = y; this.p[i * 3 + 2] = z; this.v[i * 3] = vx; this.v[i * 3 + 1] = vy; this.v[i * 3 + 2] = vz;
    this.c[i * 4] = r; this.c[i * 4 + 1] = g; this.c[i * 4 + 2] = b; this.c[i * 4 + 3] = 0;
    const d = this.d, k = i * 8; d[k] = life; d[k + 1] = life; d[k + 2] = s0; d[k + 3] = s1; d[k + 4] = a; d[k + 5] = drag; d[k + 6] = grav; d[k + 7] = fadeIn;
  }
  update(dt) {
    const { p, v, c, s, d } = this;
    for (let i = 0; i < this.n; i++) {
      let k = i * 8; d[k] -= dt;
      if (d[k] <= 0) {
        const l = --this.n; if (i !== l) { for (let j = 0; j < 3; j++) { p[i * 3 + j] = p[l * 3 + j]; v[i * 3 + j] = v[l * 3 + j]; } for (let j = 0; j < 4; j++) c[i * 4 + j] = c[l * 4 + j]; for (let j = 0; j < 8; j++) d[k + j] = d[l * 8 + j]; }
        i--; continue;
      }
      const f = Math.max(0, 1 - d[k + 5] * dt);
      v[i * 3] *= f; v[i * 3 + 1] = v[i * 3 + 1] * f - d[k + 6] * dt; v[i * 3 + 2] *= f;
      p[i * 3] += v[i * 3] * dt; p[i * 3 + 1] += v[i * 3 + 1] * dt; p[i * 3 + 2] += v[i * 3 + 2] * dt;
      const t = d[k] / d[k + 1], age = d[k + 1] - d[k];
      s[i] = d[k + 3] + (d[k + 2] - d[k + 3]) * t;
      c[i * 4 + 3] = d[k + 4] * t * (d[k + 7] > 0 ? Math.min(1, age / d[k + 7]) : 1);
    }
    this.g.setDrawRange(0, this.n);
    this.g.attributes.position.needsUpdate = this.g.attributes.aColor.needsUpdate = this.g.attributes.aSize.needsUpdate = true;
  }
}

export function createFx(G) {
  const scene = G.scene, F = { q: 1, large: 0 };
  const add = new PSys(scene, 5000, true), smoke = new PSys(scene, 2500, false);
  F.add = add; F.smoke = smoke;
  const rnd = (a = 1) => (Math.random() * 2 - 1) * a, r01 = Math.random;
  const keep = () => F.q >= 1 || r01() < F.q;

  // enkaz
  const DN = 180, deb = { im: new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.6, 0.8), new THREE.MeshStandardMaterial({ color: 0x30383b, roughness: 0.7, metalness: 0.6 }), DN), a: [] };
  deb.im.frustumCulled = false; deb.im.castShadow = true; scene.add(deb.im);
  const dm = new THREE.Object3D();
  for (let i = 0; i < DN; i++) { deb.a.push({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Vector3(), s: 1, trail: false }); dm.scale.setScalar(0); dm.updateMatrix(); deb.im.setMatrixAt(i, dm.matrix); }
  let di = 0;
  // sok halkalari, yer izleri, isiklar, mermi izleri
  const rings = [], decals = [], lights = [], tracers = [];
  for (let i = 0; i < 8; i++) { const m = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 48), new THREE.MeshBasicMaterial({ color: 0xffe2b0, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })); m.visible = false; scene.add(m); rings.push({ m, t: 0, life: 0, r: 1 }); }
  for (let i = 0; i < 20; i++) { const m = new THREE.Mesh(new THREE.CircleGeometry(1, 20), new THREE.MeshBasicMaterial({ color: 0x1c1712, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 })); m.visible = false; m.renderOrder = 1; scene.add(m); decals.push({ m, life: 0 }); }
  for (let i = 0; i < 3; i++) { const l = new THREE.PointLight(0xffb060, 0, 80, 1.6); scene.add(l); lights.push({ l, life: 0, max: 1, power: 0 }); }
  const trGeo = new THREE.BoxGeometry(0.05, 0.05, 1);
  for (let i = 0; i < 28; i++) { const m = new THREE.Mesh(trGeo, new THREE.MeshBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); m.visible = false; m.frustumCulled = false; scene.add(m); tracers.push({ m, life: 0 }); }
  let ri = 0, dci = 0, li = 0, ti = 0;

  F.tracer = (a, b, color = 0x9fd8ff, w = 1) => {
    const t = tracers[ti = (ti + 1) % tracers.length]; t.life = 0.07; t.m.visible = true; t.m.material.color.setHex(color); t.m.material.opacity = 0.9;
    t.m.position.copy(a).add(b).multiplyScalar(0.5); t.m.lookAt(b); t.m.scale.set(w, w, a.distanceTo(b));
  };
  F.ring = (pos, radius, life, normal, color = 0xffe2b0) => {
    const r = rings[ri = (ri + 1) % rings.length]; r.t = 0; r.life = life; r.r = radius; r.m.visible = true; r.m.position.copy(pos); r.m.material.color.setHex(color);
    if (normal) r.m.lookAt(pos.x + normal.x, pos.y + normal.y, pos.z + normal.z); else r.m.lookAt(G.camera.position);
  };
  F.light = (pos, color, power, life) => { const l = lights[li = (li + 1) % 3]; l.l.position.copy(pos); l.l.color.setHex(color); l.life = l.max = life; l.power = power; };
  F.spark = (pos, n, color = [1, 0.75, 0.35], speed = 14) => { for (let i = 0; i < n; i++) add.add(pos.x, pos.y, pos.z, rnd(speed), rnd(speed) + speed * 0.3, rnd(speed), 0.2 + r01() * 0.3, 0.25, 0.05, color[0], color[1], color[2], 1, 1, 18); };
  F.dust = (x, y, z, s = 1, water = false) => {
    if (!keep()) return;
    const c = water ? [0.85, 0.95, 0.97] : [0.74, 0.64, 0.5];
    smoke.add(x + rnd(1.2), y + 0.3, z + rnd(1.2), rnd(4) * s, 1 + r01() * 2.5, rnd(4) * s, 0.9 + r01() * 0.8, 1.2 * s, 5 * s, c[0], c[1], c[2], water ? 0.35 : 0.28, 1.5, water ? 6 : -0.3, 0.12);
  };
  F.puff = (pos, n, s, c = [0.5, 0.48, 0.45], a = 0.4) => { for (let i = 0; i < n; i++) smoke.add(pos.x + rnd(s * 0.3), pos.y + rnd(s * 0.3), pos.z + rnd(s * 0.3), rnd(s), rnd(s), rnd(s), 0.5 + r01() * 0.6, s * 0.6, s * 1.8, c[0], c[1], c[2], a, 2, 0, 0.05); };

  // sekiz katman: parlama, ates topu, kivilcim, duman, enkaz, sok dalgasi, yer izi, isik
  F.explode = (pos, size, opt = {}) => {
    if (size === 'L' && F.large >= EXPLOSIONS.maxLarge) size = 'M';
    const E = EXPLOSIONS[size], R = E.radius, gy = G.world.heightAt(pos.x, pos.z), air = opt.air ?? (pos.y - gy > R * 0.8);
    const blue = opt.blue, fc = blue ? [0.35, 0.7, 1] : [1, 0.55, 0.18], fc2 = blue ? [0.8, 0.95, 1] : [1, 0.9, 0.6];
    if (size === 'L') { F.large++; G.after(1.2, () => F.large--); }
    add.add(pos.x, pos.y, pos.z, 0, 0, 0, 0.06, R * 7, R * 4, fc2[0], fc2[1], fc2[2], 1);                                   // 1 parlama
    const nf = Math.ceil((6 + R * 2.2) * F.q);
    for (let i = 0; i < nf; i++) { const k = i % 3 === 0 ? fc2 : fc; add.add(pos.x + rnd(R * 0.25), pos.y + rnd(R * 0.25), pos.z + rnd(R * 0.25), rnd(R * 2.4), rnd(R * 2.4) + R * 0.8, rnd(R * 2.4), 0.3 + r01() * 0.35, R * 0.7, R * 1.5, k[0], k[1], k[2], 0.9, 3.5); } // 2 ates topu
    const ns = Math.ceil((8 + R * 4) * F.q);
    for (let i = 0; i < ns; i++) add.add(pos.x, pos.y, pos.z, rnd(R * 7), rnd(R * 7) + R * 2, rnd(R * 7), 0.4 + r01() * 0.7, 0.3, 0.05, fc2[0], fc2[1], fc2[2], 1, 0.8, 16); // 3 kivilcim
    const nm = Math.ceil((5 + R * 1.6) * F.q);
    for (let i = 0; i < nm; i++) { const g = 0.16 + r01() * 0.2; smoke.add(pos.x + rnd(R * 0.4), pos.y + rnd(R * 0.4), pos.z + rnd(R * 0.4), rnd(R * 0.9), rnd(R * 0.5) + (air ? -0.5 : R * 0.35), rnd(R * 0.9), E.smoke * (0.6 + r01() * 0.5), R * 0.8, R * 2.6, g * 1.15, g, g * 0.9, 0.55, 1.2, air ? 1.2 : -0.6, 0.15); } // 4 duman
    const nd = Math.ceil(E.debris * (F.q < 1 ? 0.5 : 1));
    for (let i = 0; i < nd; i++) { const d = deb.a[di = (di + 1) % DN]; d.life = 2 + r01() * 1.5; d.p.copy(pos); d.v.set(rnd(R * 3 + 6), r01() * (R * 2.5 + 8), rnd(R * 3 + 6)); d.r.set(rnd(9), rnd(9), rnd(9)); d.s = 0.15 + r01() * 0.12 * Math.sqrt(R); d.trail = air; } // 5 enkaz
    F.ring(pos, R * 2.4, 0.38, air ? null : new THREE.Vector3(0, 1, 0), blue ? 0x9fd8ff : 0xffe2b0);                           // 6 sok dalgasi
    if (!air) { const d = decals[dci = (dci + 1) % decals.length]; d.life = 40; d.m.visible = true; d.m.material.opacity = 0.55; d.m.scale.setScalar(R * 0.9); const n = G.world.normalAt(pos.x, pos.z); d.m.position.set(pos.x, gy + 0.12, pos.z); d.m.lookAt(pos.x + n.x, gy + 0.12 + n.y, pos.z + n.z); } // 7 yer izi
    F.light(pos, blue ? 0x66bbff : 0xffa050, R * 900, 0.3);                                                                  // 8 isik
    const dist = G.camera.position.distanceTo(pos);
    G.shake(E.shake * Math.max(0, 1 - dist / (R * 14 + 40)), pos);
    if (E.hitstop && dist < 90) G.hitstop(E.hitstop);
    G.audio.boom(size, dist);
  };

  const _c = new THREE.Vector3();
  F.update = (dt) => {
    add.update(dt); smoke.update(dt);
    const sc = G.renderer.domElement.height / (2 * Math.tan(G.camera.fov * Math.PI / 360));
    add.mat.uniforms.uScale.value = smoke.mat.uniforms.uScale.value = sc;
    let any = false;
    for (let i = 0; i < DN; i++) {
      const d = deb.a[i]; if (d.life <= 0) continue; any = true; d.life -= dt;
      d.v.y -= 20 * dt; d.p.addScaledVector(d.v, dt);
      const gy = G.world.heightAt(d.p.x, d.p.z);
      if (d.p.y < gy + 0.1) { d.p.y = gy + 0.1; d.v.y = Math.abs(d.v.y) * 0.3; d.v.x *= 0.5; d.v.z *= 0.5; d.r.multiplyScalar(0.5); d.trail = false; }
      if (d.trail && Math.random() < 0.5 * F.q) smoke.add(d.p.x, d.p.y, d.p.z, 0, 0, 0, 0.5, 0.4, 1.2, 0.3, 0.28, 0.26, 0.35);
      dm.position.copy(d.p); dm.rotation.set(d.r.x * d.life, d.r.y * d.life, d.r.z * d.life); dm.scale.setScalar(d.life > 0 ? d.s * Math.min(1, d.life * 2) : 0); dm.updateMatrix(); deb.im.setMatrixAt(i, dm.matrix);
    }
    if (any) deb.im.instanceMatrix.needsUpdate = true;
    for (const r of rings) { if (!r.m.visible) continue; r.t += dt; const k = r.t / r.life; if (k >= 1) { r.m.visible = false; continue; } r.m.scale.setScalar(r.r * (0.15 + 0.85 * Math.sqrt(k))); r.m.material.opacity = (1 - k) * 0.7; }
    for (const d of decals) { if (d.life <= 0) continue; d.life -= dt; d.m.material.opacity = Math.min(0.55, d.life * 0.06); if (d.life <= 0) d.m.visible = false; }
    for (const l of lights) { l.life = Math.max(0, l.life - dt); l.l.intensity = l.power * (l.life / l.max); }
    for (const t of tracers) { if (t.life <= 0) continue; t.life -= dt; t.m.material.opacity = Math.max(0, t.life / 0.07) * 0.9; if (t.life <= 0) t.m.visible = false; }
  };
  return F;
}

// ====================================================================
export function createAudio(G) {
  const A = { ctx: null, voices: 0 };
  let master, sfx, amb, mus, noise, thr = null, wind = null, music = null;
  const S = () => G.settings;
  A.init = () => {
    if (A.ctx) { A.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = A.ctx = new AC();
    master = c.createGain(); const comp = c.createDynamicsCompressor(); master.connect(comp); comp.connect(c.destination);
    sfx = c.createGain(); amb = c.createGain(); mus = c.createGain(); sfx.connect(master); amb.connect(master); mus.connect(master);
    const len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    noise = buf;
    const ns = (dest, type, f, q) => { const s = c.createBufferSource(); s.buffer = noise; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(fl); fl.connect(g); g.connect(dest); s.start(); return { fl, g }; };
    // itici: motor, hava akisi, kuyruk (boost patlamasi tek atimlik)
    const mo = c.createOscillator(); mo.type = 'sawtooth'; mo.frequency.value = 60; const mf = c.createBiquadFilter(); mf.type = 'lowpass'; mf.frequency.value = 300; const mg = c.createGain(); mg.gain.value = 0; mo.connect(mf); mf.connect(mg); mg.connect(sfx); mo.start();
    thr = { mo, mf, mg, air: ns(sfx, 'bandpass', 900, 0.7), tail: ns(sfx, 'lowpass', 180, 0.5) };
    wind = ns(amb, 'lowpass', 500, 0.3);
    // muzik: yavas, iki sesli dron
    const mg2 = c.createGain(); mg2.gain.value = 0.0; mg2.connect(mus);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500; lp.connect(mg2);
    const os = [55, 82.4, 110.3, 164.8].map((f, i) => { const o = c.createOscillator(); o.type = i % 2 ? 'triangle' : 'sawtooth'; o.frequency.value = f; const g = c.createGain(); g.gain.value = 0.12; o.connect(g); g.connect(lp); o.start(); return o; });
    const lfo = c.createOscillator(); lfo.frequency.value = 0.07; const lg = c.createGain(); lg.gain.value = 180; lfo.connect(lg); lg.connect(lp.frequency); lfo.start();
    music = { g: mg2, lp, os }; A.volumes();
  };
  A.volumes = () => { if (!A.ctx) return; master.gain.value = S().volMaster; sfx.gain.value = S().volSfx; amb.gain.value = S().volAmbient; mus.gain.value = S().volMusic; };
  const now = () => A.ctx.currentTime;
  const env = (g, t, a, peak, d) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); };
  const voice = (dur) => { if (A.voices >= 48) return false; A.voices++; setTimeout(() => A.voices--, dur * 1000 + 50); return true; };
  const tone = (type, f0, f1, dur, vol, dest = sfx) => {
    if (!A.ctx || !voice(dur)) return; const c = A.ctx, t = now(), o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); env(g, t, 0.005, vol, dur); o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.05);
  };
  const burst = (type, f0, f1, dur, vol, q = 0.7) => {
    if (!A.ctx || !voice(dur)) return; const c = A.ctx, t = now(), s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    s.buffer = noise; s.loop = true; fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur); env(g, t, 0.004, vol, dur);
    s.connect(fl); fl.connect(g); g.connect(sfx); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  };
  const jit = () => 1 + (Math.random() * 2 - 1) * 0.05;
  A.shot = (kind) => {
    const j = jit();
    if (kind === 'rifle') { burst('highpass', 1800 * j, 700, 0.07, 0.35 * j); tone('square', 190 * j, 60, 0.09, 0.22); burst('lowpass', 900, 200, 0.25, 0.08); }
    else if (kind === 'launcher') { tone('sine', 150 * j, 45, 0.22, 0.6); burst('lowpass', 700, 120, 0.2, 0.3); }
    else if (kind === 'missile') { burst('bandpass', 500 * j, 2600, 0.5, 0.3, 1.5); tone('sawtooth', 120, 60, 0.3, 0.12); }
    else if (kind === 'enemy') { tone('square', 620 * j, 240, 0.12, 0.07); }
    else if (kind === 'heavy') { tone('sawtooth', 90, 40, 0.5, 0.3); burst('lowpass', 500, 90, 0.5, 0.3); }
  };
  A.boom = (size, dist) => {
    const k = { S: [0.5, 0.35, 900], M: [0.9, 0.7, 700], L: [1.8, 1.0, 500] }[size], v = k[1] / (1 + dist / 60);
    if (v < 0.01) return;
    burst('lowpass', k[2] * jit(), 50, k[0], v, 0.4); tone('sine', 90, 28, k[0] * 0.8, v * 0.9); burst('bandpass', 2500, 600, 0.12, v * 0.4);
    if (size === 'L' && A.ctx) { const t = now(); for (const g of [amb.gain, mus.gain]) { const b = g.value; g.cancelScheduledValues(t); g.setValueAtTime(b * 0.25, t); g.linearRampToValueAtTime(g === amb.gain ? S().volAmbient : S().volMusic, t + 0.4); } }
  };
  A.hit = (kind) => { if (kind === 'weak') { tone('sine', 2600, 2600, 0.06, 0.16); tone('sine', 3400, 3400, 0.08, 0.1); } else if (kind === 'kill') { tone('triangle', 900, 900, 0.07, 0.22); setTimeout(() => tone('triangle', 1350, 1350, 0.12, 0.22), 60); } else if (kind === 'block') tone('square', 300, 200, 0.05, 0.08); else tone('sine', 1800, 1800, 0.045, 0.13); };
  A.ui = (up = true) => tone('sine', up ? 700 : 500, up ? 1000 : 380, 0.07, 0.12);
  A.boost = () => { burst('bandpass', 300, 2400, 0.6, 0.7, 0.8); tone('sine', 70, 180, 0.35, 0.5); };
  A.dodge = () => burst('bandpass', 1400, 500, 0.22, 0.4, 1.2);
  A.hurt = () => { tone('sawtooth', 220, 90, 0.18, 0.25); burst('lowpass', 1200, 200, 0.12, 0.25); };
  A.stun = () => { tone('sine', 110, 40, 0.3, 0.6); burst('lowpass', 800, 100, 0.25, 0.5); };
  A.telegraph = (kind) => { if (kind === 'caylak') tone('sawtooth', 500, 1500, 0.6, 0.14); else if (kind === 'siper') tone('triangle', 120, 420, 0.65, 0.16); else tone('square', 240, 520, 0.5, 0.08); };
  A.warn = () => tone('square', 880, 880, 0.09, 0.08);
  A.pick = () => { tone('sine', 660, 990, 0.12, 0.15); };
  A.core = () => { tone('sine', 220, 880, 1.2, 0.35); tone('triangle', 330, 1320, 1.2, 0.2); };
  A.reload = () => { burst('highpass', 3000, 2000, 0.04, 0.12); setTimeout(() => burst('highpass', 2200, 1500, 0.05, 0.16), 220); };
  let sput = 0;
  A.update = (dt, st) => { // st: thrust 0..1, speed, pressure 0..1, alt, combat 0..1, on
    if (!A.ctx) return; const t = now(), k = 0.08;
    let th = st.on ? st.thrust : 0;
    if (st.pressure < 0.2 && th > 0) { sput -= dt; if (sput < 0) sput = 0.05 + Math.random() * 0.14; if (sput < 0.05) th *= 0.25; } // basinc azalinca motor tekler
    thr.mg.gain.setTargetAtTime(th * 0.11, t, k); thr.mo.frequency.setTargetAtTime(50 + th * 70 + st.speed * 0.5, t, k); thr.mf.frequency.setTargetAtTime(200 + th * 500, t, k);
    thr.air.g.gain.setTargetAtTime(th * 0.16 + Math.min(0.2, st.speed / 400), t, k); thr.air.fl.frequency.setTargetAtTime(500 + st.speed * 22, t, k);
    thr.tail.g.gain.setTargetAtTime(th * 0.3, t, k);
    wind.g.gain.setTargetAtTime(st.on ? 0.12 + Math.min(0.35, st.alt / 1500) + st.storm * 0.5 : 0.05, t, 0.3); wind.fl.frequency.setTargetAtTime(350 + st.speed * 8 + st.storm * 900, t, 0.3);
    music.g.gain.setTargetAtTime(st.on ? 0.5 + st.combat * 0.5 : 0.35, t, 1.5); music.os[3].frequency.setTargetAtTime(st.combat > 0.5 ? 174.6 : 164.8, t, 2);
  };
  return A;
}
