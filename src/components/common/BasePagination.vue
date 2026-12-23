<script setup>
import { computed } from 'vue'
import { ChevronLeft, ChevronRight } from 'lucide-vue-next'

const props = defineProps({
  page: {
    type: Number,
    required: true,
  },
  totalPages: {
    type: Number,
    required: true,
  },
  // 한 번에 보여줄 페이지 번호 개수
  visibleCount: {
    type: Number,
    default: 5,
  },
})

const emit = defineEmits(['change'])

const pageNumbers = computed(() => {
  const half = Math.floor(props.visibleCount / 2)
  const start = Math.max(1, Math.min(props.page - half, props.totalPages - props.visibleCount + 1))
  const end = Math.min(props.totalPages, start + props.visibleCount - 1)
  return Array.from({ length: end - start + 1 }, (_, index) => start + index)
})

function goTo(targetPage) {
  if (targetPage < 1 || targetPage > props.totalPages || targetPage === props.page) return
  emit('change', targetPage)
}
</script>

<template>
  <nav v-if="totalPages > 1" class="pagination" aria-label="페이지 이동">
    <button type="button" :disabled="page <= 1" aria-label="이전 페이지" @click="goTo(page - 1)">
      <ChevronLeft :size="20" aria-hidden="true" />
    </button>
    <button
      v-for="pageNumber in pageNumbers"
      :key="pageNumber"
      type="button"
      :class="{ active: pageNumber === page }"
      :aria-current="pageNumber === page ? 'page' : undefined"
      @click="goTo(pageNumber)"
    >
      {{ pageNumber }}
    </button>
    <button
      type="button"
      :disabled="page >= totalPages"
      aria-label="다음 페이지"
      @click="goTo(page + 1)"
    >
      <ChevronRight :size="20" aria-hidden="true" />
    </button>
  </nav>
</template>

<style scoped>
.pagination {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
}

/* 좁은 화면에서는 버튼 폭이 줄어든다. 높이도 같이 줄여 정사각형을 유지한다. */
button {
  width: 48px;
  aspect-ratio: 1;
  border-radius: 16px;
  background: var(--color-white);
  font: var(--font-action-small);
  display: grid;
  place-items: center;
}

button:hover:not(:disabled) {
  background: var(--color-sky);
}

button:disabled {
  color: var(--color-navy-faint);
  cursor: not-allowed;
}

button.active {
  background: var(--color-red);
}

@media (max-width: 640px) {
  .pagination {
    gap: var(--space-1);
  }
}
</style>
