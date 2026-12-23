<script setup>
import { ref, useId, watch } from 'vue'
import { useRouter } from 'vue-router'
import BaseAlert from '@/components/common/BaseAlert.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import BaseModal from '@/components/common/BaseModal.vue'
import { useAuthStore } from '@/stores/useAuthStore'
import { getApiErrorCode, getApiErrorMessage } from '@/utils/apiError'

const props = defineProps({
  open: {
    type: Boolean,
    default: false,
  },
})

const emit = defineEmits(['close'])

const router = useRouter()
const formId = useId()
const authStore = useAuthStore()

const password = ref('')
const passwordError = ref('')
const errorMessage = ref('')
// 운영 중인 상점이 있어 거절되면 판매자 센터로 가는 링크를 함께 보여준다.
const needsStoreCleanup = ref(false)
const isSubmitting = ref(false)

watch(
  () => props.open,
  (isOpen) => {
    if (!isOpen) return
    password.value = ''
    passwordError.value = ''
    errorMessage.value = ''
    needsStoreCleanup.value = false
  },
)

function close() {
  if (isSubmitting.value) return
  emit('close')
}

function handleError(error) {
  const code = getApiErrorCode(error)
  if (code === 'PASSWORD_MISMATCH') {
    passwordError.value = getApiErrorMessage(error)
    return
  }
  // 상점·배정·대기가 남아 있으면 서버가 해야 할 일을 담아 거절한다. 문구를 그대로 보여준다.
  needsStoreCleanup.value = code === 'WITHDRAWAL_STORE_EXISTS'
  errorMessage.value = getApiErrorMessage(error)
}

// 탈퇴는 되돌릴 수 없어 자동으로 다시 보내지 않는다. 성공하면 메인 화면에서 완료를 안내한다.
// 메인으로 먼저 옮긴 뒤 로그인 상태를 해제해, 마이페이지가 로그인 안내로 바뀌며 깜박이지 않게 한다. (PR #52 리뷰)
async function submit() {
  if (isSubmitting.value) return
  passwordError.value = ''
  errorMessage.value = ''
  needsStoreCleanup.value = false
  if (!password.value) {
    passwordError.value = '비밀번호를 입력해 주세요.'
    return
  }
  isSubmitting.value = true
  try {
    await authStore.withdraw(password.value)
  } catch (error) {
    handleError(error)
    isSubmitting.value = false
    return
  }
  password.value = ''
  try {
    await router.replace({ name: 'event-list', state: { withdrawn: true } })
  } finally {
    // 이동이 실패해도 서버에서는 이미 탈퇴됐으므로 이 기기의 로그인 상태는 반드시 해제한다.
    authStore.clearSession()
    isSubmitting.value = false
  }
}
</script>

<template>
  <BaseModal :open="open" title="회원 탈퇴" :closable="!isSubmitting" @close="close">
    <form :id="formId" class="form" novalidate @submit.prevent="submit">
      <p>탈퇴하면 이 계정으로 다시 로그인할 수 없어요. 계속하려면 비밀번호를 입력해 주세요.</p>
      <ul class="notes">
        <li>운영 중인 상점이 있으면 먼저 상점을 삭제해야 해요.</li>
        <li>확정하지 않은 배정과 진행 중인 대기 신청이 있으면 먼저 처리해야 해요.</li>
      </ul>
      <BaseInput
        v-model="password"
        label="비밀번호"
        type="password"
        autocomplete="current-password"
        :error="passwordError"
        :disabled="isSubmitting"
      />
      <BaseAlert v-if="errorMessage" tone="error">
        {{ errorMessage }}
        <RouterLink v-if="needsStoreCleanup" :to="{ name: 'seller-stores' }" class="text-link">
          판매자 센터로 가기 →
        </RouterLink>
      </BaseAlert>
    </form>
    <template #actions>
      <BaseButton variant="secondary" :disabled="isSubmitting" @click="close">취소</BaseButton>
      <BaseButton type="submit" :form="formId" :loading="isSubmitting">
        {{ isSubmitting ? '탈퇴하는 중' : '탈퇴하기' }}
      </BaseButton>
    </template>
  </BaseModal>
</template>

<style scoped>
.form {
  display: grid;
  gap: var(--space-4);
}

.notes {
  display: grid;
  gap: var(--space-1);
  padding-left: var(--space-5);
  font: var(--font-meta);
  color: var(--color-navy-soft);
}
</style>
