<template>
  <div class="space-page" :class="{ 'is-fullscreen-room': activeTab === 'room3d' || activeTab === 'cultivation' }">
    <!-- 頂部懸浮 HUD -->
    <header class="space-top-hud">
      <div class="position-relative">
        <button class="hamburger-btn" @click.stop="menuOpen = !menuOpen" title="開啟功能選單">
          <span class="hamburger-lines">
            <span></span><span></span><span></span>
          </span>
          <span class="d-none d-sm-inline small fw-bold">{{ currentTabTitle }}</span>
        </button>

        <!-- 漢堡下拉選單 -->
        <div v-if="menuOpen" class="hamburger-dropdown" @click.stop>
          <button
            class="menu-nav-item"
            :class="{ active: activeTab === 'room3d' }"
            @click="requestNavigate('room3d')"
          >
            <span class="menu-icon">🛋️</span>
            <span>3D 療癒房間</span>
          </button>
          <button
            class="menu-nav-item"
            :class="{ active: activeTab === 'cultivation' }"
            @click="requestNavigate('cultivation')"
          >
            <span class="menu-icon">🌱</span>
            <span>神秘時光屋（培養皿）</span>
          </button>
          <button
            class="menu-nav-item"
            :class="{ active: activeTab === 'gallery' }"
            @click="requestNavigate('gallery')"
          >
            <span class="menu-icon">🖼️</span>
            <span>專屬創作畫廊 ({{ artworks.length }})</span>
          </button>
          <button
            class="menu-nav-item"
            :class="{ active: activeTab === 'shop' }"
            @click="requestNavigate('shop')"
          >
            <span class="menu-icon">🛍️</span>
            <span>點數商城</span>
          </button>
          <div class="menu-divider"></div>
          <button class="menu-nav-item" @click="requestNavigate('home')">
            <span class="menu-icon">🏠</span>
            <span>回到首頁</span>
          </button>
        </div>
      </div>

      <!-- Bar 中央：白色細線外框「回到房間」按鈕 -->
      <div v-if="activeTab !== 'room3d'" class="hud-center-wrap">
        <button class="back-to-room-btn" @click="requestNavigate('room3d')">
          回到房間
        </button>
      </div>

      <div v-if="userInfo" class="d-flex align-items-center gap-2">
        <span class="hud-pill d-none d-sm-inline-flex">👤 {{ userInfo.username }}</span>
        <span class="hud-pill">🏠 Lv.{{ userInfo.roomLevel }}</span>
        <span class="hud-pill hud-coin-pill">✦ {{ userInfo.coins }}</span>
      </div>
    </header>

    <!-- =====================================
         分頁 1：全頁面 3D 療癒房間
         ===================================== -->
    <Room3DCanvas
      v-if="activeTab === 'room3d'"
      ref="roomCanvasRef"
      :room-level="userInfo?.roomLevel || 1"
      :custom-object-quota="userInfo?.customObjectQuota || 0"
      :custom-furniture="customFurniture"
      :inventory="inventory"
      :placed-furniture="placedFurniture"
      :artworks="artworks"
      :catalog="shopCatalog"
      :is-saving="isProcessing"
      @save="handleSaveRoom"
      @open-tab="requestNavigate"
      @open-custom-modal="openCustomUploadModal"
    />

    <!-- =====================================
         分頁 2：神秘時光屋（全螢幕無卡片專屬空間）
         ===================================== -->
    <div v-else-if="activeTab === 'cultivation'" class="cultivation-fullscreen-wrap">
      <Terrarium3DViewer
        v-if="currentSlot"
        :seed-info="currentSlot.seedType ? getSeedInfo(currentSlot.seedType) : null"
        :percent="getSlotStatus(currentSlot).percent"
        :is-ready="getSlotStatus(currentSlot).isReady"
      />

      <!-- 底部懸浮培育控制台 -->
      <div v-if="currentSlot" class="cultivation-floating-dock">
        <div class="d-flex justify-content-between align-items-center mb-2">
          <span class="badge bg-dark border border-secondary text-light-50">
            培養皿 #0{{ currentSlot.slotIndex + 1 }} / {{ slots.length }}
          </span>
          <span v-if="currentSlot.seedType" class="small fw-bold" :style="{ color: getSeedInfo(currentSlot.seedType)?.color }">
            {{ getSlotStatus(currentSlot).isReady ? '✨ 已完全成熟！' : '⏳ 生長中...' }}
          </span>
          <span v-else class="small text-secondary">空置中 · 拖曳旋轉 / 滾輪縮放</span>
        </div>

        <div v-if="!currentSlot.seedType" class="text-center py-1">
          <div class="small text-light-75 mb-2">尚未播種任何晶核或孢子</div>
          <button class="btn btn-sm btn-outline-light rounded-pill px-4" @click="openPlantModal(currentSlot.slotIndex)">
            + 選擇品種播種
          </button>
        </div>

        <div v-else class="text-center">
          <div class="d-flex justify-content-between align-items-center small">
            <span class="fw-bold text-light">{{ getSeedInfo(currentSlot.seedType)?.name }}</span>
            <span class="text-warning">預計收穫：✦ {{ getSeedInfo(currentSlot.seedType)?.reward }}</span>
          </div>
          <div class="growth-bar-track my-2">
            <div class="growth-bar-fill" :style="{ width: getSlotStatus(currentSlot).percent + '%' }"></div>
          </div>
          <div v-if="!getSlotStatus(currentSlot).isReady" class="small text-info">
            距離成熟還剩：<strong>{{ getSlotStatus(currentSlot).remainText }}</strong>
          </div>
          <button
            v-else
            class="harvest-btn btn-sm px-4 mt-1"
            :disabled="isProcessing"
            @click="handleHarvest(currentSlot.slotIndex)"
          >
            ✨ 立即採收 (+{{ getSeedInfo(currentSlot.seedType)?.reward }} 點數)
          </button>
        </div>

        <!-- < O o o > 培養槽切換控制列 -->
        <div class="slot-pager-bar mt-3 pt-2 border-top border-secondary border-opacity-25">
          <button
            class="slot-arrow-btn"
            :disabled="slots.length <= 1"
            @click="prevSlot"
            title="上一個培養皿"
          >
            &lt;
          </button>

          <div class="slot-dots-wrap">
            <button
              v-for="(s, idx) in slots"
              :key="s.slotIndex"
              class="slot-dot"
              :class="{
                active: idx === activeSlotCursor,
                ready: getSlotStatus(s).isReady
              }"
              :title="`培養皿 #0${s.slotIndex + 1}`"
              @click="activeSlotCursor = idx"
            ></button>
          </div>

          <button
            class="slot-arrow-btn"
            :disabled="slots.length <= 1"
            @click="nextSlot"
            title="下一個培養皿"
          >
            &gt;
          </button>
        </div>
      </div>
    </div>

    <!-- =====================================
         分頁 3：專屬創作畫廊
         ===================================== -->
    <div v-else-if="activeTab === 'gallery'" class="container space-subpage">
      <div class="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-3">
        <div>
          <h2 class="mb-1" style="font-family: 'Noto Serif TC', serif;">專屬創作畫廊</h2>
          <p class="text-secondary mb-0 small">點擊卡片可檢視作品大圖與創作故事（單張上限 10MB，禁止上傳重複圖片）。</p>
        </div>
        <button class="btn harvest-btn px-4" @click="openUploadModal">
          + 上傳新畫作
        </button>
      </div>

      <div class="filter-toolbar mb-4">
        <input
          type="text"
          v-model="gallerySearch"
          placeholder="🔍 搜尋作品名稱或創作故事..."
          class="form-control form-control-sm bg-dark text-light border-secondary"
          style="max-width: 260px;"
        />
        <div class="d-flex flex-wrap gap-2">
          <button
            v-for="cat in galleryCategories"
            :key="cat"
            class="btn btn-sm rounded-pill"
            :class="galleryFilterCat === cat ? 'btn-warning text-dark fw-bold' : 'btn-outline-secondary text-light'"
            @click="galleryFilterCat = cat"
          >
            {{ cat }}
          </button>
        </div>
      </div>

      <div v-if="filteredArtworks.length === 0" class="text-center py-5 rounded-4 border border-secondary border-opacity-25 bg-dark bg-opacity-50">
        <div class="fs-2 mb-2">🎨</div>
        <h6>{{ artworks.length === 0 ? '你的畫廊目前還是空的' : '找不到符合搜尋條件的作品' }}</h6>
        <button v-if="artworks.length === 0" class="btn btn-sm btn-outline-warning rounded-pill px-4 mt-2" @click="openUploadModal">
          立即上傳作品
        </button>
      </div>

      <div v-else class="row g-3">
        <div v-for="art in filteredArtworks" :key="art._id" class="col-6 col-sm-4 col-md-3 col-lg-2">
          <div class="art-frame-card compact-art-card" @click="selectedArtwork = art">
            <div class="art-matting-box compact-matting mb-2">
              <img :src="art.imageUrl" :alt="art.title" />
            </div>
            <div class="fw-bold small text-truncate" style="font-family: 'Noto Serif TC', serif;">
              {{ art.title }}
            </div>
            <div class="d-flex justify-content-between align-items-center mt-1">
              <span class="text-info" style="font-size: 0.7rem;">#{{ art.category }}</span>
              <span class="text-warning" style="font-size: 0.7rem;">+✦{{ art.earnedCoins }}</span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- =====================================
         分頁 4：點數商城
         ===================================== -->
    <div v-else-if="activeTab === 'shop'" class="container space-subpage">
      <div class="d-flex flex-wrap justify-content-between align-items-end gap-3 mb-3">
        <div>
          <h2 class="mb-1" style="font-family: 'Noto Serif TC', serif;">點數商城</h2>
          <p class="text-secondary mb-0 small">兌換家具擺設、培育晶種、額外培養皿與空間擴建。</p>
        </div>

        <div class="filter-toolbar">
          <input
            type="text"
            v-model="shopSearch"
            placeholder="🔍 搜尋商品名稱..."
            class="form-control form-control-sm bg-dark text-light border-secondary"
            style="max-width: 210px;"
          />
          <select v-model="shopFilterType" class="form-select form-select-sm bg-dark text-light border-secondary" style="width: auto;">
            <option value="all">全部分類</option>
            <option value="special">✨ 功能與擴建</option>
            <option value="furniture">🪑 房間家具</option>
            <option value="seed">🌱 培育晶種與菌類</option>
          </select>
        </div>
      </div>

      <div v-if="shopFilterType === 'all' || shopFilterType === 'special'" class="shop-category-section">
        <div class="small text-uppercase text-secondary fw-bold mb-3">✨ 空間與培育擴充</div>
        <div class="row g-3">
          <div class="col-6 col-md-4 col-lg-3">
            <div class="shop-item-card compact-shop-card">
              <div>
                <div class="d-flex justify-content-between align-items-center mb-1">
                  <span class="badge bg-warning text-dark" style="font-size: 0.68rem;">空間擴建</span>
                  <span class="small text-info">Lv.{{ userInfo?.roomLevel || 1 }}</span>
                </div>
                <div class="compact-shop-icon">🏠</div>
                <h6 class="mb-1 text-warning fw-bold">空間擴建許可證</h6>
                <p class="text-secondary mb-2" style="font-size: 0.75rem;">
                  {{ nextExpansionCost ? '擴大 3D 房間地板面積，容納更多家具。' : '已擴建至最大坪數。' }}
                </p>
              </div>
              <div class="d-flex justify-content-between align-items-center pt-2 border-top border-secondary border-opacity-25">
                <span class="fw-bold text-warning small">{{ nextExpansionCost ? `✦ ${nextExpansionCost}` : 'MAX' }}</span>
                <button
                  v-if="nextExpansionCost"
                  class="btn btn-xs btn-outline-warning rounded-pill px-2"
                  :disabled="isProcessing || (userInfo && userInfo.coins < nextExpansionCost)"
                  @click="handleExpandRoom"
                >
                  升級
                </button>
              </div>
            </div>
          </div>

          <div class="col-6 col-md-4 col-lg-3">
            <div class="shop-item-card compact-shop-card">
              <div>
                <div class="d-flex justify-content-between align-items-center mb-1">
                  <span class="badge bg-success bg-opacity-25 text-success border border-success" style="font-size: 0.68rem;">培育擴充</span>
                  <span class="small text-info">已擁有：{{ slots.length }} 個</span>
                </div>
                <div class="compact-shop-icon">🔮</div>
                <h6 class="mb-1 text-light fw-bold">增設玻璃培養皿</h6>
                <p class="text-secondary mb-2" style="font-size: 0.75rem;">
                  {{ nextSlotCost ? '增加 1 個時光屋培育槽，同時培育更多晶核（上限 6000 點）。' : '已達最大培養皿數量上限（5 個）。' }}
                </p>
              </div>
              <div class="d-flex justify-content-between align-items-center pt-2 border-top border-secondary border-opacity-25">
                <span class="fw-bold text-warning small">{{ nextSlotCost ? `✦ ${nextSlotCost}` : '已滿' }}</span>
                <button
                  v-if="nextSlotCost"
                  class="btn btn-xs btn-outline-warning rounded-pill px-2"
                  :disabled="isProcessing || (userInfo && userInfo.coins < nextSlotCost)"
                  @click="handleBuySlot"
                >
                  購買
                </button>
              </div>
            </div>
          </div>

          <div class="col-6 col-md-4 col-lg-3">
            <div class="shop-item-card compact-shop-card">
              <div>
                <div class="d-flex justify-content-between align-items-center mb-1">
                  <span class="badge bg-info bg-opacity-25 text-info border border-info" style="font-size: 0.68rem;">專屬自訂</span>
                  <span class="small text-info">{{ (userInfo?.customObjectQuota || 0) >= 1 ? '已擁有 (1/1)' : '限購 1 個' }}</span>
                </div>
                <div class="compact-shop-icon">🧊</div>
                <h6 class="mb-1 text-info fw-bold">自定義 3D 物件</h6>
                <p class="text-secondary mb-2" style="font-size: 0.75rem;">
                  給予玩家上傳 1 個專屬 3D 物件並作為裝飾擺放在自家中。
                </p>
              </div>
              <div class="d-flex justify-content-between align-items-center pt-2 border-top border-secondary border-opacity-25">
                <span class="fw-bold text-warning small">{{ (userInfo?.customObjectQuota || 0) >= 1 ? '已解鎖' : '✦ 12000' }}</span>
                <button
                  v-if="(userInfo?.customObjectQuota || 0) < 1"
                  class="btn btn-xs btn-outline-info rounded-pill px-2"
                  :disabled="isProcessing || (userInfo && userInfo.coins < 12000)"
                  @click="handleBuyCustomObject"
                >
                  兌換
                </button>
                <button
                  v-else
                  class="btn btn-xs btn-info text-dark fw-bold rounded-pill px-2"
                  @click="openCustomUploadModal"
                >
                  上傳模型
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div v-if="(shopFilterType === 'all' || shopFilterType === 'furniture') && filteredFurnitureItems.length > 0" class="shop-category-section">
        <div class="small text-uppercase text-secondary fw-bold mb-3">🪑 房間家具與擺設</div>
        <div class="row g-3">
          <div v-for="item in filteredFurnitureItems" :key="item.id" class="col-6 col-md-4 col-lg-3">
            <div class="shop-item-card compact-shop-card">
              <div>
                <div class="d-flex justify-content-between align-items-center mb-1">
                  <span class="badge bg-dark border border-secondary text-light-50" style="font-size: 0.68rem;">
                    {{ formatCategoryLabel(item.category) }}
                  </span>
                  <span class="text-info" style="font-size: 0.72rem;">持有：{{ getOwnedCount(item.id) }}</span>
                </div>

                <div
                  v-if="item.thumbnailUrl"
                  class="text-center rounded-2 mb-2 py-1"
                  style="background: radial-gradient(circle, rgba(124,217,168,0.12), rgba(18,17,26,0.7));"
                >
                  <img :src="item.thumbnailUrl" :alt="item.name" style="height: 76px; object-fit: contain;" />
                </div>

                <h6 class="mb-1 text-truncate" :style="{ color: item.color || '#e5b887', fontFamily: 'Noto Serif TC', fontWeight: 700 }">
                  {{ item.name }}
                </h6>
                <p class="text-secondary text-truncate mb-2" style="font-size: 0.75rem;">{{ item.desc || item.description }}</p>
              </div>

              <div class="d-flex justify-content-between align-items-center pt-2 border-top border-secondary border-opacity-25">
                <span class="fw-bold text-warning small">✦ {{ item.price }}</span>
                <button
                  class="btn btn-xs btn-outline-warning rounded-pill px-2"
                  :disabled="isProcessing || (userInfo && userInfo.coins < item.price)"
                  @click="handleBuyFurniture(item.id)"
                >
                  兌換
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div v-if="(shopFilterType === 'all' || shopFilterType === 'seed') && filteredSeedShopItems.length > 0" class="shop-category-section">
        <div class="small text-uppercase text-secondary fw-bold mb-3">🌱 培育晶種與發光菌類</div>
        <div class="row g-3">
          <div v-for="item in filteredSeedShopItems" :key="item.id" class="col-6 col-md-4 col-lg-3">
            <div class="shop-item-card compact-shop-card">
              <div>
                <div class="d-flex justify-content-between align-items-center mb-1">
                  <span class="badge bg-dark border border-secondary text-light-50" style="font-size: 0.68rem;">
                    {{ formatCategoryLabel(item.category) }}
                  </span>
                  <span class="text-warning" style="font-size: 0.72rem;">收穫 ✦{{ item.harvestCoins }}</span>
                </div>

                <div
                  v-if="item.thumbnailUrl"
                  class="text-center rounded-2 mb-2 py-1"
                  style="background: radial-gradient(circle, rgba(124,217,168,0.12), rgba(18,17,26,0.7));"
                >
                  <img :src="item.thumbnailUrl" :alt="item.name" style="height: 76px; object-fit: contain;" />
                </div>

                <h6 class="mb-1 text-truncate" :style="{ color: item.color || '#6be39b', fontFamily: 'Noto Serif TC', fontWeight: 700 }">
                  {{ item.name }}
                </h6>
                <p class="text-secondary text-truncate mb-2" style="font-size: 0.75rem;">{{ item.desc || item.description }}</p>
              </div>

              <div class="d-flex justify-content-between align-items-center pt-2 border-top border-secondary border-opacity-25">
                <span class="fw-bold text-warning small">播種 ✦ {{ item.price }}</span>
                <button
                  class="btn btn-xs btn-outline-success rounded-pill px-2"
                  @click="requestNavigate('cultivation')"
                >
                  前往培育
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 提醒視窗：房間設置尚未保存詢問是否保存 -->
    <div v-if="pendingNavTarget" class="custom-modal-backdrop" @click.self="pendingNavTarget = null">
      <div class="custom-modal-box text-center" style="max-width: 420px;">
        <div class="fs-2 mb-2">🛋️</div>
        <h5 class="mb-2" style="font-family: 'Noto Serif TC', serif;">房間配置尚未保存</h5>
        <p class="small text-secondary mb-4">
          你剛剛調整了房間內的家具擺設，是否要先保存變更再離開？
        </p>
        <div class="d-flex flex-column gap-2">
          <button class="btn harvest-btn py-2" :disabled="isProcessing" @click="confirmSaveAndLeave">
            {{ isProcessing ? '儲存中...' : '💾 儲存變更並離開' }}
          </button>
          <button class="btn btn-outline-warning rounded-pill py-2" @click="confirmDiscardAndLeave">
            不儲存，直接離開
          </button>
          <button class="btn btn-sm btn-link text-secondary text-decoration-none mt-1" @click="pendingNavTarget = null">
            取消，留在房間繼續編輯
          </button>
        </div>
      </div>
    </div>

    <!-- 彈窗 A：選擇播種品種 -->
    <div v-if="plantingSlotIndex !== null" class="custom-modal-backdrop" @click.self="plantingSlotIndex = null">
      <div class="custom-modal-box">
        <button class="btn-close btn-close-white float-end" @click="plantingSlotIndex = null"></button>
        <h4 class="mb-1" style="font-family: 'Noto Serif TC', serif;">選擇培育品種</h4>
        <p class="small text-secondary mb-3">培養皿 #0{{ plantingSlotIndex + 1 }} · 目前持有 ✦ {{ userInfo?.coins }}</p>

        <div class="d-flex flex-column gap-3" style="max-height: 60vh; overflow-y: auto;">
          <div v-for="seed in allSeedCatalog" :key="seed.id" class="seed-option-card">
            <div class="d-flex align-items-center gap-3">
              <img
                v-if="seed.thumbnailUrl"
                :src="seed.thumbnailUrl"
                class="flex-shrink-0"
                style="width: 44px; height: 44px; object-fit: contain; border-radius: 8px; background: rgba(255,255,255,0.05);"
              />
              <div>
                <div class="fw-bold" :style="{ color: seed.color }">
                  <span v-if="!seed.thumbnailUrl">{{ seed.category === 'crystal' ? '💎' : '🍄' }} </span>{{ seed.name }}
                </div>
                <div class="small text-secondary mt-1 d-flex flex-wrap align-items-center gap-1">
                  <span class="text-nowrap">成長時間：{{ seed.durationSeconds }} 秒</span>
                  <span class="text-nowrap">｜ 收穫：<span class="text-warning">✦ {{ seed.reward }}</span></span>
                </div>
              </div>
            </div>
            <button
              class="btn btn-sm btn-outline-warning rounded-pill px-3 text-nowrap flex-shrink-0"
              :disabled="isProcessing || (userInfo && userInfo.coins < seed.cost)"
              @click="handlePlant(seed.id)"
            >
              播種 (✦ {{ seed.cost }})
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- 彈窗 B：上傳新畫作 -->
    <div v-if="showUploadModal" class="custom-modal-backdrop" @click.self="showUploadModal = false">
      <div class="custom-modal-box" style="max-width: 500px;">
        <button class="btn-close btn-close-white float-end" @click="showUploadModal = false"></button>
        <h4 class="mb-3" style="font-family: 'Noto Serif TC', serif;">上傳創作作品</h4>

        <div v-if="uploadErrorMsg" class="alert alert-danger py-2 px-3 small mb-3">
          {{ uploadErrorMsg }}
        </div>

        <form @submit.prevent="handleArtworkUpload">
          <div class="mb-3">
            <label class="upload-drop-zone w-100">
              <input type="file" accept="image/*" class="d-none" @change="onFileSelected" />
              <div v-if="!uploadPreviewUrl">
                <div class="fs-3 mb-1">🖼️</div>
                <div class="small text-light">點擊選擇繪畫圖片 (JPG / PNG / WebP，最大 10MB)</div>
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
            {{ isProcessing ? '上傳與驗證中...' : `確認上傳並領取 ✦ ${estimatedReward} 點數` }}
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

    <!-- 彈窗 D：上傳玩家自定義 3D 物件 -->
    <div v-if="showCustomUploadModal" class="custom-modal-backdrop" @click.self="showCustomUploadModal = false">
      <div class="custom-modal-box" style="max-width: 460px;">
        <button class="btn-close btn-close-white float-end" @click="showCustomUploadModal = false"></button>
        <h4 class="mb-1" style="font-family: 'Noto Serif TC', serif;">🧊 上傳專屬自定義 3D 物件</h4>
        <p class="small text-secondary mb-3">
          每位玩家可上傳 1 個 3D 模型（支援 <code>.glb</code> / <code>.gltf</code>，上限 15MB），上傳後會自動縮放並放入你的倉庫。
        </p>

        <div v-if="customUploadError" class="alert alert-danger py-2 px-3 small mb-3">
          {{ customUploadError }}
        </div>

        <form @submit.prevent="handleCustomModelUpload">
          <div class="mb-3">
            <label class="upload-drop-zone w-100">
              <input type="file" accept=".glb,.gltf" class="d-none" @change="onCustomModelSelected" />
              <div class="fs-3 mb-1">📦</div>
              <div class="small text-info fw-bold">
                {{ customModelFile ? customModelFile.name : '點擊選擇 .glb 或 .gltf 3D 模型檔' }}
              </div>
            </label>
          </div>

          <div class="mb-3">
            <label class="form-label small">擺設名稱</label>
            <input
              type="text"
              v-model="customModelForm.name"
              placeholder="例如：我的專屬雕像"
              class="form-control bg-dark text-light border-secondary"
              required
            />
          </div>

          <div class="mb-4">
            <label class="form-label small">擺放位置規則</label>
            <select v-model="customModelForm.placementType" class="form-select bg-dark text-light border-secondary">
              <option value="floor">地面擺放 (Floor)</option>
              <option value="tabletop">桌面小物 (Tabletop)</option>
              <option value="wall">牆面掛飾 (Wall)</option>
              <option value="ceiling">天花板吊飾 (Ceiling)</option>
            </select>
          </div>

          <button type="submit" class="btn harvest-btn w-100 py-2" :disabled="isProcessing || !customModelFile">
            {{ isProcessing ? '上傳中...' : '確認上傳並放入倉庫' }}
          </button>
        </form>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { useRouter } from 'vue-router';
