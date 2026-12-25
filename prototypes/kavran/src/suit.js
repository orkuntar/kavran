// KAVRAN - zirh efektleri: kanat ucu izleri, hiz konisi, kalkan kabugu, kalkis ve inis patlamalari, ekran hiz efekti
import * as THREE from 'three';
import { tune } from '../config.js';
import { lerp, clamp } from './terrain.js';

const V3 = THREE.Vector3;

// ekran gecisi: hizla artan isinsal bulaniklik, renk ayrismasi ve kenar kararmasi
export const SpeedShader = {
  uniforms: { tDiffuse: { value: null }, uStrength: { value: 0 }, uHurt: { value: 0 }, uTime: { value: 0 }, uTexel: { value: new THREE.Vector2(1 / 1280, 1 / 720) }, uAspect: { value: 1.78 },
    uWave: { value: [new THREE.Vector4(0, 0, 0, 0), new THREE.Vector4(0, 0, 0, 0), new THREE.Vector4(0, 0, 0, 0)] } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uStrength, uHurt, uTime, uAspect; uniform vec2 uTexel; uniform vec4 uWave[3]; varying vec2 vUv;
    void main(){
      vec2 uv = vUv;
      // sok dalgalari: halka boyunca goruntuyu buker
      for (int i = 0; i < 3; i++) { vec4 w = uWave[i]; if (w.w > 0.001) { vec2 d = (uv - w.xy) * vec2(uAspect, 1.0); float l = length(d) + 1e-4; float ring = smoothstep(0.09, 0.0, abs(l - w.z)); uv -= d / l * ring * w.w * 0.035 / vec2(uAspect, 1.0); } }
      vec2 d = uv - 0.5; float r2 = dot(d, d); float k = uStrength * smoothstep(0.03, 0.4, r2) * 0.075; // ortasi net kalir, kenarlar akar
      vec3 c = vec3(0.0);
      for (int i = 0; i < 5; i++) { float t = float(i) / 4.0; vec2 o = d * k * t;
        c.r += texture2D(tDiffuse, uv - o * 1.25).r; c.g += texture2D(tDiffuse, uv - o).g; c.b += texture2D(tDiffuse, uv - o * 0.8).b; }
      c /= 5.0;
      // keskinlestirme
      vec3 n = texture2D(tDiffuse, uv + vec2(uTexel.x, 0.0)).rgb + texture2D(tDiffuse, uv - vec2(uTexel.x, 0.0)).rgb + texture2D(tDiffuse, uv + vec2(0.0, uTexel.y)).rgb + texture2D(tDiffuse, uv - vec2(0.0, uTexel.y)).rgb;
      c = max(vec3(0.0), c + (c - n * 0.25) * 0.45 * (1.0 - uStrength));
      // renk: kontrast, doygunluk, golgeler soguk, isiklar sicak
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, 1.16);
      c = 0.18 * pow(max(c, 0.0) / 0.18, vec3(1.1));
      c *= mix(vec3(0.92, 0.98, 1.08), vec3(1.06, 1.0, 0.92), smoothstep(0.02, 0.6, l));
      c *= 1.0 - r2 * (0.42 + uStrength * 0.5);
      c += vec3(0.9, 0.08, 0.04) * uHurt * smoothstep(0.08, 0.5, r2);
      float g = fract(sin(dot(vUv * (1.0 + fract(uTime)), vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
      c += c * g * 0.05;
      gl_FragColor = vec4(c, 1.0);
    }`,
};

export function createSuit(G) {
  const scene = G.scene, S = { speed: 0, pass: null };
  const tmp = new V3(), a = new V3(), b = new V3(), side = new V3(), yAxis = new V3(0, 1, 0);
  const add = { blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false, side: THREE.DoubleSide, fog: false };

  // ----- kanat ucu izleri: dunya uzayinda serit -----
  const N = 34, TRAIL_TIME = 0.2; // izin omru (sn)
  function ribbon() {
    const pos = new Float32Array(N * 6), meta = new Float32Array(N * 4), idx = [];
    for (let i = 0; i < N; i++) { meta.set([i / (N - 1), -1, i / (N - 1), 1], i * 4); if (i < N - 1) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('aMeta', new THREE.BufferAttribute(meta, 2)); geo.setIndex(idx);
    const mat = new THREE.ShaderMaterial({ ...add, uniforms: { uAlpha: { value: 0 }, uColor: { value: new THREE.Color(0.45, 1.3, 2.4) } },
      vertexShader: 'attribute vec2 aMeta; varying vec2 vM; void main(){ vM = aMeta; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform float uAlpha; uniform vec3 uColor; varying vec2 vM; void main(){ float e = 1.0 - vM.y * vM.y; float f = pow(1.0 - vM.x, 1.6); gl_FragColor = vec4(uColor * (0.35 + e * e), 1.0) * e * f * uAlpha; }' });
    const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; scene.add(mesh);
    return { pts: Array.from({ length: N }, () => new V3()), hist: Array.from({ length: 48 }, () => ({ p: new V3(), t: 0 })), head: 0, pos, geo, mat, mesh, live: false };
  }
  const ribbons = [ribbon(), ribbon()];

  // ----- hiz konisi: boost ve dalista govdenin onunde akan cizgiler -----
  const cone = new THREE.Mesh(new THREE.ConeGeometry(3.4, 18, 40, 1, true), new THREE.ShaderMaterial({ ...add, uniforms: { uTime: { value: 0 }, uAlpha: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uTime, uAlpha; varying vec2 vUv;
      float h(float n){ return fract(sin(n * 91.345) * 47453.5453); }
      void main(){ float lane = floor(vUv.x * 30.0); float s = h(lane); float v = fract(vUv.y * (0.6 + s) + uTime * (1.6 + s * 2.4) + s * 7.0);
        float streak = smoothstep(0.9, 1.0, v) * step(0.5, s); float edge = pow(1.0 - abs(fract(vUv.x * 30.0) - 0.5) * 2.0, 3.0);
        float fade = smoothstep(1.0, 0.75, vUv.y) * smoothstep(0.0, 0.3, vUv.y);
        gl_FragColor = vec4(vec3(0.7, 0.9, 1.0) * streak * edge * fade * uAlpha, 1.0); }` }));
  cone.frustumCulled = false; cone.visible = false; scene.add(cone);

  // ----- kalkan kabugu: darbe alinca petek desenli parlar -----
  const shield = new THREE.Mesh(new THREE.SphereGeometry(1.3, 40, 24), new THREE.ShaderMaterial({ ...add, uniforms: { uTime: { value: 0 }, uHit: { value: 0 }, uColor: { value: new THREE.Color(0.35, 1.0, 1.9) } },
    vertexShader: 'varying vec3 vN, vV, vP; void main(){ vP = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: `uniform float uTime, uHit; uniform vec3 uColor; varying vec3 vN, vV, vP;
      float hex(vec2 p){ p.x *= 0.57735 * 2.0; p.y += mod(floor(p.x), 2.0) * 0.5; p = abs(fract(p) - 0.5); return abs(max(p.x * 1.5 + p.y, p.y * 2.0) - 1.0); }
      void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2);
        vec2 uv = vec2(atan(vP.x, vP.z) * 2.2, vP.y * 3.4); float cell = smoothstep(0.12, 0.0, hex(uv * 2.0));
        float sweep = smoothstep(0.25, 0.0, abs(fract(vP.y * 0.35 - uTime * 1.4) - 0.5));
        gl_FragColor = vec4(uColor * (f * 1.5 + cell * (0.1 + sweep * 0.5)) * uHit, 1.0); }` }));
  shield.scale.set(1, 1.2, 1); shield.frustumCulled = false; shield.visible = false; scene.add(shield);

  let lastShield = 100, lastState = 'ground', wasGrounded = true, hit = 0, hurt = 0, lightT = 0;
  // sok dalgasi: dunya konumundan ekrana; patlamalar, boost, akrobasi
  const waves = [0, 1, 2].map(() => ({ pos: new V3(), age: 9, life: 0.7, power: 0 })), ndc = new V3(), fwdDir = new V3(), rightDir = new V3();
  S.shock = (pos, power = 1) => { const w = waves.reduce((x, y) => (x.age / x.life > y.age / y.life ? x : y)); w.pos.copy(pos); w.age = 0; w.power = power; w.life = 0.5 + power * 0.35; };
  const explode = G.fx.explode; G.fx.explode = (p, size) => { explode(p, size); if (size !== 'S') S.shock(p, size === 'L' ? 1.2 : 0.6); };
  S.attach = (composerPass) => { S.pass = composerPass; };

  S.update = (dt, time) => {
    const P = G.player, A = G.armor, st = P.state, flying = P.flying(), center = P.center(tmp);
    // izler
    const airDodge = P.dodgeT > 0 && (flying || st === 'hover'), trailOn = (flying && st !== 'glide') || airDodge, width = 0.05 + clamp((P.speed - 30) / 40, 0, 1) * 0.07;
    ribbons.forEach((r, i) => {
      A.wingTip(i, a);
      if (!r.live || !trailOn) for (const p of r.pts) p.copy(a); // kapaliyken iz birikmesin
      r.live = trailOn;
      // gecmis konumlar zaman damgasiyla tutulur; iz hep ayni surelik (kare hizindan bagimsiz)
      const hsz = r.hist.length; r.head = (r.head + 1) % hsz; r.hist[r.head].p.copy(a); r.hist[r.head].t = time;
      if (!trailOn) for (const q of r.hist) { q.p.copy(a); q.t = time; }
      let j = 0;
      for (let k = 0; k < N; k++) {
        const want = time - k / (N - 1) * TRAIL_TIME;
        while (j < hsz - 2 && r.hist[(r.head - j - 1 + hsz * 2) % hsz].t > want) j++;
        const h0 = r.hist[(r.head - j + hsz * 2) % hsz], h1 = r.hist[(r.head - j - 1 + hsz * 2) % hsz], span = h0.t - h1.t;
        r.pts[k].lerpVectors(h0.p, h1.p, span > 1e-5 ? clamp((h0.t - want) / span, 0, 1) : 0);
      }
      for (let k = 0; k < N; k++) {
        const p = r.pts[k], q = r.pts[Math.min(N - 1, k + 1)], o = r.pts[Math.max(0, k - 1)];
        side.subVectors(o, q); b.subVectors(G.camera.position, p); side.cross(b); const l = side.length(); if (l > 1e-5) side.multiplyScalar(width * (1 - k / N) / l); else side.set(0, 0, 0);
        r.pos.set([p.x - side.x, p.y - side.y, p.z - side.z, p.x + side.x, p.y + side.y, p.z + side.z], k * 6);
      }
      r.geo.attributes.position.needsUpdate = true;
      r.mat.uniforms.uAlpha.value = lerp(r.mat.uniforms.uAlpha.value, trailOn ? (st === 'boost' || airDodge ? 0.8 : 0.4) : 0, 1 - Math.exp(-dt * 6));
      r.mesh.visible = r.mat.uniforms.uAlpha.value > 0.01;
    });
    // hiz: boostta ve dalista tam
    const goal = !flying ? 0 : st === 'boost' ? 1 : st === 'dive' ? 0.85 : clamp((P.speed - tune.cruiseSpeed - 4) / 20, 0, 0.6);
    S.speed = lerp(S.speed, goal, 1 - Math.exp(-dt * (goal > S.speed ? 5 : 2.5)));
    cone.visible = S.speed > 0.3;
    if (cone.visible) {
      cone.material.uniforms.uTime.value = time; cone.material.uniforms.uAlpha.value = (S.speed - 0.3) * 0.5;
      cone.quaternion.setFromUnitVectors(yAxis, P.dir); cone.position.copy(center).addScaledVector(P.dir, 4);
    }
    // gecisler: boost patlamasi, kalkis ve inis tozu
    if (st !== lastState) {
      if (st === 'boost') { S.shock(center, 0.9); G.fx.sphere(center, 4.5, 0.3, 0x9fdcff); G.fx.flash(center, [0.6, 0.85, 1], 5, 0.1); G.fx.ring(center.clone(), 4, 0.3, P.dir.clone(), 0xbfe8ff); G.fx.sparks(center, 16, [0.6, 0.9, 1], 16, 0.4, 0); G.fx.light(center, 0x9fdcff, 30, 0.2); G.rig.shake(0.18); }
      if (st === 'cruise' && (lastState === 'ground' || lastState === 'hover')) G.fx.ring(center.clone(), 3.2, 0.3, P.dir.clone(), 0xbfe8ff);
      if (st === 'hover' && lastState === 'ground') for (let k = 0; k < 8; k++) G.fx.dust(P.pos.x + Math.cos(k * 0.785) * 1.2, P.pos.y, P.pos.z + Math.sin(k * 0.785) * 1.2, 1.4, false);
      lastState = st;
    }
    if (P.grounded && !wasGrounded && P.airTime > 0.35) for (let k = 0; k < 10; k++) G.fx.dust(P.pos.x + Math.cos(k * 0.628) * 1.4, P.pos.y, P.pos.z + Math.sin(k * 0.628) * 1.4, 1.6, false);
    wasGrounded = P.grounded;
    // kalkan
    if (P.shield < lastShield - 0.5) { hit = 1; if (P.shield <= 0 && lastShield > 0) { G.fx.ring(center.clone(), 3.5, 0.4, yAxis, 0x7fd8ff); G.fx.sparks(center, 22, [0.5, 0.85, 1], 12, 0.5, 4); } }
    else if (P.shield >= P.maxShield() && lastShield < P.maxShield()) hit = Math.max(hit, 0.6);
    lastShield = P.shield; hit = Math.max(0, hit - dt * 2.2);
    shield.visible = hit > 0.01 && st !== 'dead';
    if (shield.visible) { shield.position.copy(center); shield.material.uniforms.uHit.value = hit * hit; shield.material.uniforms.uTime.value = time; }
    // ekran
    hurt = lerp(hurt, P.hurt > 0 ? 1 : P.armor < tune.armor * 0.3 && st !== 'dead' ? 0.35 + Math.sin(time * 5) * 0.12 : 0, 1 - Math.exp(-dt * 8));
    // itici izi: kor, duman ve isik
    if (flying && st !== 'glide') {
      const n = st === 'boost' ? 3 : 1;
      for (let i = 0; i < 2; i++) {
        A.thrusterPos(i, a);
        for (let k = 0; k < n; k++) G.fx.trail(a, b.copy(P.dir).multiplyScalar(-10 - Math.random() * 14).addScaledVector(P.vel, 0.6), st === 'boost' ? [0.6, 0.85, 1] : [0.35, 0.6, 1], st === 'boost' ? 0.3 : 0.2, 0.18 + Math.random() * 0.14);
      }
      lightT -= dt; if (st === 'boost' && lightT <= 0) { lightT = 0.08; G.fx.light(a, 0x7fc8ff, 14, 0.12); }
      // kanat ucu buhari: sert donus, fren ve akrobaside
      if (Math.abs(P.bank) > 0.6 || P.braking || P.stunt) for (let i = 0; i < 2; i++) { if (Math.random() < 0.5) continue; A.wingTip(i, a); G.fx.puff(a, 1, 0.28, [0.92, 0.96, 1], 0.14, 0.05, 0.15); }
      // hiz taneleri: kameranin onunden akip gecen cizgiler
      if (S.speed > 0.15) {
        G.rig.right(rightDir); fwdDir.copy(P.dir);
        for (let k = 0; k < 2; k++) {
          const ang = Math.random() * 6.28, rad = 4 + Math.random() * 9;
          a.copy(center).addScaledVector(fwdDir, 26 + Math.random() * 20).addScaledVector(rightDir, Math.cos(ang) * rad); a.y += Math.sin(ang) * rad;
          G.fx.trail(a, b.copy(fwdDir).multiplyScalar(-P.speed * 0.5), [0.8, 0.9, 1], 0.22, 0.5);
        }
      }
      // alcak ucus: iki yana acilan toz ya da su izi
      if (P.agl < 9 && P.speed > 34) {
        const water = G.terrain.waterAt(P.pos.x, P.pos.z) > P.pos.y - P.agl - 0.2; G.rig.right(rightDir);
        for (const sd of [-1, 1]) G.fx.dust(P.pos.x + rightDir.x * sd * (1.5 + Math.random() * 2), P.pos.y - P.agl, P.pos.z + rightDir.z * sd * (1.5 + Math.random() * 2), 2.2 + Math.random(), water);
      }
    }
    if (airDodge) for (let i = 0; i < 2; i++) { A.wingTip(i, a); G.fx.puff(a, 1, 0.3, [0.92, 0.96, 1], 0.16, 0.05, 0.15); A.thrusterPos(i, a); G.fx.trail(a, b.set(0, -6, 0), [0.5, 0.8, 1], 0.3, 0.25); }
    if (P.sonicBoom) { P.sonicBoom = false; S.shock(center, 2.2); G.fx.sphere(center, 16, 0.5, 0xffffff); G.fx.flash(center, [1, 1, 1], 9, 0.14); G.fx.ring(center.clone(), 26, 0.55, P.dir.clone(), 0xffffff); G.fx.ring(center.clone(), 14, 0.4, P.dir.clone(), 0xbfe8ff); G.fx.puff(center, 10, 2.2, [0.95, 0.97, 1], 0.4, 0.2, 3); }
    if (P.stuntDone) { S.shock(center, P.stuntDone === 'sling' ? 1 : 0.6); G.fx.ring(center.clone(), 4, 0.35, P.dir.clone(), 0xbfe8ff); G.fx.sparks(center, 12, [0.6, 0.9, 1], 14, 0.4, 0); P.stuntDone = null; }
    // sok dalgalarini ekrana tasi
    waves.forEach((w, i) => {
      w.age += dt; const u = S.pass && S.pass.uniforms.uWave.value[i]; if (!u) return;
      ndc.copy(w.pos).project(G.camera); const alive = w.age < w.life && ndc.z < 1;
      u.set(ndc.x * 0.5 + 0.5, ndc.y * 0.5 + 0.5, w.age / w.life * (0.25 + w.power * 0.35), alive ? w.power * (1 - w.age / w.life) : 0);
    });
    if (S.pass) { S.pass.uniforms.uTime.value = time; S.pass.uniforms.uAspect.value = G.camera.aspect; S.pass.uniforms.uTexel.value.set(1 / innerWidth, 1 / innerHeight);
      S.pass.uniforms.uStrength.value = G.settings.shake ? S.speed : S.speed * 0.3; S.pass.uniforms.uHurt.value = hurt * 0.5; }
  };
  return S;
}
