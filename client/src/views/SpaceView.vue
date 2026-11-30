<template>
  <div class="space-page">
    <!-- 頂部狀態 HUD 導覽列 -->
    <nav class="navbar navbar-dark fixed-top space-hud-bar px-3 px-lg-5">
      <div class="container-fluid d-flex align-items-center justify-content-between">
        <router-link to="/" class="navbar-brand d-flex align-items-center gap-2 text-decoration-none">
          <span class="badge bg-success bg-opacity-25 text-success border border-success">← 返回首頁</span>
          <span class="fw-bold" style="font-family: 'Noto Serif TC', serif;">時光屋空間</span>
        </router-link>

        <div v-if="userInfo" class="d-flex align-items-center gap-2 gap-md-3">
          <span class="hud-pill d-none d-sm-inline-flex">👤 {{ userInfo.username }}</span>
          <span class="hud-pill">🏠 Lv.{{ userInfo.roomLevel }}</span>
          <span class="hud-pill hud-coin-pill">✦ {{ userInfo.coins }}</span>
        </div>
      </div>
    </nav>

    <div class="container mt-3">
      <!-- 提示訊息條 -->
      <div v-if="toastMsg" class="alert alert-success bg-success bg-opacity-25 text-light border-success py-2 px-3 d-flex justify-content-between align-items-center">
        <span>✨ {{ toastMsg }}</span>
        <button class="btn-close btn-close-white btn-sm" @click="toastMsg = ''"></button>
      </div>

      <!-- 遊戲四大功能分頁列 -->
      <div class="game-nav-tabs mb-4">
        <button class="game-tab-btn" :class="{ active: activeTab === 'cultivation' }" @click="activeTab = 'cultivation'">
          🌱 神秘時光屋（培育）
        </button>
        <button class="game-tab-btn" :class="{ active: activeTab === 'gallery' }" @click="activeTab = 'gallery'">
          🖼️ 專屬創作畫廊 ({{ artworks.length }})
        </button>
        <button class="game-tab-btn" :class="{ active: activeTab === 'room3d' }" @click="activeTab = 'room3d'">
          🛋️ 3D 療癒房間
        </button>
        <button class="game-tab-btn" :class="{ active: activeTab === 'shop' }" @click="activeTab = 'shop'">
          🛍️ 點數商城
        </button>
      </div>

      <!-- =====================================
           分頁 1：神秘時光屋（水晶與菌類養成）
           ===================================== -->
      <div v-if="activeTab === 'cultivation'">
        <div class="mb-4">
          <h2 class="mb-1" style="font-family: 'Noto Serif TC', serif;">神秘時光屋</h2>
          <p class="text-secondary mb-0 small">播種發光晶核與稀有孢子，隨著真實時間經過採收賺取虛擬點數。</p>
        </div>

        <div class="row g-4">
          <div v-for="slot in slots" :key="slot.slotIndex" class="col-md-6">
            <div class="terrarium-card" :class="{ 'is-ready': getSlotStatus(slot).isReady }">
              <div class="d-flex justify-content-between align-items-center mb-3">
                <span class="badge bg-dark border border-secondary text-light-50">
                  培養槽 #0{{ slot.slotIndex + 1 }}
                </span>
                <span v-if="slot.seedType" class="small" :style="{ color: getSeedInfo(slot.seedType)?.color }">
                  {{ getSlotStatus(slot).isReady ? '✨ 已完全成熟！' : '⏳ 生長中...' }}
                </span>
                <span v-else class="small text-secondary">空置中</span>
              </div>

              <div class="dome-visual">
                <svg width="110" height="130" viewBox="0 0 120 140">
                  <ellipse cx="60" cy="122" rx="44" ry="10" fill="#2a2733" />
                  <g v-if="!slot.seedType">
                    <text x="60" y="78" text-anchor="middle" fill="#6c6a78" font-size="12">點擊下方播種</text>
                  </g>
                  <g
                    v-else
                    :style="{
                      transform: `scale(${0.45 + (getSlotStatus(slot).percent / 100) * 0.55})`,
                      transformOrigin: '60px 120px',
                      transition: 'transform 0.5s ease'
                    }"
                  >
                    <g v-if="getSeedInfo(slot.seedType)?.category === 'crystal'">
                      <polygon
                        points="60,28 74,75 60,120 46,75"
                        :fill="getSeedInfo(slot.seedType)?.color"
                        :style="{ filter: getSlotStatus(slot).isReady ? `drop-shadow(0 0 12px ${getSeedInfo(slot.seedType)?.color})` : 'none' }"
                      />
                      <polygon points="40,55 52,85 42,120 30,90" :fill="getSeedInfo(slot.seedType)?.color" opacity="0.75" />
                      <polygon points="80,52 92,88 78,120 68,85" :fill="getSeedInfo(slot.seedType)?.color" opacity="0.8" />
                    </g>
                    <g v-else>
                      <path d="M56 120 Q58 85 60 65 Q62 85 64 120 Z" fill="#d8d5e2" />
                      <path
                        d="M28 68 Q60 22 92 68 Q60 76 28 68 Z"
                        :fill="getSeedInfo(slot.seedType)?.color"
                        :style="{ filter: getSlotStatus(slot).isReady ? `drop-shadow(0 0 12px ${getSeedInfo(slot.seedType)?.color})` : 'none' }"
                      />
                      <circle cx="48" cy="54" r="4" fill="#fff" opacity="0.7" />
                      <circle cx="68" cy="50" r="5" fill="#fff" opacity="0.7" />
                    </g>
                  </g>
                </svg>
              </div>

              <div v-if="!slot.seedType">
                <h5 class="mb-2 text-light-75">尚未播種任何晶核</h5>
                <p class="small text-secondary mb-3">選擇一種晶核或孢子開始培育</p>
                <button class="btn btn-outline-light rounded-pill px-4" @click="openPlantModal(slot.slotIndex)">
                  + 選擇品種播種
                </button>
              </div>

              <div v-else>
                <h5 class="mb-1">{{ getSeedInfo(slot.seedType)?.name }}</h5>
                <div class="small text-secondary">
                  預計收穫：<span class="text-warning">✦ {{ getSeedInfo(slot.seedType)?.reward }}</span>
                </div>
                <div class="growth-bar-track">
                  <div class="growth-bar-fill" :style="{ width: getSlotStatus(slot).percent + '%' }"></div>
                </div>
                <div v-if="!getSlotStatus(slot).isReady" class="small text-info">
                  距離成熟還剩：<strong>{{ getSlotStatus(slot).remainText }}</strong>
                </div>
                <button
                  v-else
                  class="harvest-btn mt-1"
                  :disabled="isProcessing"
                  @click="handleHarvest(slot.slotIndex)"
                >
                  ✨ 立即採收 (+{{ getSeedInfo(slot.seedType)?.reward }} 點數)
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- =====================================
           分頁 2：專屬創作畫廊（上傳 + 完整度算分）
           ===================================== -->
      <div v-else-if="activeTab === 'gallery'">
        <div class="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
          <div>
            <h2 class="mb-1" style="font-family: 'Noto Serif TC', serif;">專屬創作畫廊</h2>
            <p class="text-secondary mb-0 small">上傳繪畫作品並填寫完整創作背景，最高可獲得 ✦ 80 虛擬點數獎勵（作品會自動掛上 3D 房間牆面）。</p>
          </div>
          <button class="btn harvest-btn px-4" @click="openUploadModal">
            + 上傳新畫作
          </button>
        </div>

        <div v-if="artworks.length === 0" class="text-center py-5 rounded-4 border border-secondary border-opacity-25 bg-dark bg-opacity-50">
          <div class="fs-1 mb-2">🎨</div>
          <h5>你的畫廊目前還是空的</h5>
          <p class="text-secondary small mb-3">上傳第一幅作品，讓系統為你裱框展示並賺取點數吧！</p>
          <button class="btn btn-outline-warning rounded-pill px-4" @click="openUploadModal">立即上傳作品</button>
        </div>

        <div v-else class="row g-4">
          <div v-for="art in artworks" :key="art._id" class="col-sm-6 col-lg-4">
            <div class="art-frame-card" @click="selectedArtwork = art">
              <div class="art-matting-box mb-3">
                <img :src="art.imageUrl" :alt="art.title" />
              </div>
              <div class="d-flex justify-content-between align-items-start gap-2 mb-1">
                <h5 class="mb-0 text-truncate" style="font-family: 'Noto Serif TC', serif;">{{ art.title }}</h5>
                <span class="badge bg-warning bg-opacity-10 text-warning border border-warning border-opacity-25">
                  +✦ {{ art.earnedCoins }}
                </span>
              </div>
              <div class="small text-info mb-2"># {{ art.category }}</div>
              <p class="small text-secondary text-truncate mb-0 mt-auto">
                {{ art.story || '（未填寫創作故事）' }}
              </p>
            </div>
          </div>
        </div>
      </div>

      <!-- =====================================
           分頁 3：3D 療癒房間（固定視角編輯器）
           ===================================== -->
      <div v-else-if="activeTab === 'room3d'">
        <div class="d-flex flex-wrap justify-content-between align-items-end gap-2 mb-3">
          <div>
            <h2 class="mb-1" style="font-family: 'Noto Serif TC', serif;">3D 療癒房間</h2>
            <p class="text-secondary mb-0 small">
              點擊下方「倉庫家具」後再點擊地板即可擺放；點擊已擺放的家具可進行旋轉、移動或收回倉庫。
            </p>
          </div>
        </div>

        <Room3DCanvas
          :room-level="userInfo?.roomLevel || 1"
          :inventory="inventory"
          :placed-furniture="placedFurniture"
          :artworks="artworks"
          :catalog="shopCatalog"
          :is-saving="isProcessing"
          @save="handleSaveRoom"
        />
      </div>

      <!-- =====================================
           分頁 4：點數商城（家具與空間擴建）
           ===================================== -->
      <div v-else-if="activeTab === 'shop'">
        <div class="mb-4">
          <h2 class="mb-1" style="font-family: 'Noto Serif TC', serif;">點數商城</h2>
          <p class="text-secondary mb-0 small">使用培育結晶與創作畫作累積的點數，兌換專屬家具與房間擴建許可證。</p>
        </div>

        <!-- 空間擴建計畫橫幅 -->
        <div class="expansion-banner d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
          <div>
            <div class="badge bg-warning text-dark mb-1">SPACE EXPANSION</div>
            <h4 class="mb-1" style="font-family: 'Noto Serif TC', serif;">
              空間擴建許可證（目前等級：Lv.{{ userInfo?.roomLevel || 1 }}）
            </h4>
            <p class="small text-light-75 mb-0">
              {{ nextExpansionCost ? '擴大 3D 房間地板面積，容納更多風格家具與大型擺設！' : '恭喜！你的時光屋已經擴建至最大坪數。' }}
            </p>
          </div>
          <button
            v-if="nextExpansionCost"
            class="btn harvest-btn px-4"
            :disabled="isProcessing || (userInfo && userInfo.coins < nextExpansionCost)"
            @click="handleExpandRoom"
          >
            升級至 Lv.{{ (userInfo?.roomLevel || 1) + 1 }} (✦ {{ nextExpansionCost }})
          </button>
        </div>

        <!-- 家具商品網格 -->
        <div class="row g-4">
          <div v-for="item in shopCatalog" :key="item.id" class="col-sm-6 col-lg-4">
            <div class="shop-item-card">
              <div>
                <div class="d-flex justify-content-between align-items-center mb-2">
                  <span class="badge bg-dark border border-secondary text-light-50">{{ item.category }}</span>
                  <span class="small text-info">已持有：{{ getOwnedCount(item.id) }} 件</span>
                </div>
                <h5 class="mb-2" :style="{ color: item.color, fontFamily: 'Noto Serif TC', fontWeight: 700 }">
                  {{ item.name }}
                </h5>
                <p class="small text-secondary mb-4">{{ item.desc }}</p>
              </div>

              <div class="d-flex justify-content-between align-items-center pt-3 border-top border-secondary border-opacity-25">
                <span class="fw-bold text-warning">✦ {{ item.price }}</span>
                <button
                  class="btn btn-sm btn-outline-warning rounded-pill px-3"
                  :disabled="isProcessing || (userInfo && userInfo.coins < item.price)"
                  @click="handleBuyFurniture(item.id)"
                >
                  兌換購買
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 彈窗 A：選擇播種品種 -->
    <div v-if="plantingSlotIndex !== null" class="custom-modal-backdrop" @click.self="plantingSlotIndex = null">
      <div class="custom-modal-box">
        <button class="btn-close btn-close-white float-end" @click="plantingSlotIndex = null"></button>
        <h4 class="mb-1" style="font-family: 'Noto Serif TC', serif;">選擇培育品種</h4>
        <p class="small text-secondary mb-3">培養槽 #0{{ plantingSlotIndex + 1 }} · 目前持有 ✦ {{ userInfo?.coins }}</p>

        <div class="d-flex flex-column gap-3">
          <div v-for="seed in catalog" :key="seed.id" class="seed-option-card">
            <div>
              <div class="fw-bold" :style="{ color: seed.color }">
                {{ seed.category === 'crystal' ? '💎' : '🍄' }} {{ seed.name }}
              </div>
              <div class="small text-secondary mt-1">
                成長時間：{{ seed.durationSeconds }} 秒 ｜ 收穫：<span class="text-warning">✦ {{ seed.reward }}</span>
              </div>
            </div>
            <button
              class="btn btn-sm btn-outline-warning rounded-pill px-3"
              :disabled="isProcessing || (userInfo && userInfo.coins < seed.cost)"
              @click="handlePlant(seed.id)"
            >
              播種 (✦ {{ seed.cost }})
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- 彈窗 B：上傳新畫作與即時算分 -->
    <div v-if="showUploadModal" class="custom-modal-backdrop" @click.self="showUploadModal = false">
      <div class="custom-modal-box" style="max-width: 500px;">
        <button class="btn-close btn-close-white float-end" @click="showUploadModal = false"></button>
        <h4 class="mb-3" style="font-family: 'Noto Serif TC', serif;">上傳創作作品</h4>

        <form @submit.prevent="handleArtworkUpload">
          <div class="mb-3">
            <label class="upload-drop-zone w-100">
              <input type="file" accept="image/*" class="d-none" @change="onFileSelected" />
              <div v-if="!uploadPreviewUrl">
                <div class="fs-3 mb-1">🖼️</div>
                <div class="small text-light">點擊選擇你的繪畫圖片 (JPG / PNG / WebP)</div>
              </div>
              <div v-else>
                <img :src="uploadPreviewUrl" class="upload-preview-img mb-2" />
                <div class="small text-warning">點擊可更換其他圖片</div>
              </div>
            </label>
          </div>

          <div class="mb-3">
            <label class="form-label small">作品名稱 <span class="text-danger">*</span></label>
            <input
              type="text"
              v-model="uploadForm.title"
              placeholder="為這幅畫作取個名字..."
              class="form-control bg-dark text-light border-secondary"
              required
            />
          </div>

          <div class="mb-3">
            <label class="form-label small">作品分類 (+15 點數)</label>
            <select v-model="uploadForm.category" class="form-select bg-dark text-light border-secondary">
              <option value="原創插畫">原創插畫</option>
              <option value="奇幻場景">奇幻場景</option>
              <option value="角色設定">角色設定</option>
              <option value="日常速寫">日常速寫</option>
            </select>
          </div>

          <div class="mb-3">
            <label class="form-label small d-flex justify-content-between">
              <span>創作背景與故事 (滿 25 字可獲得最高 +35 點數)</span>
              <span class="text-secondary">{{ uploadForm.story.trim().length }} 字</span>
            </label>
            <textarea
              v-model="uploadForm.story"
              rows="3"
              placeholder="分享這張圖的靈感來源或世界觀故事..."
              class="form-control bg-dark text-light border-secondary"
            ></textarea>
          </div>

          <div class="score-preview-box mb-4 d-flex justify-content-between align-items-center">
            <span class="small text-light">預估完整度獎勵：</span>
            <span class="fw-bold text-warning fs-5">✦ {{ estimatedReward }} 點數</span>
          </div>

          <button type="submit" class="btn harvest-btn w-100 py-2" :disabled="isProcessing || !uploadFile">
            {{ isProcessing ? '上傳與裱框中...' : `確認上傳並領取 ✦ ${estimatedReward} 點數` }}
          </button>
        </form>
      </div>
    </div>

    <!-- 彈窗 C：檢視畫作大圖與故事 -->
    <div v-if="selectedArtwork" class="custom-modal-backdrop" @click.self="selectedArtwork = null">
      <div class="custom-modal-box" style="max-width: 640px;">
        <button class="btn-close btn-close-white float-end" @click="selectedArtwork = null"></button>
        <div class="text-center my-3">
          <img :src="selectedArtwork.imageUrl" class="img-fluid rounded-3" style="max-height: 52vh;" />
        </div>
        <div class="d-flex justify-content-between align-items-center mb-2">
          <h4 class="mb-0" style="font-family: 'Noto Serif TC', serif;">{{ selectedArtwork.title }}</h4>
          <span class="badge bg-info bg-opacity-25 text-info">{{ selectedArtwork.category }}</span>
        </div>
        <p class="text-light-75 small lh-lg mb-4">
          {{ selectedArtwork.story || '作者尚未留下創作故事。' }}
        </p>
        <div class="d-flex justify-content-between align-items-center border-top border-secondary border-opacity-25 pt-3">
          <span class="small text-warning">此作品已為你賺取 ✦ {{ selectedArtwork.earnedCoins }} 點數</span>
          <button class="btn btn-sm btn-outline-danger" @click="handleDeleteArtwork(selectedArtwork._id)">移除作品</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { useRouter } from 'vue-router';
