<template>
  <div class="crystal-app bg-dark-theme text-light" @mousemove="handleMouseSparkle">
    <!-- 1. 水晶樹生長 Loading 幕簾 (枯樹枝幹隨機長出 6~8 顆水晶 -> 飛入左上角 Logo) -->
    <div v-if="isLoading" ref="loadingCurtain" class="loading-curtain">
      <div class="loading-tree-wrapper">
        <div ref="loadingTreeRef" class="tree-layer-stack">
          <!-- 光禿枯樹主體 -->
          <img :src="treeLogoSrc" alt="晶神之樹" class="tree-layer-img" />

          <!-- 隨進度條依序在樹枝上長出的 6~8 顆隨機色彩與尺寸水晶 -->
          <div
            v-for="node in crystalNodes"
            :key="node.id"
            class="crystal-node"
            :style="getCrystalNodeStyle(node, true)"
          >
            <img
              :src="node.src"
              alt="水晶"
              class="crystal-sprite-img"
              :class="`type-${node.type}`"
            />
          </div>
        </div>
      </div>

      <div ref="loadingTextGroup" class="text-center">
        <div class="loading-brand">CrystalTree</div>
        <div class="loading-counter">{{ loadingPercent }}%</div>
        <div class="loading-line-track mx-auto">
          <div class="loading-line-fill" :style="{ width: loadingPercent + '%' }"></div>
        </div>
      </div>
    </div>

    <!-- 2. 奇幻星塵 Sparkle 滑鼠粒子層 -->
    <div ref="sparkleLayer" class="sparkle-layer"></div>

    <!-- 3. 永久固定導覽列 -->
    <nav class="navbar navbar-expand-lg navbar-dark fixed-top custom-navbar px-3 px-lg-5">
      <div class="container-fluid position-relative">
        <a class="navbar-brand d-flex align-items-center gap-2" href="#home">
          <!-- 無外框水晶樹 Logo（與 Loading 樹相同的隨機水晶配置） -->
          <span ref="navLogoRef" class="logo-box">
            <div class="tree-layer-stack">
              <img :src="treeLogoSrc" alt="CrystalTree Logo" class="tree-layer-img" />
              <div
                v-for="node in crystalNodes"
                :key="node.id"
                class="crystal-node"
                :style="getCrystalNodeStyle(node, false)"
              >
                <img
                  :src="node.src"
                  alt=""
                  class="crystal-sprite-img"
                  :class="`type-${node.type}`"
                />
              </div>
            </div>
          </span>
          <span class="brand-title">CrystalTree</span>
        </a>

        <!-- 手機版按鈕 -->
        <div class="d-flex d-lg-none align-items-center gap-2 ms-auto me-2">
          <button @click="startJourney" class="btn journey-btn btn-sm">Start Your Journey</button>
          <div class="position-relative">
            <button @click="showMobileNotice = !showMobileNotice" class="btn btn-outline-light btn-sm rounded-circle notice-icon">!</button>
            <div v-if="showMobileNotice" class="mobile-notice-popover">
              (提醒手機版會限制一些功能)
            </div>
          </div>
          <button class="btn btn-link text-light text-decoration-none p-0 ms-1" title="切換語系">🌐</button>
        </div>

        <button class="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#mainNav">
          <span class="navbar-toggler-icon"></span>
        </button>

        <div class="collapse navbar-collapse mobile-floating-menu" id="mainNav">
          <ul class="navbar-nav mx-auto gap-lg-4">
            <li v-if="!currentUser" class="nav-item d-lg-none">
              <a class="nav-link" href="#" @click.prevent="openAuthModal('login')">Sign in</a>
            </li>
            <li v-else class="nav-item d-lg-none">
              <a class="nav-link text-warning" href="#" @click.prevent="handleLogout">
                {{ currentUser.username }} (✦ {{ currentUser.coins }}) · 登出
              </a>
            </li>

            <li class="nav-item"><a class="nav-link" href="#about">About</a></li>
            <li class="nav-item"><a class="nav-link" href="#functions">Function</a></li>
            <li class="nav-item"><a class="nav-link" href="#contact">Contact</a></li>
          </ul>

          <div class="d-none d-lg-flex align-items-center gap-3">
            <button class="btn btn-link text-light text-decoration-none p-0" title="切換語系">🌐</button>

            <template v-if="!currentUser">
              <button @click="openAuthModal('login')" class="btn btn-link text-light text-decoration-none">Sign in</button>
            </template>

            <template v-else>
              <span class="user-coin-badge" title="目前擁有的虛擬點數">
                <span>{{ currentUser.username }}</span>
                <span>✦ {{ currentUser.coins }}</span>
              </span>
              <button @click="handleLogout" class="btn btn-link text-secondary text-decoration-none small p-0">登出</button>
            </template>

            <button @click="startJourney" class="btn journey-btn">Start Your Journey</button>
          </div>
        </div>
      </div>
    </nav>

    <!-- 區塊一：無縫循環可拖曳大圖展示軌道 -->
    <section id="home" class="showcase-hero">
      <div
        ref="viewportRef"
        class="showcase-viewport"
        @mousedown="onDragStart"
        @touchstart.passive="onDragStart"
        @mouseenter="pauseAutoPlay"
        @mouseleave="resumeAutoPlay"
      >
        <div ref="trackRef" class="showcase-track" :class="{ 'no-transition': isResettingLoop }">
          <div
            v-for="(slide, vIdx) in loopedSlides"
            :key="vIdx"
            class="showcase-slide"
            :class="{ 'is-active': virtualIndex === vIdx }"
            @click="handleCardClick(vIdx)"
          >
            <div class="showcase-card">
              <img :src="slide.img" :alt="slide.title" />
              <div class="showcase-caption">
                <h3 class="showcase-title">{{ slide.title }}</h3>
                <p class="mb-0 text-light-75">{{ slide.desc }}</p>
              </div>
            </div>
          </div>
        </div>

        <button class="arrow-btn prev-arrow" @click.stop="prevSlide" aria-label="上一張">&#10094;</button>
        <button class="arrow-btn next-arrow" @click.stop="nextSlide" aria-label="下一張">&#10095;</button>
      </div>

      <div class="time-bar-overlay">
        <div class="white-time-track">
          <div class="white-time-fill" :style="{ width: progressWidth + '%' }"></div>
        </div>
      </div>
    </section>

    <div class="editorial-spacer"></div>

    <!-- 區塊二：About -->
    <section id="about" ref="aboutSection" class="editorial-section">
      <div class="container">
        <div class="row align-items-center">
          <div class="col-lg-5 mb-4 mb-lg-0">
            <h2 ref="aboutTitle" class="editorial-display-title">About</h2>
            <p class="about-desc-text mt-3 mt-lg-4">
              {{ displayedAboutText }}<span v-if="aboutTypingActive" class="typing-cursor">|</span>
            </p>
          </div>

          <div class="col-lg-6 offset-lg-1">
            <div ref="aboutBox" class="preview-box p-0 overflow-hidden">
              <img
                src="/images/about-room.png"
                alt="CrystalTree 3D 房間世界觀展示圖"
                class="w-100 h-100 object-fit-cover"
              />
            </div>
          </div>
        </div>
      </div>
    </section>

    <div class="editorial-spacer"></div>

    <!-- 區塊三：Functions（僅點擊文字可切換功能，手機版示意圖靠右對齊） -->
    <section id="functions" ref="funcSection" class="editorial-section">
      <div class="container">
        <div class="row align-items-center func-mobile-stage">
          <div class="col-lg-5 func-menu-layer">
            <h2 ref="funcTitle" class="editorial-display-title">Functions</h2>
            <ul class="function-tree list-unstyled mt-4">
              <div ref="funcTreeLine" class="function-tree-line"></div>

              <li
                v-for="(fn, index) in functionList"
                :key="index"
                class="function-item"
                :class="{ active: activeFuncIndex === index, 'opacity-0': displayedFuncTitles[index].length === 0 }"
              >
                <span class="node-dot"></span>
                <span class="fn-title" @click="activeFuncIndex = index">
                  {{ displayedFuncTitles[index] }}<span v-if="activeTypingFuncIdx === index" class="typing-cursor">|</span>
                </span>
              </li>
            </ul>
          </div>

          <div class="col-lg-6 offset-lg-1 func-bg-layer">
            <div
              ref="funcBox"
              class="preview-box position-relative overflow-hidden p-0 text-center"
            >
              <!-- 1. 滿版背景圖片層 -->
              <img
                v-if="functionList[activeFuncIndex]?.image"
                :key="'img-' + activeFuncIndex"
                :src="functionList[activeFuncIndex].image"
                :alt="functionList[activeFuncIndex].title"
                class="position-absolute top-0 start-0 w-100 h-100 object-fit-cover func-detail-switch"
                style="z-index: 1;"
              />
          
              <!-- 2. 32% 半透明黑底與上方文字內容層 -->
              <div
                :key="'text-' + activeFuncIndex"
                class="func-detail-switch position-relative w-100 h-100 d-flex flex-column justify-content-center align-items-center p-4"
                style="z-index: 2; background-color: rgba(0, 0, 0, 0.32);"
              >
                <h4
                  class="text-warning mb-3"
                  style="font-family: 'Cormorant Garamond', serif; font-size: 1.9rem; text-shadow: 0 2px 8px rgba(0, 0, 0, 0.75);"
                >
                  {{ functionList[activeFuncIndex].title }}
                </h4>
                <p
                  class="text-light px-lg-4 lh-lg mb-0"
                  style="text-shadow: 0 1px 6px rgba(0, 0, 0, 0.85);"
                >
                  {{ functionList[activeFuncIndex].detail }}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <div class="editorial-spacer"></div>

    <!-- 區塊四：Contact Footer -->
    <footer id="contact" class="footer-section">
      <div class="container">
        <h3 class="mb-4" style="font-family: 'Cormorant Garamond', serif; font-size: 2.4rem;">Contact</h3>
        <div class="ps-2 text-secondary lh-lg">
          <p class="mb-2">Threads: @crystaltree_web</p>
          <p class="mb-0">e-mails: contact@crystaltree.example.com</p>
        </div>
      </div>
    </footer>

    <!-- Sign In / Register 會員認證彈窗 -->
    <div v-if="showSignInModal" class="custom-modal-backdrop" @click.self="showSignInModal = false">
      <div class="custom-modal-box">
        <button class="btn-close btn-close-white float-end" @click="showSignInModal = false"></button>

        <div class="auth-tabs mt-2">
          <button
            type="button"
            class="auth-tab-btn"
            :class="{ active: authMode === 'login' }"
            @click="switchAuthMode('login')"
          >
            Sign In 登入
          </button>
          <button
            type="button"
            class="auth-tab-btn"
            :class="{ active: authMode === 'register' }"
            @click="switchAuthMode('register')"
          >
            Register 註冊
          </button>
        </div>

        <div v-if="authNotice" class="auth-alert auth-alert-info">{{ authNotice }}</div>
        <div v-if="authError" class="auth-alert auth-alert-error">{{ authError }}</div>

        <form @submit.prevent="handleAuthSubmit">
          <div v-if="authMode === 'register'" class="mb-3">
            <label class="form-label small text-light-75">旅人名稱 (Username)</label>
            <input
              type="text"
              v-model="authForm.username"
              placeholder="例如：星光培育師"
              class="form-control bg-dark text-light border-secondary"
              required
            />
          </div>

          <div class="mb-3">
            <label class="form-label small text-light-75">電子信箱 (Email)</label>
            <input
              type="email"
              v-model="authForm.email"
              placeholder="name@example.com"
              class="form-control bg-dark text-light border-secondary"
              required
            />
          </div>

          <div class="mb-4">
            <label class="form-label small text-light-75">密碼 (Password)</label>
            <input
              type="password"
              v-model="authForm.password"
              placeholder="請輸入密碼"
              minlength="6"
              class="form-control bg-dark text-light border-secondary"
              required
            />
          </div>

          <button type="submit" class="btn journey-btn w-100 py-2" :disabled="isSubmitting">
            <span v-if="isSubmitting">處理中...</span>
            <span v-else>{{ authMode === 'login' ? '進入時光屋' : '建立帳號並領取 100 點數' }}</span>
          </button>
        </form>

        <div class="oauth-divider"><span>或使用其他方式</span></div>

        <button type="button" class="google-login-btn" @click="loginWithGoogle">
          <svg width="18" height="18" viewBox="0 0 24 24">
            <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"/>
            <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"/>
            <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"/>
            <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"/>
          </svg>
          <span>使用 Google 帳號繼續</span>
        </button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, nextTick, onMounted, onUnmounted } from 'vue';
