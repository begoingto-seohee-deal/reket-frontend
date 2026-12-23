<script setup>
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import SellerLayout from '@/layouts/SellerLayout.vue'
import BaseAlert from '@/components/common/BaseAlert.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import SellerBreadcrumb from '@/components/seller/SellerBreadcrumb.vue'
import StoreForm from '@/components/seller/StoreForm.vue'
import { getCategories } from '@/api/category'
import { createStore } from '@/api/store'
import { getApiErrorCode, getApiErrorMessage } from '@/utils/apiError'
import { toStoreFieldError } from '@/utils/storeValidation'

const router = useRouter()

const categories = ref([])
const isLoadingCategories = ref(true)
const loadErrorMessage = ref('')
const isSubmitting = ref(false)
const serverError = ref('')
const serverFieldErrors = ref({})

async function loadCategories() {
  isLoadingCategories.value = true
  loadErrorMessage.value = ''
  try {
    categories.value = await getCategories()
  } catch (error) {
    loadErrorMessage.value = getApiErrorMessage(error)
  } finally {
    isLoadingCategories.value = false
  }
}

// 상점 등록은 상태 변경 요청이라 실패해도 자동으로 다시 보내지 않고 사용자가 다시 누르게 한다.
async function handleSubmit(payload) {
  isSubmitting.value = true
  serverError.value = ''
  serverFieldErrors.value = {}
  try {
    const store = await createStore(payload)
    router.replace({ name: 'seller-store-manage', params: { storeId: store.storeId } })
  } catch (error) {
    const code = getApiErrorCode(error)
    const fieldError =
      code === 'INVALID_INPUT' ? toStoreFieldError(error.response.data.message) : null
    if (code === 'CATEGORY_NOT_FOUND') {
      serverFieldErrors.value = { categoryId: '없는 카테고리예요. 다시 골라 주세요.' }
    } else if (fieldError) {
      serverFieldErrors.value = fieldError
    } else {
      serverError.value = getApiErrorMessage(error)
    }
  } finally {
    isSubmitting.value = false
  }
}

function goBack() {
  router.push({ name: 'seller-stores' })
}

onMounted(loadCategories)
</script>

<template>
  <SellerLayout>
    <div class="page">
      <SellerBreadcrumb
        :parent="{ label: '나의 상점', to: { name: 'seller-stores' } }"
        current="상점 등록"
      />

      <p v-if="isLoadingCategories" role="status">카테고리를 불러오는 중이에요.</p>
      <div v-else-if="loadErrorMessage" class="error-state">
        <BaseAlert tone="error">{{ loadErrorMessage }}</BaseAlert>
        <BaseButton variant="secondary" @click="loadCategories">다시 시도</BaseButton>
      </div>
      <StoreForm
        v-else
        :categories="categories"
        :submitting="isSubmitting"
        submit-label="상점 등록하기"
        :server-error="serverError"
        :server-field-errors="serverFieldErrors"
        @submit="handleSubmit"
        @cancel="goBack"
      />
    </div>
  </SellerLayout>
</template>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
}

.error-state {
  display: grid;
  justify-items: start;
  gap: var(--space-3);
}
</style>