import Room3DCanvas from '../components/Room3DCanvas.vue';

const router = useRouter();
const activeTab = ref('cultivation');
const userInfo = ref(null);
const slots = ref([]);
const catalog = ref([]);
const plantingSlotIndex = ref(null);
const isProcessing = ref(false);
const toastMsg = ref('');
const nowTime = ref(Date.now());
let clockTimer = null;

// 畫廊狀態
const artworks = ref([]);
const showUploadModal = ref(false);
const selectedArtwork = ref(null);
const uploadFile = ref(null);
const uploadPreviewUrl = ref('');
const uploadForm = ref({ title: '', category: '原創插畫', story: '' });

// 3D 房間與商城狀態
const inventory = ref([]);
const placedFurniture = ref([]);
const shopCatalog = ref([]);
const nextExpansionCost = ref(null);

const estimatedReward = computed(() => {
  let score = 30;
  if (uploadForm.value.category) score += 15;
  const len = uploadForm.value.story.trim().length;
  if (len >= 25) score += 35;
  else if (len > 0) score += 15;
  return score;
});

const getToken = () => localStorage.getItem('crystaltree_token');

const syncLocalUser = (updates) => {
  if (userInfo.value) {
    userInfo.value = { ...userInfo.value, ...updates };
    localStorage.setItem('crystaltree_user', JSON.stringify(userInfo.value));
  }
};