import { useRouter } from 'vue-router';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

const router = useRouter();

// ==========================================
// 1. 水晶樹生長 Loading 幕簾 (枯樹枝幹隨機長出 6~8 顆水晶 -> 飛入 Logo)
// ==========================================
const isLoading = ref(true);
const loadingPercent = ref(0);
const loadingCurtain = ref(null);
const loadingTreeRef = ref(null);
const loadingTextGroup = ref(null);
const navLogoRef = ref(null);

const treeLogoSrc = './images/LOGO-Tree.png';

const crystalPalette = [
  { type: 'green', src: './images/Crystal-green.png', glow: '#7cd9a8' },
  { type: 'blue', src: './images/Crystal-blue.png', glow: '#6ec4e8' },
  { type: 'red', src: './images/Crystal-red.png', glow: '#f59aa8' },
  { type: 'orange', src: './images/Crystal-orange.png', glow: '#f4ac76' }
];

// 擴充為 14 個樹枝末端與分岔座標 (%)，讓樹冠更飽滿
const branchAnchorPoints = [
  { x: 24, y: 41 },
  { x: 28, y: 33 },
  { x: 31, y: 26 },
  { x: 37, y: 32 },
  { x: 40, y: 23 },
  { x: 45, y: 21 },
  { x: 47, y: 34 },
  { x: 52, y: 27 },
  { x: 56, y: 22 },
  { x: 61, y: 29 },
  { x: 65, y: 25 },
  { x: 69, y: 34 },
  { x: 73, y: 38 },
  { x: 51, y: 43 }
];

