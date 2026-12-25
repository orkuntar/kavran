// KAVRAN - zirh: iskeletli model, sirt iticileri, tufek, namlu alevi ve duruma gore animasyon
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { subdivide } from './subdivide.js';
import { lerp } from './terrain.js';

const V3 = THREE.Vector3;
const HEIGHT = 1.86, PIVOT = 1.0, PACK_Y = -0.16; // boy ve ucusta donme merkezi (ayak ustu)
const COLORS = { rust: 0x7d452f, dark: 0x23272c, bone: 0x9c968a, ice: 0x8fdcff };
// ucus duruslari: modelin yuruyus klibinden dondurulmus kareler (bacak kemikleri elle dondurulemez)
const ROLL_RATE = 3.6; // takla klibi dodge suresine sigsin
const FLIGHT_FRAMES = { cruise: 0.2, boost: 0.9, dive: 0.55, glide: 1.2, entry: 0.55, hover: 1.2 };

export function createArmor(G, assets, subdivLevels) {
  // zirh golgelendiricisi: bakis acisina gore kenar isigi (enerji arttikca guclenir) ve darbe parlamasi
  const fxU = { uRim: { value: 0.5 }, uFlash: { value: 0 }, uRimColor: { value: new THREE.Color(0.35, 0.95, 1.7) } };
  const std = (color, rough, metal) => {
    const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, fxU);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uRim, uFlash; uniform vec3 uRimColor;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  float kvRim = pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 3.2);\n  totalEmissiveRadiance += uRimColor * kvRim * uRim + vec3(1.0, 0.75, 0.55) * uFlash * (0.25 + kvRim);');
    };
    return m;
  };
  const mats = { rust: std(COLORS.rust, 0.45, 0.8), dark: std(COLORS.dark, 0.4, 0.9), bone: std(COLORS.bone, 0.55, 0.35) };
  const visor = new THREE.MeshStandardMaterial({ color: 0x0c1a22, emissive: COLORS.ice, emissiveIntensity: 1.6, roughness: 0.2, metalness: 0.6 });
  const glow = new THREE.MeshBasicMaterial({ color: COLORS.ice, toneMapped: false });
  // itici alevi: akan gurultu, sok elmaslari, uca dogru sonen parlak cekirdek
  const flameMat = new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uPower: { value: 0 } }, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false, side: THREE.DoubleSide, fog: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uTime, uPower; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main(){ float along = 1.0 - vUv.y; float flow = n(vec2(vUv.x * 8.0, along * 5.0 - uTime * 9.0));
        float diamonds = 0.6 + 0.4 * sin(along * 26.0 - uTime * 30.0); float body = pow(vUv.y, 1.3) * (0.55 + flow * 0.7) * diamonds;
        vec3 c = mix(vec3(0.15, 0.55, 2.2), vec3(1.6, 2.2, 2.6), pow(vUv.y, 3.0));
        gl_FragColor = vec4(c * body * (0.3 + uPower * 0.45), 1.0); }` });
  const wingMat = new THREE.MeshStandardMaterial({ color: COLORS.dark, roughness: 0.35, metalness: 0.9, side: THREE.DoubleSide });

  const A = { group: new THREE.Group(), tris: [0, 0] };
  const tilt = new THREE.Group(); tilt.position.y = PIVOT; A.group.add(tilt);

  // ----- model -----
  const src = assets.models.armor, model = cloneSkinned(src.scene), k = HEIGHT * src.unit;
  model.scale.setScalar(k); model.position.y = -PIVOT - src.minY * k;
  const byName = { Swat: mats.rust, Swat_Black: mats.dark, Skin: mats.bone, Visor: visor };
  model.traverse((c) => {
    if (!c.isMesh) return;
    c.castShadow = true; c.frustumCulled = false; c.material = byName[c.material.name] || mats.dark;
    A.tris[0] += (c.geometry.index ? c.geometry.index.count : c.geometry.attributes.position.count) / 3;
    if (subdivLevels > 0) c.geometry = subdivide(c.geometry, subdivLevels); // poligon artirma
    A.tris[1] += (c.geometry.index ? c.geometry.index.count : c.geometry.attributes.position.count) / 3;
  });
  tilt.add(model); A.group.updateMatrixWorld(true);

  const bone = (n) => model.getObjectByName(n) || model.getObjectByName(n.replace('.', ''));
  const attach = (b, child) => { const s = new V3(); b.getWorldScale(s); child.scale.setScalar(1 / s.x); b.add(child); return child; };
  const mesh = (geo, mat, x, y, z, parent) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };

  // ----- sirt paketi, cekirdek ve iki itici -----
  const pack = new THREE.Group(); pack.position.y = PACK_Y; // paket kurek kemigi hizasinda durur; basi arkadan kapatmaz
  attach(bone('Chest'), new THREE.Group()).add(pack);
  mesh(new THREE.BoxGeometry(0.3, 0.34, 0.12), mats.dark, 0, 0.1, -0.17, pack);
  mesh(new THREE.BoxGeometry(0.22, 0.07, 0.04), mats.rust, 0, 0.22, -0.24, pack);
  const core = mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 6), glow, 0, 0.1, -0.24, pack); core.rotation.x = Math.PI / 2; core.castShadow = false;
  A.pod = mesh(new THREE.BoxGeometry(0.1, 0.09, 0.18), mats.dark, 0.21, 0.2, -0.12, pack);
  const thrusters = [];
  for (const side of [1, -1]) {
    const t = new THREE.Group(); t.position.set(side * 0.13, 0.14, -0.25); t.rotation.z = side * 0.1; pack.add(t);
    mesh(new THREE.CylinderGeometry(0.05, 0.062, 0.4, 14), mats.rust, 0, -0.12, 0, t);
    mesh(new THREE.CylinderGeometry(0.056, 0.05, 0.06, 14), mats.bone, 0, 0.1, 0, t);
    mesh(new THREE.CylinderGeometry(0.055, 0.08, 0.1, 14, 1, true), mats.dark, 0, -0.36, 0, t);
    const flame = mesh(new THREE.CylinderGeometry(0.06, 0.004, 1, 14, 6, true).translate(0, -0.5, 0), flameMat, 0, -0.4, 0, t); flame.castShadow = false;
    const inner = mesh(new THREE.CylinderGeometry(0.03, 0.002, 1, 8, 1, true).translate(0, -0.5, 0), glow, 0, -0.4, 0, t); inner.castShadow = false;
    const tip = new THREE.Object3D(); tip.position.y = -0.5; t.add(tip);
    thrusters.push({ flame, inner, tip });
  }
  // ----- acilir kanatlar: yerde sirta katli, ucusta iki yana acilir; uclarindan iz cikar -----
  const wings = [];
  {
    const shape = new THREE.Shape(); shape.moveTo(0, -0.1); shape.lineTo(0.5, -0.07); shape.lineTo(1.05, 0.0); shape.lineTo(1.02, 0.03); shape.lineTo(0.45, 0.07); shape.lineTo(0, 0.12); shape.closePath();
    const blade = new THREE.ExtrudeGeometry(shape, { depth: 0.022, bevelEnabled: false }).translate(0, 0, -0.011);
    const edge = new THREE.BoxGeometry(1.0, 0.012, 0.03).translate(0.52, 0, 0);
    for (const side of [1, -1]) {
      const pivot = new THREE.Group(); pivot.position.set(side * 0.15, 0.2, -0.2); pack.add(pivot);
      const w = new THREE.Group(); w.scale.x = side; pivot.add(w);
      const m = mesh(blade, wingMat, 0, 0, 0, w); m.rotation.x = Math.PI / 2; // kanat yuzeyi yatay
      const e = mesh(edge, glow, 0, 0, 0.1, w); e.rotation.y = -0.08; e.castShadow = false;
      const small = mesh(blade, wingMat, 0, -0.03, -0.06, w); small.rotation.x = Math.PI / 2; small.scale.set(0.55, 0.7, 1); small.rotation.z = -0.5;
      const tip = new THREE.Object3D(); tip.position.set(1.03, 0, 0.02); w.add(tip);
      wings.push({ pivot, side, tip });
    }
  }
  // gogus cekirdegi
  { const c = mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.02, 6), glow, 0, 0.12, 0.125, pack); c.rotation.x = Math.PI / 2; c.castShadow = false; }
  // ----- omuz zirhlari ve antenler -----
  for (const side of ['L', 'R']) {
    const b = bone('UpperArm.' + side); if (!b) continue;
    const pad = mesh(new THREE.SphereGeometry(0.092, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), mats.bone, 0, 0.03, 0, attach(b, new THREE.Group())); pad.scale.set(1.15, 1.25, 1.15);
  }
  const headGroup = attach(bone('Head'), new THREE.Group());
  for (const side of [-1, 1]) { const an = mesh(new THREE.CylinderGeometry(0.006, 0.011, 0.4, 6), mats.dark, side * 0.13, 0.3, -0.08, headGroup); an.rotation.set(-0.3, 0, -side * 0.2); }

  // ----- tufek: sag el; namlu ucu ve alev -----
  const gun = attach(bone('Wrist.R'), new THREE.Group()); gun.rotation.x = -Math.PI / 2;
  {
    const rs = assets.models.rifle, rifle = rs.scene.clone(true), size = rs.box.getSize(new V3()), center = rs.box.getCenter(new V3()), rk = 0.78 / Math.max(size.x, size.y, size.z);
    const rm = { Main: mats.rust, White: mats.bone };
    rifle.traverse((c) => { if (c.isMesh) { c.castShadow = true; c.material = rm[c.material.name] || mats.dark; } });
    rifle.position.sub(center);
    const inner = new THREE.Group(); inner.add(rifle); inner.scale.setScalar(rk); inner.rotation.y = -Math.PI / 2; inner.position.set(0, 0.03, 0.16); gun.add(inner);
  }
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, 0.05, 0.57); gun.add(muzzle);
  // yildiz bicimli, kameraya donuk namlu alevi (SoldierThirdPersonThreeJS, MIT, GunFX.js golgelendiricisinden uyarlama)
  const flash = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(0xbfe4ff) }, uStrength: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 uColor; uniform float uStrength; varying vec2 vUv;
      void main(){ vec2 p = vUv * 2.0 - 1.0; float core = pow(max(0.0, 1.0 - length(p)), 2.6);
        float star = pow(max(0.0, 1.0 - abs(p.y) * 3.2), 8.0) * max(0.0, 1.0 - abs(p.x)) + pow(max(0.0, 1.0 - abs(p.x) * 3.2), 8.0) * max(0.0, 1.0 - abs(p.y));
        gl_FragColor = vec4(uColor * (core * 2.4 + star * 1.6) * uStrength, 1.0); }`,
    blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false, fog: false }));
  flash.frustumCulled = false; flash.visible = false; muzzle.add(flash);

  // ----- animasyon -----
  const mixer = new THREE.AnimationMixer(model), actions = {};
  for (const clip of src.animations) {
    const name = clip.name.split('|').pop();
    clip.tracks = clip.tracks.filter((t) => !/^Root\.position/.test(t.name)); // kok hareketi oyun kodundadir
    actions[name] = mixer.clipAction(clip);
  }
  for (const n of ['Death', 'Roll', 'Kick_Right']) if (actions[n]) { actions[n].setLoop(THREE.LoopOnce); actions[n].clampWhenFinished = true; }
  let current = null, currentKey = '';
  function play(name, fade, timeScale = 1, freezeAt = -1, restart = false) {
    const once = name === 'Roll' || name === 'Kick_Right';
    const key = name + (freezeAt >= 0 ? '@' + freezeAt : '');
    const action = actions[name] || actions.Idle_Gun || actions.Idle;
    if (key !== currentKey || (once && !action.isRunning() && restart)) {
      action.reset().setEffectiveWeight(1).play();
      if (current && current !== action) current.crossFadeTo(action, fade, false);
      current = action; currentKey = key;
    }
    action.timeScale = freezeAt >= 0 ? 0 : timeScale;
    if (freezeAt >= 0) action.time = freezeAt + Math.sin(G.time * 1.3) * 0.04;
  }
  const headBone = bone('Head'), neckBone = bone('Neck'), torsoBone = bone('Torso');
  const qa = new THREE.Quaternion(), ea = new THREE.Euler();
  let flightBlend = 0, lean = 0, aimPitch = 0, rollTurn = 0, armBlend = 0;
  const arms = [[bone('UpperArm.L'), 1], [bone('UpperArm.R'), -1]].filter((a) => a[0]);
  const POSE = A.POSE = { cruise: { x: 0, y: 1.0 }, boost: { x: -0.15, y: 1.2 }, dive: { x: 1.0, y: 0.35 }, glide: { x: 0.3, y: 0.5 }, entry: { x: 0.2, y: 0.8 } }, armNow = { x: 0, y: 1 }; // ucus kol durusu (radyan): seyirde govdeye yapisik, dalista one uzanir
  // kemigi kendi X ekseninde elle dondurur; klipte izi olmayan kemikte birikmesin diye kaydedilir
  const fkDone = [], fkPool = [];
  function fk(b, x, y = 0, z = 0) { if (!b) return; const q = fkPool.pop() || new THREE.Quaternion(); q.setFromEuler(ea.set(x, y, z)); b.quaternion.multiply(q); fkDone.push({ bone: b, q }); }

  A.muzzle = (out) => muzzle.getWorldPosition(out);
  A.podPos = (out) => A.pod.getWorldPosition(out);
  A.thrusterPos = (i, out) => thrusters[i].tip.getWorldPosition(out);
  A.wingTip = (i, out) => wings[i].tip.getWorldPosition(out);
  let wingOpen = 0, landK = 0, wasAir = false, sway = 0;

  A.update = (dt) => {
    const P = G.player, st = P.state, flying = P.flying() || st === 'entry';
    A.group.visible = !(st === 'dead' && P.deadT < 0.9 * 1.8);
    A.group.position.copy(P.pos);
    // yerde dodge: govde kacis yonune doner ve takla atar
    const rolling = P.dodgeT > 0 && !flying && st !== 'hover';
    rollTurn = lerp(rollTurn, rolling ? -P.dodgeSide * Math.PI / 2 : 0, 1 - Math.exp(-dt * (rolling ? 30 : 14)));
    A.group.rotation.y = P.yaw + rollTurn;

    // govde: ucusta yatay, asiliyken hafif egik
    flightBlend = lerp(flightBlend, flying ? 1 : 0, 1 - Math.exp(-dt * 7));
    const pitch = Math.asin(Math.max(-1, Math.min(1, P.dir.y)));
    const hoverLean = st === 'hover' ? Math.min(0.3, P.moving * 0.25) : 0;
    lean = lerp(lean, P.dodgeT > 0 && st === 'hover' ? -P.dodgeSide * 0.6 : 0, 1 - Math.exp(-dt * 12));
    // ikincil hareket: seyirde hafif salinim, boostta titresim, asiliyken yukari asagi suzulme, inis ezilmesi
    sway = lerp(sway, st === 'boost' ? (Math.random() - 0.5) * 0.05 : flying ? Math.sin(G.time * 1.7) * 0.05 : 0, 1 - Math.exp(-dt * 10));
    if (P.grounded && wasAir && P.airTime > 0.3) landK = 1;
    wasAir = !P.grounded; landK = Math.max(0, landK - dt * 5);
    const squash = Math.sin(landK * Math.PI) * 0.16, stretch = st === 'boost' ? Math.min(1, P.stateTime * 6) * 0.05 : 0;
    tilt.scale.set(1 + squash * 0.5, 1 - squash + stretch, 1 + squash * 0.5);
    tilt.position.y = PIVOT - squash * 0.6 + (st === 'hover' ? Math.sin(G.time * 2.3) * 0.06 : 0);
    tilt.rotation.set((Math.PI / 2 - pitch) * flightBlend + hoverLean, flying ? -P.bank * 1.15 - P.roll * Math.PI * 2 + sway : 0, flying ? 0 : lean + (st === 'hover' ? Math.sin(G.time * 1.4) * 0.03 : 0), 'XYZ');

    // klip secimi
    const run = P.moving, shooting = P.firing > 0;
    if (st === 'dead') play('Death', 0.1);
    else if (st === 'boost' || st === 'dive') play('Idle', 0.3, 1, 0.1); // hizlanirken bacaklar bitisik, govde ok gibi
    else if (flying) play('Walk', 0.35, 1, FLIGHT_FRAMES[st] ?? 0.2);
    else if (rolling) play('Roll', 0.05, ROLL_RATE);
    else if (P.meleeT > 0) play('Kick_Right', 0.06, 1.9);
    else if (st === 'hover') play('Idle_Gun_Pointing', 0.25, 0.6); // asiliyken silah hazir, govde egik
    else if (!P.grounded) play('Run', 0.2, 1, P.vel.y > 0 ? 0.2 : 0.55); // ziplama ve dusus: kosu klibinden kareler
    else if (P.hurt > 0) play('HitRecieve', 0.06);
    else if (P.interacting) play('Interact', 0.15);
    else if (run > 0.15) { // kosu yonune gore klip: ileri, geri, sola, saga
      const mx = G.input.moveX, mz = G.input.moveZ, rate = 0.6 + run * 0.55;
      if (Math.abs(mx) > Math.abs(mz)) play(mx > 0 ? 'Run_Right' : 'Run_Left', 0.18, rate);
      else if (mz < 0) play('Run_Back', 0.18, rate);
      else play(shooting || P.aiming ? 'Run_Shoot' : 'Run', 0.15, rate);
    }
    else if (shooting) play('Idle_Gun_Shoot', 0.06);
    else play('Idle_Gun_Pointing', 0.2); // silah hep hazir
    for (const f of fkDone) { f.bone.quaternion.multiply(f.q.invert()); fkPool.push(f.q); } fkDone.length = 0; // gecen karenin elle donuslerini geri al
    mixer.update(dt);

    // govde bakisa gore one arkaya egilir: silah nisangahi izler
    aimPitch = lerp(aimPitch, flying || st === 'dead' ? 0 : G.rig.pitch, 1 - Math.exp(-dt * 12));
    if (torsoBone && Math.abs(aimPitch) > 0.005) {
      fk(torsoBone, -aimPitch * 0.55); fk(headBone, -aimPitch * 0.3);
    }

    // ucusta kollar geriye, govdeye dogru toplanir; boostta daha siki, dalista one uzanir
    armBlend = lerp(armBlend, flying ? 1 : 0, 1 - Math.exp(-dt * 6));
    if (armBlend > 0.01) {
      const goal = POSE[st] || POSE.cruise, k = 1 - Math.exp(-dt * 5), w = armBlend;
      armNow.x = lerp(armNow.x, goal.x, k); armNow.y = lerp(armNow.y, goal.y, k);
      for (const [b, side] of arms) fk(b, armNow.x * w, armNow.y * side * w, 0);
    }
    // bas: ucarken ileri bakar
    if (flightBlend > 0.01) {
      fk(torsoBone, -0.16 * flightBlend, 0, P.bank * 0.22 * flightBlend); // sirt hafif kavisli, donuse dogru burulur
      fk(headBone, -0.9 * flightBlend, 0, P.bank * 0.35 * flightBlend); fk(neckBone, -0.3 * flightBlend);
    }

    // tufek: ucusta gizli, ateste geri teper, sarjorde egilir
    gun.visible = !flying && st !== 'dead';
    const reloading = G.weapons.reloadT > 0 ? Math.sin(Math.min(1, G.weapons.reloadT) * Math.PI) : 0;
    gun.rotation.set(-Math.PI / 2 - P.recoil * 0.06, 0, reloading * 0.9);
    flash.visible = P.flash > 0 && gun.visible;
    if (flash.visible) {
      const s = Math.min(1, P.flash / 0.05);
      muzzle.getWorldQuaternion(qa).invert(); flash.quaternion.copy(qa).multiply(G.camera.quaternion); flash.rotateZ(Math.random() * Math.PI);
      flash.material.uniforms.uStrength.value = 0.35 + s * s * 0.5; flash.scale.setScalar((G.weapons.current === 'bomb' ? 0.8 : 0.5) * (0.7 + s * s * 0.5));
    }

    // itici alevleri
    const flick = 0.85 + Math.random() * 0.3, len = P.thrust * (st === 'boost' ? 1.5 : 0.9) * flick;
    for (const t of thrusters) {
      t.flame.visible = t.inner.visible = P.thrust > 0.03;
      t.flame.scale.set(1 + P.thrust * 0.6, Math.max(0.01, len), 1 + P.thrust * 0.6); t.inner.scale.set(1, Math.max(0.01, len * 0.6), 1);
    }
    flameMat.uniforms.uTime.value = G.time; flameMat.uniforms.uPower.value = P.thrust * (st === 'boost' ? 1.6 : 1);
    // kanatlar: ucusta acilir, boostta geriye suzulur
    wingOpen = lerp(wingOpen, flying ? 1 : st === 'hover' ? 0.45 : 0, 1 - Math.exp(-dt * 7));
    const sweepBack = st === 'boost' || st === 'dive' ? 0.75 : 0.25;
    for (const w of wings) { w.pivot.rotation.z = w.side * lerp(-1.42, 0.06, wingOpen); w.pivot.rotation.y = w.side * lerp(0, sweepBack, wingOpen) ; w.pivot.scale.setScalar(0.55 + wingOpen * 0.45); }
    // kenar isigi: basincla nefes alir, boostta parlar; darbede zirh parlar
    fxU.uRim.value = lerp(fxU.uRim.value, 0.35 + P.pressure / 100 * 0.35 + (st === 'boost' ? 0.9 : 0) + Math.sin(G.time * 2.4) * 0.08, 1 - Math.exp(-dt * 6));
    fxU.uFlash.value = Math.max(0, P.hurt) * 2.2;
    visor.emissiveIntensity = 1.4 + Math.sin(G.time * 2) * 0.2;
  };

  // figur sahnesi icin: sabit durus
  A.pose = (x, y, z, yaw) => { A.group.position.set(x, y, z); A.group.rotation.y = yaw; tilt.rotation.set(0, 0, 0); play('Idle_Gun', 0); mixer.update(0.016); };
  return A;
}
