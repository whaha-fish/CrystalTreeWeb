<template>
  <div ref="boxRef" class="terrarium-3d-fullscreen" title="左鍵拖曳旋轉 · 滾輪縮放觀察培養皿"></div>
</template>

<script setup>
import { ref, watch, onMounted, onUnmounted } from 'vue';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const props = defineProps({
  seedInfo: { type: Object, default: null },
  percent: { type: Number, default: 0 },
  isReady: { type: Boolean, default: false }
});

const boxRef = ref(null);
let scene, camera, renderer, controls, animId;
let specimenGroup = null;
let specimenLight = null;
let sparkleGroup = null;
let sparkleParticles = [];
let currentDisplayScale = 0.25;
const gltfLoader = new GLTFLoader();

const init = () => {
  const el = boxRef.value;
  if (!el) return;

  scene = new THREE.Scene();
  scene.background = new THREE.Color('#10111a');
  scene.fog = new THREE.FogExp2('#10111a', 0.045);

  camera = new THREE.PerspectiveCamera(40, el.clientWidth / el.clientHeight, 0.1, 60);
  camera.position.set(0, 1.55, 2.85);

  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(el.clientWidth, el.clientHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  el.appendChild(renderer.domElement);

  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.enableZoom = true;
  controls.minDistance = 1.5;
  controls.maxDistance = 5.2;
  controls.enablePan = false;
  controls.minPolarAngle = 0.15;               // ◀ 新增：避免鏡頭穿過正上方死角
  controls.maxPolarAngle = Math.PI / 2 - 0.05; // ◀ 新增：鎖定在水平線以上，絕不會轉到底座與桌面下方
  controls.autoRotate = true;
  controls.autoRotateSpeed = 1.0;
  controls.target.set(0, 0.58, 0);

  const amb = new THREE.AmbientLight(0xfff8ee, 0.85);
  const dir = new THREE.DirectionalLight(0xfff2dc, 1.4);
  dir.position.set(3, 5, 4);
  dir.castShadow = true;
  scene.add(amb, dir);

  // 專屬空間桌面圓台
  const tableMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(2.6, 2.8, 0.18, 48),
    new THREE.MeshStandardMaterial({ color: '#262332', roughness: 0.75 })
  );
  tableMesh.position.y = -0.09;
  tableMesh.receiveShadow = true;
  scene.add(tableMesh);

  // 1. 木質發光底座與土壤
  const baseMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.58, 0.62, 0.13, 36),
    new THREE.MeshStandardMaterial({ color: 0x5c4738, roughness: 0.6 })
  );
  baseMesh.position.y = 0.065;
  baseMesh.castShadow = true;

  const soilMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.5, 0.5, 0.03, 28),
    new THREE.MeshStandardMaterial({ color: 0x33402e, roughness: 0.9 })
  );
  soilMesh.position.y = 0.14;

  const ledRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.51, 0.018, 10, 40),
    new THREE.MeshStandardMaterial({
      color: 0xffcf70,
      emissive: 0xffb84d,
      emissiveIntensity: 1.6,
      toneMapped: false
    })
  );
  ledRing.rotation.x = Math.PI / 2;
  ledRing.position.y = 0.145;

  // 2. 透明玻璃罩
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.22,
    roughness: 0.06,
    metalness: 0.05,
    reflectivity: 0.95,
    depthWrite: false
  });
  const glassCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.51, 0.51, 0.78, 36, 1, true), glassMat);
  glassCyl.position.y = 0.13 + 0.39;

  const glassDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.51, 36, 18, 0, Math.PI * 2, 0, Math.PI * 0.5),
    glassMat
  );
  glassDome.position.y = 0.13 + 0.78;

  specimenGroup = new THREE.Group();
  specimenGroup.position.y = 0.15;

  specimenLight = new THREE.PointLight(0x7cd9a8, 0, 3.2);
  specimenLight.position.set(0, 0.45, 0);

  // 3. 成熟後的漂浮星塵群組
  sparkleGroup = new THREE.Group();
  sparkleGroup.visible = false;
  createSparkles();

  scene.add(baseMesh, soilMesh, ledRing, specimenGroup, specimenLight, sparkleGroup, glassCyl, glassDome);

  rebuildSpecimen();

  const timer = new THREE.Timer();
  const animate = (timestamp) => {
    animId = requestAnimationFrame(animate);
    timer.update(timestamp);
    const dt = timer.getDelta();
    const elapsed = timer.getElapsed();
  
    if (specimenGroup && props.seedInfo) {
      const targetScale = 0.24 + (props.percent / 100) * 0.76;
      currentDisplayScale += (targetScale - currentDisplayScale) * Math.min(1, dt * 6);
      specimenGroup.scale.setScalar(currentDisplayScale);
    }
  
    if (sparkleGroup) {
      sparkleGroup.visible = props.isReady && Boolean(props.seedInfo);
      if (sparkleGroup.visible) {
        sparkleParticles.forEach((p, idx) => {
          p.mesh.position.y = p.baseY + Math.sin(elapsed * p.speed + idx) * 0.08;
          p.mesh.position.x = Math.cos(elapsed * 0.7 + p.angle) * p.radius;
          p.mesh.position.z = Math.sin(elapsed * 0.7 + p.angle) * p.radius;
          p.mesh.rotation.y += dt * 1.8;
          const pulse = 0.65 + Math.sin(elapsed * 4 + idx * 1.7) * 0.35;
          p.mesh.scale.setScalar(pulse);
        });
      }
    }
  
    controls.update();
    renderer.render(scene, camera);
  };
  animate();
};