import Room3DCanvas from '../components/Room3DCanvas.vue';
import Terrarium3DViewer from '../components/Terrarium3DViewer.vue';

const router = useRouter();
const activeTab = ref('room3d');
const menuOpen = ref(false);
const userInfo = ref(null);
const roomCanvasRef = ref(null);
const pendingNavTarget = ref(null);

const slots = ref([]);
const activeSlotCursor = ref(0);
const nextSlotCost = ref(1600);
const catalog = ref([]);
const plantingSlotIndex = ref(null);
const isProcessing = ref(false);
const nowTime = ref(Date.now());
let clockTimer = null;

const currentTabTitle = computed(() => {
  const map = {
    room3d: '🛋️ 3D 療癒房間',
    cultivation: '🌱 神秘時光屋',
    gallery: '🖼️ 專屬創作畫廊',
    shop: '🛍️ 點數商城'
  };
  return map[activeTab.value] || '時光屋空間';
});

const executeNavigate = (target) => {
  menuOpen.value = false;
  if (target === 'home') {
    router.push('/');
  } else {
    activeTab.value = target;
  }
};

// 切換分頁或回首頁前檢查房間是否有未保存變更
const requestNavigate = (target) => {
  menuOpen.value = false;
  if (target === activeTab.value) return;

  if (activeTab.value === 'room3d' && roomCanvasRef.value?.isDirty) {
    pendingNavTarget.value = target;
    return;
  }
  executeNavigate(target);
};

