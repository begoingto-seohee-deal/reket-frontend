<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { Pencil, RefreshCw } from 'lucide-vue-next'
import BaseAlert from '@/components/common/BaseAlert.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import { getMyInfo, updateMyInfo } from '@/api/user'
import { getApiErrorMessage } from '@/utils/apiError'
import { formatPhoneNumber, validateName, validatePhoneNumber } from '@/utils/authValidation'

const myInfo = ref(null)
const isLoading = ref(false)
const loadErrorMessage = ref('')

const isEditing = ref(false)
const isSaving = ref(false)
const form = reactive({ name: '', phoneNumber: '' })
const fieldErrors = reactive({ name: '', phoneNumber: '' })
const saveErrorMessage = ref('')
const successMessage = ref('')

async function fetchMyInfo() {
  isLoading.value = true
  loadErrorMessage.value = ''
  try {
    myInfo.value = await getMyInfo()
  } catch (error) {
    loadErrorMessage.value = getApiErrorMessage(error)
  } finally {
    isLoading.value = false
  }
}

function startEdit() {
  form.name = myInfo.value.name
  form.phoneNumber = myInfo.value.phoneNumber
  fieldErrors.name = ''
  fieldErrors.phoneNumber = ''
  saveErrorMessage.value = ''
  successMessage.value = ''
  isEditing.value = true
}

function cancelEdit() {
  isEditing.value = false
}

// 숫자만 입력해도 서버가 요구하는 하이픈 형식으로 맞춘다. (회원가입과 같은 규칙)
watch(
  () => form.phoneNumber,
  (value) => {
    const formatted = formatPhoneNumber(value)
    if (formatted !== value) form.phoneNumber = formatted
  },
  { flush: 'sync' },
)

const hasChanges = computed(
  () =>
    myInfo.value &&
    (form.name.trim() !== myInfo.value.name || form.phoneNumber !== myInfo.value.phoneNumber),
)

function validate() {
  fieldErrors.name = validateName(form.name.trim())
  fieldErrors.phoneNumber = validatePhoneNumber(form.phoneNumber)
  return !fieldErrors.name && !fieldErrors.phoneNumber
}

async function handleSave() {
  saveErrorMessage.value = ''
  if (!validate()) return

  isSaving.value = true
  try {
    myInfo.value = await updateMyInfo({ name: form.name.trim(), phoneNumber: form.phoneNumber })
    isEditing.value = false
    successMessage.value = '내 정보를 저장했어요.'
  } catch (error) {
    saveErrorMessage.value = getApiErrorMessage(error)
  } finally {
    isSaving.value = false
  }
}

fetchMyInfo()
</script>

<template>
  <section class="panel" aria-labelledby="my-info-title">
    <div class="panel-head">
      <h2 id="my-info-title">내 정보</h2>
      <BaseButton
        v-if="myInfo && !isEditing"
        variant="secondary"
        class="edit-button"
        @click="startEdit"
      >
        <Pencil :size="16" aria-hidden="true" />
        수정
      </BaseButton>
    </div>

    <div v-if="isLoading" class="skeleton" aria-label="내 정보를 불러오는 중" />

    <div v-else-if="loadErrorMessage" class="state">
      <BaseAlert tone="error">{{ loadErrorMessage }}</BaseAlert>
      <BaseButton variant="secondary" @click="fetchMyInfo">
        <RefreshCw :size="18" aria-hidden="true" />
        다시 시도
      </BaseButton>
    </div>

    <form v-else-if="myInfo && isEditing" class="edit-form" novalidate @submit.prevent="handleSave">
      <BaseAlert v-if="saveErrorMessage" tone="error">{{ saveErrorMessage }}</BaseAlert>
      <BaseInput
        :model-value="myInfo.email"
        label="이메일"
        disabled
        hint="이메일은 바꿀 수 없어요."
      />
      <BaseInput
        v-model="form.name"
        label="이름"
        autocomplete="name"
        :error="fieldErrors.name"
        :disabled="isSaving"
      />
      <BaseInput
        v-model="form.phoneNumber"
        label="전화번호"
        type="tel"
        inputmode="numeric"
        autocomplete="tel"
        placeholder="010-1234-5678"
        :error="fieldErrors.phoneNumber"
        :disabled="isSaving"
      />
      <div class="form-actions">
        <BaseButton variant="secondary" :disabled="isSaving" @click="cancelEdit">취소</BaseButton>
        <BaseButton type="submit" :loading="isSaving" :disabled="!hasChanges">
          {{ isSaving ? '저장하는 중' : '저장' }}
        </BaseButton>
      </div>
    </form>

    <template v-else-if="myInfo">
      <BaseAlert v-if="successMessage" tone="success">{{ successMessage }}</BaseAlert>
      <dl class="info-list">
        <div>
          <dt>이메일</dt>
          <dd>{{ myInfo.email }}</dd>
        </div>
        <div>
          <dt>이름</dt>
          <dd>{{ myInfo.name }}</dd>
        </div>
        <div>
          <dt>전화번호</dt>
          <dd>{{ myInfo.phoneNumber }}</dd>
        </div>
      </dl>
    </template>
  </section>
</template>

<style scoped>
.panel {
  padding: 32px 36px;
  border-radius: var(--radius-chunky);
  background: var(--color-white);
}

.panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 20px;
}

h2 {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 22px;
  font-weight: 900;
}

h2::after {
  content: '✦';
  font-size: 15px;
  color: var(--color-red);
}

.edit-button {
  height: 44px;
  padding: 0 18px;
  font-size: 15px;
}

.info-list {
  display: grid;
  gap: 12px;
}

.info-list > div {
  display: flex;
  gap: 16px;
  padding: 16px 20px;
  border-radius: 18px;
  background: var(--color-cream);
}

dt {
  width: 88px;
  flex-shrink: 0;
  font-size: 14px;
  font-weight: 700;
  color: var(--color-navy-soft);
}

dd {
  font-weight: 800;
  overflow-wrap: anywhere;
}

.info-list + * {
  margin-top: 12px;
}

:deep(.base-alert) {
  margin-bottom: 14px;
}

.edit-form {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.form-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}

.state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
}

.skeleton {
  height: 196px;
  border-radius: 18px;
  background: var(--color-cream);
  animation: pulse 1.2s ease-in-out infinite;
}

@keyframes pulse {
  50% {
    opacity: 0.5;
  }
}
</style>
