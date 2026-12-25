// KAVRAN - efektler: parcaciklar (kivilcim, duman, toz), izli mermi, halka, anlik isik, patlama
import * as THREE from 'three';
import { EXPLOSIONS } from '../config.js';

const V3 = THREE.Vector3;

// Tek cizim cagrisiyla parcacik havuzu. additive: kivilcim ve alev; degilse duman ve toz.
function particlePool(scene, capacity, additive, star = false) {
  const pos = new Float32Array(capacity * 3), col = new Float32Array(capacity * 4), size = new Float32Array(capacity);
  const vel = new Float32Array(capacity * 3), life = new Float32Array(capacity), age = new Float32Array(capacity);
  const base = new Float32Array(capacity * 2), grav = new Float32Array(capacity), drag = new Float32Array(capacity); // base: baslangic boyu ve saydamligi
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 4).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('size', new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uScale: { value: 600 } },
    vertexShader: `attribute vec4 color; attribute float size; varying vec4 vColor; uniform float uScale;
      void main(){ vColor = color; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
        // kameraya yakin parcacik ekrani kaplamasin: yaklastikca soner, boyu sinirlanir
        vColor.a *= smoothstep(${star ? '3.0, 16.0' : '1.5, 9.0'}, -mv.z);
        gl_PointSize = min(size * uScale / max(0.1, -mv.z), ${star ? '150.0' : '230.0'}); }`,
    fragmentShader: `varying vec4 vColor;
      void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; vec2 q = abs(gl_PointCoord - 0.5) * 2.0;
        float a = ${star ? '(pow(max(0.0, 1.0 - d), 2.4) * 1.3 + max(0.0, 1.0 - q.y * 11.0) * pow(max(0.0, 1.0 - q.x), 2.0) + max(0.0, 1.0 - q.x * 11.0) * pow(max(0.0, 1.0 - q.y), 2.0) * 0.7)' : additive ? 'pow(max(0.0, 1.0 - d), 1.6)' : 'smoothstep(1.0, 0.25, d)'} * vColor.a; if (a < 0.004) discard;
        gl_FragColor = vec4(vColor.rgb${additive ? ' * a' : ''}, a); }`,
    transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, toneMapped: !additive,
  });
  const points = new THREE.Points(geo, mat); points.frustumCulled = false; points.renderOrder = additive ? 6 : 5; scene.add(points);
  let head = 0;
  return {
    mat,
    // grow: omur boyunca boyut carpani; g: yercekimi; dr: surtunme
    emit(x, y, z, vx, vy, vz, r, g, b, a, s, lifeS, gravity = 0, dragK = 0) {
      const i = head; head = (head + 1) % capacity;
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z; vel[i * 3] = vx; vel[i * 3 + 1] = vy; vel[i * 3 + 2] = vz;
      col[i * 4] = r; col[i * 4 + 1] = g; col[i * 4 + 2] = b; col[i * 4 + 3] = a;
      base[i * 2] = s; base[i * 2 + 1] = a; life[i] = lifeS; age[i] = 0; grav[i] = gravity; drag[i] = dragK; size[i] = s;
    },
    update(dt) {
      for (let i = 0; i < capacity; i++) {
        if (life[i] <= 0) continue;
        age[i] += dt;
        if (age[i] >= life[i]) { life[i] = 0; col[i * 4 + 3] = 0; size[i] = 0; continue; }
        const k = age[i] / life[i], d = Math.max(0, 1 - drag[i] * dt);
        vel[i * 3] *= d; vel[i * 3 + 1] = vel[i * 3 + 1] * d - grav[i] * dt; vel[i * 3 + 2] *= d;
        pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
        col[i * 4 + 3] = base[i * 2 + 1] * (additive ? (1 - k) * (1 - k) : Math.min(1, k * 8) * (1 - k));
        size[i] = base[i * 2] * (additive ? 1 - k * 0.5 : 1 + k * 1.8);
      }
      geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = geo.attributes.size.needsUpdate = true;
    },
  };
}