const confirmSaveAndLeave = async () => {
  const target = pendingNavTarget.value;
  if (roomCanvasRef.value) {
    await handleSaveRoom(roomCanvasRef.value.localPlaced);
  }
  pendingNavTarget.value = null;
  if (target) executeNavigate(target);
};

const confirmDiscardAndLeave = () => {
  const target = pendingNavTarget.value;
  if (roomCanvasRef.value) {
    roomCanvasRef.value.discardChanges();
  }
  pendingNavTarget.value = null;
  if (target) executeNavigate(target);
};

const currentSlot = computed(() => {
  if (slots.value.length === 0) return null;
  const safeIdx = Math.min(activeSlotCursor.value, slots.value.length - 1);
  return slots.value[safeIdx];
});

const prevSlot = () => {
  if (slots.value.length <= 1) return;
  activeSlotCursor.value = (activeSlotCursor.value - 1 + slots.value.length) % slots.value.length;
};

const nextSlot = () => {
  if (slots.value.length <= 1) return;
  activeSlotCursor.value = (activeSlotCursor.value + 1) % slots.value.length;
};

const artworks = ref([]);
const gallerySearch = ref('');
const galleryFilterCat = ref('全部');
const galleryCategories = ['全部', '原創插畫', '奇幻場景', '角色設定', '日常速寫'];
const showUploadModal = ref(false);
const selectedArtwork = ref(null);
const uploadFile = ref(null);
const uploadPreviewUrl = ref('');
const uploadErrorMsg = ref('');
const uploadForm = ref({ title: '', category: '原創插畫', story: '' });

