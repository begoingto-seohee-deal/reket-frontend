<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import DefaultLayout from '@/layouts/DefaultLayout.vue'
import BaseAlert from '@/components/common/BaseAlert.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import QuantityStepper from '@/components/common/QuantityStepper.vue'
import EventThumbnail from '@/components/event/EventThumbnail.vue'
import AdmissionQueueDialog from '@/components/admission/AdmissionQueueDialog.vue'
import WaitlistApplyDialog from '@/components/waitlist/WaitlistApplyDialog.vue'
import { getEvent, getEventProducts } from '@/api/event'
import { createOrder } from '@/api/order'
import { getMyQuotas } from '@/api/quota'
import { getStore } from '@/api/store'
import { useAdmissionQueue } from '@/composables/useAdmissionQueue'
import { useCountdown } from '@/composables/useCountdown'
import { parseServerDateTime, useServerClock } from '@/composables/useServerClock'
import { useAuthStore } from '@/stores/useAuthStore'
import { formatEventDateTime, formatPrice, formatRemainingTime } from '@/utils/format'
import { ADMISSION_STATUS } from '@/utils/admissionStatus'
import { getApiErrorCode, getApiErrorMessage, isNetworkError } from '@/utils/apiError'
import { createIdempotencyKeyTracker } from '@/utils/idempotencyKey'
import { UNRESERVED_REASON_LABEL } from '@/utils/orderStatus'
import { summarizeReservation } from '@/utils/orderReservation'
import chachaGreen from '@/assets/images/chacha-green.png'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const { now } = useServerClock()
const event = ref(null)
const products = ref([])
const storeName = ref('')
// 이벤트 상세 응답에는 카테고리가 없어 상점 정보에서 가져온다. 이미지가 없을 때 기본 그림을 고르는 데 쓴다.
const storeCategoryId = ref(null)
const loading = ref(false)
const missing = ref(false)
const errorMessage = ref('')
let requestId = 0

const { parts, isFinished } = useCountdown(computed(() => event.value?.startAt))

async function loadDetail() {
  const id = route.params.eventId
  const currentRequest = ++requestId
  errorMessage.value = ''
  missing.value = !/^[1-9]\d*$/.test(id)
  loading.value = !missing.value
  if (missing.value) return

  try {
    const [detail, items] = await Promise.all([getEvent(id), getEventProducts(id)])
    if (currentRequest !== requestId) return
    event.value = detail
    products.value = items
  } catch (error) {
    if (currentRequest !== requestId) return
    missing.value = getApiErrorCode(error) === 'EVENT_NOT_FOUND'
    if (!missing.value) errorMessage.value = getApiErrorMessage(error)
  } finally {
    if (currentRequest === requestId) loading.value = false
  }
}

// 서버의 판매 상태 규칙이 시각만 본다(시작 ≤ 현재 < 종료). 상세 응답에는 상태 값이 없고, 있더라도 조회 시점 값이라
// 시작·종료 순간에 바뀌지 않으므로 서버 기준 시각으로 같은 규칙을 계산한다. (AGENTS.md 8장)
// 주문 가능 여부의 최종 판단은 서버(EVENT_NOT_ON_SALE)가 한다.
const isOnSale = computed(() => {
  if (!event.value) return false
  const startAt = parseServerDateTime(event.value.startAt).valueOf()
  const endAt = parseServerDateTime(event.value.endAt).valueOf()
  return now.value >= startAt && now.value < endAt
})
const isSaleEnded = computed(
  () => Boolean(event.value) && now.value >= parseServerDateTime(event.value.endAt).valueOf(),
)

// 상품별 잔여 구매 한도. remainingQuantity = 한도 - (확정 + 임시 확보 + 미배정 대기) (POL-LMT-002~003)
const quotas = ref(null)
const quotaLoading = ref(false)
const quotaErrorMessage = ref('')
let quotaRequestId = 0

