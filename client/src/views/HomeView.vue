<template>
  <div class="crystal-app bg-dark-theme text-light">
    <!-- 導覽列：使用 fixed-top 永久固定在網頁最上方 -->
    <nav class="navbar navbar-expand-lg navbar-dark fixed-top custom-navbar px-3 px-lg-5">
      <div class="container-fluid position-relative">
        <!-- Logo -->
        <a class="navbar-brand d-flex align-items-center gap-2" href="#home">
          <span class="logo-box">Logo</span>
          <span class="brand-title">時光屋</span>
        </a>

        <!-- 手機版：固定在上排的主要功能按鈕 -->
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

        <!-- 漢堡選單按鈕 -->
        <button class="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#mainNav">
          <span class="navbar-toggler-icon"></span>
        </button>

        <!-- 導覽連結 (手機版為右上角懸浮下拉，不佔整體空間) -->
        <div class="collapse navbar-collapse mobile-floating-menu" id="mainNav">
          <ul class="navbar-nav mx-auto gap-lg-4">
            <li class="nav-item d-lg-none"><a class="nav-link" href="#" @click.prevent="showSignInModal = true">Sign in</a></li>
            <li class="nav-item"><a class="nav-link" href="#about">About</a></li>
            <li class="nav-item"><a class="nav-link" href="#functions">Function</a></li>
            <li class="nav-item"><a class="nav-link" href="#contact">Contact</a></li>
          </ul>

          <!-- 電腦版右側按鈕 -->
          <div class="d-none d-lg-flex align-items-center gap-3">
            <button class="btn btn-link text-light text-decoration-none p-0" title="切換語系">🌐</button>
            <button @click="showSignInModal = true" class="btn btn-link text-light text-decoration-none">Sign in</button>
            <button @click="startJourney" class="btn journey-btn">Start Your Journey</button>
          </div>
        </div>
      </div>
    </nav>

    <!-- 區塊一：滿版 3D 圓柱體輪播主視覺 -->
    <section id="home" class="hero-section">
      <div class="cylinder-stage" @mouseenter="pauseAutoPlay" @mouseleave="resumeAutoPlay">
        <div class="cylinder-carousel" :style="carouselStyle">
          <div 
            v-for="(slide, index) in slides" 
            :key="index"
            class="cylinder-item"
            :style="getSlideStyle(index)"
            @click="goToSlide(index)"
          >
            <div class="slide-card">
              <img :src="slide.img" :alt="slide.title" />
              <div class="slide-caption">
                <h3 class="mb-2">{{ slide.title }}</h3>
                <p class="mb-0 text-light-75">{{ slide.desc }}</p>
              </div>
            </div>
          </div>
        </div>

        <!-- 左右箭頭切換 -->
        <button class="arrow-btn prev-arrow" @click="prevSlide" aria-label="上一張">&#10094;</button>
        <button class="arrow-btn next-arrow" @click="nextSlide" aria-label="下一張">&#10095;</button>
      </div>

      <!-- TimeBar：獨立置於 3D 舞台外，浮在圖片圖層之上，50% 透明白色線條 -->
      <div class="time-bar-overlay">
        <div class="white-time-track">
          <div class="white-time-fill" :style="{ width: progressWidth + '%' }"></div>
        </div>
      </div>
    </section>

    <!-- 區塊二：About -->
    <section id="about" ref="aboutSection" class="scroll-section py-5">
      <div class="container position-relative">
        <svg class="connector-svg d-none d-lg-block" viewBox="0 0 1000 300" preserveAspectRatio="none">
          <path d="M 120 40 L 420 160" class="dashed-path" :class="{ 'draw-active': aboutVisible }" />
        </svg>

        <div class="row align-items-center min-vh-50">
          <div class="col-lg-5 mb-4 mb-lg-0">
            <h3 class="section-heading" :class="{ 'highlight-text': aboutVisible }">About</h3>
            <p class="text-secondary mt-3 lh-lg">
              歡迎來到「時光屋」。這是一個結合創作展示與療癒養成的個人空間。在這裡，你可以上傳自己的繪畫作品，並在時光屋中培育神秘的水晶與發光菌類，累積點數打造專屬的 3D 房間。
            </p>
          </div>

          <div class="col-lg-7 position-relative">
            <h2 class="floating-blue-title" :class="{ 'scrolled-state': aboutVisible }">About</h2>
            <div class="preview-box">
              <span class="text-muted">網站世界觀與概念展示圖</span>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- 區塊三：Functions -->
    <section id="functions" ref="funcSection" class="scroll-section py-5">
      <div class="container position-relative">
        <svg class="connector-svg d-none d-lg-block" viewBox="0 0 1000 350" preserveAspectRatio="none">
          <path d="M 150 40 L 420 150" class="dashed-path" :class="{ 'draw-active': funcVisible }" />
        </svg>

        <div class="row align-items-center min-vh-50">
          <div class="col-lg-5 mb-4 mb-lg-0">
            <h3 class="section-heading" :class="{ 'highlight-text': funcVisible }">Functions</h3>
            <ul class="function-tree list-unstyled mt-4">
              <li 
                v-for="(fn, index) in functionList" 
                :key="index"
                class="function-item"
                :class="{ active: activeFuncIndex === index }"
                @click="activeFuncIndex = index"
              >
                <span class="node-dot"></span>
                <span class="fn-title">{{ fn.title }}</span>
              </li>
            </ul>
          </div>

          <div class="col-lg-7 position-relative">
            <h2 class="floating-blue-title" :class="{ 'scrolled-state': funcVisible }">Functions</h2>
            <div class="preview-box flex-column p-4 text-center">
              <h4 class="text-info mb-3">{{ functionList[activeFuncIndex].title }}</h4>
              <p class="text-light-50">{{ functionList[activeFuncIndex].detail }}</p>
              <small class="text-muted mt-auto">(Click left menu or image to see details)</small>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- 區塊四：Contact Footer -->
    <footer id="contact" class="footer-section py-5 mt-5">
      <div class="container">
        <h4 class="mb-3">Contact</h4>
        <div class="ps-3 text-secondary">
          <p class="mb-2">Threads: @crystaltree_web</p>
          <p class="mb-0">e-mails: contact@crystaltree.example.com</p>
        </div>
      </div>
    </footer>

    <!-- Sign In 彈窗 -->
    <div v-if="showSignInModal" class="custom-modal-backdrop" @click.self="showSignInModal = false">
      <div class="custom-modal-box">
        <button class="btn-close btn-close-white float-end" @click="showSignInModal = false"></button>
        <h3 class="text-center mb-4">Sign In</h3>
        <form @submit.prevent="handleLogin">
          <div class="mb-3">
            <label class="form-label small">電子信箱 / 帳號</label>
            <input type="email" v-model="loginForm.email" class="form-control bg-dark text-light border-secondary" required />
          </div>
          <div class="mb-4">
            <label class="form-label small">密碼</label>
            <input type="password" v-model="loginForm.password" class="form-control bg-dark text-light border-secondary" required />
          </div>
          <button type="submit" class="btn journey-btn w-100 py-2">登入時光屋</button>
        </form>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { useRouter } from 'vue-router';

