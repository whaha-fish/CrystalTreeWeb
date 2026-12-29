<template>
  <div class="room3d-fullscreen">
    <!-- Three.js 全螢幕畫布 -->
    <div
      ref="canvasContainer"
      class="room3d-canvas-full"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
    ></div>

    <!-- 正上方中央：電子鬧鐘字型時間與早午晚天氣膠囊 -->
    <div class="digital-clock-hud">
      <span class="clock-period-badge">{{ periodInfo.icon }} {{ periodInfo.label }}</span>
      <span class="digital-time-text">{{ clockTimeStr }}</span>
    </div>

    <!-- 滑鼠移到可互動物件時的無網點漫畫對話框 -->
    <div
      v-if="hoverBubble.visible"
      class="comic-speech-bubble"
      :style="{ left: hoverBubble.x + 'px', top: hoverBubble.y + 'px' }"
    >
      {{ hoverBubble.text }}
    </div>

    <!-- 物件右上方懸浮操作圖示（移動拖曳 / 旋轉 / 收回倉庫） -->
    <div
      v-if="selectedIndex !== null && floatingMenuPos.visible"
      class="object-floating-actions"
      :style="{ left: floatingMenuPos.x + 'px', top: floatingMenuPos.y + 'px' }"
      @pointerdown.stop
    >
      <button
        class="obj-action-icon"
        :class="{ active: isDraggingMode }"
        title="拖曳移動位置（可貼牆自由擺放）"
        @click="enableDragMove"
      >
        ✥
      </button>
      <button
        class="obj-action-icon"
        title="旋轉 90°"
        @click="rotateSelected"
      >
        ↻
      </button>
      <button
        class="obj-action-icon danger"
        title="收回倉庫"
        @click="removeSelected"
      >
        📦
      </button>
    </div>

    <!-- 拖曳模式提示小標籤 -->
    <div v-if="isDraggingMode || pendingPlaceItem" class="drag-mode-banner">
      {{ pendingPlaceItem ? placementHintText : '✥ 按住滑鼠左鍵自由拖曳物件，放開即完成定位' }}
    </div>

    <!-- 底部：倉庫家具快捷列與儲存按鈕 -->
    <div class="room3d-dock-full">
      <div class="d-flex align-items-center gap-2 overflow-auto pb-1">
        <button
          v-if="customObjectQuota > 0"
          class="btn btn-sm btn-info text-dark fw-bold rounded-pill text-nowrap"
          @click.stop="emit('open-custom-modal')"
        >
          🧊 {{ customFurniture ? '更換自定義 3D' : '上傳自定義 3D' }}
        </button>

        <span class="small text-secondary text-nowrap me-1">倉庫家具：</span>
        <span v-if="availableInventory.length === 0" class="small text-light-50">
          （倉庫目前無閒置家具）
        </span>
        <button
          v-for="item in availableInventory"
          :key="item.id"
          class="btn btn-sm rounded-pill text-nowrap d-flex align-items-center gap-1"
          :class="pendingPlaceItem === item.id ? 'btn-warning text-dark fw-bold' : 'btn-outline-light'"
          @click.stop="togglePlaceItem(item.id)"
        >
          <img
            v-if="item.thumbnailUrl"
            :src="item.thumbnailUrl"
            style="width: 18px; height: 18px; object-fit: contain;"
          />
          <span>+ {{ item.name }} ({{ item.remain }})</span>
        </button>
      </div>

      <button class="btn harvest-btn btn-sm px-4 text-nowrap" :disabled="isSaving" @click.stop="emitSave">
        {{ isSaving ? '儲存中...' : isDirty ? '💾 儲存配置 *' : '💾 儲存配置' }}
      </button>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const props = defineProps({
  roomLevel: { type: Number, default: 1 },
  customObjectQuota: { type: Number, default: 0 },
  customFurniture: { type: Object, default: null },
  inventory: { type: Array, default: () => [] },
  placedFurniture: { type: Array, default: () => [] },
  artworks: { type: Array, default: () => [] },
  catalog: { type: Array, default: () => [] },
  isSaving: { type: Boolean, default: false }
});

const emit = defineEmits(['save', 'open-tab', 'open-custom-modal']);

const canvasContainer = ref(null);
const localPlaced = ref(JSON.parse(JSON.stringify(props.placedFurniture)));
const isDirty = ref(false);
const pendingPlaceItem = ref(null);
const selectedIndex = ref(null);
const isDraggingMode = ref(false);
const isPointerDragging = ref(false);
const floatingMenuPos = ref({ visible: false, x: 0, y: 0 });
const hoverBubble = ref({ visible: false, x: 0, y: 0, text: '' });

// 紀錄各個牆面窗戶的實際開孔尺寸 { [itemId]: { w, minY, maxY } }
const wallHoleMetrics = ref({});

const INTERACTIVE_MAP = {
  starter_cloche: { text: '連續點擊可切換至神秘時光屋', tab: 'cultivation' },
  starter_easel: { text: '連續點擊可切換至專屬創作畫廊', tab: 'gallery' },
  starter_basket: { text: '連續點擊可切換至點數商城', tab: 'shop' }
};

const currentDate = ref(new Date());
let clockInterval = null;