const filteredArtworks = computed(() => {
  const q = gallerySearch.value.trim().toLowerCase();
  return artworks.value.filter((art) => {
    const matchCat = galleryFilterCat.value === '全部' || art.category === galleryFilterCat.value;
    const matchText =
      !q ||
      art.title.toLowerCase().includes(q) ||
      (art.story && art.story.toLowerCase().includes(q));
    return matchCat && matchText;
  });
});

const inventory = ref([]);
const placedFurniture = ref([]);
const shopCatalog = ref([]);
const nextExpansionCost = ref(null);
const shopSearch = ref('');
const shopFilterType = ref('all');

const filteredFurnitureItems = computed(() => {
  const q = shopSearch.value.trim().toLowerCase();
  return shopCatalog.value.filter((item) => {
    if (item.isStarter) return false;
    if (item.category === 'expansion' || item.category === 'crystal' || item.category === 'mushroom') return false;
    return !q || item.name.toLowerCase().includes(q) || (item.desc && item.desc.toLowerCase().includes(q));
  });
});

const filteredSeedShopItems = computed(() => {
  const q = shopSearch.value.trim().toLowerCase();
  return shopCatalog.value.filter((item) => {
    if (item.category !== 'crystal' && item.category !== 'mushroom') return false;
    return !q || item.name.toLowerCase().includes(q) || (item.desc && item.desc.toLowerCase().includes(q));
  });
});