const router = useRouter();

const showMobileNotice = ref(false);
const showSignInModal = ref(false);
const loginForm = ref({ email: '', password: '' });
const windowWidth = ref(window.innerWidth);

const slides = ref([
  { title: '專屬創作畫廊', desc: '上傳你的繪畫作品，系統將依據完整度發放點數', img: 'https://picsum.photos/1200/720?random=1' },
  { title: '神秘時光屋', desc: '培育發光水晶與稀有菌類，定時採收賺取資源', img: 'https://picsum.photos/1200/720?random=2' },
  { title: '3D 療癒空間', desc: '使用點數兌換家具，自由旋轉擺設你的房間', img: 'https://picsum.photos/1200/720?random=3' },
  { title: '空間擴建計畫', desc: '解鎖更大坪數，展示更多收藏與畫作', img: 'https://picsum.photos/1200/720?random=4' }
]);

const activeIndex = ref(0);
const currentAngle = ref(0);
const progressWidth = ref(0);
let timer = null;

// 計算圓柱半徑
const cylinderRadius = computed(() => {
  const total = slides.value.length;
  const rawWidth = windowWidth.value >= 992 ? windowWidth.value * 0.72 : windowWidth.value * 0.88;
  const cardWidth = Math.min(rawWidth, 960);
  return Math.round((cardWidth / 2) / Math.tan(Math.PI / total)) + 20;
});