const clockTimeStr = computed(() => {
  const h = String(currentDate.value.getHours()).padStart(2, '0');
  const m = String(currentDate.value.getMinutes()).padStart(2, '0');
  const s = String(currentDate.value.getSeconds()).padStart(2, '0');
  return `${h}:${m}:${s}`;
});

const periodInfo = computed(() => {
  const h = currentDate.value.getHours();
  if (h >= 5 && h < 11) return { key: 'morning', icon: '🌅', label: '早晨' };
  if (h >= 11 && h < 17) return { key: 'noon', icon: '☀️', label: '中午' };
  return { key: 'night', icon: '🌙', label: '晚上' };
});

const getCatalogItem = (id) => props.catalog.find((c) => c.id === id);

const placementHintText = computed(() => {
  const item = getCatalogItem(pendingPlaceItem.value);
  if (!item) return '';
  if (item.placementType === 'wall') return `🪟 請點擊後牆或左牆放置「${item.name}」`;
  if (item.placementType === 'ceiling') return `✨ 請點擊房間上方懸掛「${item.name}」`;
  return `📍 請點擊地板放置「${item.name}」`;
});

watch(
  () => props.placedFurniture,
  (val) => {
    if (isPointerDragging.value) return;
    localPlaced.value = JSON.parse(JSON.stringify(val));
    isDirty.value = false;
    rebuildFurnitureMeshes();
    rebuildRoomStructure();
  },
  { deep: true }
);

watch(
  () => props.roomLevel,
  () => {
    rebuildRoomStructure();
    rebuildFurnitureMeshes();
  }
);

watch(
  () => props.artworks,
  () => {
    rebuildRoomStructure();
    rebuildFurnitureMeshes();
  },
  { deep: true }
);

const roomSize = computed(() => 6 + (props.roomLevel - 1) * 2);

const availableInventory = computed(() => {
  const counts = {};
  props.inventory.forEach((id) => {
    counts[id] = (counts[id] || 0) + 1;
  });
  localPlaced.value.forEach((p) => {
    if (counts[p.itemId]) counts[p.itemId] -= 1;
  });

  return props.catalog
    .filter((item) => item.category !== 'expansion')
    .map((item) => ({
      ...item,
      remain: Math.max(0, counts[item.id] || 0)
    }))
    .filter((item) => item.remain > 0);
});

let scene, camera, renderer, controls, animId;
let roomGroup, furnitureGroup, floorMesh, backWallMesh, leftWallMesh;
let ambientLight, dirLight;
let skyAnimGroup;
let birdObjects = [];
let cloudObjects = [];
let starPoints = null;
const gltfLoader = new GLTFLoader();
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let downClientPos = { x: 0, y: 0 };

const initThree = () => {
  if (!canvasContainer.value) return;
  const width = canvasContainer.value.clientWidth;
  const height = canvasContainer.value.clientHeight;

  scene = new THREE.Scene();

  camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 150);
  camera.position.set(9.5, 8.8, 9.5);

  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(width, height);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  canvasContainer.value.appendChild(renderer.domElement);

  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.enableZoom = true;
  controls.minDistance = 4.5;
  controls.maxDistance = 22;
  controls.maxPolarAngle = Math.PI * 0.47;
  controls.target.set(0, 1.1, 0);

  ambientLight = new THREE.AmbientLight('#fffaf2', 0.95);
  scene.add(ambientLight);

  dirLight = new THREE.DirectionalLight('#fff5e4', 1.15);
  dirLight.position.set(6, 12, 8);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.width = 1024;
  dirLight.shadow.mapSize.height = 1024;
  scene.add(dirLight);

  skyAnimGroup = new THREE.Group();
  roomGroup = new THREE.Group();
  furnitureGroup = new THREE.Group();
  scene.add(skyAnimGroup, roomGroup, furnitureGroup);

  setupSkyAnimations();
  applySkyByPeriod();
  rebuildRoomStructure();
  rebuildFurnitureMeshes();

  const timer = new THREE.Timer();
  const animate = (timestamp) => {
    animId = requestAnimationFrame(animate);
    timer.update(timestamp);
    const dt = timer.getDelta();
    const elapsed = timer.getElapsed();
  
    updateSkyAnimations(dt, elapsed);
    updateFloatingActionPosition();
  
    controls.update();
    renderer.render(scene, camera);
  };
  animate();
};