const fetchSpaceData = async () => {
  const token = getToken();
  if (!token) {
    router.push('/');
    return;
  }

  try {
    const res = await fetch('/api/space', {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!res.ok) {
      localStorage.removeItem('crystaltree_token');
      localStorage.removeItem('crystaltree_user');
      router.push('/');
      return;
    }
    const data = await res.json();
    userInfo.value = data.user;
    slots.value = data.slots;
    catalog.value = data.catalog;
    localStorage.setItem('crystaltree_user', JSON.stringify(data.user));
  } catch (err) {
    console.error('載入時光屋失敗:', err);
  }
};

const fetchArtworks = async () => {
  try {
    const res = await fetch('/api/gallery', {
      headers: { Authorization: `Bearer ${getToken()}` }
    });
    if (res.ok) {
      const data = await res.json();
      artworks.value = data.artworks;
    }
  } catch (err) {
    console.error('載入畫廊失敗:', err);
  }
};

const fetchRoomData = async () => {
  try {
    const res = await fetch('/api/room', {
      headers: { Authorization: `Bearer ${getToken()}` }
    });
    if (res.ok) {
      const data = await res.json();
      inventory.value = data.inventory;
      placedFurniture.value = data.placedFurniture;
      shopCatalog.value = data.catalog;
      nextExpansionCost.value = data.nextExpansionCost;
    }
  } catch (err) {
    console.error('載入房間資料失敗:', err);
  }
};

const getSeedInfo = (seedType) => catalog.value.find((item) => item.id === seedType);

const getSlotStatus = (slot) => {
  if (!slot.seedType || !slot.plantedAt) {
    return { percent: 0, isReady: false, remainText: '' };
  }
  const seed = getSeedInfo(slot.seedType);
  const totalMs = (seed ? seed.durationSeconds : slot.harvestMinutes * 60) * 1000;
  const elapsedMs = Math.max(0, nowTime.value - new Date(slot.plantedAt).getTime());
  const percent = Math.min(100, (elapsedMs / totalMs) * 100);
  const isReady = elapsedMs >= totalMs;
  const remainSec = Math.max(0, Math.ceil((totalMs - elapsedMs) / 1000));

  const mins = Math.floor(remainSec / 60);
  const secs = remainSec % 60;
  const remainText = mins > 0 ? `${mins} 分 ${secs} 秒` : `${secs} 秒`;

  return { percent, isReady, remainText };
};

const openPlantModal = (slotIndex) => {
  plantingSlotIndex.value = slotIndex;
};

const handlePlant = async (seedType) => {
  isProcessing.value = true;
  try {
    const res = await fetch('/api/space/plant', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${getToken()}`
      },
      body: JSON.stringify({ slotIndex: plantingSlotIndex.value, seedType })
    });
    const data = await res.json();
    if (!res.ok) {
      alert(data.message || '播種失敗');
      return;
    }
    slots.value = data.slots;
    syncLocalUser({ coins: data.coins });
    toastMsg.value = data.message;
    plantingSlotIndex.value = null;
  } finally {
    isProcessing.value = false;
  }
};

const handleHarvest = async (slotIndex) => {
  isProcessing.value = true;
  try {
    const res = await fetch('/api/space/harvest', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${getToken()}`
      },
      body: JSON.stringify({ slotIndex })
    });
    const data = await res.json();
    if (!res.ok) {
      alert(data.message || '採收失敗');
      return;
    }
    slots.value = data.slots;
    syncLocalUser({ coins: data.coins });
    toastMsg.value = data.message;
  } finally {
    isProcessing.value = false;
  }
};

