<script setup>
import { nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'

const props = defineProps({
  open: {
    type: Boolean,
    default: false,
  },
  title: {
    type: String,
    required: true,
  },
  // 요청 중에는 바깥 클릭·Esc로 닫히지 않게 한다.
  closable: {
    type: Boolean,
    default: true,
  },
})

const emit = defineEmits(['close'])

const titleId = useId()
const dialogRef = ref(null)
let previouslyFocused = null

function requestClose() {
  if (props.closable) emit('close')
}

function handleKeydown(event) {
  if (event.key === 'Escape') requestClose()
}

// 열릴 때 모달로 포커스를 옮기고, 닫히면 원래 위치로 돌려준다.
watch(
  () => props.open,
  async (isOpen) => {
    if (isOpen) {
      previouslyFocused = document.activeElement
      document.addEventListener('keydown', handleKeydown)
      await nextTick()
      dialogRef.value?.focus()
    } else {
      document.removeEventListener('keydown', handleKeydown)
      previouslyFocused?.focus?.()
    }
  },
)

onBeforeUnmount(() => {
  document.removeEventListener('keydown', handleKeydown)
})
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="backdrop" @click.self="requestClose">
      <div
        ref="dialogRef"
        class="dialog"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="titleId"
        tabindex="-1"
      >
        <h2 :id="titleId" class="title">{{ title }}</h2>
        <div class="body">
          <slot />
        </div>
        <div v-if="$slots.actions" class="actions">
          <slot name="actions" />
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.backdrop {
  position: fixed;
  inset: 0;
  z-index: 100;
  display: grid;
  place-items: center;
  padding: 20px;
  background: rgba(12, 26, 77, 0.38);
}

.dialog {
  width: min(440px, 100%);
  padding: 28px;
  border-radius: var(--radius-chunky);
  background: var(--color-white);
  outline: none;
}

.title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 20px;
  font-weight: 900;
}

.title::after {
  content: '✦';
  font-size: 14px;
  color: var(--color-red);
}

.body {
  margin-top: 14px;
  color: var(--color-navy-soft);
  font-weight: 600;
  line-height: 1.5;
}

.actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 24px;
}
</style>