async function loadQuotas() {
  const currentRequest = ++quotaRequestId
  quotaErrorMessage.value = ''
  if (!authStore.isLoggedIn || !isOnSale.value || !event.value) {
    quotaLoading.value = false
    return
  }
  quotaLoading.value = true
  try {
    const items = await getMyQuotas(event.value.eventId)
    if (currentRequest !== quotaRequestId) return
    quotas.value = Object.fromEntries(items.map((item) => [item.productId, item.remainingQuantity]))
  } catch (error) {
    if (currentRequest !== quotaRequestId) return
    quotaErrorMessage.value = getApiErrorMessage(error)
  } finally {
    if (currentRequest === quotaRequestId) quotaLoading.value = false
  }
}

watch([() => event.value?.eventId, () => authStore.isLoggedIn, isOnSale], loadQuotas)

const canSelect = computed(() => isOnSale.value && authStore.isLoggedIn && quotas.value !== null)

// 선택 최대값은 잔여 한도다. 재고는 계속 바뀌고 부족하면 서버가 남은 만큼만 확보하므로(POL-003) 품절만 막는다.
function maxQuantity(product) {
  if (product.availableStock === 0) return 0
  return quotas.value?.[product.productId] ?? 0
}

const selectedQuantities = ref({})

function selectedQuantity(product) {
  return selectedQuantities.value[product.productId] ?? 0
}

function setSelectedQuantity(product, quantity) {
  selectedQuantities.value = { ...selectedQuantities.value, [product.productId]: quantity }
}

// 다시 조회한 재고·한도보다 많이 골라 둔 수량은 새 최대값으로 줄인다.
watch([quotas, products], () => {
  for (const product of products.value) {
    const max = maxQuantity(product)
    if (selectedQuantity(product) > max) setSelectedQuantity(product, max)
  }
})

const selectedItems = computed(() =>
  products.value
    .filter((product) => selectedQuantity(product) > 0)
    .map((product) => ({ productId: product.productId, quantity: selectedQuantity(product) })),
)
const selectedCount = computed(() =>
  selectedItems.value.reduce((sum, item) => sum + item.quantity, 0),
)
const selectedPrice = computed(() =>
  products.value.reduce((sum, product) => sum + product.price * selectedQuantity(product), 0),
)

// 같은 선택으로 다시 누르면 같은 Idempotency-Key를 써서 응답이 유실된 주문이 두 번 생기지 않게 한다.
const orderKeyTracker = createIdempotencyKeyTracker()
const ordering = ref(false)
const orderErrorMessage = ref('')
// 하나도 확보하지 못했을 때(주문 미생성) 상품별 사유
const unreservedResult = ref(null)

function describeOrderError(error) {
  if (isNetworkError(error)) {
    return '주문 결과를 받지 못했어요. 선택을 바꾸지 않고 다시 누르면 같은 주문 요청으로 처리돼요.'
  }
  const code = getApiErrorCode(error)
  if (code === 'EVENT_NOT_ON_SALE') return '지금은 판매 기간이 아니에요.'
  if (code === 'ADMISSION_REQUIRED') {
    // 응답을 못 받은 주문을 같은 키로 다시 보냈다면 첫 주문이 이미 만들어졌을 수 있다. (백엔드 #113)
    return lastOrderResponseLost
      ? '입장 시간이 지났어요. 앞서 결과를 받지 못한 주문이 만들어졌을 수 있으니 내 주문을 먼저 확인해 주세요. 다시 구매하려면 구매하기를 눌러 줄을 서 주세요.'
      : '입장 시간이 지났어요. 구매하기를 다시 누르면 줄을 서요.'
  }
  if (code === 'IDEMPOTENCY_KEY_CONFLICT') {
    return '앞서 보낸 주문 요청을 처리하고 있어요. 잠시 후 다시 눌러 주세요.'
  }
  return getApiErrorMessage(error)
}

