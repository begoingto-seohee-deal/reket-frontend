<script setup>
import { computed, ref, useId, watch } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import BaseModal from '@/components/common/BaseModal.vue'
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

const formId = useId()
const draftUrl = ref('')

watch(open, (isOpen) => {
  if (isOpen) draftUrl.value = props.initialUrl ?? ''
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
  <BaseModal :open="open" title="대표 이미지 주소" @close="close">
    <!-- 입력칸에서 Enter로도 적용되도록 form으로 감싸고, 적용 버튼은 form 속성으로 연결한다. -->
    <form :id="formId" class="body" @submit.prevent="apply">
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
    </form>
    <template #actions>
      <BaseButton variant="secondary" @click="close">취소</BaseButton>
      <BaseButton type="submit" :form="formId" :disabled="Boolean(draftError)">적용</BaseButton>
    </template>
  </BaseModal>
</template>

<style scoped>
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
</style>