const createSparkles = () => {
  sparkleParticles = [];
  while (sparkleGroup.children.length > 0) sparkleGroup.remove(sparkleGroup.children[0]);

  const sparkMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xffe885,
    emissiveIntensity: 2.8,
    toneMapped: false
  });

  for (let i = 0; i < 20; i++) {
    const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.018, 0), sparkMat);
    const radius = 0.12 + Math.random() * 0.3;
    const angle = (i / 20) * Math.PI * 2 + Math.random() * 0.4;
    const baseY = 0.25 + Math.random() * 0.75;
    mesh.position.set(Math.cos(angle) * radius, baseY, Math.sin(angle) * radius);
    sparkleGroup.add(mesh);
    sparkleParticles.push({
      mesh,
      radius,
      angle,
      baseY,
      speed: 1.4 + Math.random() * 1.2
    });
  }
};

const rebuildSpecimen = () => {
  if (!specimenGroup) return;
  while (specimenGroup.children.length > 0) {
    specimenGroup.remove(specimenGroup.children[0]);
  }

  if (!props.seedInfo) {
    specimenLight.intensity = 0;
    return;
  }

  currentDisplayScale = 0.24 + (props.percent / 100) * 0.76;
  specimenGroup.scale.setScalar(currentDisplayScale);

  const col = new THREE.Color(props.seedInfo.color || '#7cd9a8');
  specimenLight.color.copy(col);
  specimenLight.intensity = props.isReady ? 2.4 : 0.9;

  if (props.seedInfo.modelUrl) {
    gltfLoader.load(
      props.seedInfo.modelUrl,
      (gltf) => {
        const model = gltf.scene;
        const box = new THREE.Box3().setFromObject(model);
        const size = new THREE.Vector3();
        box.getSize(size);
        const maxDim = Math.max(size.x, size.y, size.z) || 1;
        const normScale = 0.82 / maxDim;
        model.scale.setScalar(normScale);

        const scaledBox = new THREE.Box3().setFromObject(model);
        const center = new THREE.Vector3();
        scaledBox.getCenter(center);
        model.position.set(-center.x, -scaledBox.min.y, -center.z);

        specimenGroup.add(model);
      },
      undefined,
      () => buildFallbackSpecimen(col)
    );
  } else {
    buildFallbackSpecimen(col);
  }
};

