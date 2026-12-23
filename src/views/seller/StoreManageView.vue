<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { CalendarDays, ChevronRight, Pencil, Tag, Trash2 } from 'lucide-vue-next'
import SellerLayout from '@/layouts/SellerLayout.vue'
import BaseAlert from '@/components/common/BaseAlert.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import SellerBreadcrumb from '@/components/seller/SellerBreadcrumb.vue'
import SellerImage from '@/components/seller/SellerImage.vue'
import StoreForm from '@/components/seller/StoreForm.vue'
import { getCategories } from '@/api/category'
import { getEvents } from '@/api/event'
import { deleteStore, getMyStores, updateStore } from '@/api/store'
import { getApiErrorCode, getApiErrorMessage } from '@/utils/apiError'
import { toStoreFieldError } from '@/utils/storeValidation'
import { formatDate } from '@/utils/format'

const route = useRoute()
const router = useRouter()

const store = ref(null)
const categories = ref([])
const eventCount = ref(null)
const isLoading = ref(true)
const isMissing = ref(false)
const loadErrorMessage = ref('')

const isEditing = ref(false)
const isSaving = ref(false)
const saveError = ref('')
const saveFieldErrors = ref({})
const savedMessage = ref('')

const isDeleting = ref(false)
const deleteError = ref('')

const storeId = computed(() => {
  const value = Number(route.params.storeId)
  return Number.isInteger(value) && value > 0 ? value : null
})

const categoryName = computed(
  () =>
    categories.value.find((category) => category.categoryId === store.value?.categoryId)?.name ??
    '',
)

const infoRows = computed(() => {
  if (!store.value) return []
  return [
    { label: '카테고리', value: categoryName.value },
    { label: '전화번호', value: store.value.phoneNumber, numeric: true },
    { label: '사업자등록번호', value: store.value.businessRegistrationNumber, numeric: true },
    { label: '이메일', value: store.value.email },
    { label: '상점 소개', value: store.value.description, prose: true },
  ]
})

async function fetchCategoriesSafely() {
  try {
    return await getCategories()
  } catch {
    return []
  }
}

// 이벤트 개수는 이동 안내용이라 조회에 실패하면 숫자만 숨긴다.
async function fetchEventCountSafely(id) {
  try {
    const result = await getEvents({ storeId: id, page: 1, size: 1 })
    return result.totalElements
  } catch {
    return null
  }
}

// 관리 화면은 내 상점만 다루므로, 공개 상세 대신 내 상점 목록에서 찾아 소유 여부도 함께 확인한다.
async function loadStore() {
  isLoading.value = true
  isMissing.value = false
  loadErrorMessage.value = ''
  isEditing.value = false
  savedMessage.value = ''
  store.value = null

  if (!storeId.value) {
    isMissing.value = true
    isLoading.value = false
    return
  }

  try {
    const [myStores, categoryList, count] = await Promise.all([
      getMyStores(),
      fetchCategoriesSafely(),
      fetchEventCountSafely(storeId.value),
    ])
    store.value = myStores.find((item) => item.storeId === storeId.value) ?? null
    isMissing.value = !store.value
    categories.value = categoryList
    eventCount.value = count
  } catch (error) {
    loadErrorMessage.value = getApiErrorMessage(error)
  } finally {
    isLoading.value = false
  }
}

function startEditing() {
  saveError.value = ''
  saveFieldErrors.value = {}
  savedMessage.value = ''
  deleteError.value = ''
  isEditing.value = true
}

async function handleSave(payload) {
  isSaving.value = true
  saveError.value = ''
  saveFieldErrors.value = {}
  try {
    store.value = await updateStore(storeId.value, payload)
    isEditing.value = false
    savedMessage.value = '상점 정보를 저장했어요.'
  } catch (error) {
    const code = getApiErrorCode(error)
    const fieldError =
      code === 'INVALID_INPUT' ? toStoreFieldError(error.response.data.message) : null
    if (code === 'CATEGORY_NOT_FOUND') {
      saveFieldErrors.value = { categoryId: '없는 카테고리예요. 다시 골라 주세요.' }
    } else if (fieldError) {
      saveFieldErrors.value = fieldError
    } else {
      saveError.value = getApiErrorMessage(error)
    }
  } finally {
    isSaving.value = false
  }
}

async function handleDelete() {
  const confirmed = window.confirm(
    `'${store.value.name}' 상점을 삭제할까요?\n삭제하면 이 상점과 판매 이벤트가 구매자에게 보이지 않아요.`,
  )
  if (!confirmed) return

  isDeleting.value = true
  deleteError.value = ''
  try {
    await deleteStore(storeId.value)
    router.replace({ name: 'seller-stores' })
  } catch (error) {
    deleteError.value = getApiErrorMessage(error)
  } finally {
    isDeleting.value = false
  }
}

watch(storeId, loadStore, { immediate: true })
</script>

