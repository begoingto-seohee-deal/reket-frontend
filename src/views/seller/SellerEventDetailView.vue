<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ExternalLink, Package, Pencil, Plus, Trash2 } from 'lucide-vue-next'
import SellerLayout from '@/layouts/SellerLayout.vue'
import BaseAlert from '@/components/common/BaseAlert.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import AiSalesAnalysis from '@/components/seller/AiSalesAnalysis.vue'
import ProductFormDialog from '@/components/seller/ProductFormDialog.vue'
import SellerBreadcrumb from '@/components/seller/SellerBreadcrumb.vue'
import SellerImage from '@/components/seller/SellerImage.vue'
import SellerSalesStatus from '@/components/seller/SellerSalesStatus.vue'
import { deleteEvent, getEvent, getEventProducts } from '@/api/event'
import { createProduct, deleteProduct, getProduct, updateProduct } from '@/api/product'
import { getMyStores } from '@/api/store'
import { parseServerDateTime, useServerClock } from '@/composables/useServerClock'
import { getApiErrorCode, getApiErrorMessage } from '@/utils/apiError'
import { EVENT_SCHEDULE_FIELDS, EVENT_SCHEDULE_LOCK_MINUTES } from '@/utils/eventSchedule'
import { EVENT_STATUS, EVENT_STATUS_LABEL } from '@/utils/eventStatus'
import { formatEventDateTime, formatPrice } from '@/utils/format'

const MS_PER_MINUTE = 60 * 1000
// 시각이 지나 서버가 거절한 경우. 안내 후 상품 목록을 다시 조회한다.
const PRODUCT_STALE_ERROR_CODES = [
  'PRODUCT_REGISTRATION_CLOSED',
  'PRODUCT_UPDATE_RESTRICTED',
  'PRODUCT_DELETE_RESTRICTED',
  'PRODUCT_NOT_FOUND',
]

const route = useRoute()
const router = useRouter()
const { now } = useServerClock()

const event = ref(null)
const store = ref(null)
const products = ref([])
const isLoading = ref(true)
const isMissing = ref(false)
const loadErrorMessage = ref('')
const noticeMessage = ref('')
const actionErrorMessage = ref('')
// 판매 현황은 재고·주문을 직접 불러온다. 상품을 바꾼 뒤에는 함께 다시 불러오게 한다.
const salesStatus = ref(null)

const eventId = computed(() => {
  const value = Number(route.params.eventId)
  return Number.isInteger(value) && value > 0 ? value : null
})

// 관리 화면은 내 상점의 이벤트만 다룬다. 내 상점 목록에 없으면 찾을 수 없음으로 보여주고, 권한은 서버가 최종 검증한다.
async function loadEvent() {
  isLoading.value = true
  isMissing.value = false
  loadErrorMessage.value = ''
  event.value = null
  if (!eventId.value) {
    isMissing.value = true
    isLoading.value = false
    return
  }
  try {
    const [detail, myStores] = await Promise.all([getEvent(eventId.value), getMyStores()])
    store.value = myStores.find((item) => item.storeId === detail.storeId) ?? null
    isMissing.value = !store.value
    if (store.value) {
      event.value = detail
      products.value = await getEventProducts(eventId.value)
    }
  } catch (error) {
    if (getApiErrorCode(error) === 'EVENT_NOT_FOUND') isMissing.value = true
    else loadErrorMessage.value = getApiErrorMessage(error)
  } finally {
    isLoading.value = false
  }
}

const RELOAD_ERROR_PREFIX = '상품 목록을 다시 불러오지 못했어요.'

// 새로고침과 상품 변경이 겹쳐도 마지막 요청의 응답만 반영한다.
let latestProductsRequestId = 0