// 접속 대기열(WBS 6.27): 입장한 사용자만 주문할 수 있다. 판매 시작 직후처럼 사람이 많으면 순서를 기다린다.
const admission = useAdmissionQueue(computed(() => event.value?.eventId))
const {
  aheadCount: queueAheadCount,
  waitingCount: queueWaitingCount,
  admittedRemainingParts,
  isWaiting: isQueueWaiting,
  isAdmitted,
  isLeaving: isLeavingQueue,
  pollErrorMessage: queuePollErrorMessage,
  wasDropped: wasDroppedFromQueue,
  wasAdmissionExpired,
} = admission
// 직전 주문 요청이 네트워크 오류로 응답을 못 받았는지. 그 키로 다시 보낼 때 안내를 달리한다.
let lastOrderResponseLost = false

// 새로고침하거나 다시 들어와도 서버의 대기·입장 상태로 이어간다. 줄에 없으면 아무것도 하지 않는다.
watch(
  [() => event.value?.eventId, () => authStore.isLoggedIn, isOnSale],
  ([eventId, isLoggedIn, onSale]) => {
    if (eventId && isLoggedIn && onSale) admission.refreshStatus()
    else admission.reset()
  },
)

// 줄 서기는 아직 주문을 보내기 전 단계라 주문 실패 문구와 따로 안내한다. (PR #62 리뷰)
function describeQueueError(error) {
  if (isNetworkError(error)) {
    return '대기열에 들어가지 못했어요. 네트워크 연결을 확인한 뒤 구매하기를 다시 눌러 주세요.'
  }
  if (getApiErrorCode(error) === 'ADMISSION_NOT_ON_SALE') return '지금은 판매 기간이 아니에요.'
  return getApiErrorMessage(error)
}

// 대기 후 입장하면 자동으로 주문하지 않는다. 그사이 재고·선택이 바뀌었을 수 있어 사용자가 다시 누르게 한다.
async function submitOrder() {
  if (ordering.value || !selectedItems.value.length) return
  if (!isAdmitted.value) {
    ordering.value = true
    orderErrorMessage.value = ''
    unreservedResult.value = null
    try {
      const admissionStatus = await admission.enter()
      // 대기(WAITING)면 대기열 창이 열리고, 입장하면 창이 닫힌다.
      if (admissionStatus !== ADMISSION_STATUS.ADMITTED) return
    } catch (error) {
      orderErrorMessage.value = describeQueueError(error)
      return
    } finally {
      ordering.value = false
    }
  }
  const eventId = event.value.eventId
  const items = selectedItems.value
  const productNames = Object.fromEntries(
    products.value.map((product) => [product.productId, product.name]),
  )
  const idempotencyKey = orderKeyTracker.keyFor({ eventId, items })

  ordering.value = true
  orderErrorMessage.value = ''
  unreservedResult.value = null
  try {
    const result = await createOrder(eventId, items, idempotencyKey)
    lastOrderResponseLost = false
    orderKeyTracker.release()
    const summary = summarizeReservation(items, result.items, productNames)
    if (result.orderId == null) {
      unreservedResult.value = summary
      loadDetail()
      loadQuotas()
      return
    }
    await router.push({
      name: 'order-detail',
      params: { orderId: result.orderId },
      state: { reservation: { orderId: result.orderId, items: summary } },
    })
  } catch (error) {
    orderErrorMessage.value = describeOrderError(error)
    lastOrderResponseLost = isNetworkError(error)
    // 입장이 끝났거나 없으면 서버가 403으로 막는다. 다음 구매하기에서 다시 줄을 선다.
    if (getApiErrorCode(error) === 'ADMISSION_REQUIRED') admission.markNotAdmitted()
    // 응답을 받은 실패는 재고·한도·판매 상태가 바뀌었을 수 있어 다시 조회한다.
    if (!isNetworkError(error)) {
      loadDetail()
      loadQuotas()
    }
  } finally {
    ordering.value = false
  }
}