// 每次重新整理隨機抽出 10~14 個樹枝節點
const generateRandomCrystalNodes = () => {
  const minCount = 10; // 最少顆數（想更密可再調高，但不可超過 branchAnchorPoints 總數）
  const maxCount = branchAnchorPoints.length; // 最多 14 顆
  const count = Math.floor(Math.random() * (maxCount - minCount + 1)) + minCount;

  const shuffledAnchors = [...branchAnchorPoints]
    .sort(() => Math.random() - 0.5)
    .slice(0, count);

  return shuffledAnchors.map((pt, idx) => {
    const chosen = crystalPalette[Math.floor(Math.random() * crystalPalette.length)];
    const randomScale = +(0.65 + Math.random() * 0.5).toFixed(2);
    const randomRotate = Math.round((Math.random() - 0.5) * 34);
    const threshold = Math.round(10 + (idx / count) * 82);

    return {
      id: idx,
      x: pt.x,
      y: pt.y,
      type: chosen.type,
      src: chosen.src,
      glow: chosen.glow,
      scale: randomScale,
      rotate: randomRotate,
      threshold
    };
  });
};

const crystalNodes = ref(generateRandomCrystalNodes());

const getCrystalNodeStyle = (node, animateWithProgress) => {
  const grown = !animateWithProgress || loadingPercent.value >= node.threshold;
  const activeScale = grown ? node.scale : 0.05;
  return {
    left: `${node.x}%`,
    top: `${node.y}%`,
    transform: `translate(-50%, -50%) rotate(${node.rotate}deg) scale(${activeScale})`,
    opacity: grown ? 1 : 0,
    filter: grown && animateWithProgress ? `drop-shadow(0 0 6px ${node.glow})` : 'none'
  };
};