const allSeedCatalog = computed(() => {
  const studioSeeds = shopCatalog.value
    .filter((item) => item.category === 'crystal' || item.category === 'mushroom')
    .map((item) => ({
      id: item.id,
      name: item.name,
      category: item.category,
      color: item.category === 'crystal' ? '#6be39b' : '#6ec4e8',
      cost: item.price || 20,
      reward: item.harvestCoins || 50,
      durationSeconds: (item.growMinutes || 1) * 60,
      modelUrl: item.modelUrl,
      thumbnailUrl: item.thumbnailUrl
    }));

  const existingIds = new Set(catalog.value.map((s) => s.id));
  return [...catalog.value, ...studioSeeds.filter((s) => !existingIds.has(s.id))];
});

const formatCategoryLabel = (cat) => {
  const map = {
    furniture: '房間家具',
    crystal: '水晶晶種',
    mushroom: '發光菌類'
  };
  return map[cat] || cat;
};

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
    nextSlotCost.value = data.nextSlotCost;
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
      customFurniture.value = data.customFurniture; // ◀ 新增這一行
      syncLocalUser({
        coins: data.coins,
        roomLevel: data.roomLevel,
        customObjectQuota: data.customObjectQuota
      });
    }
  } catch (err) {
    console.error('載入房間資料失敗:', err);
  }
};

