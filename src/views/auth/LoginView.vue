<script setup>
import { reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AuthLayout from '@/layouts/AuthLayout.vue'
import BaseAlert from '@/components/common/BaseAlert.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import { useAuthStore } from '@/stores/useAuthStore'
import { getApiErrorCode, getApiErrorMessage } from '@/utils/apiError'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()

// 회원가입 직후에는 이메일을 URL에 노출하지 않도록 history state로 전달받는다.
const signupEmail = history.state?.signupEmail ?? ''

const form = reactive({ email: signupEmail, password: '' })
const fieldErrors = reactive({ email: '', password: '' })
const formError = ref('')
const isSubmitting = ref(false)

function validate() {
  fieldErrors.email = form.email.trim() ? '' : '이메일을 입력해 주세요.'
  fieldErrors.password = form.password ? '' : '비밀번호를 입력해 주세요.'
  return !fieldErrors.email && !fieldErrors.password
}

// 외부 주소로 이동시키는 오픈 리다이렉트를 막기 위해 앱 내부 경로만 허용한다.
function getRedirectPath() {
  const redirect = route.query.redirect
  if (typeof redirect === 'string' && redirect.startsWith('/') && !redirect.startsWith('//')) {
    return redirect
  }
  return '/'
}

function toLoginErrorMessage(error) {
  if (getApiErrorCode(error) === 'INVALID_CREDENTIALS') {
    return '이메일 또는 비밀번호가 올바르지 않아요.'
  }
  return getApiErrorMessage(error)
}

async function handleSubmit() {
  formError.value = ''
  if (!validate()) return

  isSubmitting.value = true
  try {
    await authStore.login({ email: form.email.trim(), password: form.password })
    await router.replace(getRedirectPath())
  } catch (error) {
    formError.value = toLoginErrorMessage(error)
  } finally {
    isSubmitting.value = false
  }
}
</script>

<template>
  <AuthLayout title="로그인" description="다시 만나서 반가워요!">
    <form novalidate @submit.prevent="handleSubmit">
      <BaseAlert v-if="signupEmail && !formError" tone="success">
        가입이 완료됐어요. 로그인해 주세요.
      </BaseAlert>
      <BaseAlert v-if="formError" tone="error">{{ formError }}</BaseAlert>

      <BaseInput
        v-model="form.email"
        label="이메일"
        type="email"
        autocomplete="email"
        placeholder="user@reket.com"
        :error="fieldErrors.email"
        :disabled="isSubmitting"
      />
      <BaseInput
        v-model="form.password"
        label="비밀번호"
        type="password"
        autocomplete="current-password"
        placeholder="비밀번호"
        :error="fieldErrors.password"
        :disabled="isSubmitting"
      />

      <BaseButton type="submit" block :loading="isSubmitting">
        {{ isSubmitting ? '로그인 중' : '로그인' }}
      </BaseButton>
    </form>

    <template #footer>
      아직 계정이 없나요?
      <RouterLink to="/signup">회원가입</RouterLink>
    </template>
  </AuthLayout>
</template>
