// KAVRAN - gok: fiziksel gokyuzu ve bulutlar, gunes isigi ve golgesi, ortam aydinlatmasi, pus
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';

export const SUN_DIR = new THREE.Vector3(-0.62, 0.42, 0.66).normalize();
export const HAZE = new THREE.Color(0.74, 0.66, 0.55);

export function createSky(scene, renderer, shadowSize) {
  const S = {};
  scene.fog = new THREE.FogExp2(HAZE, 0.00021);

  const sky = new Sky(); sky.scale.setScalar(20000); sky.frustumCulled = false; sky.renderOrder = -10;
  const u = sky.material.uniforms;
  u.sunPosition.value.copy(SUN_DIR);
  u.rayleigh.value = 1.6; u.mieCoefficient.value = 0.002; u.mieDirectionalG.value = 0.93;
  u.cloudCoverage.value = 0.42; u.cloudDensity.value = 0.5; u.cloudElevation.value = 0.55;
  S.sky = sky;

  // ortam aydinlatmasi: gunes diski olmadan gokten uretilir
  const envScene = new THREE.Scene(); envScene.add(sky);
  u.showSunDisc.value = 0;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(envScene, 0, 1, 30000).texture; scene.environmentIntensity = 0.55;
  pmrem.dispose();
  // gunes diski kapali kalir: bloom onu butun ekrana yayip goruntuyu beyaza boguyordu; hale yeterli
  scene.add(sky);

  const sun = new THREE.DirectionalLight(0xffe2bd, 2.6);
  if (shadowSize > 0) {
    sun.castShadow = true; sun.shadow.mapSize.set(shadowSize, shadowSize);
    const c = sun.shadow.camera; c.left = -130; c.right = 130; c.top = 130; c.bottom = -130; c.near = 10; c.far = 900;
    sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.6;
  }
  scene.add(sun, sun.target); S.sun = sun;
  const fill = new THREE.DirectionalLight(0x9fc4ff, 0.5); fill.position.set(-SUN_DIR.x, 0.5, -SUN_DIR.z); scene.add(fill);

  S.update = (dt, time, focus, camera) => {
    u.time.value = time;
    sky.position.copy(camera.position);
    // golge kamerasi oyuncuyu izler; titremeyi onlemek icin doku araligina yuvarlanir
    const snap = 260 / Math.max(1, shadowSize || 1024) * 4;
    const fx = Math.round(focus.x / snap) * snap, fz = Math.round(focus.z / snap) * snap;
    sun.target.position.set(fx, focus.y, fz);
    sun.position.set(fx + SUN_DIR.x * 400, focus.y + SUN_DIR.y * 400, fz + SUN_DIR.z * 400);
  };
  // yuksekte pus incelir, firtinada kalinlasir
  S.setFog = (density) => { scene.fog.density = density; };
  return S;
}
