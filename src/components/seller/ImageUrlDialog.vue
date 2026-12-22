<script setup>
import { computed, ref, useId, watch } from 'vue'
import { X } from 'lucide-vue-next'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import SellerImage from '@/components/seller/SellerImage.vue'
import { validateImageUrl } from '@/utils/storeValidation'

const open = defineModel('open', { type: Boolean, default: false })

const props = defineProps({
  // 모달을 열 때 입력칸에 채울 현재 이미지 주소
  initialUrl: {
    type: String,
    default: '',
  },
  tone: {
    type: String,
    default: 'green',
  },
})

const emit = defineEmits(['apply'])

const titleId = useId()
const dialogRef = ref(null)
const draftUrl = ref('')

// 네이티브 dialog의 모달 모드를 써서 포커스 가두기와 Esc 닫기를 브라우저에 맡긴다.
watch(open, (isOpen) => {
  if (isOpen) {
    draftUrl.value = props.initialUrl ?? ''
    dialogRef.value?.showModal()
  } else if (dialogRef.value?.open) {
    dialogRef.value.close()
  }
})

const draftError = computed(() => validateImageUrl(draftUrl.value))
const previewUrl = computed(() => (draftError.value ? null : draftUrl.value.trim()))

function close() {
  open.value = false
}

function apply() {
  if (draftError.value) return
  emit('apply', draftUrl.value.trim())
  close()
}
</script>

<template>
  <!-- 등록 폼 안에서 열려도 form이 겹치지 않도록 body로 옮긴다. -->
  <Teleport to="body">
    <dialog ref="dialogRef" class="image-url-dialog" :aria-labelledby="titleId" @close="close">
      <form class="panel" @submit.prevent="apply">
        <div class="title-row">
          <h2 :id="titleId">대표 이미지 주소</h2>
          <button type="button" class="close-button" aria-label="닫기" @click="close">
            <X :size="20" aria-hidden="true" />
          </button>
        </div>
        <div class="body">
          <SellerImage class="preview" :image-url="previewUrl" :tone="tone" />
          <div class="url-input">
            <BaseInput
              v-model="draftUrl"
              label="이미지 주소 (URL)"
              type="url"
              placeholder="https://"
              :error="draftError"
              hint="비워 두면 차차 기본 이미지로 보여요. 이미지 업로드는 준비 중이에요."
            />
          </div>
        </div>
        <div class="actions">
          <BaseButton variant="secondary" @click="close">취소</BaseButton>
          <BaseButton type="submit" :disabled="Boolean(draftError)">적용</BaseButton>
        </div>
      </form>
    </dialog>
  </Teleport>
</template>

<style scoped>
.image-url-dialog {
  width: min(520px, calc(100vw - 32px));
  margin: auto;
  padding: 0;
  border: none;
  border-radius: var(--radius-chunky);
  background: var(--color-white);
  color: var(--color-navy);
}

.image-url-dialog::backdrop {
  background: rgba(12, 26, 77, 0.38);
}

.panel {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
  padding: var(--space-7);
}

.title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
}

h2 {
  font-size: 20px;
  font-weight: 900;
  letter-spacing: -0.03em;
}

.close-button {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(--color-cream);
}

.body {
  display: flex;
  align-items: flex-start;
  gap: var(--space-4);
}

.preview {
  width: 96px;
  height: 96px;
  flex-shrink: 0;
  border-radius: 20px;
}

.url-input {
  flex: 1;
  min-width: 0;
}

.actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--space-2);
}
</style>