export function createFx(G, quality = 1) {
  const scene = G.scene, F = {};
  const fire = particlePool(scene, Math.round(2600 * quality), true), smoke = particlePool(scene, Math.round(1400 * quality), false);
  const stars = particlePool(scene, 48, true, true); stars.mat.depthTest = false;
  const rnd = (a) => (Math.random() * 2 - 1) * a;
  const many = (n) => Math.max(1, Math.round(n * quality));

  F.sparks = (p, count, c, speed, life = 0.6, gravity = 14) => {
    for (let i = 0; i < many(count); i++) {
      const s = speed * (0.3 + Math.random());
      fire.emit(p.x, p.y, p.z, rnd(1) * s, (Math.random() * 1.2 - 0.2) * s, rnd(1) * s, c[0], c[1], c[2], 1, 0.12 + Math.random() * 0.14, life * (0.5 + Math.random() * 0.8), gravity, 1.2);
    }
  };
  F.glow = (p, c, size, life) => fire.emit(p.x, p.y, p.z, 0, 0, 0, c[0], c[1], c[2], 1, size, life);
  F.trail = (p, v, c, size, life = 0.35) => fire.emit(p.x + rnd(0.04), p.y + rnd(0.04), p.z + rnd(0.04), v.x, v.y, v.z, c[0], c[1], c[2], 0.9, size, life, 0, 2);
  F.puff = (p, count, size, c, alpha, rise = 1.2, spread = 1) => {
    for (let i = 0; i < many(count); i++) smoke.emit(p.x + rnd(0.3) * spread, p.y + rnd(0.3) * spread, p.z + rnd(0.3) * spread, rnd(1.4) * spread, rise * (0.4 + Math.random()), rnd(1.4) * spread,
      c[0], c[1], c[2], alpha, size * (0.7 + Math.random() * 0.6), 1.1 + Math.random() * 1.3, -0.3, 1.1);
  };
  F.dust = (x, y, z, size, water) => {
    const c = water ? [0.82, 0.9, 0.95] : [0.74, 0.63, 0.48];
    for (let i = 0; i < many(3); i++) smoke.emit(x + rnd(0.8), y + 0.2, z + rnd(0.8), rnd(2.5), 0.6 + Math.random() * 1.5, rnd(2.5), c[0], c[1], c[2], water ? 0.35 : 0.3, size * (0.8 + Math.random() * 0.8), 1 + Math.random(), -0.2, 1.4);
  };

  // uzun omurlu duman sutunu (yangin, cokme tozu) ve alev dili
  F.plume = (p, size, c, alpha, rise, life, vx = 0, vz = 0) => smoke.emit(p.x, p.y, p.z, vx + rnd(0.8), rise, vz + rnd(0.8), c[0], c[1], c[2], alpha, size, life, -0.25, 0.45);
  F.flame = (p, size) => fire.emit(p.x, p.y, p.z, rnd(0.6), 2 + Math.random() * 2.5, rnd(0.6), 1, 0.5 + Math.random() * 0.25, 0.12, 0.85, size, 0.35 + Math.random() * 0.35, -2.5, 0.8);
  // yildiz parlamasi: namlu atesi, isabet, patlama cekirdegi
  F.flash = (p, c, size, life = 0.08) => stars.emit(p.x, p.y, p.z, 0, 0, 0, c[0], c[1], c[2], 1, size, life);
  // kor: yavasca yukselen, uzun omurlu kivilcimlar
  F.embers = (p, count, c, spread) => { for (let i = 0; i < many(count); i++) fire.emit(p.x + rnd(spread), p.y + rnd(spread * 0.5), p.z + rnd(spread), rnd(1.5), 1 + Math.random() * 3, rnd(1.5), c[0], c[1], c[2], 0.9, 0.07 + Math.random() * 0.09, 1.2 + Math.random() * 1.6, -1.2, 0.6); };

  // ----- sok kuresi: genisleyen, kenari parlayan kabuk -----
  const spheres = [], sphereGeo = new THREE.IcosahedronGeometry(1, 3);
  F.sphere = (p, radius, life, color = 0xffc890) => {
    let s = spheres.find((q) => q.life <= 0);
    if (!s) {
      if (spheres.length >= 8) return;
      const mat = new THREE.ShaderMaterial({ uniforms: { uColor: { value: new THREE.Color() }, uA: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
        vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
        fragmentShader: 'uniform vec3 uColor; uniform float uA; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.6) * uA; gl_FragColor = vec4(uColor * f * 0.8, f); }' });
      s = { mesh: new THREE.Mesh(sphereGeo, mat), life: 0 }; s.mesh.frustumCulled = false; s.mesh.renderOrder = 7; scene.add(s.mesh); spheres.push(s);
    }
    s.mesh.material.uniforms.uColor.value.set(color); s.mesh.position.copy(p); s.radius = radius; s.life = s.max = life; s.mesh.visible = true;
  };

  // ----- enkaz: yuvarlanarak savrulan, yere carpip sonen parcalar -----
  const DEB = Math.round(90 * quality), debGeo = new THREE.TetrahedronGeometry(1, 0), debMesh = new THREE.InstancedMesh(debGeo, new THREE.MeshBasicMaterial({ toneMapped: false }), DEB);
  debMesh.frustumCulled = false; debMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(debMesh);
  const deb = [], dM = new THREE.Object3D(), dC = new THREE.Color(); let debAt = 0;
  for (let i = 0; i < DEB; i++) { deb.push({ p: new V3(), v: new V3(), r: new V3(), s: 0, life: 0, max: 1, c: [1, 1, 1], hit: false }); dM.scale.setScalar(0); dM.updateMatrix(); debMesh.setMatrixAt(i, dM.matrix); debMesh.setColorAt(i, dC.setRGB(0, 0, 0)); }
  F.debris = (p, count, speed, size, c = [0.25, 0.3, 0.32]) => {
    for (let i = 0; i < many(count); i++) {
      const d = deb[debAt]; debAt = (debAt + 1) % DEB;
      d.p.copy(p); d.v.set(rnd(1), Math.random() * 1.1 + 0.25, rnd(1)).multiplyScalar(speed * (0.5 + Math.random())); d.r.set(rnd(9), rnd(9), rnd(9)); d.s = size * (0.5 + Math.random()); d.life = d.max = 1.1 + Math.random() * 0.9; d.c = c; d.hit = false;
    }
  };

  // ----- yanik izi: patlamanin yerde biraktigi koyu leke -----
  const scorchTex = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, 'rgba(0,0,0,.85)'); g.addColorStop(0.55, 'rgba(10,6,3,.55)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(cv); })();
  const scorches = [], scorchGeo = new THREE.CircleGeometry(1, 20), nTmp = new V3();
  F.scorch = (p, r) => {
    const T = G.terrain, gy = T.heightAt(p.x, p.z); if (p.y - gy > r * 0.9 || gy < 0.5) return;
    let s = scorches.find((q) => q.life <= 0) || (scorches.length < 10 ? null : scorches.reduce((a, b) => (a.life < b.life ? a : b)));
    if (!s) { s = { mesh: new THREE.Mesh(scorchGeo, new THREE.MeshBasicMaterial({ map: scorchTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })), life: 0 }; s.mesh.renderOrder = 2; scene.add(s.mesh); scorches.push(s); }
    s.mesh.position.set(p.x, gy + 0.06, p.z); s.mesh.quaternion.setFromUnitVectors(zAxis, T.normalAt(p.x, p.z, nTmp)); s.mesh.scale.setScalar(r * 1.25); s.life = s.max = 14; s.mesh.visible = true;
  };

  // ----- izli mermi: iki ucu olan ince serit -----
  const tracers = [];
  const tracerGeo = new THREE.CylinderGeometry(1, 1, 1, 5, 1, true).rotateX(Math.PI / 2);
  F.tracer = (a, b, color = 0xbfe6ff, width = 0.035, life = 0.07) => {
    let t = tracers.find((q) => q.life <= 0);
    if (!t) {
      if (tracers.length > 90) return;
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
      t = { mesh: new THREE.Mesh(tracerGeo, mat), life: 0 }; t.mesh.frustumCulled = false; scene.add(t.mesh); tracers.push(t);
    }
    t.mesh.material.color.set(color); t.mesh.position.copy(a).add(b).multiplyScalar(0.5); t.mesh.lookAt(b);
    t.mesh.scale.set(width, width, a.distanceTo(b)); t.life = t.max = life; t.mesh.visible = true;
  };
  // simsek: iki nokta arasinda kirik cizgi
  const bA = new V3(), bB = new V3();
  F.bolt = (a, b, color = 0xbfe8ff, width = 0.06, jag = 1.2, life = 0.09) => {
    const d = a.distanceTo(b), n = Math.max(2, Math.min(9, Math.round(d / 6))); bA.copy(a);
    for (let i = 1; i <= n; i++) {
      bB.copy(a).lerp(b, i / n); if (i < n) { bB.x += rnd(jag); bB.y += rnd(jag); bB.z += rnd(jag); }
      F.tracer(bA, bB, color, width, life); bA.copy(bB);
    }
  };

  // ----- genisleyen halka -----
  const rings = [], ringGeo = new THREE.RingGeometry(0.86, 1, 48), zAxis = new V3(0, 0, 1);
  F.ring = (p, radius, life, normal, color = 0xffffff) => {
    let r = rings.find((q) => q.life <= 0);
    if (!r) {
      if (rings.length > 24) return;
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
      r = { mesh: new THREE.Mesh(ringGeo, mat), life: 0 }; r.mesh.frustumCulled = false; scene.add(r.mesh); rings.push(r);
    }
    r.mesh.material.color.set(color); r.mesh.position.copy(p); r.mesh.quaternion.setFromUnitVectors(zAxis, normal);
    r.radius = radius; r.life = r.max = life; r.mesh.visible = true;
  };

  // ----- anlik isik: sahnede hep dururlar, yalnizca siddetleri degisir -----
  const lights = [];
  for (let i = 0; i < 4; i++) { const l = new THREE.PointLight(0xffffff, 0, 40, 2); scene.add(l); lights.push({ light: l, life: 0, max: 1, power: 0 }); }
  F.light = (p, color, power, life) => {
    const l = lights.reduce((a, b) => (a.life < b.life ? a : b));
    l.light.color.set(color); l.light.position.copy(p); l.light.distance = 12 + power * 0.5; l.power = power; l.life = l.max = life;
  };

  F.explode = (p, sizeKey) => {
    const e = EXPLOSIONS[sizeKey], r = e.radius;
    F.glow(p, [1, 0.85, 0.6], r * 1.1, 0.14); F.glow(p, [1, 0.5, 0.2], r * 0.9, 0.24);
    F.sparks(p, e.sparks, [1, 0.72, 0.38], 9 + r * 2.2, 0.8);
    for (let i = 0; i < many(e.sparks * 0.5); i++) fire.emit(p.x + rnd(r * 0.3), p.y + rnd(r * 0.3), p.z + rnd(r * 0.3), rnd(r), rnd(r) + r * 0.4, rnd(r), 1, 0.55 + Math.random() * 0.25, 0.2, 0.9, r * (0.25 + Math.random() * 0.35), 0.35 + Math.random() * 0.3, -2, 2.5);
    F.puff(p, e.smoke, r * 0.6, [0.2, 0.18, 0.17], 0.36, 2.8, r * 0.45); // duman ince tutulur: dusmani ortmesin
    F.flash(p, [1, 0.86, 0.6], r * 2.0, 0.1); F.sphere(p, r * 1.35, 0.32, 0xffb070); F.embers(p, e.sparks * 0.6, [1, 0.55, 0.2], r * 0.5);
    F.debris(p, Math.round(e.sparks * 0.35), 7 + r * 1.3, 0.1 + r * 0.03); F.scorch(p, r);
    if (G.suit && p.distanceTo(G.player.pos) < 260) G.suit.shock(p, Math.min(1.4, 0.25 + r * 0.09));
    F.ring(p, r * 1.5, 0.35, new V3(0, 1, 0), 0xffd9a0); F.light(p, 0xffb060, e.light, 0.3);
    G.rig.shake(e.shake * Math.max(0.15, 1 - p.distanceTo(G.player.pos) / 120)); G.audio.explode(sizeKey, p);
  };

  F.update = (dt) => {
    fire.mat.uniforms.uScale.value = smoke.mat.uniforms.uScale.value = G.renderer.domElement.height * 0.9 / Math.tan(G.camera.fov * Math.PI / 360);
    fire.update(dt); smoke.update(dt); stars.mat.uniforms.uScale.value = fire.mat.uniforms.uScale.value; stars.update(dt);
    for (const s of spheres) if (s.life > 0) { s.life -= dt; const k = 1 - Math.max(0, s.life) / s.max; s.mesh.scale.setScalar(s.radius * (0.2 + 0.8 * Math.pow(k, 0.45))); s.mesh.material.uniforms.uA.value = (1 - k) * (1 - k) * 1.4; if (s.life <= 0) s.mesh.visible = false; }
    let debOn = false;
    for (let i = 0; i < DEB; i++) {
      const d = deb[i]; if (d.life <= 0) continue; debOn = true; d.life -= dt;
      if (d.life <= 0) { dM.scale.setScalar(0); dM.position.copy(d.p); dM.updateMatrix(); debMesh.setMatrixAt(i, dM.matrix); continue; }
      d.v.y -= 22 * dt; d.p.addScaledVector(d.v, dt);
      const gy = G.terrain.heightAt(d.p.x, d.p.z); if (d.p.y < gy + 0.05) { d.p.y = gy + 0.05; if (!d.hit) { d.hit = true; d.v.y = Math.abs(d.v.y) * 0.3; d.v.x *= 0.5; d.v.z *= 0.5; } else d.v.set(0, 0, 0); }
      const k = d.life / d.max, hot = Math.max(0, k - 0.45) * 3;
      dM.position.copy(d.p); dM.rotation.set(d.r.x * d.life, d.r.y * d.life, d.r.z * d.life); dM.scale.setScalar(d.s * Math.min(1, k * 4)); dM.updateMatrix(); debMesh.setMatrixAt(i, dM.matrix);
      debMesh.setColorAt(i, dC.setRGB(d.c[0] + hot * 2.2, d.c[1] + hot * 0.9, d.c[2] + hot * 0.25));
    }
    if (debOn) { debMesh.instanceMatrix.needsUpdate = true; debMesh.instanceColor.needsUpdate = true; }
    for (const s of scorches) if (s.life > 0) { s.life -= dt; s.mesh.material.opacity = Math.min(1, s.life / 4); if (s.life <= 0) s.mesh.visible = false; }
    for (const t of tracers) if (t.life > 0) { t.life -= dt; t.mesh.material.opacity = Math.max(0, t.life / t.max); if (t.life <= 0) t.mesh.visible = false; }
    for (const r of rings) if (r.life > 0) {
      r.life -= dt; const k = 1 - Math.max(0, r.life) / r.max;
      r.mesh.scale.setScalar(r.radius * (0.15 + 0.85 * Math.sqrt(k))); r.mesh.material.opacity = (1 - k) * 0.9; if (r.life <= 0) r.mesh.visible = false;
    }
    for (const l of lights) { if (l.life > 0) { l.life -= dt; l.light.intensity = l.power * Math.max(0, l.life / l.max); } else l.light.intensity = 0; }
  };
  return F;
}