const setupSkyAnimations = () => {
  const birdMat = new THREE.MeshStandardMaterial({ color: 0x3b3545, roughness: 0.6, side: THREE.DoubleSide });
  for (let i = 0; i < 6; i++) {
    const bird = new THREE.Group();
    const wingGeo = new THREE.BoxGeometry(0.32, 0.02, 0.12);
    const leftWing = new THREE.Mesh(wingGeo, birdMat);
    leftWing.position.x = -0.15;
    const rightWing = new THREE.Mesh(wingGeo, birdMat);
    rightWing.position.x = 0.15;
    bird.add(leftWing, rightWing);

    bird.position.set(-14 - i * 3.5, 6.2 + (i % 3) * 1.1, -6 - (i % 4) * 2.5);
    bird.rotation.y = 0.25;
    skyAnimGroup.add(bird);
    birdObjects.push({
      group: bird,
      leftWing,
      rightWing,
      speed: 1.8 + (i % 3) * 0.35,
      phase: i * 1.3
    });
  }

  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xeef6ff,
    emissiveIntensity: 0.25,
    roughness: 0.9
  });
  for (let c = 0; c < 6; c++) {
    const cloud = new THREE.Group();
    const puffs = [
      { x: 0, y: 0, z: 0, r: 0.85 },
      { x: -0.7, y: -0.12, z: 0.1, r: 0.62 },
      { x: 0.72, y: -0.1, z: -0.08, r: 0.65 },
      { x: 0.25, y: 0.35, z: 0.05, r: 0.58 }
    ];
    puffs.forEach((p) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(p.r, 14, 12), cloudMat);
      m.position.set(p.x, p.y, p.z);
      cloud.add(m);
    });
    cloud.position.set(-15 + c * 5.5, 6.8 + (c % 2) * 1.3, -8 - (c % 3) * 2.2);
    skyAnimGroup.add(cloud);
    cloudObjects.push({
      group: cloud,
      speed: 0.35 + (c % 3) * 0.12
    });
  }

  const starCount = 260;
  const starPositions = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    starPositions[i * 3] = (Math.random() - 0.5) * 48;
    starPositions[i * 3 + 1] = 2.0 + Math.random() * 18;
    starPositions[i * 3 + 2] = (Math.random() - 0.5) * 48;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  const starMat = new THREE.PointsMaterial({
    color: 0xfff8dc,
    size: 0.22,
    transparent: true,
    opacity: 0.9
  });
  starPoints = new THREE.Points(starGeo, starMat);
  skyAnimGroup.add(starPoints);
};

const applySkyByPeriod = () => {
  if (!scene || !ambientLight || !dirLight) return;
  const mode = periodInfo.value.key;

  birdObjects.forEach((b) => (b.group.visible = mode === 'morning'));
  cloudObjects.forEach((c) => (c.group.visible = mode === 'noon'));
  if (starPoints) starPoints.visible = mode === 'night';

  if (mode === 'morning') {
    scene.background = new THREE.Color('#cce3f5');
    ambientLight.intensity = 1.0;
    dirLight.intensity = 1.25;
    dirLight.color.set('#fff1d6');
  } else if (mode === 'noon') {
    scene.background = new THREE.Color('#6ba6e0');
    ambientLight.intensity = 1.1;
    dirLight.intensity = 1.4;
    dirLight.color.set('#ffffff');
  } else {
    scene.background = new THREE.Color('#111428');
    ambientLight.intensity = 0.65;
    dirLight.intensity = 0.7;
    dirLight.color.set('#a8b8f0');
  }
};

const updateSkyAnimations = (dt, elapsed) => {
  const mode = periodInfo.value.key;
  if (mode === 'morning') {
    birdObjects.forEach((b) => {
      b.group.position.x += b.speed * dt;
      if (b.group.position.x > 16) b.group.position.x = -16;
      const flap = Math.sin(elapsed * 7.5 + b.phase) * 0.45;
      b.leftWing.rotation.z = flap;
      b.rightWing.rotation.z = -flap;
    });
  } else if (mode === 'noon') {
    cloudObjects.forEach((c) => {
      c.group.position.x += c.speed * dt;
      if (c.group.position.x > 18) c.group.position.x = -18;
    });
  } else if (mode === 'night' && starPoints) {
    starPoints.material.opacity = 0.55 + Math.sin(elapsed * 2.6) * 0.4;
  }
};

watch(() => periodInfo.value.key, applySkyByPeriod);