const buildFallbackSpecimen = (col) => {
  if (!props.seedInfo) return;
  if (props.seedInfo.category === 'crystal') {
    const mat = new THREE.MeshPhysicalMaterial({
      color: col,
      emissive: col,
      emissiveIntensity: props.isReady ? 0.95 : 0.35,
      roughness: 0.18,
      transparent: true,
      opacity: 0.88,
      flatShading: true
    });
    const configs = [
      { x: 0, z: 0, h: 0.78, r: 0.12, rx: 0, rz: 0 },
      { x: -0.15, z: 0.08, h: 0.52, r: 0.08, rx: 0.18, rz: 0.22 },
      { x: 0.16, z: -0.06, h: 0.56, r: 0.085, rx: -0.15, rz: -0.2 },
      { x: 0.05, z: 0.16, h: 0.42, r: 0.07, rx: 0.24, rz: -0.1 }
    ];
    configs.forEach((c) => {
      const g = new THREE.Group();
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(c.r * 0.88, c.r, c.h * 0.72, 6), mat);
      shaft.position.y = (c.h * 0.72) / 2;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(c.r * 0.88, c.h * 0.28, 6), mat);
      tip.position.y = c.h * 0.72 + (c.h * 0.28) / 2;
      g.add(shaft, tip);
      g.position.set(c.x, 0, c.z);
      g.rotation.set(c.rx, 0, c.rz);
      specimenGroup.add(g);
    });
  } else {
    const capMat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.45 });
    const stemMat = new THREE.MeshStandardMaterial({ color: 0xe6e1d6, roughness: 0.7 });
    const spotMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: col,
      emissiveIntensity: props.isReady ? 2.2 : 1.0,
      toneMapped: false
    });
    const mushConfigs = [
      { x: 0, z: 0, h: 0.5, r: 0.23, rz: 0 },
      { x: -0.19, z: 0.1, h: 0.32, r: 0.15, rz: 0.2 },
      { x: 0.18, z: -0.08, h: 0.36, r: 0.17, rz: -0.18 }
    ];
    mushConfigs.forEach((m) => {
      const g = new THREE.Group();
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(m.r * 0.22, m.r * 0.32, m.h, 10), stemMat);
      stem.position.y = m.h / 2;
      const cap = new THREE.Mesh(new THREE.SphereGeometry(m.r, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), capMat);
      cap.position.y = m.h * 0.92;
      const spot = new THREE.Mesh(new THREE.SphereGeometry(m.r * 0.16, 8, 8), spotMat);
      spot.position.set(0, m.h * 0.92 + m.r * 0.95, 0);
      g.add(stem, cap, spot);
      g.position.set(m.x, 0, m.z);
      g.rotation.z = m.rz;
      specimenGroup.add(g);
    });
  }
};

watch(() => props.seedInfo?.id, rebuildSpecimen);
watch(() => props.isReady, (ready) => {
  if (specimenLight && props.seedInfo) {
    specimenLight.intensity = ready ? 2.4 : 0.9;
  }
});

const handleResize = () => {
  if (!boxRef.value || !renderer || !camera) return;
  camera.aspect = boxRef.value.clientWidth / boxRef.value.clientHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(boxRef.value.clientWidth, boxRef.value.clientHeight);
};

onMounted(() => {
  init();
  window.addEventListener('resize', handleResize);
});

onUnmounted(() => {
  window.removeEventListener('resize', handleResize);
  cancelAnimationFrame(animId);
  if (renderer) renderer.dispose();
});
</script>

<style scoped>
.terrarium-3d-fullscreen {
  width: 100vw;
  height: 100vh;
  cursor: grab;
}
.terrarium-3d-fullscreen:active {
  cursor: grabbing;
}
</style>