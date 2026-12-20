<script setup>
import { reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import AuthLayout from '@/layouts/AuthLayout.vue'
import BaseAlert from '@/components/common/BaseAlert.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import { signup } from '@/api/auth'
import { getApiErrorCode, getApiErrorMessage } from '@/utils/apiError'
import {
  formatPhoneNumber,
  validateEmail,
  validateName,
  validatePassword,
  validatePasswordConfirm,
  validatePhoneNumber,
} from '@/utils/authValidation'

const router = useRouter()

const form = reactive({
  email: '',
  password: '',
  passwordConfirm: '',
  name: '',
  phoneNumber: '',
})
const fieldErrors = reactive({
  email: '',
  password: '',
  passwordConfirm: '',
  name: '',
  phoneNumber: '',
})
const formError = ref('')
const isSubmitting = ref(false)

const validators = {
  email: () => validateEmail(form.email.trim()),
  password: () => validatePassword(form.password),
  passwordConfirm: () => validatePasswordConfirm(form.password, form.passwordConfirm),
  name: () => validateName(form.name.trim()),
  phoneNumber: () => validatePhoneNumber(form.phoneNumber),
}

function validateField(field) {
  fieldErrors[field] = validators[field]()
}

function validateAll() {
  Object.keys(validators).forEach(validateField)
  return Object.values(fieldErrors).every((message) => !message)
}

// 숫자만 입력해도 서버가 요구하는 하이픈 형식으로 맞춘다.
watch(
  () => form.phoneNumber,
  (value) => {
    const formatted = formatPhoneNumber(value)
    if (formatted !== value) form.phoneNumber = formatted
  },
  // 입력 직후 blur 검증이 변환 전 값을 보지 않도록 즉시 반영한다.
  { flush: 'sync' },
)

function handleSignupError(error) {
  if (getApiErrorCode(error) === 'DUPLICATE_EMAIL') {
    fieldErrors.email = '이미 가입된 이메일이에요.'
    return
  }
  formError.value = getApiErrorMessage(error)
}

async function handleSubmit() {
  formError.value = ''
  if (!validateAll()) return

  isSubmitting.value = true
  try {
    const email = form.email.trim()
    await signup({
      email,
      password: form.password,
      name: form.name.trim(),
      phoneNumber: form.phoneNumber,
    })
    await router.push({ name: 'login', state: { signupEmail: email } })
  } catch (error) {
    handleSignupError(error)
  } finally {
    isSubmitting.value = false
  }
}
</script>

<template>
  <AuthLayout title="회원가입" description="한정 수량 이벤트를 가장 먼저 만나 보세요.">
    <form novalidate @submit.prevent="handleSubmit">
      <BaseAlert v-if="formError" tone="error">{{ formError }}</BaseAlert>

      <BaseInput
        v-model="form.email"
        label="이메일"
        type="email"
        autocomplete="email"
        placeholder="user@reket.com"
        :error="fieldErrors.email"
        :disabled="isSubmitting"
        @blur="validateField('email')"
      />
      <BaseInput
        v-model="form.password"
        label="비밀번호"
        type="password"
        autocomplete="new-password"
        placeholder="비밀번호"
        hint="영문, 숫자, 특수문자를 포함해 8~20자"
        :error="fieldErrors.password"
        :disabled="isSubmitting"
        @blur="validateField('password')"
      />
      <BaseInput
        v-model="form.passwordConfirm"
        label="비밀번호 확인"
        type="password"
        autocomplete="new-password"
        placeholder="비밀번호를 한 번 더 입력"
        :error="fieldErrors.passwordConfirm"
        :disabled="isSubmitting"
        @blur="validateField('passwordConfirm')"
      />
      <BaseInput
        v-model="form.name"
        label="이름"
        autocomplete="name"
        placeholder="홍길동"
        :error="fieldErrors.name"
        :disabled="isSubmitting"
        @blur="validateField('name')"
      />
      <BaseInput
        v-model="form.phoneNumber"
        label="전화번호"
        type="tel"
        inputmode="numeric"
        autocomplete="tel"
        placeholder="010-1234-5678"
        :error="fieldErrors.phoneNumber"
        :disabled="isSubmitting"
        @blur="validateField('phoneNumber')"
      />

      <BaseButton type="submit" block :loading="isSubmitting">
        {{ isSubmitting ? '가입하는 중' : '가입하기' }}
      </BaseButton>
    </form>

    <template #footer>
      이미 계정이 있나요?
      <RouterLink to="/login">로그인</RouterLink>
    </template>
  </AuthLayout>
</template>
