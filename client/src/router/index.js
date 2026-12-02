import { createRouter, createWebHistory } from 'vue-router';
import HomeView from '../views/HomeView.vue';
import SpaceView from '../views/SpaceView.vue';

const routerBase = import.meta.env.BASE_URL.startsWith('.') ? '/' : import.meta.env.BASE_URL;

const router = createRouter({
  history: createWebHistory(routerBase),
  routes: [
    {
      path: '/',
      name: 'home',
      component: HomeView
    },
    {
      path: '/space',
      name: 'space',
      component: SpaceView,
      meta: { requiresAuth: true } // 標記此頁面必須登入才能進入
    }
  ]
});

// 網址防呆（路由守衛）：未登入時攔截並導回首頁
router.beforeEach((to, from, next) => {
  if (to.meta.requiresAuth) {
    const token = localStorage.getItem('crystaltree_token');
    if (!token) {
      alert('請先登入或註冊帳號，才能進入時光屋空間喔！');
      next({ name: 'home' });
      return;
    }
  }
  next();
});

export default router;