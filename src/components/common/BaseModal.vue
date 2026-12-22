<script setup>
import { onMounted, ref, useId, watch } from 'vue'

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

// 네이티브 dialog의 모달 모드를 써서 포커스 가두기, 배경 비활성화, 닫은 뒤 포커스 복귀를 브라우저에 맡긴다.
function syncDialog(isOpen) {
  const dialog = dialogRef.value
  if (!dialog) return
  if (isOpen && !dialog.open) dialog.showModal()
  if (!isOpen && dialog.open) dialog.close()
}

watch(() => props.open, syncDialog)
onMounted(() => syncDialog(props.open))

function requestClose() {
  if (props.closable) emit('close')
}

// Esc는 브라우저가 바로 닫지 않게 막고, 닫을지는 부모(open)가 정한다.
function handleCancel(event) {
  event.preventDefault()
  requestClose()
}

// Chrome은 사용자 조작 없이 Esc가 반복되면 cancel을 막을 수 없게 해 브라우저가 dialog를 직접 닫는다.
// 그때 부모의 open과 어긋나지 않도록, 닫아도 되면 부모에 알리고 닫으면 안 되면(요청 중) 다시 연다.
function handleNativeClose() {
  if (!props.open) return
  if (props.closable) {
    emit('close')
  } else {
    dialogRef.value?.showModal()
  }
}

// dialog 자체(바깥 배경 영역)를 눌렀을 때만 닫는다. 안쪽 패널 클릭은 무시한다.
function handleClick(event) {
  if (event.target === dialogRef.value) requestClose()
}
</script>

<template>
  <Teleport to="body">
    <dialog
      ref="dialogRef"
      class="base-modal"
      :aria-labelledby="titleId"
      @cancel="handleCancel"
      @close="handleNativeClose"
      @click="handleClick"
    >
      <div class="panel">
        <h2 :id="titleId" class="section-title title">{{ title }}</h2>
        <div class="body">
          <slot />
        </div>
        <div v-if="$slots.actions" class="actions">
          <slot name="actions" />
        </div>
      </div>
    </dialog>
  </Teleport>
</template>

<style scoped>
.base-modal {
  width: min(440px, calc(100vw - 32px));
  margin: auto;
  padding: 0;
  border: none;
  border-radius: var(--radius-chunky);
  background: var(--color-white);
  color: var(--color-navy);
}

.base-modal::backdrop {
  background: rgba(12, 26, 77, 0.38);
}

.panel {
  padding: var(--space-7);
}

.body {
  margin-top: 14px;
  font: var(--font-description);
  color: var(--color-navy-soft);
}

.actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: var(--space-6);
}
</style>