// 建立帶有窗戶穿透開孔的米白色牆面與地板（精準對齊地板邊緣）
const rebuildRoomStructure = () => {
  if (!roomGroup) return;
  while (roomGroup.children.length > 0) roomGroup.remove(roomGroup.children[0]);

  const size = roomSize.value;
  const half = size / 2;
  const wallHeight = 3.6;

  // 米白色地板（範圍 x: [-half, half], z: [-half, half]）
  const floorGeo = new THREE.BoxGeometry(size, 0.25, size);
  const floorMat = new THREE.MeshStandardMaterial({ color: '#ebe3d5', roughness: 0.75 });
  floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.position.y = -0.125;
  floorMesh.receiveShadow = true;
  roomGroup.add(floorMesh);

  const grid = new THREE.GridHelper(size, size, 0xd4cab8, 0xe0d7c7);
  grid.position.y = 0.005;
  roomGroup.add(grid);

  const wallMat = new THREE.MeshStandardMaterial({ color: '#f7f3eb', roughness: 0.85 });

  // 收集目前放置在後牆 (z ≈ -half) 與左牆 (x ≈ -half) 的窗戶開孔
  const backHoles = [];
  const leftHoles = [];

  localPlaced.value.forEach((item) => {
    const cat = getCatalogItem(item.itemId);
    if (cat?.placementType === 'wall') {
      const m = wallHoleMetrics.value[item.itemId] || { w: 1.4, minY: 0.4, maxY: 2.6 };
      const pad = 0.03;
      const hw = Math.max(0.2, m.w / 2 - pad);
      const y0 = Math.max(0.04, (item.y || 0) + m.minY + pad);
      const y1 = Math.min(wallHeight - 0.08, (item.y || 0) + m.maxY - pad);

      if (Math.abs((item.z || 0) - (-half)) < 0.25) {
        backHoles.push({ x0: item.x - hw, x1: item.x + hw, y0, y1 });
      } else if (Math.abs((item.x || 0) - (-half)) < 0.25) {
        leftHoles.push({ z0: item.z - hw, z1: item.z + hw, y0, y1 });
      }
    }
  });

  // 1. 後牆（範圍 x: [-half - 0.2, half], z: [-half - 0.2, -half]，內側面緊貼 z = -half）
  const backShape = new THREE.Shape();
  backShape.moveTo(-half - 0.2, 0);
  backShape.lineTo(half, 0);
  backShape.lineTo(half, wallHeight);
  backShape.lineTo(-half - 0.2, wallHeight);
  backShape.closePath();

  backHoles.forEach((h) => {
    const cx0 = Math.max(-half + 0.05, h.x0);
    const cx1 = Math.min(half - 0.05, h.x1);
    if (cx1 > cx0 && h.y1 > h.y0) {
      const holePath = new THREE.Path();
      holePath.moveTo(cx0, h.y0);
      holePath.lineTo(cx1, h.y0);
      holePath.lineTo(cx1, h.y1);
      holePath.lineTo(cx0, h.y1);
      holePath.closePath();
      backShape.holes.push(holePath);
    }
  });

  const backGeo = new THREE.ExtrudeGeometry(backShape, { depth: 0.2, bevelEnabled: false });
  backWallMesh = new THREE.Mesh(backGeo, wallMat);
  backWallMesh.position.set(0, 0, -half - 0.2);
  backWallMesh.receiveShadow = true;
  roomGroup.add(backWallMesh);

  // 2. 左牆（旋轉 -90° 後，z 厚度 [0, 0.2] 轉向 x: [-half - 0.2, -half]，內側面緊貼 x = -half）
  const leftShape = new THREE.Shape();
  leftShape.moveTo(-half - 0.2, 0);
  leftShape.lineTo(half, 0);
  leftShape.lineTo(half, wallHeight);
  leftShape.lineTo(-half - 0.2, wallHeight);
  leftShape.closePath();

  leftHoles.forEach((h) => {
    const cz0 = Math.max(-half + 0.05, h.z0);
    const cz1 = Math.min(half - 0.05, h.z1);
    if (cz1 > cz0 && h.y1 > h.y0) {
      const holePath = new THREE.Path();
      holePath.moveTo(cz0, h.y0);
      holePath.lineTo(cz1, h.y0);
      holePath.lineTo(cz1, h.y1);
      holePath.lineTo(cz0, h.y1);
      holePath.closePath();
      leftShape.holes.push(holePath);
    }
  });

  const leftGeo = new THREE.ExtrudeGeometry(leftShape, { depth: 0.2, bevelEnabled: false });
  leftWallMesh = new THREE.Mesh(leftGeo, wallMat);
  leftWallMesh.rotation.y = -Math.PI / 2;
  leftWallMesh.position.set(-half, 0, 0);
  leftWallMesh.receiveShadow = true;
  roomGroup.add(leftWallMesh);

  // 牆面掛畫
  const texLoader = new THREE.TextureLoader();
  props.artworks.slice(0, 2).forEach((art, idx) => {
    const frameGroup = new THREE.Group();
    const frameMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.55, 1.18, 0.08),
      new THREE.MeshStandardMaterial({ color: '#c89d74', roughness: 0.5 })
    );
    frameGroup.add(frameMesh);

    texLoader.load(art.imageUrl, (texture) => {
      const artPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(1.38, 1.02),
        new THREE.MeshBasicMaterial({ map: texture })
      );
      artPlane.position.z = 0.045;
      frameGroup.add(artPlane);
    });

    const offsetX = props.artworks.length === 1 ? 0 : idx === 0 ? -1.35 : 1.35;
    frameGroup.position.set(offsetX, 2.05, -half + 0.04);
    roomGroup.add(frameGroup);
  });
};

const computeGroupHalfExtents = (group) => {
  const prevPos = group.position.clone();
  const prevRot = group.rotation.clone();
  group.position.set(0, 0, 0);
  group.rotation.set(0, 0, 0);
  group.updateMatrixWorld(true);

  const box = new THREE.Box3();
  group.traverse((child) => {
    if (child.isMesh && !child.userData.isSelectionRing) {
      box.expandByObject(child);
    }
  });

  group.position.copy(prevPos);
  group.rotation.copy(prevRot);
  group.updateMatrixWorld(true);

  if (box.isEmpty()) {
    return { hx: 0.22, hz: 0.22, w: 0.5, minY: 0, maxY: 1 };
  }
  const hx = Math.max(0.14, Math.max(Math.abs(box.min.x), Math.abs(box.max.x)));
  const hz = Math.max(0.14, Math.max(Math.abs(box.min.z), Math.abs(box.max.z)));
  return {
    hx,
    hz,
    w: box.max.x - box.min.x,
    minY: box.min.y,
    maxY: box.max.y
  };
};

