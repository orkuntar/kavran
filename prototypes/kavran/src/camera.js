// KAVRAN - kamera: omuz arkasi takip, duruma gore uzaklik ve gorus acisi, carpisma, sarsinti, yatis
import * as THREE from 'three';
import { tune } from '../config.js';
import { clamp, lerp } from './terrain.js';

// duruma gore: uzaklik, gorus acisi, pivot yuksekligi
const VIEWS = {
  ground: { dist: 3.4, fov: 72, height: 1.65 }, hover: { dist: 4.6, fov: 78, height: 1.6 }, glide: { dist: 5.2, fov: 80, height: 1.4 },
  cruise: { dist: 6.2, fov: 88, height: 1.2 }, boost: { dist: 7.4, fov: 100, height: 1.2 }, dive: { dist: 6.8, fov: 96, height: 1.2 },
  entry: { dist: 9, fov: 92, height: 1.2 }, dead: { dist: 7, fov: 72, height: 1.2 }, aim: { dist: 1.9, fov: 50, height: 1.6 },
};
const MAX_PITCH = 1.45;

export function createCameraRig(G) {
  const cam = G.camera;
  const R = { yaw: Math.PI, pitch: -0.15, dist: 4, fov: 75, height: 1.6, side: 0.6, shoulder: 1, trauma: 0, roll: 0, kickPitch: 0 };
  const dir = new THREE.Vector3(), right = new THREE.Vector3(), pivot = new THREE.Vector3(), back = new THREE.Vector3(), pos = new THREE.Vector3();

  R.forward = (out) => out.set(Math.sin(R.yaw) * Math.cos(R.pitch), Math.sin(R.pitch), Math.cos(R.yaw) * Math.cos(R.pitch));
  R.flat = (out) => out.set(Math.sin(R.yaw), 0, Math.cos(R.yaw));
  R.right = (out) => out.set(-Math.cos(R.yaw), 0, Math.sin(R.yaw));
  R.shake = (amount) => { if (G.settings.shake) R.trauma = Math.min(1, R.trauma + amount * tune.camShake); };
  R.kick = (pitch, yaw = 0) => { R.pitch = clamp(R.pitch + pitch, -MAX_PITCH, MAX_PITCH); R.yaw += yaw; };
  R.look = (yaw, pitch) => { R.yaw = yaw; R.pitch = clamp(pitch, -MAX_PITCH, MAX_PITCH); };

  R.update = (dt) => {
    const P = G.player, I = G.input;
    // fare
    const sens = tune.mouseSens * G.settings.sens * (P.aiming ? 0.55 : 1);
    R.yaw -= I.lookX * sens; R.pitch = clamp(R.pitch - I.lookY * sens * (G.settings.invertY ? -1 : 1), -MAX_PITCH, MAX_PITCH);
    I.lookX = 0; I.lookY = 0;
    if (I.take('shoulder')) R.shoulder = -R.shoulder;

    const flying = P.flying(), view = P.aiming && !flying ? VIEWS.aim : VIEWS[P.state] || VIEWS.ground;
    const k = 1 - Math.exp(-dt * (view === VIEWS.aim ? 14 : 5));
    R.dist = lerp(R.dist, view.dist, k); R.height = lerp(R.height, view.height, k);
    R.fov = lerp(R.fov, view.fov + (flying ? clamp((P.speed - tune.cruiseSpeed) * 0.16, -4, 20) : 0), 1 - Math.exp(-dt * 4));
    const sideGoal = flying || P.state === 'dead' || P.state === 'entry' ? 0 : (P.aiming ? tune.camSide + 0.15 : tune.camSide) * R.shoulder;
    R.side = lerp(R.side, sideGoal, 1 - Math.exp(-dt * 7));
    R.roll = lerp(R.roll, flying ? -P.bank * tune.camBank * Math.PI / 180 : 0, 1 - Math.exp(-dt * 5));

    R.forward(dir); R.right(right);
    pivot.copy(P.pos); pivot.y += R.height; pivot.addScaledVector(right, R.side);
    // araziye ve yapilara girmemek icin kamera kolunu kisalt
    back.copy(dir).negate();
    let d = R.dist;
    const hit = G.terrain.rayHit(pivot, back, R.dist + 0.6);
    if (hit >= 0) d = Math.max(0.6, hit - 0.4);
    pos.copy(pivot).addScaledVector(back, d);
    const floor = G.terrain.groundAt(pos.x, pos.z) + 0.5; if (pos.y < floor) pos.y = floor;

    // sarsinti
    R.trauma = Math.max(0, R.trauma - dt * 1.6);
    const s = R.trauma * R.trauma, t = G.time * 31;
    cam.position.copy(pos);
    cam.rotation.set(R.pitch + s * 0.05 * Math.sin(t * 1.3), R.yaw + Math.PI + s * 0.05 * Math.sin(t * 1.7 + 2), R.roll + s * 0.04 * Math.sin(t * 2.1 + 4), 'YXZ');
    if (Math.abs(cam.fov - R.fov) > 0.05) { cam.fov = R.fov; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
  };

  // menude ve figur sahnesinde sabit bakis
  R.frame = (from, to, fov = 60) => { cam.position.copy(from); cam.lookAt(to); if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); } cam.updateMatrixWorld(); };
  return R;
}