// 關鍵修正：先將整座圓柱往 Z 軸後方退一個半徑，讓正面圖片永遠貼齊 Z=0 平面，滾動時絕不穿幫
const carouselStyle = computed(() => ({
  transform: `translateZ(-${cylinderRadius.value}px) rotateY(${currentAngle.value}deg)`
}));

const getSlideStyle = (index) => {
  const total = slides.value.length;
  const angle = (360 / total) * index;
  return {
    transform: `rotateY(${angle}deg) translateZ(${cylinderRadius.value}px)`
  };
};

const handleResize = () => {
  windowWidth.value = window.innerWidth;
};

const nextSlide = () => {
  activeIndex.value = (activeIndex.value + 1) % slides.value.length;
  currentAngle.value -= 360 / slides.value.length;
  progressWidth.value = 0;
};

const prevSlide = () => {
  activeIndex.value = (activeIndex.value - 1 + slides.value.length) % slides.value.length;
  currentAngle.value += 360 / slides.value.length;
  progressWidth.value = 0;
};

const goToSlide = (index) => {
  const diff = index - activeIndex.value;
  activeIndex.value = index;
  currentAngle.value -= diff * (360 / slides.value.length);
  progressWidth.value = 0;
};

const startTimer = () => {
  timer = setInterval(() => {
    progressWidth.value += 2;
    if (progressWidth.value >= 100) {
      nextSlide();
    }
  }, 100);
};
const pauseAutoPlay = () => clearInterval(timer);
const resumeAutoPlay = () => startTimer();

const activeFuncIndex = ref(0);
const functionList = ref([
  { title: 'How to get Coins?', detail: '透過時光屋採收成熟的水晶與菌類，或完整填寫上傳畫作的名稱、故事與分類，即可獲得對應虛擬點數。' },
  { title: 'Plant', detail: '在時光屋中播種不同屬性的孢子與晶核，隨著真實時間推移觀察它們成長。' },
  { title: 'Export your Art', detail: '支援上傳個人插畫作品，系統會自動裱框並展示於你的個人主頁與 3D 房間牆面上。' },
  { title: 'Decorate your Home', detail: 'PC 版提供完整 3D 固定視角編輯器，可自由擺放、旋轉家具；手機版亦可隨時預覽配置。' },
  { title: 'Buying Stuff', detail: '前往點數商城選購風格家具、特殊晶種以及房間擴建許可證。' }
]);

const aboutSection = ref(null);
const funcSection = ref(null);
const aboutVisible = ref(false);
const funcVisible = ref(false);

onMounted(() => {
  window.addEventListener('resize', handleResize);
  startTimer();
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.target === aboutSection.value && entry.isIntersecting) {
        aboutVisible.value = true;
      }
      if (entry.target === funcSection.value && entry.isIntersecting) {
        funcVisible.value = true;
      }
    });
  }, { threshold: 0.35 });

  if (aboutSection.value) observer.observe(aboutSection.value);
  if (funcSection.value) observer.observe(funcSection.value);
});

onUnmounted(() => {
  window.removeEventListener('resize', handleResize);
  clearInterval(timer);
});

const startJourney = () => {
  router.push('/space');
};

const handleLogin = () => {
  alert(`歡迎回來，${loginForm.value.email}`);
  showSignInModal.value = false;
};
</script>

<style>
@import '../assets/HomeView.css';
</style>