const createFurnitureModel = (itemId, isSelected) => {
  const group = new THREE.Group();
  const catalogItem = getCatalogItem(itemId);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.55, 0.66, 32),
    new THREE.MeshBasicMaterial({ color: '#e69d45', side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.02;
  ring.visible = isSelected;
  ring.userData.isSelectionRing = true;
  group.add(ring);
  group.userData.selectionRing = ring;

  if (itemId === 'starter_table') {
    const woodMat = new THREE.MeshStandardMaterial({ color: '#c89d74', roughness: 0.65 });
    const legMat = new THREE.MeshStandardMaterial({ color: '#a67b53', roughness: 0.7 });
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.07, 1.0), woodMat);
    top.position.y = 0.525;
    group.add(top);
    [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.5, 0.08), legMat);
      leg.position.set(lx, 0.25, lz);
      group.add(leg);
    });
  } else if (itemId === 'starter_cloche') {
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.3, 0.07, 24),
      new THREE.MeshStandardMaterial({ color: '#5c4738', roughness: 0.6 })
    );
    base.position.y = 0.035;

    const glowRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.24, 0.012, 8, 24),
      new THREE.MeshStandardMaterial({ color: '#ffcf70', emissive: '#ffb84d', emissiveIntensity: 1.5 })
    );
    glowRing.rotation.x = Math.PI / 2;
    glowRing.position.y = 0.075;

    const crystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.11, 0),
      new THREE.MeshStandardMaterial({ color: '#69d28c', emissive: '#389e62', roughness: 0.2 })
    );
    crystal.scale.set(0.75, 1.6, 0.75);
    crystal.position.y = 0.2;

    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.28,
      roughness: 0.08,
      depthWrite: false
    });
    const domeCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.32, 24), glassMat);
    domeCyl.position.y = 0.23;
    const domeTop = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
      glassMat
    );
    domeTop.position.y = 0.39;

    group.add(base, glowRing, crystal, domeCyl, domeTop);
  } else if (itemId === 'starter_easel') {
    const woodMat = new THREE.MeshStandardMaterial({ color: '#d4a373', roughness: 0.65 });
    const canvasMat = new THREE.MeshStandardMaterial({ color: '#faf6ee', roughness: 0.85 });

    [-0.24, 0.24].forEach((lx) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.055, 1.55, 0.055), woodMat);
      leg.position.set(lx, 0.75, 0.12);
      leg.rotation.x = -0.16;
      leg.rotation.z = lx < 0 ? -0.08 : 0.08;
      group.add(leg);
    });

    const backLeg = new THREE.Mesh(new THREE.BoxGeometry(0.055, 1.45, 0.055), woodMat);
    backLeg.position.set(0, 0.7, -0.28);
    backLeg.rotation.x = 0.28;
    group.add(backLeg);

    const tray = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.05, 0.14), woodMat);
    tray.position.set(0, 0.62, 0.17);
    tray.rotation.x = -0.16;

    const topClamp = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 0.09), woodMat);
    topClamp.position.set(0, 1.38, 0.04);
    topClamp.rotation.x = -0.16;

    const canvasBoard = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.72, 0.03), canvasMat);
    canvasBoard.position.set(0, 1.0, 0.11);
    canvasBoard.rotation.x = -0.16;

    group.add(tray, topClamp, canvasBoard);

    if (props.artworks.length > 0) {
      new THREE.TextureLoader().load(props.artworks[0].imageUrl, (tex) => {
        const artPlane = new THREE.Mesh(
          new THREE.PlaneGeometry(0.56, 0.66),
          new THREE.MeshBasicMaterial({ map: tex })
        );
        artPlane.position.set(0, 1.0, 0.128);
        artPlane.rotation.x = -0.16;
        group.add(artPlane);
      });
    }
  } else if (itemId === 'starter_basket') {
    const basketMat = new THREE.MeshStandardMaterial({
      color: '#7da88b',
      roughness: 0.45,
      side: THREE.DoubleSide
    });
    const rimMat = new THREE.MeshStandardMaterial({ color: '#648f72', roughness: 0.4 });
    const handleMat = new THREE.MeshStandardMaterial({ color: '#e6dcc8', roughness: 0.5 });

    const bottom = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.025, 0.34), rimMat);
    bottom.position.y = 0.012;
    group.add(bottom);

    const frontWall = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.26, 0.02), basketMat);
    frontWall.position.set(0, 0.14, 0.19);
    frontWall.rotation.x = 0.14;

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.26, 0.02), basketMat);
    backWall.position.set(0, 0.14, -0.19);
    backWall.rotation.x = -0.14;

    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.26, 0.38), basketMat);
    leftWall.position.set(-0.26, 0.14, 0);
    leftWall.rotation.z = -0.14;

    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.26, 0.38), basketMat);
    rightWall.position.set(0.26, 0.14, 0);
    rightWall.rotation.z = 0.14;

    const rimFront = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.03, 0.035), rimMat);
    rimFront.position.set(0, 0.27, 0.21);
    const rimBack = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.03, 0.035), rimMat);
    rimBack.position.set(0, 0.27, -0.21);
    const rimLeft = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.03, 0.44), rimMat);
    rimLeft.position.set(-0.28, 0.27, 0);
    const rimRight = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.03, 0.44), rimMat);
    rimRight.position.set(0.28, 0.27, 0);

    group.add(frontWall, backWall, leftWall, rightWall, rimFront, rimBack, rimLeft, rimRight);

    for (let i = -3; i <= 3; i++) {
      const slotF = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.16, 0.026), rimMat);
      slotF.position.set(i * 0.065, 0.14, 0.192);
      slotF.rotation.x = 0.14;
      group.add(slotF);
    }

    [-0.08, 0.08].forEach((hz) => {
      const handleCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.2, 0.28, hz),
        new THREE.Vector3(-0.14, 0.48, hz * 0.6),
        new THREE.Vector3(0.14, 0.48, hz * 0.6),
        new THREE.Vector3(0.2, 0.28, hz)
      ]);
      const handleGeo = new THREE.TubeGeometry(handleCurve, 20, 0.013, 8, false);
      group.add(new THREE.Mesh(handleGeo, handleMat));
    });
  } else if (catalogItem && catalogItem.modelUrl) {
    gltfLoader.load(
      catalogItem.modelUrl,
      (gltf) => {
        const model = gltf.scene;
        model.traverse((child) => {
          if (child.isMesh) {
            child.castShadow = true;
            child.receiveShadow = true;
          }
        });

        // 若為玩家上傳的自定義 3D 物件，自動標準化尺寸並貼齊底部中心
        if (catalogItem.isCustom) {
          const rawBox = new THREE.Box3().setFromObject(model);
          const rawSize = new THREE.Vector3();
          rawBox.getSize(rawSize);
          const maxDim = Math.max(rawSize.x, rawSize.y, rawSize.z) || 1;
          const normScale = 1.15 / maxDim;
          model.scale.setScalar(normScale);

          const scaledBox = new THREE.Box3().setFromObject(model);
          const center = new THREE.Vector3();
          scaledBox.getCenter(center);
          model.position.set(-center.x, -scaledBox.min.y, -center.z);
        }

        group.add(model);
        const ext = computeGroupHalfExtents(group);
        group.userData.extents = ext;

        // 若為牆面窗戶，紀錄開孔尺寸並立即挖穿牆壁
        if (catalogItem.placementType === 'wall') {
          wallHoleMetrics.value[itemId] = { w: ext.w, minY: ext.minY, maxY: ext.maxY };
          rebuildRoomStructure();
        }
      },
      undefined,
      (err) => console.error('載入 GLB 模型失敗:', err)
    );
    group.userData.extents = { hx: 0.22, hz: 0.22 };
    return group;
  } else if (itemId === 'crystal_lamp') {
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.3, 0.35, 0.2, 16),
      new THREE.MeshStandardMaterial({ color: '#4a4557' })
    );
    base.position.y = 0.1;
    const crystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.38, 0),
      new THREE.MeshStandardMaterial({ color: '#69d28c', emissive: '#2e7d4b', roughness: 0.2 })
    );
    crystal.scale.set(0.8, 1.8, 0.8);
    crystal.position.y = 0.85;
    group.add(base, crystal);
  } else if (itemId === 'oak_table') {
    const top = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 0.12, 0.9),
      new THREE.MeshStandardMaterial({ color: '#b07d56' })
    );
    top.position.y = 0.55;
    group.add(top);
    [[-0.55, -0.35], [0.55, -0.35], [-0.55, 0.35], [0.55, 0.35]].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(
        new THREE.BoxGeometry(0.1, 0.55, 0.1),
        new THREE.MeshStandardMaterial({ color: '#7a5234' })
      );
      leg.position.set(lx, 0.275, lz);
      group.add(leg);
    });
  } else if (itemId === 'velvet_sofa') {
    const seat = new THREE.Mesh(
      new THREE.BoxGeometry(1.8, 0.45, 0.85),
      new THREE.MeshStandardMaterial({ color: '#d896b8' })
    );
    seat.position.y = 0.225;
    const back = new THREE.Mesh(
      new THREE.BoxGeometry(1.8, 0.55, 0.22),
      new THREE.MeshStandardMaterial({ color: '#c27ba0' })
    );
    back.position.set(0, 0.65, -0.31);
    group.add(seat, back);
  } else if (itemId === 'bookshelf') {
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(1.3, 2.2, 0.45),
      new THREE.MeshStandardMaterial({ color: '#7a6855' })
    );
    body.position.y = 1.1;
    const gem = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.18),
      new THREE.MeshStandardMaterial({ color: '#8ab4f8', emissive: '#3b6cb7' })
    );
    gem.position.set(0, 1.5, 0.25);
    group.add(body, gem);
  } else if (itemId === 'moon_rug') {
    const rug = new THREE.Mesh(
      new THREE.CylinderGeometry(1.2, 1.2, 0.03, 32),
      new THREE.MeshStandardMaterial({ color: '#e5b887', roughness: 0.9 })
    );
    rug.position.y = 0.015;
    group.add(rug);
  }

  group.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });

  group.userData.extents = computeGroupHalfExtents(group);
  return group;
};