const runIntroLoader = () => {
  const counterObj = { val: 0 };
  gsap.to(counterObj, {
    val: 100,
    duration: 2.0,
    ease: 'power2.inOut',
    onUpdate: () => {
      loadingPercent.value = Math.round(counterObj.val);
    },
    onComplete: () => {
      if (loadingTreeRef.value && navLogoRef.value && loadingCurtain.value) {
        const treeRect = loadingTreeRef.value.getBoundingClientRect();
        const logoRect = navLogoRef.value.getBoundingClientRect();

        const deltaX = (logoRect.left + logoRect.width / 2) - (treeRect.left + treeRect.width / 2);
        const deltaY = (logoRect.top + logoRect.height / 2) - (treeRect.top + treeRect.height / 2);
        const targetScale = logoRect.width / treeRect.width;

        const tl = gsap.timeline({
          onComplete: () => {
            isLoading.value = false;
            ScrollTrigger.refresh();
          }
        });

        tl.to(loadingTextGroup.value, { opacity: 0, y: 12, duration: 0.35, ease: 'power2.in' })
          .to(
            loadingTreeRef.value,
            {
              x: deltaX,
              y: deltaY,
              scale: targetScale,
              duration: 0.85,
              ease: 'power3.inOut'
            },
            '<'
          )
          .to(
            loadingCurtain.value,
            {
              backgroundColor: 'rgba(11, 10, 14, 0)',
              duration: 0.65,
              ease: 'power2.out'
            },
            '-=0.45'
          );
      } else {
        isLoading.value = false;
      }
    }
  });
};

