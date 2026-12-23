<script setup>
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { CalendarDays, ChartColumn, ClipboardList, LogOut, Package, Store } from 'lucide-vue-next'
import chachaPink from '@/assets/images/chacha-pink.png'
import { useAuthStore } from '@/stores/useAuthStore'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()

// 이벤트는 상점을 고른 뒤에 등록하므로, 메뉴에는 등록이 아니라 관리 화면만 둔다.
const MENU_ITEMS = [
  { label: '나의 상점', to: '/seller', icon: Store, pathPrefix: '/seller/stores' },
  {
    label: '이벤트 관리',
    to: '/seller/events',
    icon: CalendarDays,
    pathPrefix: '/seller/events',
  },
]
const UPCOMING_MENU_ITEMS = [
  { label: '상품 관리', icon: Package },
  { label: '주문·재고 현황', icon: ClipboardList },
  { label: '판매 통계', icon: ChartColumn },
]

// 판매자 센터 첫 화면(/seller)은 나의 상점 목록이다.
const activeMenuLabel = computed(() => {
  if (route.path === '/seller') return MENU_ITEMS[0].label
  return MENU_ITEMS.find((item) => route.path.startsWith(item.pathPrefix))?.label ?? ''
})

const isLoggingOut = ref(false)

async function handleLogout() {
  isLoggingOut.value = true
  try {
    await authStore.logout()
  } catch {
    // 서버 요청이 실패해도 스토어가 이 기기의 토큰을 이미 지웠으므로 화면은 로그아웃 상태로 둔다.
  } finally {
    isLoggingOut.value = false
  }
  // 판매자 센터는 로그인이 필요한 화면이라 로그아웃하면 메인으로 보낸다.
  router.replace('/')
}
</script>

<template>
  <div class="seller-layout">
    <header class="header">
      <div class="container header-inner">
        <RouterLink to="/" class="logo">
          <img :src="chachaPink" alt="" />
          <span>RE:KET</span>
        </RouterLink>
        <span class="badge">판매자 센터</span>
        <div class="header-actions">
          <RouterLink to="/" class="header-button">구매자 화면으로</RouterLink>
          <button
            type="button"
            class="header-button filled"
            :disabled="isLoggingOut"
            @click="handleLogout"
          >
            <LogOut :size="18" aria-hidden="true" />
            로그아웃
          </button>
        </div>
      </div>
    </header>

    <div class="container body">
      <nav class="sidebar" aria-label="판매자 메뉴">
        <RouterLink
          v-for="item in MENU_ITEMS"
          :key="item.label"
          :to="item.to"
          class="menu-item"
          :class="{ active: activeMenuLabel === item.label }"
          :aria-current="activeMenuLabel === item.label ? 'page' : undefined"
        >
          <component :is="item.icon" :size="18" aria-hidden="true" />
          {{ item.label }}
        </RouterLink>
        <p class="menu-group">준비 중</p>
        <span v-for="item in UPCOMING_MENU_ITEMS" :key="item.label" class="menu-item upcoming">
          <component :is="item.icon" :size="18" aria-hidden="true" />
          {{ item.label }}
        </span>
      </nav>

      <main class="content">
        <slot />
      </main>
    </div>
  </div>
</template>

<style scoped>
.seller-layout {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}

.container {
  width: 100%;
  max-width: 1200px;
  margin: 0 auto;
  padding: 0 var(--space-6);
}

.header {
  border-bottom: 2px solid var(--color-cream-deep);
}

.header-inner {
  min-height: 64px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-3) var(--space-4);
}

.logo {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 24px;
  font-weight: 800;
  letter-spacing: -0.5px;
  text-decoration: none;
}

.logo img {
  height: 32px;
}

.badge {
  padding: 6px 12px;
  border-radius: 999px;
  background: var(--color-sky);
  font: var(--font-meta);
}

.header-actions {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: var(--space-2);
}

.header-button {
  height: var(--control-height-compact);
  padding: 0 var(--space-4);
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font: var(--font-navigation);
  text-decoration: none;
}

.header-button.filled {
  background: var(--color-sky);
}

.header-button:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.body {
  flex: 1;
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 32px;
  padding-top: 32px;
  padding-bottom: 72px;
}

/* 넓은 화면에서는 왼쪽 메뉴, 좁은 화면에서는 본문 위로 쌓인다. */
.sidebar {
  flex: 1 1 220px;
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  padding: var(--space-4);
  border-radius: var(--radius-card);
  background: var(--color-white);
}

.content {
  flex: 999 1 560px;
  min-width: 0;
}

.menu-item {
  min-height: 44px;
  padding: 0 14px;
  border-radius: 14px;
  display: flex;
  align-items: center;
  gap: 10px;
  font: var(--font-navigation);
  text-decoration: none;
}

.menu-item.active {
  background: var(--color-sky);
  font-weight: 700;
}

a.menu-item:hover:not(.active) {
  background: var(--color-cream);
}

.menu-item.upcoming {
  color: var(--color-navy-soft);
}

.menu-group {
  margin: var(--space-3) 14px var(--space-1);
  font-size: 12px;
  font-weight: 700;
  color: var(--color-navy-soft);
}

@media (max-width: 420px) {
  .container {
    padding-inline: 14px;
  }
  .logo {
    font-size: 1.25rem;
  }
  .logo img {
    height: 28px;
  }
  .header-button {
    padding: 0 var(--space-2);
  }
}
</style>
