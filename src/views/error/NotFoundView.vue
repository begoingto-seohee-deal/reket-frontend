<script setup>
import DefaultLayout from '@/layouts/DefaultLayout.vue'
import chachaGreen from '@/assets/images/chacha-green.png'
</script>

<template>
  <DefaultLayout>
    <section class="state-box">
      <img :src="chachaGreen" alt="" />
      <h1 class="page-title">페이지를 찾을 수 없어요</h1>
      <p class="text-description">주소가 바뀌었거나 없는 페이지예요. 다른 이벤트를 둘러볼까요?</p>
      <RouterLink to="/" class="home-link">메인으로 가기</RouterLink>
    </section>
  </DefaultLayout>
</template>

<style scoped>
.state-box {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-4);
  padding: 64px var(--space-6);
  border-radius: var(--radius-chunky);
  background: var(--color-white);
  text-align: center;
}

.state-box img {
  width: 150px;
}

.home-link {
  display: inline-flex;
  align-items: center;
  height: 56px;
  padding: 0 var(--space-7);
  border-radius: 999px;
  background: var(--color-red);
  font: var(--font-action);
  text-decoration: none;
}
</style>