// ==========================================
// 2. 奇幻星塵 Sparkle 滑鼠互動粒子系統
// ==========================================
const sparkleLayer = ref(null);
let lastSparkleTime = 0;
const sparkleColors = ['#7cd9a8', '#f4ac76', '#f59aa8', '#6ec4e8', '#ffffff'];

const handleMouseSparkle = (e) => {
  const now = performance.now();
  if (now - lastSparkleTime < 28) return;
  lastSparkleTime = now;

  if (!sparkleLayer.value) return;

  const star = document.createElement('span');
  star.className = 'fantasy-sparkle';
  const size = gsap.utils.random(6, 15);
  const color = sparkleColors[Math.floor(Math.random() * sparkleColors.length)];

  // 使用安全 DOM API 建立 SVG 粒子，避免 innerHTML 字串注入風險
  const svgNs = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNs, 'svg');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', color);
  const pathEl = document.createElementNS(svgNs, 'path');
  pathEl.setAttribute('d', 'M12 0L14.8 9.2L24 12L14.8 14.8L12 24L9.2 14.8L0 12L9.2 9.2L12 0Z');
  svg.appendChild(pathEl);
  star.appendChild(svg);
  star.style.filter = `drop-shadow(0 0 6px ${color})`;
  sparkleLayer.value.appendChild(star);

  const startX = e.clientX - size / 2;
  const startY = e.clientY - size / 2;

  gsap.fromTo(
    star,
    { x: startX, y: startY, scale: 0, rotation: 0, opacity: 1 },
    {
      x: startX + gsap.utils.random(-36, 36),
      y: startY + gsap.utils.random(15, 55),
      scale: gsap.utils.random(0.8, 1.3),
      rotation: gsap.utils.random(-140, 140),
      opacity: 0,
      duration: gsap.utils.random(0.75, 1.25),
      ease: 'power2.out',
      onComplete: () => star.remove()
    }
  );
};

// ==========================================
// 3. 會員登入與註冊狀態
// ==========================================
const showMobileNotice = ref(false);
const showSignInModal = ref(false);
const authMode = ref('login');
const isSubmitting = ref(false);
const authError = ref('');
const authNotice = ref('');
const currentUser = ref(null);

const authForm = ref({
  username: '',
  email: '',
  password: ''
});

const openAuthModal = (mode = 'login', notice = '') => {
  authMode.value = mode;
  authError.value = '';
  authNotice.value = notice;
  showSignInModal.value = true;
};

const switchAuthMode = (mode) => {
  authMode.value = mode;
  authError.value = '';
  authNotice.value = '';
};

const handleAuthSubmit = async () => {
  isSubmitting.value = true;
  authError.value = '';

  const endpoint = authMode.value === 'login' ? '/api/auth/login' : '/api/auth/register';
  const payload =
    authMode.value === 'login'
      ? { email: authForm.value.email, password: authForm.value.password }
      : { username: authForm.value.username, email: authForm.value.email, password: authForm.value.password };

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    const data = await response.json();

    if (!response.ok) {
      authError.value = data.message || '操作失敗，請檢查輸入資料';
      return;
    }

    localStorage.setItem('crystaltree_token', data.token);
    localStorage.setItem('crystaltree_user', JSON.stringify(data.user));
    currentUser.value = data.user;

    authForm.value = { username: '', email: '', password: '' };
    showSignInModal.value = false;
  } catch (err) {
    authError.value = '無法連線至伺服器，請確認後端已啟動';
  } finally {
    isSubmitting.value = false;
  }
};

const handleLogout = () => {
  localStorage.removeItem('crystaltree_token');
  localStorage.removeItem('crystaltree_user');
  currentUser.value = null;
};

const loginWithGoogle = () => {
  // 改用相對路徑觸發 OAuth 流程（開發時由 Vite proxy 轉送，正式環境同源存取）
  window.location.href = '/api/auth/google';
};

