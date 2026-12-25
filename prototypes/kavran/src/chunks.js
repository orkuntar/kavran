// KAVRAN - ornekli orguler harita karelerine bolunur; gorus disindaki ve uzaktaki kareler cizilmez
import * as THREE from 'three';

const chunks = [];
// list: Matrix4 dizisi. far: bu uzakliktan sonra kare gizlenir (kucuk ortu icin)
export function addChunked(scene, geo, material, list, shadow, cell = 500, far = Infinity) {
  const cells = new Map(), p = new THREE.Vector3();
  for (const m of list) { p.setFromMatrixPosition(m); const k = Math.floor((p.x + 4000) / cell) * 1000 + Math.floor((p.z + 4000) / cell); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(m); }
  for (const part of cells.values()) {
    const mesh = new THREE.InstancedMesh(geo, material, part.length); mesh.castShadow = shadow; mesh.receiveShadow = true;
    part.forEach((m, i) => mesh.setMatrixAt(i, m)); mesh.computeBoundingSphere(); scene.add(mesh);
    chunks.push({ mesh, c: mesh.boundingSphere.center.clone(), r: mesh.boundingSphere.radius, far, shadow });
  }
}
export function cullChunks(cam, scale = 1) {
  for (const c of chunks) { const d = c.c.distanceTo(cam) - c.r; if (c.far < Infinity) c.mesh.visible = d < c.far * scale; if (c.shadow) c.mesh.castShadow = d < 420; } // uzak kareler golge dusurmez
}