// 대기 신청: 원하는 수량이 판매 가능 수량보다 많을 때(품절 포함) 잔여 한도 안에서 신청한다. (WBS 6.16)
// 신청 가능 여부의 최종 판단은 서버가 한다(STOCK_AVAILABLE_FOR_PURCHASE, PURCHASE_LIMIT_EXCEEDED 등).
function remainingQuota(product) {
  return quotas.value?.[product.productId] ?? 0
}

function canApplyWaitlist(product) {
  return canSelect.value && remainingQuota(product) > product.availableStock
}

const waitlistTarget = ref(null)
const waitlistNotice = ref(null) // { tone, message, applied }

function openWaitlist(productId) {
  const product = products.value.find((item) => item.productId === productId)
  if (!product) return
  waitlistNotice.value = null
  waitlistTarget.value = product
}

function closeWaitlist() {
  waitlistTarget.value = null
}

function handleWaitlistApplied(waitlist) {
  const name = waitlistTarget.value?.name ?? '상품'
  waitlistTarget.value = null
  waitlistNotice.value = {
    tone: 'success',
    applied: true,
    message: `${name} ${waitlist.requestedQuantity}개 대기 신청했어요. 고정 순번은 #${waitlist.queueSequence}이에요.`,
  }
  loadQuotas()
}

function handleWaitlistStale(message) {
  waitlistTarget.value = null
  waitlistNotice.value = { tone: 'error', applied: false, message }
  loadDetail()
  loadQuotas()
}

// 주문 확인 화면의 "대기 신청하기"는 ?waitlist=상품ID로 들어온다. 한도를 불러온 뒤 한 번만 모달을 연다.
watch([canSelect, products, () => route.query.waitlist], ([selectable, items, productId]) => {
  if (!selectable || !items.length || !productId) return
  openWaitlist(Number(productId))
  const query = { ...route.query }
  delete query.waitlist
  router.replace({ query })
})

watch(
  () => route.params.eventId,
  () => {
    event.value = null
    products.value = []
    quotas.value = null
    selectedQuantities.value = {}
    unreservedResult.value = null
    orderErrorMessage.value = ''
    waitlistTarget.value = null
    waitlistNotice.value = null
    loadDetail()
  },
  { immediate: true },
)

watch(
  () => event.value?.storeId,
  async (id, _, onCleanup) => {
    let active = true
    onCleanup(() => {
      active = false
    })
    storeName.value = ''
    storeCategoryId.value = null
    if (!id) return
    try {
      const store = await getStore(id)
      if (!active) return
      storeName.value = store.name
      storeCategoryId.value = store.categoryId
    } catch {
      // 상점 정보 조회가 실패해도 상세로 이동할 수 있게 링크는 유지한다.
    }
  },
)

watch(isFinished, (finished) => {
  if (finished && event.value && !loading.value) loadDetail()
})
</script>

