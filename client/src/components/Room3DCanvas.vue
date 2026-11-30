<template>
  <div class="room3d-wrapper">
    <!-- Three.js 3D 畫布容器 -->
    <div ref="canvasContainer" class="room3d-canvas" @click="handleCanvasClick"></div>

    <!-- 左上角：操作說明與模式提示 -->
    <div class="room3d-overlay-top">
      <span class="badge bg-dark bg-opacity-75 border border-secondary px-3 py-2">
        🏠 空間坪數：Lv.{{ roomLevel }} ({{ roomSize }}x{{ roomSize }})
      </span>
      <span v-if="pendingPlaceItem" class="badge bg-warning text-dark px-3 py-2">
        📍 請點擊地板放置「{{ getCatalogName(pendingPlaceItem) }}」
      </span>
    </div>

    <!-- 右上角：選取已擺放家具的控制列 (PC 編輯操作) -->
    <div v-if="selectedIndex !== null" class="room3d-control-bar">
      <span class="small text-warning fw-bold me-2">
        已選取：{{ getCatalogName(localPlaced[selectedIndex]?.itemId) }}
      </span>
      <button class="btn btn-sm btn-outline-light" @click.stop="rotateSelected">↻ 旋轉 90°</button>
      <button class="btn btn-sm btn-outline-info" @click.stop="repositionSelected">✥ 移動位置</button>
      <button class="btn btn-sm btn-outline-danger" @click.stop="removeSelected">收回倉庫</button>
    </div>

    <!-- 底部：倉庫家具快捷列與儲存按鈕 -->
    <div class="room3d-dock">
      <div class="d-flex align-items-center gap-2 overflow-auto pb-1">
        <span class="small text-secondary text-nowrap me-1">倉庫家具：</span>
        <span v-if="availableInventory.length === 0" class="small text-light-50">
          （空空如也，請先前往點數商城購買家具）
        </span>
        <button
          v-for="item in availableInventory"
          :key="item.id"
          class="btn btn-sm rounded-pill text-nowrap"
          :class="pendingPlaceItem === item.id ? 'btn-warning text-dark fw-bold' : 'btn-outline-light'"
          @click.stop="togglePlaceItem(item.id)"
        >
          + {{ item.name }} (剩 {{ item.remain }} 件)
        </button>
      </div>

      <button class="btn harvest-btn btn-sm px-4 text-nowrap" :disabled="isSaving" @click.stop="emitSave">
        {{ isSaving ? '儲存中...' : '💾 儲存房間配置' }}
      </button>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue';
import * as THREE from 'three';

const props = defineProps({
  roomLevel: { type: Number, default: 1 },
  inventory: { type: Array, default: () => [] },
  placedFurniture: { type: Array, default: () => [] },
  artworks: { type: Array, default: () => [] },
  catalog: { type: Array, default: () => [] },
  isSaving: { type: Boolean, default: false }
});

const emit = defineEmits(['save']);

const canvasContainer = ref(null);
const localPlaced = ref(JSON.parse(JSON.stringify(props.placedFurniture)));
const pendingPlaceItem = ref(null);
const selectedIndex = ref(null);
const movingIndex = ref(null);

