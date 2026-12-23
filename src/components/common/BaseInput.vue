<script setup>
import { useId } from 'vue'

defineOptions({ inheritAttrs: false })

const model = defineModel({ type: String, default: '' })

defineProps({
  label: {
    type: String,
    required: true,
  },
  error: {
    type: String,
    default: '',
  },
  hint: {
    type: String,
    default: '',
  },
})

const inputId = useId()
const messageId = `${inputId}-message`
</script>

<template>
  <div class="base-input" :class="{ 'has-error': error }">
    <label :for="inputId">{{ label }}</label>
    <input
      :id="inputId"
      v-model="model"
      v-bind="$attrs"
      :aria-invalid="Boolean(error)"
      :aria-describedby="error || hint ? messageId : undefined"
    />
    <p v-if="error" :id="messageId" class="message error" role="alert">{{ error }}</p>
    <p v-else-if="hint" :id="messageId" class="message">{{ hint }}</p>
  </div>
</template>

<style scoped>
.base-input {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

label {
  font: var(--font-label);
}

input {
  min-width: 0;
  width: 100%;
  height: var(--control-height);
  padding: 0 20px;
  border-radius: var(--radius-input);
  border: 3px solid transparent;
  background: var(--color-cream);
  font: var(--font-body);
  outline: none;
  transition: border-color 0.12s;
}

input::placeholder {
  color: var(--color-navy-faint);
}

input:focus {
  border-color: var(--color-lime);
  background: var(--color-white);
}

input:disabled {
  color: var(--color-navy-faint);
  cursor: not-allowed;
}

.has-error input {
  border-color: var(--color-red);
  background: var(--color-white);
}

.message {
  font-size: 13px;
  font-weight: 600;
  color: var(--color-navy-soft);
}

/* 에러 문구는 붉은 글자 대신 남색 글자 + 붉은 점으로 표시해 대비를 확보한다. */
.message.error {
  color: var(--color-navy);
  display: flex;
  align-items: center;
  gap: 6px;
}

.message.error::before {
  content: '';
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--color-red);
  flex-shrink: 0;
}
</style>