const getSeedInfo = (seedType) => allSeedCatalog.value.find((item) => item.id === seedType);

const getSlotStatus = (slot) => {
  if (!slot || !slot.seedType || !slot.plantedAt) {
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
  } finally {
    isProcessing.value = false;
  }
};

const openUploadModal = () => {
  uploadFile.value = null;
  uploadPreviewUrl.value = '';
  uploadErrorMsg.value = '';
  uploadForm.value = { title: '', category: '原創插畫', story: '' };
  showUploadModal.value = true;
};

const onFileSelected = (e) => {
  const file = e.target.files[0];
  if (!file) return;
  uploadErrorMsg.value = '';
  if (file.size > 10 * 1024 * 1024) {
    uploadErrorMsg.value = '⚠️ 檔案大小超過 10MB 上限，請選擇較小的圖片！';
    return;
  }
  uploadFile.value = file;
  uploadPreviewUrl.value = URL.createObjectURL(file);
};

const handleArtworkUpload = async () => {
  if (!uploadFile.value) return;
  isProcessing.value = true;
  uploadErrorMsg.value = '';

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
      uploadErrorMsg.value = data.message || '上傳失敗';
      return;
    }
    artworks.value.unshift(data.artwork);
    syncLocalUser({ coins: data.coins });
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
    }
  } catch (err) {
    alert('刪除時發生錯誤');
  }
};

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
  } finally {
    isProcessing.value = false;
  }
};