// 畫作上傳與刪除
const openUploadModal = () => {
  uploadFile.value = null;
  uploadPreviewUrl.value = '';
  uploadForm.value = { title: '', category: '原創插畫', story: '' };
  showUploadModal.value = true;
};

const onFileSelected = (e) => {
  const file = e.target.files[0];
  if (!file) return;
  uploadFile.value = file;
  uploadPreviewUrl.value = URL.createObjectURL(file);
};

const handleArtworkUpload = async () => {
  if (!uploadFile.value) return;
  isProcessing.value = true;

  const formData = new FormData();
  formData.append('image', uploadFile.value);
  formData.append('title', uploadForm.value.title);
  formData.append('category', uploadForm.value.category);
  formData.append('story', uploadForm.value.story);

  try {
    const res = await fetch('/api/gallery/upload', {
      method: 'POST',
      headers: { Authorization: `Bearer ${getToken()}` },
      body: formData
    });
    const data = await res.json();
    if (!res.ok) {
      alert(data.message || '上傳失敗');
      return;
    }
    artworks.value.unshift(data.artwork);
    syncLocalUser({ coins: data.coins });
    toastMsg.value = data.message;
    showUploadModal.value = false;
  } finally {
    isProcessing.value = false;
  }
};

const handleDeleteArtwork = async (artId) => {
  if (!confirm('確定要從畫廊移除這幅作品嗎？（已獲得的點數不會被扣除）')) return;
  try {
    const res = await fetch(`/api/gallery/${artId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${getToken()}` }
    });
    if (res.ok) {
      artworks.value = artworks.value.filter((a) => a._id !== artId);
      selectedArtwork.value = null;
      toastMsg.value = '作品已從畫廊移除';
    }
  } catch (err) {
    alert('刪除時發生錯誤');
  }
};

