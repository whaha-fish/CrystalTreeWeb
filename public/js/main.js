// CrystalTreeWeb 首頁互動 v2
 document.addEventListener("DOMContentLoaded", () => {
  // Hero：自動時間軸、點點切換、滑鼠拖曳與 Bootstrap 3D 平行滑動
  const carouselElement = document.querySelector("#heroCarousel");
  const carousel = bootstrap.Carousel.getOrCreateInstance(carouselElement, {
    interval: false, ride: false, wrap: true, touch: true
  });
  const items = [...carouselElement.querySelectorAll(".carousel-item")];
  const dots = [...document.querySelectorAll(".hero-dots button")];
  const progress = document.querySelector("#heroProgress");
  const counter = document.querySelector("#heroCounter");
  const leftTitle = document.querySelector("#leftPreviewTitle");
  const rightTitle = document.querySelector("#rightPreviewTitle");
  const titles = ["Mushroom Forest", "Your Art, Your World", "Time Garden", "Crystal Cave"];
  const duration = 6000;
  let startTime = 0;
  let animationFrame = null;
  let paused = false;
  let dragStartX = null;
  let dragged = false;
  let lastProgress = 0;

  function updateCarouselUI(index) {
    dots.forEach((dot, i) => dot.classList.toggle("active", i === index));
    counter.textContent = `0${index + 1} / 0${items.length}`;
    leftTitle.textContent = titles[(index - 1 + items.length) % items.length];
    rightTitle.textContent = titles[(index + 1) % items.length];
    progress.style.width = "0%";
    lastProgress = 0;
  }
  function animateProgress(timestamp) {
    if (!startTime) startTime = timestamp - lastProgress * duration / 100;
    if (!paused) {
      const elapsed = timestamp - startTime;
      lastProgress = Math.min(elapsed / duration * 100, 100);
      progress.style.width = `${lastProgress}%`;
      if (elapsed >= duration) { carousel.next(); return; }
    }
    animationFrame = requestAnimationFrame(animateProgress);
  }
  function restartProgress() {
    if (animationFrame) cancelAnimationFrame(animationFrame);
    startTime = 0; lastProgress = 0; progress.style.width = "0%";
    animationFrame = requestAnimationFrame(animateProgress);
  }
  carouselElement.addEventListener("slid.bs.carousel", () => {
    const index = items.findIndex(item => item.classList.contains("active"));
    updateCarouselUI(index);
    restartProgress();
  });
  dots.forEach((dot, index) => dot.addEventListener("click", () => carousel.to(index)));
  document.querySelector(".side-preview-left")?.addEventListener("click", () => carousel.prev());
  document.querySelector(".side-preview-right")?.addEventListener("click", () => carousel.next());
  carouselElement.addEventListener("mouseenter", () => { paused = true; });
  carouselElement.addEventListener("mouseleave", () => { paused = false; });
  carouselElement.addEventListener("pointerdown", event => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    dragStartX = event.clientX; dragged = false;
    carouselElement.classList.add("is-dragging");
    carouselElement.setPointerCapture?.(event.pointerId);
  });
  carouselElement.addEventListener("pointerup", event => {
    if (dragStartX === null) return;
    const distance = event.clientX - dragStartX;
    dragged = Math.abs(distance) > 45;
    if (dragged) distance < 0 ? carousel.next() : carousel.prev();
    dragStartX = null;
    carouselElement.classList.remove("is-dragging");
  });
  carouselElement.addEventListener("pointercancel", () => {
    dragStartX = null; carouselElement.classList.remove("is-dragging");
  });
  updateCarouselUI(0);
  restartProgress();

  // 功能內容：捲動到左側項目時，右側固定畫面同步切換
  const functionData = {
    coins: { title: "How to get Coins?", description: "完成作品上傳，或在時光屋培養並採收菌類與水晶，即可獲得虛擬點數。實際獎勵規則將在後續版本設定。" },
    plant: { title: "Plant", description: "選擇菌類或水晶種子，放入時光屋培養。經過一段時間後即可採收，讓你的時光屋慢慢成長。" },
    art: { title: "Export your Art", description: "上傳 JPG 或 PNG 作品，系統依照作品資訊與完整度計算點數。作品預設只供帳號本人查看。" },
    home: { title: "Decorate your Home", description: "使用虛擬點數購買家具，並在個人空間中調整擺放位置與方向，打造自己的小房間。" },
    shop: { title: "Buying Stuff", description: "在商城使用點數兌換家具與空間擴建項目，逐步解鎖更多佈置可能。" }
  };
  const steps = [...document.querySelectorAll(".function-step")];
  const visual = document.querySelector(".function-visual");
  const visualTitle = document.querySelector("#functionVisualTitle");
  const visualIndex = document.querySelector("#functionVisualIndex");
  const modalTitle = document.querySelector("#functionModalTitle");
  const modalDescription = document.querySelector("#functionModalDescription");
  function setActiveFunction(key) {
    const data = functionData[key];
    const index = steps.findIndex(step => step.dataset.function === key);
    if (!data || index < 0) return;
    steps.forEach(step => step.classList.toggle("active", step.dataset.function === key));
    visual.dataset.active = key;
    visualTitle.textContent = data.title;
    visualIndex.textContent = `0${index + 1} / 0${steps.length}`;
    modalTitle.textContent = data.title;
    modalDescription.textContent = data.description;
  }
  if ("IntersectionObserver" in window) {
    const stepObserver = new IntersectionObserver(entries => {
      const visible = entries.filter(entry => entry.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (visible) setActiveFunction(visible.target.dataset.function);
    }, { root: null, rootMargin: "-35% 0px -40% 0px", threshold: [0, .2, .5, .8] });
    steps.forEach(step => stepObserver.observe(step));
  }
  steps.forEach(step => step.addEventListener("click", () => {
    setActiveFunction(step.dataset.function);
    step.scrollIntoView({ behavior: "smooth", block: "center" });
  }));
  setActiveFunction("coins");

  // About / Functions：先呈現大標題，隨捲動縮小，再顯示資訊
  const storySections = [...document.querySelectorAll(".scroll-story")];
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  function updateStoryHeadings() {
    const vh = window.innerHeight;
    storySections.forEach(section => {
      const heading = section.querySelector(".story-heading");
      const rect = section.getBoundingClientRect();
      const range = Math.max(section.offsetHeight - vh * .35, 1);
      const progressValue = Math.min(1, Math.max(0, (vh * .72 - rect.top) / range));
      const revealPoint = .28;
      const shrink = Math.min(1, progressValue / .72);
      const scale = 1 - shrink * .48;
      if (!reduceMotion) heading.style.transform = `scale(${scale})`;
      section.classList.toggle("is-revealed", progressValue > revealPoint);
    });
  }
  window.addEventListener("scroll", updateStoryHeadings, { passive: true });
  window.addEventListener("resize", updateStoryHeadings);
  updateStoryHeadings();

  // Demo 登入表單：目前尚未連接會員資料庫
  document.querySelectorAll(".demo-form").forEach(form => {
    form.addEventListener("submit", event => {
      event.preventDefault();
      alert("這是首頁前端展示版，會員驗證功能會在後續串接 Node.js 與資料庫。");
    });
  });
  document.querySelector(".language-button")?.addEventListener("click", () => {
    alert("語言切換功能預計在後續版本加入。");
  });
  document.querySelectorAll("#mainNavbar .nav-link").forEach(link => {
    link.addEventListener("click", () => {
      const navbar = document.querySelector("#mainNavbar");
      if (navbar.classList.contains("show")) bootstrap.Collapse.getOrCreateInstance(navbar).hide();
    });
  });
});