const startJourney = () => {
  if (currentUser.value) {
    router.push('/space');
  } else {
    openAuthModal('login', '請先登入或註冊帳號，即可開啟你的時光屋空間！');
  }
};

// ==========================================
// 4. 無縫循環可拖曳大圖軌道
// ==========================================
const slides = ref([
  { title: '專屬創作畫廊', desc: '上傳你的繪畫作品，系統將依據完整度發放點數', img: '/images/about-room.png' },
  { title: '神秘時光屋', desc: '培育發光水晶與稀有菌類，定時採收賺取資源', img: '/images/host-creations.png' },
  { title: '3D 療癒空間', desc: '使用點數兌換家具，自由旋轉擺設你的房間', img: '/images/plant-crystals.png' },
  { title: '空間擴建計畫', desc: '解鎖更大坪數，展示更多收藏與畫作', img: '/images/shop-buying.png' }
]);

const loopedSlides = computed(() => {
  const total = slides.value.length;
  return [...slides.value, ...slides.value, ...slides.value].map((item, idx) => ({
    ...item,
    realIndex: idx % total
  }));
});

const viewportRef = ref(null);
const trackRef = ref(null);
const virtualIndex = ref(4);
const isResettingLoop = ref(false);
const progressWidth = ref(0);
let timer = null;

let isDragging = false;
let hasDragged = false;
let startX = 0;
let currentTrackX = 0;
let dragStartTrackX = 0;

const getCenterOffsetForIndex = (vIdx) => {
  if (!viewportRef.value || !trackRef.value) return 0;
  const slideEl = trackRef.value.children[vIdx];
  if (!slideEl) return 0;
  const viewportCenter = viewportRef.value.offsetWidth / 2;
  const slideCenter = slideEl.offsetLeft + slideEl.offsetWidth / 2;
  return viewportCenter - slideCenter;
};

const normalizeLoopPosition = async () => {
  const total = slides.value.length;
  if (virtualIndex.value >= total * 2 || virtualIndex.value < total) {
    const normalizedIdx = total + (((virtualIndex.value % total) + total) % total);
    isResettingLoop.value = true;
    virtualIndex.value = normalizedIdx;
    const resetX = getCenterOffsetForIndex(normalizedIdx);
    currentTrackX = resetX;
    gsap.set(trackRef.value, { x: resetX });
    await nextTick();
    requestAnimationFrame(() => {
      isResettingLoop.value = false;
    });
  }
};

const snapToVirtualSlide = (vIdx, animate = true) => {
  const maxIdx = loopedSlides.value.length - 1;
  const clamped = Math.max(0, Math.min(maxIdx, vIdx));
  virtualIndex.value = clamped;
  progressWidth.value = 0;
  const targetX = getCenterOffsetForIndex(clamped);
  currentTrackX = targetX;

  gsap.killTweensOf(trackRef.value);

  if (animate) {
    gsap.to(trackRef.value, {
      x: targetX,
      duration: 0.7,
      ease: 'power3.out',
      onComplete: normalizeLoopPosition
    });
  } else {
    gsap.set(trackRef.value, { x: targetX });
  }
};

const nextSlide = () => snapToVirtualSlide(virtualIndex.value + 1);
const prevSlide = () => snapToVirtualSlide(virtualIndex.value - 1);

const handleCardClick = (vIdx) => {
  if (hasDragged) return;
  snapToVirtualSlide(vIdx);
};

const getClientX = (e) => (e.touches ? e.touches[0].clientX : e.clientX);

const onDragStart = (e) => {
  isDragging = true;
  hasDragged = false;
  startX = getClientX(e);
  dragStartTrackX = currentTrackX;
  gsap.killTweensOf(trackRef.value);
  pauseAutoPlay();
};

const onDragMove = (e) => {
  if (!isDragging) return;
  const deltaX = getClientX(e) - startX;
  if (Math.abs(deltaX) > 6) hasDragged = true;
  currentTrackX = dragStartTrackX + deltaX;
  gsap.set(trackRef.value, { x: currentTrackX });
};

const onDragEnd = (e) => {
  if (!isDragging) return;
  isDragging = false;
  const endX = e.changedTouches ? e.changedTouches[0].clientX : e.clientX;
  const deltaX = endX - startX;

  if (deltaX < -60) {
    snapToVirtualSlide(virtualIndex.value + 1);
  } else if (deltaX > 60) {
    snapToVirtualSlide(virtualIndex.value - 1);
  } else {
    snapToVirtualSlide(virtualIndex.value);
  }
  resumeAutoPlay();
};

