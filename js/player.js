// KAVRAN - zirh modeli (assets/models/armor.glb; yuklenene kadar kodla cizilen yer tutucu gorunur) ve ucus denetimi
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { subdivide } from './subdivide.js';
import { FLIGHT as F, DODGE, PLAYER, T } from './data.js';

// klibin ustune eklenen kemik acilari (radyan, kemigin yerel x, y, z ekseni)
const POSE_BONES = ['Head', 'Neck', 'Torso', 'UpperArm.L', 'UpperArm.R', 'LowerArm.L', 'LowerArm.R', 'UpperLeg.L', 'UpperLeg.R', 'LowerLeg.L', 'LowerLeg.R'];
const POSES = { fly: { Head: [-1.0, 0, 0], Neck: [-0.3, 0, 0] }, boost: {}, hover: {} };
// ucus duruslari: modelin kendi kliplerinden dondurulmus kareler [klip, saniye]
const FRAMES = { cruise: ['Walk', 0.2], boost: ['Walk', 0.9], dive: ['Walk', 0.55], entry: ['Walk', 0.55], hover: ['Walk', 1.2] };
const pe = new THREE.Euler(), pq = new THREE.Quaternion();
const V3 = THREE.Vector3, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const appr = (cur, tgt, t, dt) => cur + (tgt - cur) * (1 - Math.exp(-dt * 3 / t));

