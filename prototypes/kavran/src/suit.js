// KAVRAN - zirh efektleri: kanat ucu izleri, hiz konisi, kalkan kabugu, kalkis ve inis patlamalari, ekran hiz efekti
import * as THREE from 'three';
import { tune } from '../config.js';
import { lerp, clamp } from './terrain.js';

const V3 = THREE.Vector3;

// ekran gecisi: hizla artan isinsal bulaniklik, renk ayrismasi ve kenar kararmasi
export const SpeedShader = {
  uniforms: { tDiffuse: { value: null }, uStrength: { value: 0 }, uHurt: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uStrength, uHurt; varying vec2 vUv;
    void main(){
      vec2 d = vUv - 0.5; float r2 = dot(d, d); float k = uStrength * smoothstep(0.03, 0.4, r2) * 0.075; // ortasi net kalir, kenarlar akar
      vec3 c = vec3(0.0);
      for (int i = 0; i < 5; i++) { float t = float(i) / 4.0; vec2 o = d * k * t;
        c.r += texture2D(tDiffuse, vUv - o * 1.25).r; c.g += texture2D(tDiffuse, vUv - o).g; c.b += texture2D(tDiffuse, vUv - o * 0.8).b; }
      c /= 5.0;
      c *= 1.0 - r2 * (0.35 + uStrength * 0.5);
      c += vec3(0.9, 0.08, 0.04) * uHurt * smoothstep(0.08, 0.5, r2);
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
  const cone = new THREE.Mesh(new THREE.ConeGeometry(2.6, 9, 40, 1, true), new THREE.ShaderMaterial({ ...add, uniforms: { uTime: { value: 0 }, uAlpha: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uTime, uAlpha; varying vec2 vUv;
      float h(float n){ return fract(sin(n * 91.345) * 47453.5453); }
      void main(){ float lane = floor(vUv.x * 46.0); float s = h(lane); float v = fract(vUv.y * (0.6 + s) + uTime * (1.6 + s * 2.4) + s * 7.0);
        float streak = smoothstep(0.75, 1.0, v) * step(0.45, s); float edge = 1.0 - abs(fract(vUv.x * 46.0) - 0.5) * 2.0;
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

  let lastShield = 100, lastState = 'ground', wasGrounded = true, hit = 0, hurt = 0;
  S.attach = (composerPass) => { S.pass = composerPass; };

  S.update = (dt, time) => {
    const P = G.player, A = G.armor, st = P.state, flying = P.flying(), center = P.center(tmp);
    // izler
    const trailOn = flying && st !== 'glide', width = 0.05 + clamp((P.speed - 30) / 40, 0, 1) * 0.07;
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
      r.mat.uniforms.uAlpha.value = lerp(r.mat.uniforms.uAlpha.value, trailOn ? (st === 'boost' ? 0.7 : 0.4) : 0, 1 - Math.exp(-dt * 6));
      r.mesh.visible = r.mat.uniforms.uAlpha.value > 0.01;
    });
    // hiz: boostta ve dalista tam
    const goal = !flying ? 0 : st === 'boost' ? 1 : st === 'dive' ? 0.85 : clamp((P.speed - tune.cruiseSpeed - 4) / 20, 0, 0.6);
    S.speed = lerp(S.speed, goal, 1 - Math.exp(-dt * (goal > S.speed ? 5 : 2.5)));
    cone.visible = S.speed > 0.3;
    if (cone.visible) {
      cone.material.uniforms.uTime.value = time; cone.material.uniforms.uAlpha.value = (S.speed - 0.3) * 0.55;
      cone.quaternion.setFromUnitVectors(yAxis, P.dir); cone.position.copy(center).addScaledVector(P.dir, 1.5);
    }
    // gecisler: boost patlamasi, kalkis ve inis tozu
    if (st !== lastState) {
      if (st === 'boost') { G.fx.ring(center.clone(), 4, 0.3, P.dir.clone(), 0xbfe8ff); G.fx.sparks(center, 16, [0.6, 0.9, 1], 16, 0.4, 0); G.fx.light(center, 0x9fdcff, 30, 0.2); G.rig.shake(0.18); }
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
    if (S.pass) { S.pass.uniforms.uStrength.value = G.settings.shake ? S.speed : S.speed * 0.3; S.pass.uniforms.uHurt.value = hurt * 0.5; }
  };
  return S;
}