async function reloadProducts() {
  const requestId = ++latestProductsRequestId
  try {
    const result = await getEventProducts(eventId.value)
    if (requestId !== latestProductsRequestId) return
    products.value = result
    // 다시 불러오기에 성공하면 앞선 불러오기 실패 안내만 지운다. 등록·수정 실패 같은 다른 안내는 그대로 둔다.
    if (actionErrorMessage.value.startsWith(RELOAD_ERROR_PREFIX)) actionErrorMessage.value = ''
  } catch (error) {
    if (requestId !== latestProductsRequestId) return
    actionErrorMessage.value = `${RELOAD_ERROR_PREFIX} ${getApiErrorMessage(error)}`
  }
}

function reloadAfterProductChange() {
  salesStatus.value?.refresh()
  return reloadProducts()
}

watch(eventId, loadEvent, { immediate: true })

// 판매 상태는 서버도 시각만으로 정하므로 서버 기준 시각으로 같은 규칙을 계산한다. (AGENTS.md 8장)
const startAtMs = computed(() =>
  event.value ? parseServerDateTime(event.value.startAt).valueOf() : 0,
)
const endAtMs = computed(() => (event.value ? parseServerDateTime(event.value.endAt).valueOf() : 0))
const saleStatus = computed(() => {
  if (now.value < startAtMs.value) return EVENT_STATUS.UPCOMING
  return now.value < endAtMs.value ? EVENT_STATUS.OPEN : EVENT_STATUS.CLOSED
})
// 상품 등록·삭제와 가격·한도·재고 수정은 판매 시작 전까지만 된다.
const saleStarted = computed(() => saleStatus.value !== EVENT_STATUS.UPCOMING)
// 일정 수정과 이벤트 삭제는 판매 시작 10분 전까지만 된다.
const scheduleLocked = computed(
  () => now.value >= startAtMs.value - EVENT_SCHEDULE_LOCK_MINUTES * MS_PER_MINUTE,
)

const scheduleRows = computed(() =>
  EVENT_SCHEDULE_FIELDS.map((field) => ({ ...field, value: event.value?.[field.key] })),
)

function showActionError(error) {
  actionErrorMessage.value = getApiErrorMessage(error)
  if (PRODUCT_STALE_ERROR_CODES.includes(getApiErrorCode(error))) reloadAfterProductChange()
}

// 상품 등록·수정 모달. 상태 변경 요청이라 실패해도 자동으로 다시 보내지 않는다.
const isProductDialogOpen = ref(false)
const editingProduct = ref(null)
const isSavingProduct = ref(false)
const productFormError = ref('')

const loadingProductId = ref(null)

// 목록 응답에는 설명이 없어, 수정할 때는 상품 상세를 받아 모달을 채운다.
async function openProductDialog(product = null) {
  productFormError.value = ''
  noticeMessage.value = ''
  actionErrorMessage.value = ''
  if (!product) {
    editingProduct.value = null
    isProductDialogOpen.value = true
    return
  }
  loadingProductId.value = product.productId
  try {
    editingProduct.value = await getProduct(product.productId)
    isProductDialogOpen.value = true
  } catch (error) {
    showActionError(error)
  } finally {
    loadingProductId.value = null
  }
}

// 수정은 바뀐 항목만 보낸다. 판매 시작 후 가격·한도·재고가 섞이면 서버가 거절하기 때문이다. (PRODUCT_UPDATE_RESTRICTED)
// 판매 시작 전에는 주문이 없어 판매 가능 수량이 곧 초기 재고라 그 값과 비교한다.
function toChangedFields(product, values) {
  const current = {
    name: product.name,
    description: product.description ?? '',
    imageUrl: product.imageUrl ?? '',
    price: product.price,
    purchaseLimit: product.purchaseLimit,
    initialStock: product.availableStock,
  }
  return Object.fromEntries(Object.entries(values).filter(([key, value]) => value !== current[key]))
}

