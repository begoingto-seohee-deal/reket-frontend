<script setup>
import { useRoute } from 'vue-router'
import DefaultLayout from '@/layouts/DefaultLayout.vue'
import MyInfoSection from '@/components/mypage/MyInfoSection.vue'
import MyWaitlistSection from '@/components/mypage/MyWaitlistSection.vue'
import chachaPink from '@/assets/images/chacha-pink.png'
import { useAuthStore } from '@/stores/useAuthStore'

const route = useRoute()
const authStore = useAuthStore()
</script>

<template>
  <DefaultLayout>
    <h1 class="title">마이페이지</h1>

    <!-- 비로그인 진입은 라우트 가드(requiresAuth)가 막고, 화면에 있는 동안 세션이 끝난 경우에만 이 안내가 보인다. -->
    <section v-if="!authStore.isLoggedIn" class="login-required">
      <img :src="chachaPink" alt="" />
      <p>로그인하면 내 정보와 대기 신청을 볼 수 있어요.</p>
      <RouterLink :to="{ name: 'login', query: { redirect: route.fullPath } }" class="login-link">
        로그인하기
      </RouterLink>
    </section>

    <template v-else>
      <MyInfoSection />
      <MyWaitlistSection />
    </template>
  </DefaultLayout>
</template>

<style scoped>
.title {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 12px 0 24px;
  font-size: 32px;
  font-weight: 900;
  letter-spacing: -1px;
}

.title::after {
  content: '✦';
  font-size: 20px;
  color: var(--color-red);
}

.login-required {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
  padding: 56px 24px;
  border-radius: var(--radius-chunky);
  background: var(--color-white);
  text-align: center;
}

.login-required img {
  width: 120px;
}

.login-required p {
  font-weight: 700;
  color: var(--color-navy-soft);
}

.login-link {
  display: inline-flex;
  align-items: center;
  height: 52px;
  padding: 0 26px;
  border-radius: 999px;
  background: var(--color-red);
  font-weight: 900;
  text-decoration: none;
}
</style>