const handleBuySlot = async () => {
  isProcessing.value = true;
  try {
    const res = await fetch('/api/space/buy-slot', {
      method: 'POST',
      headers: { Authorization: `Bearer ${getToken()}` }
    });
    const data = await res.json();
    if (!res.ok) {
      alert(data.message || '購買失敗');
      return;
    }
    slots.value = data.slots;
    nextSlotCost.value = data.nextSlotCost;
    syncLocalUser({ coins: data.coins });
  } finally {
    isProcessing.value = false;
  }
};

const handleBuyCustomObject = async () => {
  isProcessing.value = true;
  try {
    const res = await fetch('/api/room/buy-custom-quota', {
      method: 'POST',
      headers: { Authorization: `Bearer ${getToken()}` }
    });
    const data = await res.json();
    if (!res.ok) {
      alert(data.message || '兌換失敗');
      return;
    }
    syncLocalUser({ coins: data.coins, customObjectQuota: data.customObjectQuota });
  } finally {
    isProcessing.value = false;
  }
};

// ▼▼▼ 從這裡開始貼上新增的自定義 3D 物件狀態與上傳函式 ▼▼▼
const customFurniture = ref(null);
const showCustomUploadModal = ref(false);
const customModelFile = ref(null);
const customUploadError = ref('');
const customModelForm = ref({ name: '我的專屬擺設', placementType: 'floor' });