watch(
  () => props.placedFurniture,
  (val) => {
    localPlaced.value = JSON.parse(JSON.stringify(val));
    rebuildFurnitureMeshes();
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

const roomSize = computed(() => 6 + (props.roomLevel - 1) * 2); // Lv1=6, Lv2=8, Lv3=10
const getCatalogName = (id) => props.catalog.find((c) => c.id === id)?.name || id;

// 計算倉庫中「尚未擺放」的剩餘可用數量
const availableInventory = computed(() => {
  const counts = {};
  props.inventory.forEach((id) => {
    counts[id] = (counts[id] || 0) + 1;
  });
  localPlaced.value.forEach((p) => {
    if (counts[p.itemId]) counts[p.itemId] -= 1;
  });

  return props.catalog
    .map((item) => ({
      ...item,
      remain: Math.max(0, counts[item.id] || 0)
    }))
    .filter((item) => item.remain > 0);
});

// --- Three.js 核心變數 ---
let scene, camera, renderer, animId;
let roomGroup, furnitureGroup, floorMesh;
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();

const initThree = () => {
  if (!canvasContainer.value) return;
  const width = canvasContainer.value.clientWidth;
  const height = canvasContainer.value.clientHeight;

  scene = new THREE.Scene();
  scene.background = new THREE.Color('#111015');

  // 固定等角俯視鏡頭 (Fixed Perspective)
  camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
  camera.position.set(10, 9.5, 10);
  camera.lookAt(0, 1.2, 0);

  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(width, height);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  canvasContainer.value.appendChild(renderer.domElement);

  // 柔和奇幻光影
  const ambientLight = new THREE.AmbientLight('#dcd8eb', 0.85);
  scene.add(ambientLight);

  const dirLight = new THREE.DirectionalLight('#fff4e0', 1.1);
  dirLight.position.set(6, 12, 8);
  dirLight.castShadow = true;
  scene.add(dirLight);

  const rimLight = new THREE.PointLight('#69d28c', 0.8, 18);
  rimLight.position.set(-4, 4, -4);
  scene.add(rimLight);

  roomGroup = new THREE.Group();
  furnitureGroup = new THREE.Group();
  scene.add(roomGroup);
  scene.add(furnitureGroup);

  rebuildRoomStructure();
  rebuildFurnitureMeshes();

  const animate = () => {
    animId = requestAnimationFrame(animate);
    renderer.render(scene, camera);
  };
  animate();
};

// 建立地板、兩面牆壁與自動掛上玩家上傳的畫作
const rebuildRoomStructure = () => {
  if (!roomGroup) return;
  while (roomGroup.children.length > 0) roomGroup.remove(roomGroup.children[0]);

  const size = roomSize.value;
  const half = size / 2;
  const wallHeight = 3.6;

  // 木質深色地板
  const floorGeo = new THREE.BoxGeometry(size, 0.25, size);
  const floorMat = new THREE.MeshStandardMaterial({ color: '#24212c', roughness: 0.7 });
  floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.position.y = -0.125;
  floorMesh.receiveShadow = true;
  roomGroup.add(floorMesh);

  // 地板格線輔助視覺
  const grid = new THREE.GridHelper(size, size, 0x4a4659, 0x2d2a38);
  grid.position.y = 0.01;
  roomGroup.add(grid);

  // 後牆與左牆
  const wallMat = new THREE.MeshStandardMaterial({ color: '#1b1923', roughness: 0.9 });
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(size, wallHeight, 0.2), wallMat);
  backWall.position.set(0, wallHeight / 2, -half - 0.1);
  backWall.receiveShadow = true;
  roomGroup.add(backWall);

  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.2, wallHeight, size), wallMat);
  leftWall.position.set(-half - 0.1, wallHeight / 2, 0);
  leftWall.receiveShadow = true;
  roomGroup.add(leftWall);

  // 將玩家畫廊作品裱框掛在後牆上
  const texLoader = new THREE.TextureLoader();
  props.artworks.slice(0, 2).forEach((art, idx) => {
    const frameGroup = new THREE.Group();
    const frameMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.7, 1.3, 0.08),
      new THREE.MeshStandardMaterial({ color: '#e5b887', metalness: 0.4, roughness: 0.4 })
    );
    frameGroup.add(frameMesh);

    texLoader.load(art.imageUrl, (texture) => {
      const artPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(1.5, 1.1),
        new THREE.MeshBasicMaterial({ map: texture })
      );
      artPlane.position.z = 0.045;
      frameGroup.add(artPlane);
    });

    const offsetX = props.artworks.length === 1 ? 0 : idx === 0 ? -1.4 : 1.4;
    frameGroup.position.set(offsetX, 2.0, -half + 0.05);
    roomGroup.add(frameGroup);
  });
};