async function handleProductSubmit(values) {
  const product = editingProduct.value
  const payload = product ? toChangedFields(product, values) : values
  if (product && !Object.keys(payload).length) {
    isProductDialogOpen.value = false
    return
  }

  isSavingProduct.value = true
  productFormError.value = ''
  try {
    if (product) {
      await updateProduct(product.productId, payload)
    } else {
      await createProduct(eventId.value, {
        ...payload,
        description: payload.description || null,
        imageUrl: payload.imageUrl || null,
      })
    }
    isProductDialogOpen.value = false
    noticeMessage.value = product
      ? `'${values.name}' 상품을 수정했어요.`
      : `'${values.name}' 상품을 등록했어요.`
    await reloadAfterProductChange()
  } catch (error) {
    productFormError.value = getApiErrorMessage(error)
    if (PRODUCT_STALE_ERROR_CODES.includes(getApiErrorCode(error))) reloadAfterProductChange()
  } finally {
    isSavingProduct.value = false
  }
}

const deletingProductId = ref(null)

async function handleProductDelete(product) {
  const confirmed = window.confirm(
    `'${product.name}' 상품을 삭제할까요?\n삭제하면 구매자에게 보이지 않아요.`,
  )
  if (!confirmed) return
  deletingProductId.value = product.productId
  noticeMessage.value = ''
  actionErrorMessage.value = ''
  try {
    await deleteProduct(product.productId)
    noticeMessage.value = `'${product.name}' 상품을 삭제했어요.`
    await reloadAfterProductChange()
  } catch (error) {
    showActionError(error)
  } finally {
    deletingProductId.value = null
  }
}

const isDeletingEvent = ref(false)

async function handleEventDelete() {
  const confirmed = window.confirm(
    `'${event.value.title}' 이벤트를 삭제할까요?\n삭제하면 이 이벤트와 상품이 구매자에게 보이지 않아요.`,
  )
  if (!confirmed) return
  isDeletingEvent.value = true
  noticeMessage.value = ''
  actionErrorMessage.value = ''
  try {
    await deleteEvent(eventId.value)
    router.replace({ name: 'seller-events', query: { storeId: event.value.storeId } })
  } catch (error) {
    actionErrorMessage.value = getApiErrorMessage(error)
  } finally {
    isDeletingEvent.value = false
  }
}
</script>