const rebuildFurnitureMeshes = () => {
  if (!furnitureGroup) return;
  while (furnitureGroup.children.length > 0) furnitureGroup.remove(furnitureGroup.children[0]);

  localPlaced.value.forEach((item, idx) => {
    const model = createFurnitureModel(item.itemId, selectedIndex.value === idx);
    model.position.set(item.x || 0, item.y || 0, item.z || 0);
    model.rotation.y = item.rotationY || 0;
    model.userData.placedIndex = idx;
    model.userData.itemId = item.itemId;
    furnitureGroup.add(model);
  });
};

const syncSelectionRings = () => {
  if (!furnitureGroup) return;
  furnitureGroup.children.forEach((group, idx) => {
    if (group.userData.selectionRing) {
      group.userData.selectionRing.visible = selectedIndex.value === idx;
    }
  });
};

const updateFloatingActionPosition = () => {
  if (selectedIndex.value === null || !furnitureGroup || !camera || !canvasContainer.value) {
    floatingMenuPos.value.visible = false;
    return;
  }
  const targetMesh = furnitureGroup.children[selectedIndex.value];
  if (!targetMesh) {
    floatingMenuPos.value.visible = false;
    return;
  }

  const box = new THREE.Box3().setFromObject(targetMesh);
  const topRightWorld = new THREE.Vector3(
    box.max.x,
    Math.max(box.max.y, targetMesh.position.y + 0.6),
    box.min.z
  );
  topRightWorld.project(camera);

  const width = canvasContainer.value.clientWidth;
  const height = canvasContainer.value.clientHeight;
  const x = (topRightWorld.x * 0.5 + 0.5) * width + 10;
  const y = (-(topRightWorld.y * 0.5) + 0.5) * height - 18;

  floatingMenuPos.value = {
    visible: true,
    x: Math.max(16, Math.min(width - 135, x)),
    y: Math.max(64, Math.min(height - 90, y))
  };
};

