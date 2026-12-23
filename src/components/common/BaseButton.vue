<script setup>
defineProps({
  variant: {
    type: String,
    default: 'primary',
    validator: (value) => ['primary', 'secondary'].includes(value),
  },
  type: {
    type: String,
    default: 'button',
  },
  loading: {
    type: Boolean,
    default: false,
  },
  disabled: {
    type: Boolean,
    default: false,
  },
  block: {
    type: Boolean,
    default: false,
  },
})
</script>

<template>
  <button
    :type="type"
    class="base-button"
    :class="[variant, { block, loading }]"
    :disabled="disabled || loading"
    :aria-busy="loading"
  >
    <span v-if="loading" class="spinner" aria-hidden="true" />
    <slot />
  </button>
</template>

<style scoped>
.base-button {
  height: var(--control-height-large);
  padding: 0 28px;
  border-radius: 999px;
  font: var(--font-action);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  transition: transform 0.12s;
}

.base-button:hover:not(:disabled) {
  transform: translateY(-2px);
}

.base-button:active:not(:disabled) {
  transform: translateY(1px);
}

/* 비활성은 색 버튼을 흐리게 하는 대신 중립색으로 바꿔, 변형(primary·secondary)과 상관없이 글자가 읽히게 한다.
   (이전 값: opacity 0.55 하나. 되돌리려면 이슈 #47 참고) */
.base-button:disabled:not(.loading) {
  background: var(--color-cream-deep);
  color: var(--color-navy-faint);
  cursor: not-allowed;
}

/* 처리 중에는 원래 색을 유지하고 스피너로 상태를 보여 준다. */
.base-button.loading {
  cursor: progress;
}

.block {
  width: 100%;
}

.primary {
  background: var(--color-red);
}

.secondary {
  background: var(--color-sky);
}

.spinner {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  border: 3px solid var(--color-navy-faint);
  border-top-color: var(--color-navy);
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