<template>
  <SellerLayout>
    <div class="page">
      <SellerBreadcrumb
        :parent="{
          label: '이벤트 관리',
          to: { name: 'seller-events', query: { storeId: event?.storeId } },
        }"
        :current="event?.title ?? '이벤트 상세'"
      />

      <p v-if="isLoading" role="status">이벤트 정보를 불러오는 중이에요.</p>

      <div v-else-if="loadErrorMessage" class="stack">
        <BaseAlert tone="error">{{ loadErrorMessage }}</BaseAlert>
        <BaseButton variant="secondary" @click="loadEvent">다시 시도</BaseButton>
      </div>

      <div v-else-if="isMissing" class="stack">
        <BaseAlert tone="info">
          이벤트를 찾을 수 없어요. 삭제됐거나 내 상점의 이벤트가 아닐 수 있어요.
        </BaseAlert>
        <RouterLink :to="{ name: 'seller-events' }" class="text-link"
          >이벤트 관리로 가기</RouterLink
        >
      </div>

      <template v-else-if="event">
        <section class="card hero" aria-label="이벤트 요약">
          <SellerImage class="hero-image" :image-url="event.imageUrl" tone="sky" sparkle />
          <div class="hero-text">
            <span class="status-badge" :class="saleStatus">{{
              EVENT_STATUS_LABEL[saleStatus]
            }}</span>
            <p class="event-title">{{ event.title }}</p>
            <p class="meta">{{ store.name }}</p>
            <div class="hero-actions">
              <RouterLink
                :to="{ name: 'seller-event-edit', params: { eventId: event.eventId } }"
                class="pill-link sky"
              >
                <Pencil :size="16" aria-hidden="true" />
                이벤트 정보 수정
              </RouterLink>
              <RouterLink
                :to="{ name: 'event-detail', params: { eventId: event.eventId } }"
                class="pill-link"
              >
                <ExternalLink :size="16" aria-hidden="true" />
                판매 페이지 보기
              </RouterLink>
            </div>
          </div>
        </section>

        <section class="card" aria-labelledby="schedule-title">
          <h2 id="schedule-title" class="card-heading">판매 일정</h2>
          <dl class="schedule">
            <div v-for="row in scheduleRows" :key="row.key" class="schedule-row">
              <dt>
                <span class="dot" :class="row.tone" aria-hidden="true" />
                {{ row.label }}
              </dt>
              <dd>
                <time :datetime="row.value">{{ formatEventDateTime(row.value) }}</time>
              </dd>
            </div>
          </dl>
          <p class="meta">
            {{
              scheduleLocked
                ? `판매 시작 ${EVENT_SCHEDULE_LOCK_MINUTES}분 전부터는 일정을 바꾸거나 이벤트를 삭제할 수 없어요. 제목·설명·이미지는 계속 수정할 수 있어요.`
                : `판매 시작 ${EVENT_SCHEDULE_LOCK_MINUTES}분 전까지 일정을 바꾸거나 이벤트를 삭제할 수 있어요.`
            }}
          </p>
        </section>

        <SellerSalesStatus
          class="card"
          ref="salesStatus"
          :event-id="eventId"
          @refresh="reloadProducts"
        />

        <AiSalesAnalysis v-if="products.length" class="card" :event-id="eventId" />

        <BaseAlert v-if="noticeMessage" tone="success">{{ noticeMessage }}</BaseAlert>
        <BaseAlert v-if="actionErrorMessage" tone="error">{{ actionErrorMessage }}</BaseAlert>

        <section class="card" aria-labelledby="product-title">
          <div class="section-head">
            <div class="section-text">
              <h2 id="product-title" class="card-heading">상품 {{ products.length }}개</h2>
              <p class="meta">
                {{
                  saleStarted
                    ? '판매가 시작돼 상품을 추가하거나 삭제할 수 없어요. 이름·설명·이미지만 수정할 수 있어요.'
                    : '판매 시작 전까지 상품을 추가·삭제하고 가격·1인당 구매 한도·재고를 바꿀 수 있어요.'
                }}
              </p>
            </div>
            <BaseButton v-if="!saleStarted" @click="openProductDialog()">
              <Plus :size="18" aria-hidden="true" />
              상품 추가
            </BaseButton>
          </div>

          <div v-if="!products.length" class="empty">
            <Package :size="28" aria-hidden="true" />
            <p class="text-description">
              {{
                saleStarted
                  ? '등록된 상품이 없어요.'
                  : '아직 상품이 없어요. 판매 시작 전에 상품을 등록해 주세요.'
              }}
            </p>
          </div>

          <ul v-else class="products">
            <li v-for="product in products" :key="product.productId" class="product">
              <SellerImage class="product-image" :image-url="product.imageUrl" tone="white" />
              <div class="product-text">
                <h3 class="card-title">{{ product.name }}</h3>
                <p class="meta">
                  {{ formatPrice(product.price) }} · 1인당 {{ product.purchaseLimit }}개 ·
                  {{
                    product.availableStock === 0 ? '품절' : `판매 가능 ${product.availableStock}개`
                  }}
                </p>
              </div>
              <div class="product-actions">
                <button
                  type="button"
                  class="pill-button"
                  :disabled="loadingProductId === product.productId"
                  @click="openProductDialog(product)"
                >
                  <Pencil :size="14" aria-hidden="true" />
                  수정
                </button>
                <button
                  v-if="!saleStarted"
                  type="button"
                  class="pill-button"
                  :disabled="deletingProductId === product.productId"
                  @click="handleProductDelete(product)"
                >
                  <Trash2 :size="14" aria-hidden="true" class="delete-icon" />
                  삭제
                </button>
              </div>
            </li>
          </ul>
        </section>

        <div v-if="!scheduleLocked" class="danger-zone">
          <button
            type="button"
            class="delete-button"
            :disabled="isDeletingEvent"
            @click="handleEventDelete"
          >
            <Trash2 :size="16" aria-hidden="true" class="delete-icon" />
            이벤트 삭제
          </button>
        </div>

        <ProductFormDialog
          v-model:open="isProductDialogOpen"
          :product="editingProduct"
          :sale-started="saleStarted"
          :submitting="isSavingProduct"
          :error-message="productFormError"
          @submit="handleProductSubmit"
        />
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

