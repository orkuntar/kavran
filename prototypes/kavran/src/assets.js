// KAVRAN - varlik yukleyici: dokular ve modeller oyun baslamadan once bir kez yuklenir
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const TEXTURES = {
  rockD: ['cliff_side_diff_2k.jpg', true], rockN: ['cliff_side_nor_gl_2k.jpg', false], rockM: ['cliff_side_arm_2k.jpg', false],
  sandD: ['sandy_gravel_02_diff_2k.jpg', true], sandN: ['sandy_gravel_02_nor_gl_2k.jpg', false], sandM: ['sandy_gravel_02_arm_2k.jpg', false],
};
const MODELS = ['armor', 'armor_kit', 'rifle', 'people/man', 'people/suit', 'people/dress', 'people/casual', 'people/business', 'cars/car1', 'cars/car2', 'cars/suv', 'cars/sport', 'cars/taxi', 'trees/tree3']; // people: Quaternius, CC0
const FACADES = ['facade001', 'facade006', 'facade018a', 'facade020a', 'facade021a', 'facade023a']; // ambientCG, CC0

export function loadAssets(onProgress) {
  const manager = new THREE.LoadingManager();
  manager.onProgress = (url, loaded, total) => onProgress(loaded / total);
  const texLoader = new THREE.TextureLoader(manager), gltfLoader = new GLTFLoader(manager);
  const assets = { textures: {}, models: {} };
  const jobs = [];
  for (const [key, [file, srgb]] of Object.entries(TEXTURES)) {
    jobs.push(texLoader.loadAsync('assets/' + file).then((tex) => {
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 8;
      if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
      assets.textures[key] = tex;
    }));
  }
  assets.textures.facade = {};
  for (const id of FACADES) {
    const set = assets.textures.facade[id] = {};
    for (const [key, srgb] of [['color', true], ['normal', false], ['rough', false], ['metal', false]]) jobs.push(texLoader.loadAsync(`assets/facade/${id}_${key}.jpg`).then((tex) => {
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 8; if (srgb) tex.colorSpace = THREE.SRGBColorSpace; set[key] = tex;
    }));
  }
  for (const name of MODELS) {
    jobs.push(gltfLoader.loadAsync(`assets/models/${name}.glb`).then((gltf) => {
      // modelle gelen isiklar ve kameralar atilir: her kopya sahneye yonlu isik ekleyip goruntuyu beyaza boguyordu
      const extra = []; gltf.scene.traverse((o) => { if (o.isLight || o.isCamera) extra.push(o); }); for (const o of extra) o.removeFromParent();
      gltf.scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(gltf.scene);
      // model yuksekligi 1 birime indirgenirse gereken olcek ve taban yuksekligi
      assets.models[name] = { scene: gltf.scene, animations: gltf.animations, box, unit: 1 / (box.max.y - box.min.y), minY: box.min.y };
    }));
  }
  return Promise.all(jobs).then(() => assets);
}
