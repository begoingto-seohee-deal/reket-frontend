import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '@/stores/useAuthStore'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      name: 'event-list',
      component: () => import('@/views/event/EventListView.vue'),
    },
    {
      path: '/events/:eventId',
      name: 'event-detail',
      component: () => import('@/views/event/EventDetailView.vue'),
    },
    {
      path: '/login',
      name: 'login',
      component: () => import('@/views/auth/LoginView.vue'),
      meta: { guestOnly: true },
    },
    {
      path: '/signup',
      name: 'signup',
      component: () => import('@/views/auth/SignupView.vue'),
      meta: { guestOnly: true },
    },
    {
      path: '/stores/:storeId',
      name: 'store-detail',
      component: () => import('@/views/store/StoreDetailView.vue'),
    },
    {
      path: '/mypage',
      name: 'mypage',
      component: () => import('@/views/mypage/MyPageView.vue'),
      meta: { requiresAuth: true },
    },
  ],
})

// UX를 위한 접근 제어이며, 실제 권한 검증은 백엔드가 수행한다.
// requiresAuth: 비로그인 시 로그인으로 보내고 원래 경로를 redirect 쿼리에 담는다. (마이페이지·주문·대기·판매자 센터)
// guestOnly: 로그인 상태면 메인으로 보낸다. (로그인·회원가입)
router.beforeEach((to) => {
  const { isLoggedIn } = useAuthStore()

  if (to.meta.requiresAuth && !isLoggedIn) {
    return { name: 'login', query: { redirect: to.fullPath } }
  }
  if (to.meta.guestOnly && isLoggedIn) {
    return { path: '/' }
  }
})

export default router