function buildArmor(G) {
  const tex = G.world.tex;
  const mk = (color, rough, metal) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, normalMap: tex.normal, normalScale: new THREE.Vector2(0.25, 0.25), roughnessMap: tex.noise });
  const rust = mk(0x8f4a31, 0.62, 0.75), anth = mk(0x2c3035, 0.55, 0.85), bone = mk(0xe8e2d4, 0.6, 0.25), bone2 = bone;
  const glow = (i) => new THREE.MeshStandardMaterial({ color: 0x06141f, emissive: 0x45b0ff, emissiveIntensity: i, roughness: 0.3 });
  const eyeM = glow(4), coreM = glow(3), lineM = glow(2);
  const root = new THREE.Group(), tilt = new THREE.Group(); tilt.position.y = 1.07; tilt.rotation.order = 'ZXY'; root.add(tilt);
  const grp = (x, y, z, parent) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
  const m = (geo, mat, x, y, z, parent) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = true; parent.add(o); return o; };
  const box = (w, h, d, mat, x, y, z, parent) => m(new RoundedBoxGeometry(w, h, d, 3, Math.min(w, h, d) * 0.28), mat, x, y, z, parent);
  const cyl = (r0, r1, h, mat, x, y, z, parent, seg = 20) => m(new THREE.CylinderGeometry(r0, r1, h, seg), mat, x, y, z, parent);

  box(0.44, 0.2, 0.28, anth, 0, 0, 0, tilt); cyl(0.17, 0.19, 0.28, anth, 0, 0.2, 0, tilt);
  const chest = m(new THREE.SphereGeometry(0.3, 24, 16), rust, 0, 0.54, 0.02, tilt); chest.scale.set(1.12, 0.8, 0.78);
  box(0.6, 0.3, 0.3, rust, 0, 0.5, -0.06, tilt); box(0.5, 0.16, 0.1, bone, 0, 0.66, 0.17, tilt); box(0.2, 0.12, 0.1, bone, 0.2, 0.42, 0.17, tilt); box(0.2, 0.12, 0.1, bone, -0.2, 0.42, 0.17, tilt);
  cyl(0.13, 0.17, 0.12, anth, 0, 0.78, 0, tilt); box(0.5, 0.2, 0.16, anth, 0, 0.6, -0.2, tilt);
  for (const s of [-1, 1]) { const rib = cyl(0.03, 0.03, 0.3, anth, s * 0.2, 0.24, 0.1, tilt, 8); rib.rotation.z = s * 0.5; }
  const core = cyl(0.1, 0.1, 0.05, coreM, 0, 0.47, 0.205, tilt, 6); core.rotation.x = Math.PI / 2;
  for (const s of [-1, 1]) { box(0.14, 0.02, 0.02, lineM, s * 0.21, 0.47, 0.205, tilt); box(0.02, 0.2, 0.02, lineM, s * 0.29, 0.5, 0.205, tilt); }
  const head = grp(0, 0.86, 0, tilt);
  const helm = m(new THREE.SphereGeometry(0.165, 16, 12), rust, 0, 0.08, 0, head); helm.scale.set(1, 1.05, 1.18);
  box(0.24, 0.1, 0.1, anth, 0, 0.06, 0.14, head); box(0.06, 0.07, 0.34, bone, 0, 0.23, -0.01, head);
  for (const s of [-1, 1]) { box(0.07, 0.028, 0.03, eyeM, s * 0.065, 0.075, 0.195, head); const a = cyl(0.01, 0.014, 0.46, anth, s * 0.185, 0.3, -0.06, head, 5); a.rotation.z = -s * 0.22; a.rotation.x = -0.25; }
  const arm = (s) => {
    const sh = grp(s * 0.44, 0.66, 0, tilt);
    box(0.34, 0.2, 0.44, bone, s * 0.05, 0.06, 0, sh); box(0.36, 0.05, 0.3, rust, s * 0.05, 0.18, 0, sh);
    m(new THREE.CapsuleGeometry(0.08, 0.24, 6, 14), anth, 0, -0.2, 0, sh); m(new THREE.SphereGeometry(0.1, 14, 10), bone, 0, -0.4, 0, sh);
    const el = grp(0, -0.4, 0, sh); m(new THREE.CapsuleGeometry(0.075, 0.2, 6, 14), anth, 0, -0.17, 0, el); box(0.17, 0.26, 0.19, rust, 0, -0.2, 0.01, el); box(0.11, 0.11, 0.13, anth, 0, -0.39, 0, el);
    return { sh, el };
  };
  const L = arm(1), R = arm(-1);
  cyl(0.028, 0.034, 0.56, anth, 0, -0.3, 0.11, R.el, 8); box(0.07, 0.2, 0.1, anth, 0, -0.1, 0.1, R.el);
  const muzzle = grp(0, -0.6, 0.11, R.el);
  box(0.22, 0.16, 0.34, anth, 0.07, 0.25, -0.02, L.sh); const pod = grp(0.07, 0.3, 0.16, L.sh);
  const thr = (s) => {
    const g = grp(s * 0.2, 0.64, -0.27, tilt);
    cyl(0.1, 0.13, 0.82, rust, 0, -0.22, 0, g); cyl(0.11, 0.1, 0.1, bone, 0, 0.22, 0, g); cyl(0.1, 0.15, 0.18, anth, 0, -0.7, 0, g);
    box(0.05, 0.5, 0.05, anth, 0, -0.1, 0.12, g);
    const fm = new THREE.MeshBasicMaterial({ color: 0x4aa8ff, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false });
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.12, 1, 10, 1, true), fm); flame.geometry.translate(0, -0.5, 0); flame.geometry.rotateX(Math.PI); flame.geometry.translate(0, -1, 0);
    flame.position.y = -0.78; g.add(flame);
    const inner = new THREE.Mesh(flame.geometry, new THREE.MeshBasicMaterial({ color: 0xe6f6ff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })); inner.position.y = -0.78; g.add(inner);
    const tip = grp(0, -0.85, 0, g);
    return { g, flame, inner, tip };
  };
  const leg = (s) => {
    const hip = grp(s * 0.15, -0.08, 0, tilt); m(new THREE.CapsuleGeometry(0.1, 0.26, 6, 14), anth, 0, -0.24, 0, hip); box(0.21, 0.36, 0.2, rust, 0, -0.22, 0.05, hip); box(0.22, 0.12, 0.1, bone, 0, -0.08, 0.12, hip); m(new THREE.SphereGeometry(0.11, 14, 10), anth, 0, 0, 0, hip);
    const knee = grp(0, -0.47, 0, hip); const kc = m(new THREE.SphereGeometry(0.105, 14, 10), bone, 0, 0, 0.05, knee); kc.scale.set(1, 0.8, 1); m(new THREE.CapsuleGeometry(0.075, 0.28, 6, 14), anth, 0, -0.23, 0, knee); box(0.16, 0.26, 0.1, rust, 0, -0.2, 0.08, knee);
    for (const q of [-1, 1]) cyl(0.017, 0.017, 0.36, bone, q * 0.05, -0.2, -0.12, knee, 6);
    box(0.17, 0.1, 0.36, rust, 0, -0.47, 0.06, knee);
    return { hip, knee };
  };
  const LL = leg(1), RL = leg(-1);
  const tl = thr(1), tr = thr(-1);
  const A = { root, tilt, head, L, R, LL, RL, tl, tr, muzzle, pod, eyeM, coreM, lineM, rig: null };
  // gercek model: iskeletli zirh (CC0). Iticiler, sirt paketi ve tufek kodla eklenir.
  new GLTFLoader().load('assets/models/armor.glb', (g) => {
    const o = g.scene, H = 1.86;
    o.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(o), k = H / (bb.max.y - bb.min.y);
    o.scale.setScalar(k); o.position.y = -1.07 - bb.min.y * k;
    const mats = { Swat: mk(0x7d452f, 0.55, 0.75), Swat_Black: mk(0x23272c, 0.5, 0.85), Skin: mk(0xd9d2c2, 0.6, 0.3), Visor: eyeM };
    const lv = G.settings.tier === 'dusuk' ? 1 : 2; let t0 = 0, t1 = 0; // poligon artirma: dusuk kademede 4 kat, digerlerinde 16 kat
    o.traverse((c) => { if (c.isMesh) { c.castShadow = true; c.frustumCulled = false; c.material = mats[c.material.name] || mats.Swat_Black;
      t0 += (c.geometry.index ? c.geometry.index.count : c.geometry.attributes.position.count) / 3; c.geometry = subdivide(c.geometry, lv); t1 += c.geometry.attributes.position.count / 3; } });
    A.tris = [t0, t1];
    tilt.traverse((c) => { if (c.isMesh && c !== tl.flame && c !== tl.inner && c !== tr.flame && c !== tr.inner) c.visible = false; });
    tilt.add(o); tilt.updateMatrixWorld(true);
    const bone = (n) => o.getObjectByName(n) || o.getObjectByName(n.replace('.', ''));
    const attach = (b, grp2) => { const sc = new V3(); b.getWorldScale(sc); grp2.scale.setScalar(1 / sc.x); b.add(grp2); return grp2; };
    // sirt paketi ve iticiler gogus kemigine
    const chestB = bone('Chest'), pack = new THREE.Group(); attach(chestB, pack);
    const pk = box(0.4, 0.42, 0.16, anth, 0, 0.1, -0.2, pack); pk.visible = true;
    const cr = cyl(0.07, 0.07, 0.04, coreM, 0, 0.16, -0.285, pack, 6); cr.rotation.x = Math.PI / 2;
    for (const [q, sgn] of [[tl, 1], [tr, -1]]) {
      q.g.clear(); pack.add(q.g); q.g.position.set(sgn * 0.15, 0.2, -0.27); q.g.scale.setScalar(0.62);
      cyl(0.075, 0.095, 0.6, rust, 0, -0.2, 0, q.g); cyl(0.085, 0.075, 0.08, bone2, 0, 0.13, 0, q.g); cyl(0.08, 0.12, 0.14, anth, 0, -0.56, 0, q.g);
      q.flame.position.y = q.inner.position.y = -0.62; q.g.add(q.flame, q.inner); q.tip.position.y = -0.7; q.g.add(q.tip);
    }
    // omuz zirhlari, kask sirti ve antenler
    for (const sgn of ['L', 'R']) { const b = bone('UpperArm.' + sgn); if (!b) continue; const gq = new THREE.Group(); attach(b, gq); const sp = m(new THREE.SphereGeometry(0.092, 16, 10), bone2, 0, 0.03, 0, gq); sp.scale.set(1.1, 1.3, 1.1); }
    const headB = bone('Head'), hg = new THREE.Group(); attach(headB, hg);
    for (const sgn of [-1, 1]) { const an = cyl(0.008, 0.012, 0.4, anth, sgn * 0.13, 0.3, -0.08, hg, 5); an.rotation.z = -sgn * 0.2; an.rotation.x = -0.3; }
    // tufek sag ele; namlu ucu ve fuze yuvasi yeniden baglanir
    const hand = bone('Wrist.R'), gun = new THREE.Group(); attach(hand, gun); gun.rotation.x = -Math.PI / 2;
    const gb = box(0.06, 0.13, 0.42, anth, 0, 0, 0.1, gun); cyl(0.018, 0.018, 0.36, anth, 0, 0.025, 0.48, gun, 8).rotation.x = Math.PI / 2; box(0.045, 0.16, 0.07, anth, 0, -0.12, 0.06, gun); box(0.05, 0.09, 0.2, rust, 0, 0.0, -0.18, gun);
    // namlu alevi
    // yildiz bicimli, kameraya donuk alev: SoldierThirdPersonThreeJS (MIT) GunFX.js MuzzleFlash golgelendiricisinden uyarlama
    const flash = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(0xbfe4ff) }, uStrength: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform vec3 uColor; uniform float uStrength; varying vec2 vUv;
        void main(){ vec2 p = vUv * 2.0 - 1.0; float core = pow(max(0.0, 1.0 - length(p)), 2.6);
          float star = pow(max(0.0, 1.0 - abs(p.y) * 3.2), 8.0) * max(0.0, 1.0 - abs(p.x)) + pow(max(0.0, 1.0 - abs(p.x) * 3.2), 8.0) * max(0.0, 1.0 - abs(p.y));
          gl_FragColor = vec4(uColor * (core * 2.4 + star * 1.6) * uStrength, 1.0); }`,
      blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false, fog: false }));
    flash.frustumCulled = false;
    flash.visible = false; muzzle.add(flash); A.flash = flash;
    // gercek tufek modeli (CC0); yuklenince kodla cizilen tufek gizlenir
    new GLTFLoader().load('assets/models/rifle.glb', (gg) => {
      const go = gg.scene; go.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(go), sz = b.getSize(new V3()), c = b.getCenter(new V3()), k = 0.78 / Math.max(sz.x, sz.y, sz.z);
      const gm = { Main: rust, White: bone2 }; go.traverse((q) => { if (q.isMesh) { q.castShadow = true; q.material = gm[q.material.name] || anth; } });
      gun.children.forEach((q) => { if (q.isMesh) q.visible = false; });
      const inner = new THREE.Group(); go.position.sub(c); inner.add(go); inner.scale.setScalar(k); inner.rotation.y = -Math.PI / 2; inner.position.set(0, 0.03, 0.16); gun.add(inner);
      muzzle.position.set(0, 0.05, 0.57);
    });
    A.gun = gun; gun.add(muzzle); muzzle.position.set(0, 0.025, 0.68); muzzle.scale.setScalar(1);
    pack.add(pod); pod.position.set(0.22, 0.42, -0.2);
    const mixer = new THREE.AnimationMixer(o), acts = {};
    for (const c of g.animations) { const n = c.name.split('|').pop(); c.tracks = c.tracks.filter((t) => !/^Root\.position/.test(t.name)); acts[n] = mixer.clipAction(c); }
    acts.Death.setLoop(THREE.LoopOnce); acts.Death.clampWhenFinished = true;
    const B = {}; for (const n of POSE_BONES) B[n] = bone(n);
    A.POSES = POSES; A.FRAMES = FRAMES; A.rig = { mixer, acts, cur: null, o, hand, chestB, B, w: { fly: 0, hover: 0, boost: 0 } };
  });
  return A;
}

export function createPlayer(G) {
  const A = buildArmor(G); G.scene.add(A.root);
  const P = {
    model: A, pos: new V3(), vel: new V3(), dir: new V3(0, 0, 1), yaw: 0, speed: 0, state: 'ground', stateT: 0, grounded: true,
    pressure: 100, shield: PLAYER.shield, armor: PLAYER.armor, shieldDelay: 0, boostLocked: false, gliding: false,
    stun: 0, iframe: 0, dodgeT: 0, dodgeDur: 1, dodgeCd: 0, dodgeVel: new V3(), dodgeStart: -9, dodgeCost: 0, refunded: true, rollSide: 1, rollAnim: 0,
    coyote: 0, groundT: 0, diveHold: 0, thrust: 0, bank: 0, aiming: false, firingT: 0, recoil: 0, phase: 0, agl: 0, lastPoi: G.world.pois[0], deadT: 0,
    inWind: false, storm: 0, ceilingWarn: 0, deaths: 0,
  };
  const W = G.world, I = G.input;
  const cf = new V3(), fwd = new V3(), right = new V3(), wish = new V3(), want = new V3(), tmp = new V3(), nrm = new V3();
  const UP = new V3(0, 1, 0);
  const setState = (s) => { if (P.state !== s) { P.prev = P.state; P.state = s; P.stateT = 0; } };
  P.setState = setState;
  P.flying = () => P.state === 'cruise' || P.state === 'boost' || P.state === 'dive';
  P.center = (out) => out.copy(P.pos).setY(P.pos.y + 1.1);
  P.muzzle = (out) => A.muzzle.getWorldPosition(out);
  P.pod = (out) => A.pod.getWorldPosition(out);
  P.canFire = () => (P.state === 'ground' || P.state === 'hover') && P.stun <= 0;
  P.canMissile = () => P.state !== 'boost' && P.state !== 'dead' && P.state !== 'entry' && P.stun <= 0;

  function turnToward(dir, to, maxA) {
    const ang = Math.acos(clamp(dir.dot(to), -1, 1)); if (ang < 1e-4) return;
    if (ang > 3.0) dir.x += 0.05;
    dir.lerp(to, Math.min(1, maxA / ang)).normalize();
  }
  function toCruise() {
    if (P.pressure < 3) return;
    P.dir.copy(cf); if (P.grounded && P.state === 'ground') { P.dir.y = Math.max(P.dir.y, 0.35); P.dir.normalize(); P.pos.y += 0.5; }
    P.speed = Math.max(P.vel.length(), 14); P.grounded = false; setState('cruise');
  }
  function collide(n, flight) {
    const vn = P.vel.dot(n); if (vn >= 0) return;
    const sp = P.vel.length(), s = -vn / Math.max(sp, 0.01);
    if (!flight || s < F.slideSin || sp < 14) {
      P.vel.addScaledVector(n, -vn);
      if (flight) { P.speed = P.vel.length() * (1 - s * 0.3); if (P.speed > 1) P.dir.copy(P.vel).normalize(); }
    } else { // dik carpma: 0,3 sn sersemleme, hiz sifir, can gitmez
      P.stun = F.stunTime; P.vel.set(0, 0, 0); P.speed = 0; setState('hover');
      G.shake(0.7); G.audio.stun(); G.msg(T.stunned); G.fx.spark(P.center(tmp), 14); G.fx.puff(tmp, 5, 2.5, [0.75, 0.66, 0.52], 0.4);
    }
  }
  function tryDodge(dirSide = 0) {
    if (P.dodgeCd > 0 || P.stun > 0 || P.state === 'entry') return;
    const fl = P.flying(), D = fl ? DODGE.roll : DODGE.thrust;
    if (P.pressure < D.cost) { G.audio.ui(false); return; }
    if (fl) {
      const side = dirSide || (I.moveX < -0.2 ? -1 : I.moveX > 0.2 ? 1 : P.rollSide); P.rollSide = side;
      const y = Math.atan2(P.dir.x, P.dir.z); tmp.set(-Math.cos(y), 0, Math.sin(y));
      P.dodgeVel.copy(tmp).multiplyScalar(side * D.dist / D.time);
      if (P.state === 'boost') { setState('cruise'); P.speed = Math.min(P.speed, F.cruiseSpeed); } // boostta dodge seyir hizina indirir
      P.rollAnim = side;
    } else {
      if (dirSide) tmp.copy(right).multiplyScalar(dirSide); else if (wish.lengthSq() > 0.04) tmp.copy(wish).normalize(); else tmp.copy(fwd).negate();
      P.dodgeVel.copy(tmp).multiplyScalar(D.dist / D.time); P.rollAnim = 0; P.lean = dirSide;
    }
    P.dodgeT = P.dodgeDur = D.time; P.iframe = D.iframe; P.dodgeCd = D.time + D.cooldown; P.pressure -= D.cost; P.dodgeCost = D.cost;
    P.dodgeStart = G.time; P.refunded = false; G.audio.dodge();
    P.center(tmp); for (let i = 0; i < 10; i++) G.fx.add.add(tmp.x, tmp.y, tmp.z, -P.dodgeVel.x * 0.1 + (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4, -P.dodgeVel.z * 0.1 + (Math.random() - 0.5) * 4, 0.3, 0.9, 0.1, 0.4, 0.75, 1, 0.8, 2);
  }

  P.damage = (amt, from) => {
    if (P.state === 'dead' || P.state === 'entry' || G.state !== 'play') return false;
    if (P.iframe <= 0) P.hurtT = 0.3;
    if (P.iframe > 0) {
      if (!P.refunded && G.time - P.dodgeStart <= DODGE.perfect) { P.pressure = Math.min(100, P.pressure + P.dodgeCost); P.refunded = true; G.msg(T.perfect, 'good'); G.audio.pick(); }
      return false;
    }
    const full = P.shield >= PLAYER.shield; let d = amt;
    const s = Math.min(P.shield, d); P.shield -= s; d -= s;
    if (d > 0) { P.armor -= d; if (full && P.armor <= 0) P.armor = 1; } // kalkan doluyken tek darbe oldurmez
    P.shieldDelay = PLAYER.shieldDelay; G.hud.hurt(from, P.shield <= 0); G.audio.hurt(); G.shake(0.35);
    if (P.armor <= 0) { P.armor = 0; P.deaths++; setState('dead'); P.deadT = PLAYER.respawn; G.onDeath(); }
    return true;
  };
  P.heal = (n) => { P.armor = Math.min(PLAYER.armor, P.armor + n); };
  P.place = (x, y, z, yaw = 0) => { P.pos.set(x, y, z); P.vel.set(0, 0, 0); P.yaw = yaw; P.speed = 0; P.grounded = true; setState('ground'); };
  P.respawn = () => {
    const p = P.lastPoi; P.place(p.x + 6, p.y + 0.05, p.z + 22, G.cam.yaw);
    P.shield = PLAYER.shield; P.armor = PLAYER.armor; P.pressure = 100; P.boostLocked = false; P.gliding = false; P.iframe = 1.5; P.stun = 0;
  };
  P.startEntry = () => { setState('entry'); P.grounded = false; P.vel.set(0, 3, -14); P.pressure = 100; P.shield = PLAYER.shield; P.armor = PLAYER.armor; };

  P.update = (dt) => {
    P.stateT += dt; P.dodgeCd -= dt; P.iframe -= dt; P.firingT -= dt; P.recoil = Math.max(0, P.recoil - dt * 6);
    const cy = G.cam.yaw, cp = G.cam.pitch;
    cf.set(Math.sin(cy) * Math.cos(cp), Math.sin(cp), Math.cos(cy) * Math.cos(cp));
    fwd.set(Math.sin(cy), 0, Math.cos(cy)); right.set(-Math.cos(cy), 0, Math.sin(cy));
    wish.set(0, 0, 0).addScaledVector(fwd, I.moveZ).addScaledVector(right, I.moveX); if (wish.lengthSq() > 1) wish.normalize();
    let gy = W.heightAt(P.pos.x, P.pos.z); P.agl = P.pos.y - gy;
    P.thrust = 0;

    if (P.state === 'dead') {
      P.deadT -= dt; P.vel.y -= F.gravity * dt; P.pos.addScaledVector(P.vel, dt);
      gy = W.heightAt(P.pos.x, P.pos.z); if (P.pos.y < gy + 0.3) { P.pos.y = gy + 0.3; P.vel.multiplyScalar(Math.max(0, 1 - 4 * dt)); P.vel.y = 0; }
      if (P.deadT <= 0) { P.respawn(); G.onRespawn(); }
      animate(dt); return;
    }
    if (P.state === 'entry') {
      P.vel.x = appr(P.vel.x, wish.x * F.entrySteer, 0.6, dt); P.vel.z = appr(P.vel.z, wish.z * F.entrySteer, 0.6, dt);
      P.vel.y = appr(P.vel.y, -F.entrySpeed, 1.2, dt); P.pos.addScaledVector(P.vel, dt);
      const lim = F.bound - 150; P.pos.x = clamp(P.pos.x, -lim, lim); P.pos.z = clamp(P.pos.z, -lim, lim);
      if (P.agl < F.entryEndAgl) { P.speed = P.vel.length(); P.dir.copy(P.vel).normalize(); setState('cruise'); G.onEntryEnd(); }
      animate(dt); return;
    }
    if (P.stun > 0) { P.stun -= dt; I.consume('jump'); I.consume('dodge'); I.consume('dodgeL'); I.consume('dodgeR'); I.consume('cruise'); animate(dt); return; }
    if (I.consume('dodgeL')) tryDodge(-1); else if (I.consume('dodgeR')) tryDodge(1); else if (I.consume('dodge')) tryDodge(0); // Q sola, E saga; oyun kolu yon cubuguna gore
    const hold = G.settings.cruiseHold;

    if (P.state === 'ground') {
      const sp = F.groundSpeed * (P.aiming ? 0.55 : 1);
      P.vel.x = appr(P.vel.x, wish.x * sp, F.groundAccel, dt); P.vel.z = appr(P.vel.z, wish.z * sp, F.groundAccel, dt);
      if (P.grounded) {
        P.coyote = F.coyote; P.groundT += dt; P.vel.y = 0;
        W.normalAt(P.pos.x, P.pos.z, nrm); if (nrm.y < 0.72) { P.vel.x += nrm.x * 30 * dt; P.vel.z += nrm.z * 30 * dt; }
        if (P.groundT > F.groundDelay) P.pressure += F.groundGain * dt;
        for (const p of W.pois) if ((p.x - P.pos.x) ** 2 + (p.z - P.pos.z) ** 2 < 170 * 170) P.lastPoi = p;
      } else { P.vel.y -= F.gravity * dt; P.coyote -= dt; P.groundT = 0; }
      if (I.consume('jump')) {
        if (P.coyote > 0) { P.vel.y = F.jumpV; P.coyote = 0; P.grounded = false; }
        else if (P.pressure > 1) { setState('hover'); P.vel.y = Math.max(P.vel.y, 0); }
      }
      if (hold ? I.held('cruise') : I.consume('cruise')) toCruise();
      if (wish.lengthSq() > 0.02 || P.aiming || P.firingT > 0) P.yaw = turnYaw(P.yaw, P.aiming || P.firingT > 0 ? cy : Math.atan2(wish.x, wish.z), 12 * dt);
      P.phase += Math.hypot(P.vel.x, P.vel.z) * dt * 1.7;
      if (P.state === 'ground') { P.pos.addScaledVector(P.vel, dt); gy = W.heightAt(P.pos.x, P.pos.z); if (P.pos.y <= gy + 0.02 && P.vel.y <= 0) { P.pos.y = gy; P.grounded = true; } else if (P.pos.y > gy + 0.25) P.grounded = false; else if (P.grounded) P.pos.y = gy; }
    } else if (P.state === 'hover') {
      if (P.pressure <= 0.01) P.gliding = true; else if (P.pressure >= 5) P.gliding = false;
      const big = P.vel.length() > F.hoverSpeed * 1.4, tc = big ? 0.75 : F.hoverAccel, hs = P.gliding ? F.glideSpeed : F.hoverSpeed * (P.aiming ? 0.6 : 1);
      let vy = 0;
      if (P.gliding) vy = -F.glideSink; else if (I.held('jump')) vy = F.hoverUp; else if (I.held('dive')) vy = -F.hoverDown;
      if (I.held('dive') && !P.gliding) { P.diveHold += dt; } else P.diveHold = 0;
      P.vel.x = appr(P.vel.x, wish.x * hs, tc, dt); P.vel.z = appr(P.vel.z, wish.z * hs, tc, dt); P.vel.y = appr(P.vel.y, vy, tc, dt);
      P.thrust = P.gliding ? 0.1 + Math.random() * 0.15 : 0.55 + (vy > 0 ? 0.3 : 0);
      if (!P.gliding) P.pressure -= F.hoverCost * dt;
      P.yaw = turnYaw(P.yaw, cy, F.hoverTurn * Math.PI / 180 * dt);
      P.pos.addScaledVector(P.vel, dt); gy = W.heightAt(P.pos.x, P.pos.z);
      if (P.pos.y <= gy + 0.03) { P.pos.y = gy; W.normalAt(P.pos.x, P.pos.z, nrm); if (nrm.y > 0.7 && P.vel.y <= 0.5) { setState('ground'); P.grounded = true; P.groundT = 0; P.gliding = false; } else collide(nrm, false); }
      if (P.state === 'hover') {
        if (hold ? I.held('cruise') : I.consume('cruise')) toCruise();
        else if ((P.diveHold > F.diveHold || (P.gliding && I.held('dive'))) && P.agl > F.diveMinAgl) { P.dir.copy(cf); P.speed = Math.max(P.vel.length(), 16); setState('dive'); P.gliding = false; }
      }
    } else { // seyir, boost, dalis
      const st = P.state; let turn, target, tc;
      if (st !== 'dive' && I.held('dive')) setState('dive');
      else if (st === 'dive' && !I.held('dive')) setState('cruise');
      else if (st === 'cruise' && I.held('jump') && !P.boostLocked && P.pressure > 0) {
        setState('boost'); G.audio.boost(); G.shake(0.3); G.camKick = 0.08; G.fx.ring(P.center(tmp), 8, 0.45, P.dir, 0x9fd8ff);
        for (let i = 0; i < 24; i++) { const a = Math.random() * 6.28; G.fx.add.add(tmp.x, tmp.y, tmp.z, Math.cos(a) * 9, Math.sin(a) * 9, (Math.random() - 0.5) * 6, 0.4, 0.8, 0.1, 0.5, 0.8, 1, 0.8, 2); }
      } else if (st === 'boost' && (!I.held('jump') || P.pressure <= 0)) setState('cruise');
      want.copy(cf);
      if (P.state === 'dive') {
        const lim = Math.sin(F.diveMinPitch * Math.PI / 180);
        if (want.y > lim) { const h = Math.hypot(want.x, want.z) || 1, c = Math.sqrt(1 - lim * lim); want.set(want.x / h * c, lim, want.z / h * c); }
        turn = F.diveTurn; target = F.diveSpeed; tc = F.diveAccel; P.pressure += F.diveGain * dt; P.thrust = 0.2;
      } else if (P.state === 'boost') { turn = F.boostTurn; target = F.boostSpeed; tc = F.boostAccel; P.pressure -= F.boostCost * dt; P.thrust = 1.8; }
      else { turn = F.cruiseTurn; target = F.cruiseSpeed; tc = F.cruiseAccel; P.pressure -= F.cruiseCost * (P.agl < F.lowAlt ? 0.5 : 1) * dt; P.thrust = 0.9; }
      const y0 = Math.atan2(P.dir.x, P.dir.z);
      turnToward(P.dir, want, turn * Math.PI / 180 * dt);
      let dy = Math.atan2(P.dir.x, P.dir.z) - y0; if (dy > Math.PI) dy -= 6.2832; if (dy < -Math.PI) dy += 6.2832;
      P.bank = appr(P.bank, clamp(-dy / dt * 0.75, -0.785, 0.785), 0.25, dt);
      P.speed = appr(P.speed, target, P.speed > target ? 1.8 : tc, dt);
      P.vel.copy(P.dir).multiplyScalar(P.speed); P.pos.addScaledVector(P.vel, dt);
      gy = W.heightAt(P.pos.x, P.pos.z);
      if (P.pos.y < gy + 0.35) { P.pos.y = gy + 0.35; collide(W.normalAt(P.pos.x, P.pos.z, nrm), true); }
      if (P.flying()) {
        if (P.pressure <= 0) { setState('hover'); P.gliding = true; }
        else if (hold ? !I.held('cruise') : I.consume('cruise')) setState('hover');
      }
    }
    if (P.pressure <= 0) { P.pressure = 0; if (!P.boostLocked) { P.boostLocked = true; G.msg(T.boostLocked, 'warn'); } }
    if (P.boostLocked && P.pressure >= F.boostLock) P.boostLocked = false;

    // dodge itkisi
    if (P.dodgeT > 0) { const s = Math.min(dt, P.dodgeT); P.dodgeT -= dt; P.pos.addScaledVector(P.dodgeVel, s); gy = W.heightAt(P.pos.x, P.pos.z); if (P.pos.y < gy) P.pos.y = gy; }
    // ruzgar sutunu, tavan, kum firtinasi
    const air = P.state !== 'ground' || !P.grounded, w = W.windAt(P.pos.x, P.pos.y, P.pos.z);
    P.inWind = !!w; if (w && air) { P.pos.y += F.windUp * dt; P.pressure += F.windGain * dt; }
    P.ceilingWarn = clamp((P.pos.y - F.ceilingWarn) / (F.ceiling - F.ceilingWarn), 0, 1);
    if (P.pos.y > F.ceiling) { P.pos.y -= (20 + (P.pos.y - F.ceiling) * 3) * dt; if (P.flying() && P.dir.y > 0) { P.dir.y -= 2.5 * dt; P.dir.normalize(); } }
    const ox = Math.max(0, Math.abs(P.pos.x) - F.bound), oz = Math.max(0, Math.abs(P.pos.z) - F.bound);
    P.storm = clamp(Math.max(ox, oz) / F.stormDepth, 0, 1.2);
    if (P.storm > 0) {
      const k = 85 / F.stormDepth * dt; P.pos.x -= Math.sign(P.pos.x) * ox * k; P.pos.z -= Math.sign(P.pos.z) * oz * k;
      if (P.flying()) { tmp.set(-P.pos.x, 0, -P.pos.z).normalize(); turnToward(P.dir, tmp, P.storm * 2.2 * dt); }
    }
    const c = W.hitCyl(P.pos.x, P.pos.y + 1, P.pos.z, 0.6);
    if (c) { let dx = P.pos.x - c.x, dz = P.pos.z - c.z, d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d; P.pos.x = c.x + dx * (c.r + 0.62); P.pos.z = c.z + dz * (c.r + 0.62); collide(nrm.set(dx, 0, dz), P.flying()); }
    P.pressure = clamp(P.pressure, 0, 100);
    P.shieldDelay -= dt; if (P.shieldDelay <= 0 && P.shield < PLAYER.shield) P.shield = Math.min(PLAYER.shield, P.shield + PLAYER.shieldRate * dt);
    P.agl = P.pos.y - W.heightAt(P.pos.x, P.pos.z);
    if (!P.flying()) P.bank = appr(P.bank, 0, 0.2, dt);
    animate(dt);
  };
  function turnYaw(y, to, max) { let d = to - y; while (d > Math.PI) d -= 6.2832; while (d < -Math.PI) d += 6.2832; return y + clamp(d, -max, max); }

  // ----- prosedurel animasyon ve efekt -----
  const J = { hipL: 0, hipR: 0, kneeL: 0, kneeR: 0, shL: 0, shR: 0, shZ: 0, elL: 0, elR: 0, head: 0, thr: 0.3, pitch: 0, roll: 0 };
  let fxAcc = 0;
  function animate(dt) {
    const st = P.state, fl = P.flying(), t = G.time, k = (name, v, tc = 0.12) => { J[name] = appr(J[name], v, tc, dt); };
    let pitch = 0, roll = P.bank, speedH = Math.hypot(P.vel.x, P.vel.z);
    if (fl || st === 'entry') {
      const d = st === 'entry' ? tmp.copy(P.vel).normalize() : P.dir;
      if (Math.hypot(d.x, d.z) > 0.05) P.yaw = Math.atan2(d.x, d.z);
      pitch = (Math.PI / 2 - Math.asin(clamp(d.y, -1, 1))) * 0.93;
      if (st === 'boost') { k('hipL', 0); k('hipR', 0.04); k('kneeL', 0.05); k('kneeR', 0.08); k('shL', 0.12); k('shR', 0.12); k('shZ', 0.06); k('elL', -0.05); k('elR', -0.05); k('head', -1.2); k('thr', 0.02); }
      else if (st === 'cruise') { k('hipL', 0.05); k('hipR', 0.12); k('kneeL', 0.15); k('kneeR', 0.28); k('shL', 0.28); k('shR', 0.28); k('shZ', 0.2); k('elL', -0.2); k('elR', -0.2); k('head', -1.1); k('thr', 0.06); }
      else { k('hipL', 0.1); k('hipR', 0.25); k('kneeL', 0.3); k('kneeR', 0.55); k('shL', 0.35); k('shR', 0.35); k('shZ', 0.55); k('elL', -0.1); k('elR', -0.1); k('head', -0.9); k('thr', 0.5); }
    } else if (st === 'hover') {
      const fy = Math.sin(P.yaw), fz = Math.cos(P.yaw), fv = P.vel.x * fy + P.vel.z * fz, sv = -P.vel.x * fz + P.vel.z * fy;
      pitch = clamp(fv * 0.028, -0.3, 0.42); roll = clamp(sv * 0.03, -0.35, 0.35);
      const b = Math.sin(t * 2.1) * 0.05;
      k('hipL', -0.28 + b); k('hipR', 0.08 - b); k('kneeL', 0.75); k('kneeR', 0.38); k('shL', 0.12); k('shZ', 0.24); k('elL', -0.5); k('head', -pitch * 0.6); k('thr', 0.12 - clamp(fv * 0.03, -0.3, 0.4));
      if (P.aiming || P.firingT > 0) { k('shR', -(Math.PI / 2 + G.cam.pitch) + pitch, 0.05); k('elR', -0.05 - P.recoil * 0.2, 0.04); } else { k('shR', 0.12); k('elR', -0.5); }
    } else if (st === 'dead') { pitch = J.pitch + dt * 5; roll = J.roll + dt * 3; k('hipL', 0.4); k('hipR', -0.3); k('kneeL', 0.9); k('kneeR', 0.4); k('shL', -0.8); k('shR', 0.6); k('shZ', 0.7); }
    else {
      const run = clamp(speedH / F.groundSpeed, 0, 1), s = Math.sin(P.phase), air = !P.grounded;
      pitch = run * 0.14;
      if (air) { k('hipL', -0.4); k('hipR', 0.15); k('kneeL', 0.8); k('kneeR', 0.3); } else { k('hipL', -s * 0.8 * run, 0.05); k('hipR', s * 0.8 * run, 0.05); k('kneeL', Math.max(0, Math.sin(P.phase + 1.2)) * 1.1 * run, 0.05); k('kneeR', Math.max(0, Math.sin(P.phase + 1.2 + Math.PI)) * 1.1 * run, 0.05); }
      k('shL', s * 0.55 * run, 0.06); k('shZ', 0.08); k('elL', -0.25 - run * 0.5); k('head', 0); k('thr', 0.45);
      if (P.aiming || P.firingT > 0) { k('shR', -(Math.PI / 2 + G.cam.pitch) + pitch, 0.05); k('elR', -0.05 - P.recoil * 0.2, 0.04); } else { k('shR', -s * 0.55 * run, 0.06); k('elR', -0.25 - run * 0.5); }
      A.tilt.position.y = 1.07 + (air ? 0 : Math.abs(Math.cos(P.phase)) * 0.05 * run);
    }
    if (st !== 'dead') { J.pitch = appr(J.pitch, pitch, 0.18, dt); J.roll = appr(J.roll, roll, 0.14, dt); } else { J.pitch = pitch; J.roll = roll; }
    let spin = 0; if (P.dodgeT > 0 && P.rollAnim) { const u = 1 - P.dodgeT / P.dodgeDur; spin = P.rollAnim * 6.2832 * u * u * (3 - 2 * u); }
    A.root.position.copy(P.pos); A.root.rotation.y = P.yaw;
    A.tilt.rotation.x = J.pitch; A.tilt.rotation.z = J.roll + spin;
    A.LL.hip.rotation.x = J.hipL; A.RL.hip.rotation.x = J.hipR; A.LL.knee.rotation.x = J.kneeL; A.RL.knee.rotation.x = J.kneeR;
    A.L.sh.rotation.x = J.shL; A.R.sh.rotation.x = J.shR; A.L.sh.rotation.z = J.shZ; A.R.sh.rotation.z = -J.shZ; A.L.el.rotation.x = J.elL; A.R.el.rotation.x = J.elR;
    A.head.rotation.x = J.head; A.tl.g.rotation.x = A.tr.g.rotation.x = A.rig ? J.thr * 0.5 : J.thr;
    const th = st === 'dead' ? 0 : P.thrust, fs = th * (0.85 + Math.random() * 0.3);
    for (const q of [A.tl, A.tr]) { q.flame.scale.set(1 + th * 0.25, Math.max(0.001, fs), 1 + th * 0.25); q.inner.scale.set(0.5, Math.max(0.001, fs * 0.6), 0.5); q.flame.visible = q.inner.visible = th > 0.02; }
    const pf = P.pressure / 100; // kask isigi basinca bagli; gogus boostta parlar, hasarda soner
    A.eyeM.emissiveIntensity = st === 'dead' ? 0 : pf > 0.25 ? 3 + pf * 2 : (Math.random() < 0.3 ? 0.4 : 3);
    A.coreM.emissiveIntensity = (st === 'boost' ? 7 : 2.5) * (0.3 + 0.7 * P.armor / PLAYER.armor) * (st === 'dead' ? 0 : 1);
    A.lineM.emissiveIntensity = A.coreM.emissiveIntensity * 0.7;
    const rig = A.rig;
    if (rig) { // iskelet animasyonu: duruma gore klip sec, yumusak gecis yap
      const run = clamp(speedH / F.groundSpeed, 0, 1), shoot = P.firingT > 0;
      let n = 'Idle_Gun', ts = 1, hold = -1;
      P.hurtT = (P.hurtT || 0) - dt;
      if (st === 'dead') n = 'Death';
      else if (fl || st === 'entry') { n = FRAMES[st][0]; ts = 0; hold = FRAMES[st][1]; }
      else if (P.hurtT > 0 && (st === 'ground' || st === 'hover')) n = 'HitRecieve';
      else if (st === 'ground' && P.grounded && G.round && G.round.hold > 0) n = 'Interact';
      else if (st === 'ground' && P.grounded && run > 0.15) { n = shoot ? 'Run_Shoot' : 'Run'; ts = 0.7 + run * 0.5; }
      else if (shoot) n = 'Idle_Gun_Shoot'; else if (P.aiming) n = 'Idle_Gun_Pointing';
      else if (st === 'hover' || (st === 'ground' && !P.grounded)) { n = FRAMES.hover[0]; ts = 0; hold = FRAMES.hover[1]; }
      const key = hold >= 0 ? n + '@' + st : n; if (hold >= 0 && !rig.acts[key]) rig.acts[key] = rig.mixer.clipAction(rig.acts[n].getClip().clone()); // dondurulmus kare icin ayri eylem
      const a = rig.acts[key] || rig.acts.Idle;
      if (rig.cur !== a) { a.reset().setEffectiveWeight(1).play(); if (rig.cur) rig.cur.crossFadeTo(a, n === 'Idle_Gun_Shoot' || n === 'Run_Shoot' ? 0.06 : 0.18, false); rig.cur = a; }
      a.timeScale = ts; if (hold >= 0) a.time = hold + Math.sin(t * 1.3) * 0.05; rig.mixer.update(dt);
      // duruma ozel durus: klibin ustune kemik acilari eklenir (ucus, boost, asili kalma)
      const w = rig.w, flyOn = fl || st === 'entry';
      w.fly = appr(w.fly, flyOn ? 1 : 0, 0.22, dt); w.boost = appr(w.boost, st === 'boost' || st === 'dive' ? 1 : 0, 0.25, dt); w.hover = appr(w.hover, st === 'hover' ? 1 : 0, 0.25, dt);
      const sway = Math.sin(t * 2.3) * 0.06, lean = P.dodgeT > 0 && !P.rollAnim ? (P.lean || 0) * Math.sin((1 - P.dodgeT / P.dodgeDur) * Math.PI) : 0;
      for (const n of POSE_BONES) { const b = rig.B[n]; if (!b) continue; const f = POSES.fly[n], bo = POSES.boost[n], h = POSES.hover[n];
        let x = 0, y = 0, z = 0;
        if (f) { x += f[0] * w.fly; y += f[1] * w.fly; z += f[2] * w.fly; } if (bo) { x += bo[0] * w.boost; y += bo[1] * w.boost; z += bo[2] * w.boost; } if (h) { x += h[0] * w.hover; y += h[1] * w.hover; z += h[2] * w.hover; }
        if (n.startsWith('LowerLeg')) x += sway * (w.fly + w.hover) * (n.endsWith('L') ? 1 : -1);
        if (x || y || z) { pe.set(x, y, z); b.quaternion.multiply(pq.setFromEuler(pe)); } }
      if (lean) A.tilt.rotation.z += -lean * 0.5;
      if (A.gun) { // tufek: ucusta gizli, ateste geri teper, sarjorde egilir, namlu alevi parlar
        A.gun.visible = !(fl || st === 'entry'); const gs = A.gun.scale.x, rel = G.combat && G.combat.reloadT > 0 ? Math.sin(Math.min(1, G.combat.reloadT) * Math.PI) : 0;
        A.gun.position.set(0, -P.recoil * 0.035 * gs, 0); A.gun.rotation.set(-Math.PI / 2 - P.recoil * 0.06, 0, rel * 0.9);
        P.flashT = (P.flashT || 0) - dt; A.flash.visible = P.flashT > 0 && A.gun.visible;
        if (A.flash.visible) { const k = Math.min(1, P.flashT / 0.05), k2 = k * k; A.flash.parent.getWorldQuaternion(pq).invert(); A.flash.quaternion.copy(pq).multiply(G.camera.quaternion); A.flash.rotateZ(Math.random() * Math.PI);
          A.flash.material.uniforms.uStrength.value = 0.5 + k2; A.flash.scale.setScalar((G.combat.weapon === 'launcher' ? 1.5 : 0.95) * (0.7 + k2 * 0.5)); }
      }
      A.tilt.position.y = 1.07;
    }
    A.root.updateMatrixWorld(true);
    // itici parcaciklari, toz ve su spreyi
    fxAcc += dt;
    if (fxAcc > 0.016) {
      fxAcc = 0;
      if (th > 0.5 && fl) for (const q of [A.tl, A.tr]) { q.tip.getWorldPosition(tmp); const b = st === 'boost'; G.fx.add.add(tmp.x, tmp.y, tmp.z, -P.vel.x * 0.15, -P.vel.y * 0.15, -P.vel.z * 0.15, b ? 0.45 : 0.22, b ? 0.6 : 0.4, 0.05, 0.35, 0.65, 1, b ? 0.8 : 0.5, 1); }
      if (th > 0.3 && P.agl < 6 && st !== 'ground') { const wy = W.waterAt(P.pos.x, P.pos.z), gy = P.pos.y - P.agl; G.fx.dust(P.pos.x, Math.max(wy, gy), P.pos.z, 1 + th * 0.5, wy > gy); }
      if (st === 'entry' && P.pos.y > 1500) for (let i = 0; i < 2; i++) G.fx.add.add(P.pos.x + (Math.random() - 0.5), P.pos.y, P.pos.z + (Math.random() - 0.5), (Math.random() - 0.5) * 6, 40, (Math.random() - 0.5) * 6, 0.5, 1.6, 0.3, 1, 0.5, 0.2, 0.7, 0.5);
    }
  }
  P.animate = animate;
  return P;
}