const handleResize = () => snapToVirtualSlide(virtualIndex.value, false);

const startTimer = () => {
  clearInterval(timer);
  timer = setInterval(() => {
    progressWidth.value += 2;
    if (progressWidth.value >= 100) nextSlide();
  }, 100);
};
const pauseAutoPlay = () => clearInterval(timer);
const resumeAutoPlay = () => startTimer();

// ==========================================
// 5. About 與 Functions GSAP 滾動鎖定動畫
// ==========================================
const aboutFullText = '歡迎來到「CrystalTree」。這是一個結合創作展示與療癒養成的個人空間。在這裡，你可以上傳自己的繪畫作品，並在時光屋中培育神秘的水晶與發光菌類，累積點數打造專屬的 3D 空間。';
const displayedAboutText = ref('');
const aboutTypingActive = ref(false);

const activeFuncIndex = ref(0);
const functionList = ref([
  {
    title: 'How to get Points?',
    detail: '透過時光屋採收成熟的水晶與菌類，或完整填寫上傳畫作的名稱、故事與分類，即可獲得對應虛擬點數。',
    image: '/images/get-points.png'
  },
  {
    title: 'Plant',
    detail: '在時光屋中播種不同屬性的孢子與晶核，隨著真實時間推移觀察它們成長。',
    image: '/images/plant-crystals.png'
  },
  {
    title: 'Export your Art',
    detail: '支援上傳個人插畫作品，系統會自動裱框並展示於你的個人主頁與 3D 房間牆面上。',
    image: '/images/host-creations.png'
  },
  {
    title: 'Decorate your Home',
    detail: 'PC 版提供完整 3D 固定視角編輯器，可自由擺放、旋轉家具；手機版則提供即時預覽模式。',
    image: '/images/about-room.png'
  },
  {
    title: 'Buying Stuff',
    detail: '前往點數商城選購風格家具、特殊晶種以及房間擴建許可證。',
    image: '/images/shop-buying.png'
  }
]);

const displayedFuncTitles = ref(functionList.value.map(() => ''));
const activeTypingFuncIdx = ref(-1);

const aboutSection = ref(null);
const aboutTitle = ref(null);
const aboutBox = ref(null);

const funcSection = ref(null);
const funcTitle = ref(null);
const funcTreeLine = ref(null);
const funcBox = ref(null);

let gsapCtx = null;