<template>
  <DefaultLayout>
    <RouterLink v-if="!missing" to="/" class="back text-link">← 이벤트 목록</RouterLink>
    <p v-if="loading && !event" role="status">이벤트를 불러오는 중이에요.</p>
    <!-- 없는 상점·없는 주소 화면(StoreDetailView, NotFoundView)과 같은 모양으로 안내한다. -->
    <section v-else-if="missing" class="state-box">
      <img :src="chachaGreen" alt="" />
      <h1 class="page-title">이벤트를 찾을 수 없어요</h1>
      <p class="text-description">없거나 삭제된 이벤트예요. 다른 이벤트를 둘러볼까요?</p>
      <RouterLink to="/" class="home-link">메인으로 가기</RouterLink>
    </section>
    <div v-else-if="errorMessage && !event" class="error-state">
      <BaseAlert tone="error">{{ errorMessage }}</BaseAlert>
      <BaseButton variant="secondary" @click="loadDetail">다시 시도</BaseButton>
    </div>
    <!-- 오픈 시각의 재조회 중이거나 실패해도 보고 있던 정보는 유지한다. -->
    <template v-else-if="event">
      <div v-if="errorMessage" class="error-state refresh-error">
        <BaseAlert tone="error">최신 정보를 불러오지 못했어요. {{ errorMessage }}</BaseAlert>
        <BaseButton variant="secondary" @click="loadDetail">다시 시도</BaseButton>
      </div>
      <section class="hero" aria-labelledby="event-title">
        <EventThumbnail
          class="cover"
          :image-url="event.imageUrl"
          :category-id="storeCategoryId"
          :color-seed="event.eventId"
        />
        <div class="summary">
          <RouterLink
            class="text-link"
            :to="{ name: 'store-detail', params: { storeId: event.storeId } }"
          >
            {{ storeName || '상점 상세 보기' }} →
          </RouterLink>
          <h1 id="event-title" class="page-title">{{ event.title }}</h1>
          <p v-if="event.description" class="text-description description">
            {{ event.description }}
          </p>
          <dl class="schedule">
            <dt>판매 기간</dt>
            <dd>
              <time :datetime="event.startAt">{{ formatEventDateTime(event.startAt) }}</time> ~
              <time :datetime="event.endAt">{{ formatEventDateTime(event.endAt) }}</time>
            </dd>
            <template v-if="event.cancelDeadlineAt">
              <dt>주문 취소 마감</dt>
              <dd>{{ formatEventDateTime(event.cancelDeadlineAt) }}</dd>
            </template>
            <template v-if="event.allocationEndAt">
              <dt>재배정 마감</dt>
              <dd>{{ formatEventDateTime(event.allocationEndAt) }}</dd>
            </template>
          </dl>
          <strong v-if="!isFinished" class="countdown" role="timer"
            >오픈까지 {{ formatRemainingTime(parts) }}</strong
          >
        </div>
      </section>
      <section aria-labelledby="product-title">
        <h2 id="product-title" class="section-title">판매 상품</h2>
        <BaseAlert v-if="waitlistNotice" :tone="waitlistNotice.tone" class="waitlist-notice">
          {{ waitlistNotice.message }}
          <RouterLink v-if="waitlistNotice.applied" to="/mypage" class="text-link">
            마이페이지에서 순번 보기 →
          </RouterLink>
        </BaseAlert>
        <p v-if="!products.length" class="text-description">등록된 상품이 없어요.</p>
        <ul v-else class="products" :class="{ refreshing: loading }" :aria-busy="loading">
          <li v-for="product in products" :key="product.productId">
            <img v-if="product.imageUrl" :src="product.imageUrl" alt="" loading="lazy" />
            <div class="product-info">
              <h3 class="card-title">{{ product.name }}</h3>
              <strong>{{ product.price.toLocaleString('ko-KR') }}원</strong>
              <p>1인당 최대 {{ product.purchaseLimit }}개</p>
              <p>
                {{
                  product.availableStock === 0
                    ? '품절'
                    : `판매 가능 수량 ${product.availableStock}개`
                }}
              </p>
              <template v-if="canSelect">
                <p v-if="product.availableStock > 0 && maxQuantity(product) === 0">
                  구매 한도를 모두 사용했어요
                </p>
                <p v-else-if="product.availableStock > 0">
                  내가 더 살 수 있는 수량 {{ maxQuantity(product) }}개
                </p>
                <QuantityStepper
                  :model-value="selectedQuantity(product)"
                  :label="`${product.name} 수량`"
                  :min="0"
                  :max="maxQuantity(product)"
                  :disabled="ordering || maxQuantity(product) === 0"
                  compact
                  @update:model-value="setSelectedQuantity(product, $event)"
                />
                <BaseButton
                  v-if="canApplyWaitlist(product)"
                  variant="secondary"
                  class="waitlist-button"
                  @click="openWaitlist(product.productId)"
                >
                  대기 신청
                </BaseButton>
              </template>
            </div>
          </li>
        </ul>
      </section>

      <section
        v-if="products.length && (isOnSale || isSaleEnded)"
        class="order-panel"
        aria-labelledby="order-title"
      >
        <h2 id="order-title" class="section-title">구매하기</h2>
        <p v-if="!isOnSale" class="text-description">판매가 끝났어요.</p>
        <template v-else-if="!authStore.isLoggedIn">
          <p class="text-description">로그인하면 상품 수량을 골라 구매할 수 있어요.</p>
          <BaseButton @click="router.push({ name: 'login', query: { redirect: route.fullPath } })">
            로그인하고 구매하기
          </BaseButton>
        </template>
        <p v-else-if="quotaLoading && quotas === null" role="status">
          구매 가능 수량을 확인하는 중이에요.
        </p>
        <div v-else-if="quotaErrorMessage && quotas === null" class="error-state">
          <BaseAlert tone="error">
            구매 가능 수량을 불러오지 못했어요. {{ quotaErrorMessage }}
          </BaseAlert>
          <BaseButton variant="secondary" @click="loadQuotas">다시 시도</BaseButton>
        </div>
        <template v-else>
          <p class="text-description">
            구매하기를 누르면 확보할 수 있는 수량만 10분 동안 잡아 둬요. 그 안에 구매를 확정해
            주세요. 사람이 많으면 대기열에서 차례를 기다린 뒤 구매할 수 있어요.
          </p>
          <!-- 알림(status)은 입장한 순간 한 번만 읽히게 고정 문구로 두고, 매초 바뀌는 남은 시간은 알림 밖에 둔다. -->
          <template v-if="isAdmitted">
            <BaseAlert tone="success">입장했어요. 남은 시간 안에 구매하기를 눌러 주세요.</BaseAlert>
            <p class="admission-timer">
              남은 입장 시간
              <strong>{{ formatRemainingTime(admittedRemainingParts) }}</strong>
            </p>
          </template>
          <BaseAlert v-else-if="wasAdmissionExpired" tone="info">
            입장 시간이 지났어요. 구매하기를 다시 누르면 줄을 서요.
          </BaseAlert>
          <BaseAlert v-else-if="wasDroppedFromQueue" tone="info">
            기다리는 동안 대기열에서 빠졌어요. 구매하기를 다시 누르면 줄을 서요.
          </BaseAlert>
          <BaseAlert v-if="orderErrorMessage" tone="error">{{ orderErrorMessage }}</BaseAlert>
          <div v-if="unreservedResult" class="unreserved">
            <BaseAlert tone="error">선택한 상품을 하나도 확보하지 못했어요.</BaseAlert>
            <ul>
              <li v-for="item in unreservedResult" :key="item.productId">
                {{ item.productName }} {{ item.unreservedQuantity }}개 ·
                {{ UNRESERVED_REASON_LABEL[item.unreservedReason] ?? '확보하지 못함' }}
                <button
                  v-if="item.unreservedReason === 'SOLD_OUT'"
                  type="button"
                  class="text-link"
                  @click="openWaitlist(item.productId)"
                >
                  대기 신청하기
                </button>
              </li>
            </ul>
          </div>
          <div class="order-summary">
            <p>
              <span>선택 {{ selectedCount }}개</span>
              <strong>{{ formatPrice(selectedPrice) }}</strong>
            </p>
            <BaseButton :loading="ordering" :disabled="!selectedItems.length" @click="submitOrder">
              구매하기
            </BaseButton>
          </div>
        </template>
      </section>

      <AdmissionQueueDialog
        :open="isQueueWaiting"
        :ahead-count="queueAheadCount"
        :waiting-count="queueWaitingCount"
        :error-message="queuePollErrorMessage"
        :leaving="isLeavingQueue"
        @leave="admission.leave()"
      />

      <WaitlistApplyDialog
        :open="Boolean(waitlistTarget)"
        :product="waitlistTarget"
        :remaining-quantity="waitlistTarget ? remainingQuota(waitlistTarget) : 0"
        @close="closeWaitlist"
        @applied="handleWaitlistApplied"
        @stale="handleWaitlistStale"
      />
    </template>
  </DefaultLayout>