.stack {
  display: grid;
  justify-items: start;
  gap: var(--space-3);
}

.card {
  padding: var(--space-7);
  border-radius: var(--radius-chunky);
  background: var(--color-white);
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.hero {
  flex-direction: row;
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
  align-items: flex-start;
  gap: var(--space-2);
}

.event-title {
  font-size: clamp(1.5rem, 4vw, 2rem);
  font-weight: 800;
  letter-spacing: -0.03em;
  line-height: var(--leading-title);
  overflow-wrap: anywhere;
}

.status-badge {
  padding: 3px 10px;
  border-radius: 999px;
  background: var(--color-sky);
  font-size: 12px;
  font-weight: 800;
}

.status-badge.OPEN {
  background: var(--color-navy);
  color: var(--color-cream);
}

.status-badge.CLOSED {
  background: var(--color-cream-deep);
}

.meta {
  font: var(--font-meta);
  color: var(--color-navy-soft);
}

.hero-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  margin-top: var(--space-2);
}

.pill-link,
.pill-button {
  height: 44px;
  padding: 0 18px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font: var(--font-action-small);
  text-decoration: none;
  background: var(--color-cream);
}

.pill-link.sky {
  background: var(--color-sky);
}

.pill-button {
  height: 40px;
  padding: 0 var(--space-4);
  background: var(--color-white);
}

.pill-button:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.schedule {
  display: grid;
  gap: var(--space-1);
}

.schedule-row {
  min-height: 44px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-1) var(--space-4);
}

.schedule-row + .schedule-row {
  border-top: 2px solid var(--color-cream);
}

dt {
  flex: 0 0 150px;
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  font: var(--font-label);
  color: var(--color-navy-soft);
}

dd {
  font: var(--font-value);
  font-variant-numeric: tabular-nums;
}

.dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
}

.dot.red {
  background: var(--color-red);
}

.dot.sky {
  background: var(--color-sky);
  box-shadow: inset 0 0 0 2px var(--color-navy-faint);
}

.dot.lime {
  background: var(--color-lime);
}

.section-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3) var(--space-5);
}

.section-text {
  flex: 1 1 260px;
  display: grid;
  gap: var(--space-1);
}

.empty {
  display: grid;
  justify-items: center;
  gap: var(--space-2);
  padding: var(--space-6);
  border-radius: var(--radius-card);
  background: var(--color-cream);
  text-align: center;
}

.products {
  list-style: none;
  display: grid;
  gap: var(--space-3);
}

.product {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-4);
  padding: var(--space-3) var(--space-4);
  border-radius: 22px;
  background: var(--color-cream);
}

.product-image {
  width: 72px;
  height: 72px;
  flex-shrink: 0;
  border-radius: 16px;
}

.product-text {
  flex: 1 1 200px;
  min-width: 0;
  display: grid;
  gap: var(--space-1);
  overflow-wrap: anywhere;
}

.product-actions {
  display: flex;
  gap: var(--space-2);
}

.danger-zone {
  display: flex;
  justify-content: flex-end;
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

/* 좁은 화면에서는 카드 여백을 줄여 내용 폭을 확보한다. (마이페이지 패널과 같은 기준) */
@media (max-width: 640px) {
  .card {
    padding: var(--space-6) var(--space-5);
  }
}
</style>