<template>
  <SellerLayout>
    <div class="page">
      <SellerBreadcrumb
        :parent="{ label: '나의 상점', to: { name: 'seller-stores' } }"
        :current="store?.name ?? '상점 관리'"
      />

      <p v-if="isLoading" role="status">상점 정보를 불러오는 중이에요.</p>

      <div v-else-if="loadErrorMessage" class="error-state">
        <BaseAlert tone="error">{{ loadErrorMessage }}</BaseAlert>
        <BaseButton variant="secondary" @click="loadStore">다시 시도</BaseButton>
      </div>

      <div v-else-if="isMissing" class="error-state">
        <BaseAlert tone="info"
          >상점을 찾을 수 없어요. 삭제됐거나 내 상점이 아닐 수 있어요.</BaseAlert
        >
        <RouterLink :to="{ name: 'seller-stores' }" class="text-link"
          >나의 상점으로 가기</RouterLink
        >
      </div>

      <template v-else-if="store">
        <section class="hero" aria-label="상점 요약">
          <SellerImage class="hero-image" :image-url="store.imageUrl" sparkle />
          <div class="hero-text">
            <span v-if="categoryName" class="category">
              <Tag :size="14" aria-hidden="true" />
              {{ categoryName }}
            </span>
            <p class="store-name">{{ store.name }}</p>
            <p class="meta">입점 {{ formatDate(store.createdAt) }}</p>
          </div>
        </section>

        <section class="event-link" aria-labelledby="event-link-title">
          <span class="event-icon"><CalendarDays :size="22" aria-hidden="true" /></span>
          <div class="event-text">
            <h2 id="event-link-title" class="card-title">
              판매 이벤트{{ eventCount === null ? '' : ` ${eventCount}개` }}
            </h2>
            <span class="meta">이벤트 등록과 목록은 이벤트 관리에서 해요</span>
          </div>
          <RouterLink
            :to="{ name: 'seller-events', query: { storeId: store.storeId } }"
            class="pill-link"
          >
            이벤트 관리에서 보기
            <ChevronRight :size="16" aria-hidden="true" />
          </RouterLink>
        </section>

        <BaseAlert v-if="savedMessage" tone="success">{{ savedMessage }}</BaseAlert>

        <template v-if="isEditing">
          <StoreForm
            :initial-store="store"
            :categories="categories"
            :submitting="isSaving"
            submit-label="저장"
            :server-error="saveError"
            :server-field-errors="saveFieldErrors"
            @submit="handleSave"
            @cancel="isEditing = false"
          >
            <template #extra-actions>
              <button
                type="button"
                class="delete-button"
                :disabled="isDeleting || isSaving"
                @click="handleDelete"
              >
                <Trash2 :size="16" aria-hidden="true" class="delete-icon" />
                상점 삭제
              </button>
            </template>
          </StoreForm>
          <BaseAlert v-if="deleteError" tone="error">{{ deleteError }}</BaseAlert>
        </template>

        <section v-else class="store-info" aria-labelledby="info-title">
          <div class="info-head">
            <h2 id="info-title" class="info-title">상점 정보</h2>
            <button type="button" class="pill-button" @click="startEditing">
              <Pencil :size="16" aria-hidden="true" />
              정보 수정
            </button>
          </div>
          <dl>
            <div v-for="row in infoRows" :key="row.label" class="info-row">
              <dt>{{ row.label }}</dt>
              <dd :class="{ numeric: row.numeric, prose: row.prose }">{{ row.value || '-' }}</dd>
            </div>
          </dl>
        </section>
      </template>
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

.hero {
  padding: var(--space-7);
  border-radius: var(--radius-chunky);
  background: var(--color-white);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-6);
}

.hero-image {
  width: 136px;
  height: 136px;
  flex-shrink: 0;
  border-radius: var(--radius-chunky);
}

.hero-text {
  flex: 1 1 260px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.category {
  align-self: flex-start;
  padding: 5px var(--space-3);
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  background: var(--color-sky);
  font: var(--font-meta);
}

.store-name {
  font-size: clamp(1.5rem, 4vw, 2rem);
  font-weight: 800;
  letter-spacing: -0.03em;
  line-height: var(--leading-title);
  overflow-wrap: anywhere;
}

.meta {
  font: var(--font-meta);
  color: var(--color-navy-soft);
}

.event-link {
  padding: var(--space-5) var(--space-6);
  border-radius: var(--radius-card);
  background: var(--color-sky);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-3) var(--space-5);
}

.event-icon {
  width: 48px;
  height: 48px;
  flex-shrink: 0;
  border-radius: 16px;
  display: grid;
  place-items: center;
  background: var(--color-white);
}

.event-text {
  flex: 1 1 220px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.pill-link,
.pill-button {
  height: 44px;
  padding: 0 18px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  font: var(--font-action-small);
  text-decoration: none;
}

.pill-link {
  background: var(--color-white);
}

.pill-button {
  gap: 6px;
  background: var(--color-sky);
}

/* .info는 BaseAlert의 tone 클래스와 겹쳐 같은 화면의 info 알림에 이 스타일이 걸리므로 다른 이름을 쓴다. (#80) */
.store-info {
  padding: var(--space-7);
  border-radius: var(--radius-chunky);
  background: var(--color-white);
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.info-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
}

.info-title {
  font-size: 18px;
  font-weight: 800;
  letter-spacing: -0.03em;
}

.info-row {
  min-height: 48px;
  padding: 6px 0;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-1) var(--space-4);
}

.info-row + .info-row {
  border-top: 2px solid var(--color-cream);
}

dt {
  flex: 0 0 150px;
  font: var(--font-label);
  color: var(--color-navy-soft);
}

dd {
  flex: 1 1 260px;
  min-width: 0;
  font: var(--font-value);
  overflow-wrap: anywhere;
}

dd.numeric {
  font-variant-numeric: tabular-nums;
}

dd.prose {
  font: var(--font-description);
  color: var(--color-navy);
  white-space: pre-line;
}

.delete-button {
  min-height: 44px;
  padding: 0 var(--space-1);
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font: var(--font-label);
  text-decoration: underline;
  text-underline-offset: 3px;
}

.delete-button:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.delete-icon {
  color: var(--color-red);
}
</style>