</template>

<style scoped>
.back {
  font: var(--font-navigation);
  display: inline-block;
  margin-bottom: 24px;
}

/* 없는 이벤트 안내. NotFoundView와 같은 값을 쓴다. */
.state-box {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-4);
  padding: 64px var(--space-6);
  border-radius: var(--radius-chunky);
  background: var(--color-white);
  text-align: center;
}

.state-box img {
  width: 150px;
}

.home-link {
  display: inline-flex;
  align-items: center;
  height: 56px;
  padding: 0 var(--space-7);
  border-radius: 999px;
  background: var(--color-red);
  font: var(--font-action);
  text-decoration: none;
}
.error-state,
.summary,
.product-info {
  display: grid;
  justify-items: start;
  gap: 10px;
}
.refresh-error {
  margin-bottom: 24px;
}
.hero {
  display: grid;
  grid-template-columns: minmax(180px, 300px) minmax(0, 1fr);
  gap: 32px;
  align-items: center;
  background: var(--color-sky);
  padding: clamp(20px, 4vw, 44px);
  border-radius: var(--radius-chunky);
}
/* 기본 썸네일 색이 히어로 배경(하늘색)과 같을 수 있어 흰 테두리로 영역을 구분한다. */
.cover {
  width: 100%;
  aspect-ratio: 4 / 3;
  box-shadow: 0 0 0 4px var(--color-white);
}
.summary,
.product-info {
  min-width: 0;
  overflow-wrap: anywhere;
}
.description {
  white-space: pre-line;
}
.schedule {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 8px 20px;
  align-items: baseline;
  margin-block: 8px;
}
dt,
.product-info p {
  font: var(--font-meta);
  color: var(--color-navy-soft);
}
dd {
  font: var(--font-value);
  font-variant-numeric: tabular-nums;
}
time {
  display: inline-block;
}
.product-info {
  gap: 6px;
}
.product-info strong {
  font: var(--font-action);
  font-size: 1.25rem;
}
.countdown {
  font: var(--font-action);
  background: var(--color-red);
  color: var(--color-navy);
  border-radius: 16px;
  padding: 8px 14px;
  font-variant-numeric: tabular-nums;
}
h2 {
  margin: 36px 0 16px;
}
.products {
  list-style: none;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr));
  gap: 16px;
}
.products.refreshing {
  opacity: 0.5;
}
.products li {
  display: flex;
  align-items: flex-start;
  gap: 16px;
  background: var(--color-white);
  padding: 20px;
  border-radius: var(--radius-card);
}
.products img {
  width: 80px;
  height: 80px;
  object-fit: cover;
  border-radius: 12px;
}
.order-panel {
  display: grid;
  justify-items: start;
  gap: var(--space-3);
}
.order-panel h2 {
  margin-bottom: 0;
}
.admission-timer {
  font: var(--font-meta);
  color: var(--color-navy-soft);
}
.admission-timer strong {
  font: var(--font-value);
  color: var(--color-navy);
  font-variant-numeric: tabular-nums;
}
.waitlist-button {
  height: var(--control-height-compact);
  padding: 0 var(--space-4);
  font: var(--font-action-small);
}
.waitlist-notice {
  margin-bottom: var(--space-4);
}
.unreserved {
  display: grid;
  gap: var(--space-2);
}
.unreserved ul {
  padding-left: var(--space-5);
  font: var(--font-meta);
}
.order-summary {
  width: 100%;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-5);
  background: var(--color-white);
  padding: var(--space-4) var(--space-5);
  border-radius: var(--radius-card);
}
.order-summary p {
  display: grid;
  gap: var(--space-1);
  font: var(--font-meta);
}
.order-summary strong {
  font: var(--font-number-large);
}
@media (max-width: 640px) {
  .schedule {
    grid-template-columns: 1fr;
    gap: 4px;
  }
  dt:not(:first-child) {
    margin-top: 8px;
  }
  .hero {
    grid-template-columns: minmax(0, 1fr);
    gap: 20px;
  }
}
</style>