onMounted(async () => {
  const urlParams = new URLSearchParams(window.location.search);
  const oauthToken = urlParams.get('token');
  const oauthError = urlParams.get('authError');

  if (oauthToken) {
    localStorage.setItem('crystaltree_token', oauthToken);
    try {
      const meRes = await fetch('/api/auth/me', {
        headers: { Authorization: `Bearer ${oauthToken}` }
      });
      if (meRes.ok) {
        const meData = await meRes.json();
        localStorage.setItem('crystaltree_user', JSON.stringify(meData.user));
        currentUser.value = meData.user;
      }
    } catch (e) {
      console.error('取得 Google 使用者資料失敗', e);
    }
    window.history.replaceState({}, document.title, window.location.pathname);
  } else if (oauthError) {
    openAuthModal('login', 'Google 登入未完成，請再試一次。');
    window.history.replaceState({}, document.title, window.location.pathname);
  }

  const savedUser = localStorage.getItem('crystaltree_user');
  if (savedUser) {
    try {
      currentUser.value = JSON.parse(savedUser);
    } catch (e) {
      localStorage.removeItem('crystaltree_user');
    }
  }

  runIntroLoader();
  snapToVirtualSlide(4, false);

  window.addEventListener('resize', handleResize);
  window.addEventListener('mousemove', onDragMove);
  window.addEventListener('mouseup', onDragEnd);
  window.addEventListener('touchmove', onDragMove, { passive: true });
  window.addEventListener('touchend', onDragEnd);

  startTimer();

  const isDesktop = window.innerWidth >= 992;
  const winW = window.innerWidth;

  gsapCtx = gsap.context(() => {
    const aboutProgress = { chars: 0 };
    const aboutTl = gsap.timeline({
      scrollTrigger: {
        trigger: aboutSection.value,
        start: 'top top',
        end: '+=1800',
        pin: true,
        anticipatePin: 1,
        scrub: 0.8
      }
    });

    aboutTl.fromTo(
      aboutTitle.value,
      {
        x: winW + 240,
        y: isDesktop ? 110 : 60,
        scale: isDesktop ? 2.3 : 1.5,
        letterSpacing: '0.28em',
        opacity: 1
      },
      {
        x: isDesktop ? 260 : 20,
        y: isDesktop ? 110 : 60,
        scale: isDesktop ? 2.3 : 1.5,
        letterSpacing: '0.22em',
        opacity: 1,
        duration: 1.0,
        ease: 'power2.out'
      }
    )
    .to(aboutTitle.value, {
      x: 0,
      y: 0,
      scale: 1,
      letterSpacing: '0.02em',
      duration: 1.0,
      ease: 'power2.inOut'
    })
    .to(aboutProgress, {
      chars: aboutFullText.length,
      duration: 2.0,
      ease: 'none',
      onUpdate: () => {
        const count = Math.round(aboutProgress.chars);
        displayedAboutText.value = aboutFullText.slice(0, count);
        aboutTypingActive.value = count > 0 && count < aboutFullText.length;
      }
    })
    .fromTo(
      aboutBox.value,
      { opacity: 0, y: 40, scale: 0.95 },
      { opacity: 1, y: 0, scale: 1, duration: 1.4, ease: 'power2.out' },
      '<'
    )
    .to({}, { duration: 0.5 });

    const allFuncStr = functionList.value.map(f => f.title).join('|');
    const funcProgress = { chars: 0 };
    const stepProgress = { val: 0 };

    const funcTl = gsap.timeline({
      scrollTrigger: {
        trigger: funcSection.value,
        start: 'top top',
        end: '+=3200',
        pin: true,
        anticipatePin: 1,
        scrub: 0.8
      }
    });

    funcTl.fromTo(
      funcTitle.value,
      {
        x: winW + 240,
        y: isDesktop ? 120 : 60,
        scale: isDesktop ? 2.3 : 1.5,
        letterSpacing: '0.28em',
        opacity: 1
      },
      {
        x: isDesktop ? 260 : 20,
        y: isDesktop ? 120 : 60,
        scale: isDesktop ? 2.3 : 1.5,
        letterSpacing: '0.22em',
        opacity: 1,
        duration: 1.0,
        ease: 'power2.out'
      }
    )
    .to(funcTitle.value, {
      x: 0,
      y: 0,
      scale: 1,
      letterSpacing: '0.02em',
      duration: 1.0,
      ease: 'power2.inOut'
    })
    .to(funcProgress, {
      chars: allFuncStr.length,
      duration: 1.8,
      ease: 'none',
      onUpdate: () => {
        const count = Math.round(funcProgress.chars);
        const currentSlice = allFuncStr.slice(0, count);
        const parts = currentSlice.split('|');

        displayedFuncTitles.value = functionList.value.map((_, idx) => parts[idx] || '');
        if (count > 0 && count < allFuncStr.length) {
          activeTypingFuncIdx.value = parts.length - 1;
        } else {
          activeTypingFuncIdx.value = -1;
        }
      }
    })
    .fromTo(
      funcTreeLine.value,
      { scaleY: 0, opacity: 0 },
      { scaleY: 1, opacity: 1, duration: 1.8, ease: 'none' },
      '<'
    )
    .fromTo(
      funcBox.value,
      { opacity: 0, y: 30, scale: 0.96 },
      { opacity: 1, y: 0, scale: 1, duration: 1.4, ease: 'power2.out' },
      '<'
    )
    .to(stepProgress, {
      val: functionList.value.length - 0.01,
      duration: 3.5,
      ease: 'none',
      onUpdate: () => {
        const idx = Math.floor(stepProgress.val);
        if (activeFuncIndex.value !== idx) {
          activeFuncIndex.value = idx;
        }
      }
    });
  });
});

onUnmounted(() => {
  window.removeEventListener('resize', handleResize);
  window.removeEventListener('mousemove', onDragMove);
  window.removeEventListener('mouseup', onDragEnd);
  window.removeEventListener('touchmove', onDragMove);
  window.removeEventListener('touchend', onDragEnd);
  clearInterval(timer);
  if (gsapCtx) gsapCtx.revert();
});
</script>

<style>
@import '../assets/HomeView.css';
</style>