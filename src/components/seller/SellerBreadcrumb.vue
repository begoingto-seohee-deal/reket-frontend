<script setup>
import { ChevronRight } from 'lucide-vue-next'

defineProps({
  // 돌아갈 목록 화면 { label, to }
  parent: {
    type: Object,
    required: true,
  },
  // 현재 화면 이름. 하위 화면의 페이지 제목(h1) 역할도 한다.
  current: {
    type: String,
    required: true,
  },
})
</script>

<template>
  <nav class="seller-breadcrumb" aria-label="현재 위치">
    <RouterLink :to="parent.to">{{ parent.label }}</RouterLink>
    <ChevronRight :size="16" aria-hidden="true" />
    <h1 aria-current="page">{{ current }}</h1>
  </nav>
</template>

<style scoped>
.seller-breadcrumb {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  font: var(--font-navigation);
  color: var(--color-navy-soft);
}

a {
  color: inherit;
  text-decoration: none;
}

a:hover {
  text-decoration: underline;
}

h1 {
  font: inherit;
  font-weight: 900;
  color: var(--color-navy);
  overflow-wrap: anywhere;
}
</style>
