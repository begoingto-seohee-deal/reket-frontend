<script setup>
import { viewLoadFailed } from '@/router'

// 화면 파일을 다시 받아도 실패하면 RouterView가 비므로, 앱 묶음에 함께 들어가는 이곳에서 안내한다.
function reloadPage() {
  window.location.reload()
}
</script>

<template>
  <section v-if="viewLoadFailed" class="load-error" role="alert">
    <h1 class="page-title">화면을 불러오지 못했어요</h1>
    <p class="text-description">네트워크를 확인하고 다시 불러와 주세요.</p>
    <div class="load-error-actions">
      <button type="button" class="load-error-button" @click="reloadPage">다시 불러오기</button>
      <a href="/" class="text-link">메인으로 가기</a>
    </div>
  </section>
  <RouterView v-else />
</template>

<style scoped>
.load-error {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-4);
  padding: 96px var(--space-6);
  text-align: center;
}

.load-error-actions {
  display: flex;
  align-items: center;
  gap: var(--space-6);
}

.load-error-button {
  height: var(--control-height);
  padding: 0 var(--space-7);
  border: 0;
  border-radius: 999px;
  background: var(--color-red);
  color: var(--color-navy);
  font: var(--font-action);
  cursor: pointer;
}
</style>