const updatePointerNDC = (e) => {
  const rect = canvasContainer.value.getBoundingClientRect();
  pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
};

const moveObjectFreely = (idx, ray) => {
  const item = localPlaced.value[idx];
  const targetMesh = furnitureGroup?.children[idx];
  if (!item || !targetMesh) return;

  const cat = getCatalogItem(item.itemId);
  const half = roomSize.value / 2;

  if (cat?.placementType === 'wall') {
    const wallHits = ray.intersectObjects([backWallMesh, leftWallMesh]);
    if (wallHits.length > 0) {
      const hit = wallHits[0];
      if (hit.object === backWallMesh) {
        item.x = Math.max(-half + 0.4, Math.min(half - 0.4, +hit.point.x.toFixed(2)));
        item.z = -half - 0.05;
        item.rotationY = 0;
      } else {
        item.x = -half - 0.05;
        item.z = Math.max(-half + 0.4, Math.min(half - 0.4, +hit.point.z.toFixed(2)));
        item.rotationY = Math.PI / 2;
      }
      targetMesh.position.set(item.x, item.y || 0, item.z);
      targetMesh.rotation.y = item.rotationY;
      isDirty.value = true;
    }
    return;
  }

  const hits = ray.intersectObject(floorMesh);
  if (hits.length > 0) {
    const pt = hits[0].point;

    const ext = targetMesh.userData.extents || { hx: 0.22, hz: 0.22 };
    const isRotated90 = Math.round(Math.abs((item.rotationY || 0) / (Math.PI / 2))) % 2 === 1;
    const marginX = isRotated90 ? ext.hz : ext.hx;
    const marginZ = isRotated90 ? ext.hx : ext.hz;

    item.x = Math.max(-half + marginX, Math.min(half - marginX, +pt.x.toFixed(2)));
    item.z = Math.max(-half + marginZ, Math.min(half - marginZ, +pt.z.toFixed(2)));

    if (cat?.placementType === 'ceiling') {
      item.y = 0.9;
    } else if (item.itemId === 'starter_cloche') {
      const table = localPlaced.value.find((f) => f.itemId === 'starter_table');
      if (table && Math.abs(item.x - table.x) < 0.45 && Math.abs(item.z - table.z) < 0.45) {
        item.y = 0.56;
      } else {
        item.y = 0;
      }
    } else {
      item.y = 0;
    }

    targetMesh.position.set(item.x, item.y, item.z);
    isDirty.value = true;
  }
};

const updateHoverBubble = (e) => {
  if (!furnitureGroup || !camera || !canvasContainer.value || isPointerDragging.value) {
    hoverBubble.value.visible = false;
    return;
  }

  updatePointerNDC(e);
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(furnitureGroup.children, true);

  if (hits.length > 0) {
    let target = hits[0].object;
    while (target && target.userData.itemId === undefined) {
      target = target.parent;
    }
    const interactInfo = target ? INTERACTIVE_MAP[target.userData.itemId] : null;
    if (interactInfo) {
      const rect = canvasContainer.value.getBoundingClientRect();
      hoverBubble.value = {
        visible: true,
        x: Math.min(rect.width - 230, Math.max(16, e.clientX - rect.left + 14)),
        y: Math.max(64, e.clientY - rect.top - 58),
        text: interactInfo.text
      };
      return;
    }
  }

  hoverBubble.value.visible = false;
};

