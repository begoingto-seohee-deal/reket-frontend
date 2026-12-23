<script setup>
import { Minus, Plus } from 'lucide-vue-next'

const quantity = defineModel({ type: Number, required: true })

const props = defineProps({
  min: {
    type: Number,
    default: 1,
  },
  max: {
    type: Number,
    required: true,
  },
  disabled: {
    type: Boolean,
    default: false,
  },
  // 스크린 리더에 읽히는 그룹 이름 (예: "딸기 모찌 수량")
  label: {
    type: String,
    required: true,
  },
  compact: {
    type: Boolean,
    default: false,
  },
})

function change(delta) {
  quantity.value = Math.min(props.max, Math.max(props.min, quantity.value + delta))
}
</script>

<template>
  <div class="quantity-stepper" :class="{ compact }" role="group" :aria-label="label">
    <button
      type="button"
      aria-label="1개 줄이기"
      :disabled="disabled || quantity <= min"
      @click="change(-1)"
    >
      <Minus :size="compact ? 16 : 18" aria-hidden="true" />
    </button>
    <output aria-live="polite">{{ quantity }}개</output>
    <button
      type="button"
      aria-label="1개 늘리기"
      :disabled="disabled || quantity >= max"
      @click="change(1)"
    >
      <Plus :size="compact ? 16 : 18" aria-hidden="true" />
    </button>
  </div>
</template>

<style scoped>
.quantity-stepper {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 18px;
}

button {
  width: 48px;
  height: 48px;
  border-radius: 16px;
  background: var(--color-sky);
  display: grid;
  place-items: center;
  color: var(--color-navy);
}

button:disabled {
  color: var(--color-navy-faint);
  cursor: not-allowed;
}

output {
  min-width: 72px;
  text-align: center;
  font: var(--font-number-large);
  color: var(--color-navy);
}

.compact {
  gap: var(--space-2);
}

.compact button {
  width: 36px;
  height: 36px;
  border-radius: 12px;
}

.compact output {
  min-width: 48px;
  font: var(--font-value);
}
</style>