const openCustomUploadModal = () => {
  customModelFile.value = null;
  customUploadError.value = '';
  customModelForm.value = {
    name: customFurniture.value?.name || '我的專屬擺設',
    placementType: customFurniture.value?.placementType || 'floor'
  };
  showCustomUploadModal.value = true;
};

const onCustomModelSelected = (e) => {
  const file = e.target.files[0];
  if (!file) return;
  customUploadError.value = '';
  if (file.size > 15 * 1024 * 1024) {
    customUploadError.value = '⚠️ 模型檔案超過 15MB 上限';
    return;
  }
  customModelFile.value = file;
  if (!customModelForm.value.name || customModelForm.value.name === '我的專屬擺設') {
    customModelForm.value.name = file.name.replace(/\.(glb|gltf)$/i, '');
  }
};

const handleCustomModelUpload = async () => {
  if (!customModelFile.value) return;
  isProcessing.value = true;
  customUploadError.value = '';

  const formData = new FormData();
  formData.append('modelFile', customModelFile.value);
  formData.append('name', customModelForm.value.name);
  formData.append('placementType', customModelForm.value.placementType);

  try {
    const res = await fetch('/api/room/upload-custom', {
      method: 'POST',
      headers: { Authorization: `Bearer ${getToken()}` },
      body: formData
    });
    const data = await res.json();
    if (!res.ok) {
      customUploadError.value = data.message || '上傳失敗';
      return;
    }
    customFurniture.value = data.customFurniture;
    inventory.value = data.inventory;
    placedFurniture.value = data.placedFurniture;
    shopCatalog.value = data.catalog;
    showCustomUploadModal.value = false;
    activeTab.value = 'room3d';
  } finally {
    isProcessing.value = false;
  }
};
// ▲▲▲ 貼到這裡為止 ▲▲▲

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
      if (roomCanvasRef.value) {
        roomCanvasRef.value.isDirty = false;
      }
    }
  } finally {
    isProcessing.value = false;
  }
};

const closeMenuOnOutside = () => {
  menuOpen.value = false;
};

const handleBeforeUnload = (e) => {
  if (activeTab.value === 'room3d' && roomCanvasRef.value?.isDirty) {
    e.preventDefault();
    e.returnValue = '';
  }
};

onMounted(() => {
  fetchSpaceData();
  fetchArtworks();
  fetchRoomData();
  clockTimer = setInterval(() => {
    nowTime.value = Date.now();
  }, 500);
  window.addEventListener('click', closeMenuOnOutside);
  window.addEventListener('beforeunload', handleBeforeUnload);
});

onUnmounted(() => {
  clearInterval(clockTimer);
  window.removeEventListener('click', closeMenuOnOutside);
  window.removeEventListener('beforeunload', handleBeforeUnload);
});
</script>

<style>
@import '../assets/SpaceView.css';
</style>