const onPointerDown = (e) => {
  downClientPos = { x: e.clientX, y: e.clientY };
  updatePointerNDC(e);
  raycaster.setFromCamera(pointer, camera);

  if (isDraggingMode.value && selectedIndex.value !== null) {
    isPointerDragging.value = true;
    hoverBubble.value.visible = false;
    controls.enabled = false;
    moveObjectFreely(selectedIndex.value, raycaster);
  }
};

const onPointerMove = (e) => {
  if (isPointerDragging.value && selectedIndex.value !== null) {
    updatePointerNDC(e);
    raycaster.setFromCamera(pointer, camera);
    moveObjectFreely(selectedIndex.value, raycaster);
    return;
  }
  updateHoverBubble(e);
};

const onPointerUp = (e) => {
  if (isPointerDragging.value) {
    const movedItem = localPlaced.value[selectedIndex.value];
    const cat = movedItem ? getCatalogItem(movedItem.itemId) : null;
    isPointerDragging.value = false;
    isDraggingMode.value = false;
    controls.enabled = true;
    // 若移動的是窗戶，放開時重新挖孔牆壁
    if (cat?.placementType === 'wall') {
      rebuildRoomStructure();
    }
    return;
  }

  const dist = Math.hypot(e.clientX - downClientPos.x, e.clientY - downClientPos.y);
  if (dist > 6) return;

  updatePointerNDC(e);
  raycaster.setFromCamera(pointer, camera);

  if (pendingPlaceItem.value) {
    const newItemId = pendingPlaceItem.value;
    const cat = getCatalogItem(newItemId);
    localPlaced.value.push({ itemId: newItemId, x: 0, y: 0, z: 0, rotationY: 0 });
    const newIdx = localPlaced.value.length - 1;
    pendingPlaceItem.value = null;
    selectedIndex.value = newIdx;
    isDirty.value = true;
    rebuildFurnitureMeshes();
    moveObjectFreely(newIdx, raycaster);
    if (cat?.placementType === 'wall') {
      rebuildRoomStructure();
    }
    return;
  }

  const furnHits = raycaster.intersectObjects(furnitureGroup.children, true);
  if (furnHits.length > 0) {
    let target = furnHits[0].object;
    while (target && target.userData.placedIndex === undefined) {
      target = target.parent;
    }
    if (target && target.userData.placedIndex !== undefined) {
      const idx = target.userData.placedIndex;
      const clickedItem = localPlaced.value[idx];
      const interactInfo = clickedItem ? INTERACTIVE_MAP[clickedItem.itemId] : null;

      if (selectedIndex.value === idx && interactInfo) {
        hoverBubble.value.visible = false;
        emit('open-tab', interactInfo.tab);
        return;
      }

      selectedIndex.value = idx;
      isDraggingMode.value = false;
      syncSelectionRings();
      return;
    }
  }

  selectedIndex.value = null;
  isDraggingMode.value = false;
  syncSelectionRings();
};

const togglePlaceItem = (itemId) => {
  isDraggingMode.value = false;
  selectedIndex.value = null;
  pendingPlaceItem.value = pendingPlaceItem.value === itemId ? null : itemId;
  syncSelectionRings();
};

const enableDragMove = () => {
  if (selectedIndex.value === null) return;
  isDraggingMode.value = !isDraggingMode.value;
};

const rotateSelected = () => {
  if (selectedIndex.value === null) return;
  const idx = selectedIndex.value;
  localPlaced.value[idx].rotationY = (localPlaced.value[idx].rotationY || 0) + Math.PI / 2;
  const targetMesh = furnitureGroup?.children[idx];
  if (targetMesh) {
    targetMesh.rotation.y = localPlaced.value[idx].rotationY;
  }
  isDirty.value = true;
};

const removeSelected = () => {
  if (selectedIndex.value === null) return;
  const removed = localPlaced.value[selectedIndex.value];
  const cat = removed ? getCatalogItem(removed.itemId) : null;
  localPlaced.value.splice(selectedIndex.value, 1);
  selectedIndex.value = null;
  isDraggingMode.value = false;
  isDirty.value = true;
  rebuildFurnitureMeshes();
  if (cat?.placementType === 'wall') {
    rebuildRoomStructure();
  }
};

const emitSave = () => {
  emit('save', localPlaced.value);
};

const discardChanges = () => {
  localPlaced.value = JSON.parse(JSON.stringify(props.placedFurniture));
  isDirty.value = false;
  selectedIndex.value = null;
  isDraggingMode.value = false;
  rebuildFurnitureMeshes();
  rebuildRoomStructure();
};

defineExpose({
  isDirty,
  localPlaced,
  discardChanges
});

const handleResize = () => {
  if (!canvasContainer.value || !renderer || !camera) return;
  const width = canvasContainer.value.clientWidth;
  const height = canvasContainer.value.clientHeight;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height);
};

onMounted(() => {
  initThree();
  clockInterval = setInterval(() => {
    currentDate.value = new Date();
  }, 1000);
  window.addEventListener('resize', handleResize);
});

onUnmounted(() => {
  clearInterval(clockInterval);
  window.removeEventListener('resize', handleResize);
  cancelAnimationFrame(animId);
  if (renderer) renderer.dispose();
});
</script>