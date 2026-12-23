import { ref } from 'vue'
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
    // 판매자 센터: 별도 판매자 권한 없이 로그인 사용자 모두 접근하고, 상점 소유권은 백엔드가 검증한다.
    {
      path: '/seller',
      name: 'seller-stores',
      component: () => import('@/views/seller/SellerStoreListView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/seller/stores/new',
      name: 'seller-store-new',
      component: () => import('@/views/seller/StoreCreateView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/seller/stores/:storeId',
      name: 'seller-store-manage',
      component: () => import('@/views/seller/StoreManageView.vue'),
      meta: { requiresAuth: true },
    },
    // 이벤트는 상점을 고른 뒤 등록한다. 고른 상점은 storeId 쿼리로 넘긴다.
    {
      path: '/seller/events',
      name: 'seller-events',
      component: () => import('@/views/seller/EventManageView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/seller/events/new',
      name: 'seller-event-new',
      component: () => import('@/views/seller/EventCreateView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/seller/events/:eventId',
      name: 'seller-event-detail',
      component: () => import('@/views/seller/SellerEventDetailView.vue'),
      meta: { requiresAuth: true },
    },
    {
      // 등록 화면을 수정 모드로 재사용한다.
      path: '/seller/events/:eventId/edit',
      name: 'seller-event-edit',
      component: () => import('@/views/seller/EventCreateView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/mypage',
      name: 'mypage',
      component: () => import('@/views/mypage/MyPageView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/orders/:orderId',
      name: 'order-detail',
      component: () => import('@/views/order/OrderView.vue'),
      meta: { requiresAuth: true },
    },
    // 등록되지 않은 주소는 빈 화면 대신 안내 페이지를 보여준다. 항상 마지막에 둔다.
    {
      path: '/:pathMatch(.*)*',
      name: 'not-found',
      component: () => import('@/views/error/NotFoundView.vue'),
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

// 새로 배포하면 화면 파일 이름이 바뀌어, 이전 버전을 열어 둔 사용자는 화면 이동 중 파일을 받지 못한다.
// 이동하려던 주소로 한 번만 새로 불러오고, 그래도 실패하면 반복하지 않도록 주소별로 기록한다.
const CHUNK_RELOAD_KEY = 'reket:chunk-reload-path'

// 브라우저마다 JS 파일 실패 문구가 다르고(Chrome·Safari·Firefox 순), CSS 실패는 Vite가 따로 알린다.
const CHUNK_LOAD_ERROR_PATTERN =
  /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS/i

// 다시 불러와도 화면 파일을 받지 못하면 App.vue가 빈 화면 대신 안내를 보여준다.
export const viewLoadFailed = ref(false)

function isChunkLoadError(error) {
  return CHUNK_LOAD_ERROR_PATTERN.test(error?.message ?? '')
}

// 사이트 데이터가 차단된 브라우저에서는 sessionStorage 접근이 예외를 던지므로 이동 자체가 깨지지 않게 감싼다.
function readReloadedPath() {
  try {
    return sessionStorage.getItem(CHUNK_RELOAD_KEY)
  } catch {
    return null
  }
}

function writeReloadedPath(path) {
  try {
    if (path === null) sessionStorage.removeItem(CHUNK_RELOAD_KEY)
    else sessionStorage.setItem(CHUNK_RELOAD_KEY, path)
    return true
  } catch {
    return false
  }
}

router.onError((error, to) => {
  // onError 리스너가 있으면 Vue Router가 기본 console.error를 생략하므로 다른 오류는 직접 남긴다.
  if (!isChunkLoadError(error)) {
    console.error(error)
    return
  }

  // 기록을 남길 수 없으면 무한 새로고침을 막기 위해 다시 불러오지 않는다.
  if (readReloadedPath() === to.fullPath || !writeReloadedPath(to.fullPath)) {
    viewLoadFailed.value = true
    return
  }
  window.location.assign(to.fullPath)
})

router.afterEach((to, from, failure) => {
  if (failure) return
  viewLoadFailed.value = false
  writeReloadedPath(null)
})

export default router