// 根據家具類型建立 3D 幾何模型
const createFurnitureModel = (itemId, isSelected) => {
  const group = new THREE.Group();

  if (itemId === 'crystal_lamp') {
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.3, 0.35, 0.2, 16),
      new THREE.MeshStandardMaterial({ color: '#3b3847' })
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
      new THREE.MeshStandardMaterial({ color: '#5c4d66' })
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
  } else {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.8, 0.8, 0.8),
      new THREE.MeshStandardMaterial({ color: '#8ab4f8' })
    );
    box.position.y = 0.4;
    group.add(box);
  }

  // 若為選取狀態，底部加上金色光環標記
  if (isSelected) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.75, 0.9, 32),
      new THREE.MeshBasicMaterial({ color: '#ffd54f', side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.03;
    group.add(ring);
  }

  group.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });

  return group;
};

const rebuildFurnitureMeshes = () => {
  if (!furnitureGroup) return;
  while (furnitureGroup.children.length > 0) furnitureGroup.remove(furnitureGroup.children[0]);

  localPlaced.value.forEach((item, idx) => {
    const model = createFurnitureModel(item.itemId, selectedIndex.value === idx);
    model.position.set(item.x || 0, 0, item.z || 0);
    model.rotation.y = item.rotationY || 0;
    model.userData = { placedIndex: idx };
    furnitureGroup.add(model);
  });
};

// 點擊畫布：放置新家具、移動家具或選取現有家具
const handleCanvasClick = (e) => {
  if (!canvasContainer.value || !camera) return;
  const rect = canvasContainer.value.getBoundingClientRect();
  pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

  raycaster.setFromCamera(pointer, camera);

  // 1. 若正在「放置新家具」或「移動現有家具」，偵測點擊地板的位置
  if (pendingPlaceItem.value || movingIndex.value !== null) {
    const hits = raycaster.intersectObject(floorMesh);
    if (hits.length > 0) {
      const pt = hits[0].point;
      const limit = roomSize.value / 2 - 0.7;
      // 吸附至 0.5 格網格，擺放更整齊
      const snapX = Math.max(-limit, Math.min(limit, Math.round(pt.x * 2) / 2));
      const snapZ = Math.max(-limit, Math.min(limit, Math.round(pt.z * 2) / 2));

      if (pendingPlaceItem.value) {
        localPlaced.value.push({
          itemId: pendingPlaceItem.value,
          x: snapX,
          y: 0,
          z: snapZ,
          rotationY: 0
        });
        pendingPlaceItem.value = null;
        selectedIndex.value = localPlaced.value.length - 1;
      } else if (movingIndex.value !== null) {
        localPlaced.value[movingIndex.value].x = snapX;
        localPlaced.value[movingIndex.value].z = snapZ;
        movingIndex.value = null;
      }
      rebuildFurnitureMeshes();
    }
    return;
  }

  // 2. 否則偵測是否點擊到已擺放的家具進行選取
  const furnHits = raycaster.intersectObjects(furnitureGroup.children, true);
  if (furnHits.length > 0) {
    let target = furnHits[0].object;
    while (target && target.userData.placedIndex === undefined) {
      target = target.parent;
    }
    if (target && target.userData.placedIndex !== undefined) {
      selectedIndex.value = target.userData.placedIndex;
      rebuildFurnitureMeshes();
      return;
    }
  }

  selectedIndex.value = null;
  rebuildFurnitureMeshes();
};

const togglePlaceItem = (itemId) => {
  movingIndex.value = null;
  selectedIndex.value = null;
  pendingPlaceItem.value = pendingPlaceItem.value === itemId ? null : itemId;
  rebuildFurnitureMeshes();
};

const rotateSelected = () => {
  if (selectedIndex.value === null) return;
  localPlaced.value[selectedIndex.value].rotationY += Math.PI / 2;
  rebuildFurnitureMeshes();
};

const repositionSelected = () => {
  if (selectedIndex.value === null) return;
  movingIndex.value = selectedIndex.value;
};

const removeSelected = () => {
  if (selectedIndex.value === null) return;
  localPlaced.value.splice(selectedIndex.value, 1);
  selectedIndex.value = null;
  movingIndex.value = null;
  rebuildFurnitureMeshes();
};

const emitSave = () => {
  emit('save', localPlaced.value);
};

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
  window.addEventListener('resize', handleResize);
});

onUnmounted(() => {
  window.removeEventListener('resize', handleResize);
  cancelAnimationFrame(animId);
  if (renderer) renderer.dispose();
});
</script>