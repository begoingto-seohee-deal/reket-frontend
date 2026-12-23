<script setup>
import { ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { LogIn, LogOut, Search, Store, UserRound } from 'lucide-vue-next'
import chachaPink from '@/assets/images/chacha-pink.png'
import NotificationMenu from '@/components/notification/NotificationMenu.vue'
import { useAuthStore } from '@/stores/useAuthStore'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()

const KEYWORD_MAX_LENGTH = 150

// 메인 화면의 검색 조건(URL 쿼리)과 헤더 검색창을 맞춘다.
const keyword = ref('')
watch(
  () => route.query.keyword,
  (value) => {
    keyword.value = typeof value === 'string' ? value : ''
  },
  { immediate: true },
)

function handleSearch() {
  const trimmedKeyword = keyword.value.trim()
  router.push({
    name: 'event-list',
    query: trimmedKeyword ? { keyword: trimmedKeyword } : {},
  })
}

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
}
</script>

<template>
  <div class="default-layout">
    <header class="header">
      <div class="container header-inner">
        <RouterLink to="/" class="logo">
          <img :src="chachaPink" alt="" />
          <span>RE<span class="colon">:</span>KET</span>
        </RouterLink>

        <form class="search" role="search" @submit.prevent="handleSearch">
          <Search :size="20" class="search-icon" aria-hidden="true" />
          <input
            v-model="keyword"
            type="search"
            :maxlength="KEYWORD_MAX_LENGTH"
            placeholder="이벤트 이름으로 검색해 보세요"
            aria-label="이벤트 검색"
          />
        </form>

        <nav class="nav" aria-label="사용자 메뉴">
          <template v-if="authStore.isLoggedIn">
            <NotificationMenu />
            <RouterLink :to="{ name: 'mypage' }" class="nav-button">
              <UserRound :size="18" aria-hidden="true" />
              마이페이지
            </RouterLink>
            <RouterLink :to="{ name: 'seller-stores' }" class="nav-button">
              <Store :size="18" aria-hidden="true" />
              판매자 센터
            </RouterLink>
            <button type="button" class="nav-button" :disabled="isLoggingOut" @click="handleLogout">
              <LogOut :size="18" aria-hidden="true" />
              로그아웃
            </button>
          </template>
          <template v-else>
            <RouterLink
              :to="{ name: 'login', query: { redirect: route.fullPath } }"
              class="nav-button"
            >
              <LogIn :size="18" aria-hidden="true" />
              로그인
            </RouterLink>
            <RouterLink to="/signup" class="nav-button primary">회원가입</RouterLink>
          </template>
        </nav>
      </div>
    </header>

    <main class="container content">
      <slot />
    </main>

    <footer class="footer">
      <div class="container"><b>RE:KET</b> · 한정 수량 선착순 판매 & 취소 재고 우선 배정</div>
    </footer>
  </div>
</template>

<style scoped>
.default-layout {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}

.container {
  width: 100%;
  max-width: 1200px;
  margin: 0 auto;
  padding: 0 24px;
}

.header {
  position: sticky;
  top: 0;
  z-index: 20;
  background: var(--color-cream);
}

.header-inner {
  height: 64px;
  display: flex;
  align-items: center;
  gap: 24px;
}

.logo {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 24px;
  font-weight: 800;
  letter-spacing: -0.5px;
  text-decoration: none;
  flex-shrink: 0;
}

.logo img {
  height: 32px;
}

.colon {
  position: relative;
}

.colon::after {
  content: '✦';
  position: absolute;
  top: -12px;
  right: -10px;
  font-size: 11px;
}

.search {
  min-width: 0;
  flex: 1;
  max-width: 520px;
  height: var(--control-height);
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 18px;
  border-radius: 999px;
  border: 3px solid transparent;
  background: var(--color-white);
}

.search:focus-within {
  border-color: var(--color-lime);
}

.search-icon {
  color: var(--color-navy-soft);
  flex-shrink: 0;
}

.search input {
  min-width: 0;
  flex: 1;
  border: none;
  outline: none;
  background: none;
  font: var(--font-body);
}

.search input::placeholder {
  color: var(--color-navy-faint);
}

.nav {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 8px;
}

.nav-button {
  height: var(--control-height-compact);
  padding: 0 16px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  background: var(--color-white);
  font: var(--font-navigation);
  text-decoration: none;
}

.nav-button:hover:not(:disabled) {
  background: var(--color-sky);
}

.nav-button.primary,
.nav-button.primary:hover {
  background: var(--color-red);
}

.content {
  flex: 1;
  padding-top: 12px;
  padding-bottom: 72px;
}

.footer {
  padding: 32px 0 44px;
  background: var(--color-navy);
  color: var(--color-cream);
  font-size: 14px;
}

.footer b {
  color: var(--color-green);
}

@media (max-width: 820px) {
  .header-inner {
    height: auto;
    flex-wrap: wrap;
    gap: 10px;
    padding-block: 12px;
  }
  .search {
    order: 1;
    flex-basis: 100%;
    max-width: none;
  }
  .nav-button {
    padding: 0 12px;
  }
}

@media (max-width: 420px) {
  .container {
    padding-inline: 14px;
  }
  .logo {
    font-size: 1.25rem;
    gap: 4px;
  }
  .logo img {
    height: 28px;
  }
  .nav-button {
    font: var(--font-label);
    padding: 0 8px;
    gap: 4px;
  }
}
</style>