// 點數商城與 3D 房間操作
const getOwnedCount = (itemId) => inventory.value.filter((id) => id === itemId).length;

const handleBuyFurniture = async (itemId) => {
  isProcessing.value = true;
  try {
    const res = await fetch('/api/room/buy', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${getToken()}`
      },
      body: JSON.stringify({ itemId })
    });
    const data = await res.json();
    if (!res.ok) {
      alert(data.message || '購買失敗');
      return;
    }
    inventory.value = data.inventory;
    syncLocalUser({ coins: data.coins });
    toastMsg.value = data.message;
  } finally {
    isProcessing.value = false;
  }
};

const handleExpandRoom = async () => {
  isProcessing.value = true;
  try {
    const res = await fetch('/api/room/expand', {
      method: 'POST',
      headers: { Authorization: `Bearer ${getToken()}` }
    });
    const data = await res.json();
    if (!res.ok) {
      alert(data.message || '擴建失敗');
      return;
    }
    syncLocalUser({ coins: data.coins, roomLevel: data.roomLevel });
    nextExpansionCost.value = data.nextExpansionCost;
    toastMsg.value = data.message;
  } finally {
    isProcessing.value = false;
  }
};

const handleSaveRoom = async (newPlacedList) => {
  isProcessing.value = true;
  try {
    const res = await fetch('/api/room/save', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${getToken()}`
      },
      body: JSON.stringify({ placedFurniture: newPlacedList })
    });
    const data = await res.json();
    if (res.ok) {
      placedFurniture.value = data.placedFurniture;
      toastMsg.value = data.message;
    }
  } finally {
    isProcessing.value = false;
  }
};

onMounted(() => {
  fetchSpaceData();
  fetchArtworks();
  fetchRoomData();
  clockTimer = setInterval(() => {
    nowTime.value = Date.now();
  }, 500);
});

onUnmounted(() => {
  clearInterval(clockTimer);
});
</script>

<style>
@import '../assets/SpaceView.css';
</style>