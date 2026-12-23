<script setup>
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { Clock, RefreshCw } from 'lucide-vue-next'
import BaseAlert from '@/components/common/BaseAlert.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseModal from '@/components/common/BaseModal.vue'
import BasePagination from '@/components/common/BasePagination.vue'
import EventThumbnail from '@/components/event/EventThumbnail.vue'
import chachaGreen from '@/assets/images/chacha-green.png'
import { confirmAllocation, getMyAllocations, rejectAllocation } from '@/api/allocation'
import { getEvent } from '@/api/event'
import { getProduct } from '@/api/product'
import { parseServerDateTime, useServerClock } from '@/composables/useServerClock'
import {
  ALLOCATION_STALE_ERROR_CODES,
  ALLOCATION_STATUS,
  ALLOCATION_STATUS_LABEL,
  ALLOCATION_STATUS_TABS,
} from '@/utils/allocationStatus'
import { getApiErrorCode, getApiErrorMessage } from '@/utils/apiError'
import { formatEventDateTime, formatRemainingTime } from '@/utils/format'

const emit = defineEmits(['changed'])

const ALLOCATION_PAGE_SIZE = 20
const MS_PER_SECOND = 1000
const MS_PER_MINUTE = 60 * MS_PER_SECOND
const MS_PER_HOUR = 60 * MS_PER_MINUTE

const status = ref(ALLOCATION_STATUS.RESERVED)
const page = ref(1)
const allocationPage = ref(null)
const isLoading = ref(false)
const loadErrorMessage = ref('')
const noticeMessage = ref('')
const noticeTone = ref('success')
// 확정으로 생긴 주문. 안내 문구 옆에 주문 상세 링크를 보여준다.
const confirmedOrderId = ref(null)
let latestRequestId = 0

async function fetchAllocations() {
  const requestId = ++latestRequestId
  isLoading.value = true
  loadErrorMessage.value = ''
  try {
    const result = await getMyAllocations({
      status: status.value,
      page: page.value,
      size: ALLOCATION_PAGE_SIZE,
    })
    if (requestId !== latestRequestId) return
    // 마지막 페이지의 마지막 항목을 처리하면 그 페이지가 비므로 마지막 페이지로 옮긴다. (watch가 다시 조회)
    if (!result.content.length && result.totalPages > 0 && page.value > result.totalPages) {
      page.value = result.totalPages
      return
    }
    allocationPage.value = result
    loadProducts(result.content)
  } catch (error) {
    if (requestId === latestRequestId) loadErrorMessage.value = getApiErrorMessage(error)
  } finally {
    if (requestId === latestRequestId) isLoading.value = false
  }
}

// 배정 응답에는 productId만 있어 상품 상세로 이름·이미지·이벤트를 채운다. 같은 상품은 한 번만 조회한다.
// 값: undefined(조회 전), 상품 객체, null(조회 실패)
const products = reactive({})

function loadProducts(allocations) {
  const productIds = new Set(allocations.map((allocation) => allocation.productId))
  productIds.forEach(async (productId) => {
    if (productId in products) return
    products[productId] = undefined
    try {
      products[productId] = await getProduct(productId)
    } catch {
      products[productId] = null
    }
  })
}

function productName(productId) {
  return products[productId]?.name ?? `상품 #${productId}`
}

function changeStatus(nextStatus) {
  if (status.value === nextStatus) return
  noticeMessage.value = ''
  confirmedOrderId.value = null
  status.value = nextStatus
  page.value = 1
}

watch([status, page], fetchAllocations, { immediate: true })

const allocations = computed(() => allocationPage.value?.content ?? [])

// 남은 시간은 서버 시각으로 보정한 안내용이다. 만료 여부는 서버 응답(status, 409 ALLOCATION_EXPIRED)을 따른다.
const { now } = useServerClock()

function remainingMs(allocation) {
  const expiresAt = parseServerDateTime(allocation.expiresAt)
  if (!expiresAt.isValid()) return 0
  return Math.max(0, expiresAt.valueOf() - now.value)
}

function remainingText(allocation) {
  const ms = remainingMs(allocation)
  return formatRemainingTime({
    days: 0,
    hours: Math.floor(ms / MS_PER_HOUR),
    minutes: Math.floor((ms % MS_PER_HOUR) / MS_PER_MINUTE),
    seconds: Math.floor((ms % MS_PER_MINUTE) / MS_PER_SECOND),
  })
}

function isReserved(allocation) {
  return allocation.status === ALLOCATION_STATUS.RESERVED
}

function isPastDeadline(allocation) {
  return isReserved(allocation) && remainingMs(allocation) === 0
}

// 화면을 연 채 확정 기한이 지나면 서버의 만료 처리를 반영하도록 다시 조회한다.
// 서버 만료 스케줄러(1분 주기)보다 먼저 조회하면 아직 RESERVED로 오므로, 기한이 지난 배정이 남아 있는 동안
// 정해진 간격으로 몇 번 더 조회한다. 횟수를 다 쓰면 자동 조회를 멈추고 "상태 다시 확인"으로 직접 조회하게 한다. (#66)
// 만료 여부는 계속 서버 응답을 따르고, 화면은 다시 조회하는 시점만 정한다.
const EXPIRY_RECHECK_DELAY_MS = 15 * MS_PER_SECOND
// 15초 × 6번 = 약 90초. 만료 스케줄러 주기(1분)보다 길게 기다린다.
const EXPIRY_RECHECK_MAX_COUNT = 6
const expiryRecheckCounts = reactive(new Map()) // allocationId → 다시 조회한 횟수
let expiryRecheckTimer = null

const pastDeadlineIds = computed(() =>
  allocations.value.filter(isPastDeadline).map((allocation) => allocation.allocationId),
)

watch(
  // 남은 시간은 매초 다시 계산되므로 배열 대신 ID 문자열로 비교해 실제로 바뀔 때만 반응한다.
  [() => pastDeadlineIds.value.join(','), isLoading],
  ([, loading], [, wasLoading]) => {
    if (loading || expiryRecheckTimer) return
    const targets = pastDeadlineIds.value.filter(
      (id) => (expiryRecheckCounts.get(id) ?? 0) < EXPIRY_RECHECK_MAX_COUNT,
    )
    if (!targets.length) return
    // 보던 중 기한이 지난 순간에만 바로 조회한다. 조회가 막 끝난 직후(처음부터 기한이 지난 배정을 연 경우,
    // 다시 조회했는데 아직 RESERVED인 경우)에는 같은 조회를 곧바로 또 보내지 않고 잠시 뒤 조회한다.
    const justExpiredWhileViewing =
      !wasLoading && targets.some((id) => !expiryRecheckCounts.has(id))
    targets.forEach((id) => expiryRecheckCounts.set(id, (expiryRecheckCounts.get(id) ?? 0) + 1))
    expiryRecheckTimer = setTimeout(
      () => {
        expiryRecheckTimer = null
        recheckExpiredAllocations(targets)
      },
      justExpiredWhileViewing ? 0 : EXPIRY_RECHECK_DELAY_MS,
    )
  },
)

// 서버가 만료 처리해 목록에서 빠졌으면 같은 상품의 남은 대기도 취소됐으므로(POL-ALC-015)
// 확정·거절할 때처럼 마이페이지가 대기·주문 목록을 함께 다시 불러오게 한다.
async function recheckExpiredAllocations(allocationIds) {
  await fetchAllocations()
  const reservedIds = new Set(allocations.value.map((allocation) => allocation.allocationId))
  if (allocationIds.some((id) => !reservedIds.has(id))) emit('changed')
}

function isExpiryCheckStalled(allocation) {
  return (
    isPastDeadline(allocation) &&
    (expiryRecheckCounts.get(allocation.allocationId) ?? 0) >= EXPIRY_RECHECK_MAX_COUNT &&
    !isLoading.value
  )
}

onBeforeUnmount(() => clearTimeout(expiryRecheckTimer))

// 마이페이지가 실시간 배정 알림을 받으면 목록을 다시 불러온다.
defineExpose({ refresh: fetchAllocations })

// 구매 확정·거절 공통 처리. 상태 변경 요청은 자동으로 다시 보내지 않는다.
const actionTarget = ref(null)
const actionType = ref(null) // 'confirm' | 'reject'
const isSubmitting = ref(false)
const actionErrorMessage = ref('')
// 확정 모달에서 취소 기한 안내에 쓰는 이벤트. 값: undefined(조회 전), 이벤트 객체, null(조회 실패)
const targetEvent = ref(undefined)
let latestEventRequestId = 0

async function loadTargetEvent(productId) {
  const requestId = ++latestEventRequestId
  targetEvent.value = undefined
  try {
    const product = products[productId] ?? (await getProduct(productId))
    const event = await getEvent(product.eventId)
    if (requestId === latestEventRequestId) targetEvent.value = event
  } catch {
    if (requestId === latestEventRequestId) targetEvent.value = null
  }
}

function openAction(allocation, type) {
  actionTarget.value = allocation
  actionType.value = type
  actionErrorMessage.value = ''
  if (type === 'confirm') loadTargetEvent(allocation.productId)
}

function closeAction() {
  if (isSubmitting.value) return
  actionTarget.value = null
  actionType.value = null
}

// 이벤트 등록 검증이 "판매 종료 ≤ 취소 기한 ≤ 재배정 마감"이라, 취소 기한 뒤에 확정한 주문은 취소할 수 없다.
const isCancelDeadlinePassed = computed(() => {
  const cancelDeadlineAt = targetEvent.value?.cancelDeadlineAt
  if (!cancelDeadlineAt) return false
  return parseServerDateTime(cancelDeadlineAt).valueOf() <= now.value
})

async function submitAction() {
  const allocation = actionTarget.value
  const name = productName(allocation.productId)
  isSubmitting.value = true
  actionErrorMessage.value = ''
  confirmedOrderId.value = null
  try {
    if (actionType.value === 'confirm') {
      const result = await confirmAllocation(allocation.allocationId)
      confirmedOrderId.value = result.orderId ?? null
      noticeMessage.value = `${name} ${allocation.quantity}개 구매를 확정했어요.`
    } else {
      await rejectAllocation(allocation.allocationId)
      noticeMessage.value = `${name} 배정을 거절했어요. 같은 상품의 남은 대기도 취소됐어요.`
    }
    noticeTone.value = 'success'
    isSubmitting.value = false
    closeAction()
    fetchAllocations()
    emit('changed')
  } catch (error) {
    isSubmitting.value = false
    // 그사이 만료·처리됐으면 안내하고 최신 목록을 다시 불러온다.
    if (ALLOCATION_STALE_ERROR_CODES.includes(getApiErrorCode(error))) {
      noticeMessage.value = getApiErrorMessage(error)
      noticeTone.value = 'error'
      closeAction()
      fetchAllocations()
      emit('changed')
    } else {
      actionErrorMessage.value = getApiErrorMessage(error)
    }
  }
}

function resolvedText(allocation) {
  if (!allocation.resolvedAt) return ''
  return `${formatEventDateTime(allocation.resolvedAt)} ${ALLOCATION_STATUS_LABEL[allocation.status]}`
}
</script>

<template>
  <section class="panel" aria-labelledby="my-allocation-title">
    <div class="panel-head">
      <div>
        <h2 id="my-allocation-title" class="section-title">배정 내역</h2>
        <p class="text-description">
          취소된 재고가 대기 순서대로 배정돼요. 3시간 안에 구매를 확정해 주세요.
        </p>
      </div>
      <div class="tabs" role="group" aria-label="배정 상태">
        <button
          v-for="tabStatus in ALLOCATION_STATUS_TABS"
          :key="tabStatus"
          type="button"
          class="tab"
          :class="{ active: status === tabStatus }"
          :aria-pressed="status === tabStatus"
          @click="changeStatus(tabStatus)"
        >
          {{ ALLOCATION_STATUS_LABEL[tabStatus] }}
        </button>
      </div>
    </div>

    <BaseAlert v-if="noticeMessage" :tone="noticeTone" class="notice">
      {{ noticeMessage }}
      <RouterLink
        v-if="confirmedOrderId"
        :to="{ name: 'order-detail', params: { orderId: confirmedOrderId } }"
        class="notice-link"
      >
        주문 보기
      </RouterLink>
    </BaseAlert>

    <div v-if="loadErrorMessage" class="state">
      <BaseAlert tone="error">{{ loadErrorMessage }}</BaseAlert>
      <BaseButton variant="secondary" @click="fetchAllocations">
        <RefreshCw :size="18" aria-hidden="true" />
        다시 시도
      </BaseButton>
    </div>

    <ul v-else-if="isLoading && !allocations.length" class="list" aria-hidden="true">
      <li v-for="index in 2" :key="index" class="skeleton" />
    </ul>

    <div v-else-if="!allocations.length" class="state empty">
      <img :src="chachaGreen" alt="" />
      <p class="text-description">
        {{ ALLOCATION_STATUS_LABEL[status] }} 상태의 배정 내역이 없어요.
      </p>
    </div>

    <template v-else>
      <ul class="list" :class="{ refreshing: isLoading }">
        <li v-for="allocation in allocations" :key="allocation.allocationId" class="item">
          <EventThumbnail
            class="thumb"
            :image-url="products[allocation.productId]?.imageUrl ?? null"
            :color-seed="allocation.productId"
            :dimmed="!isReserved(allocation)"
          />
          <div class="item-body">
            <p class="card-title item-title">
              <RouterLink
                v-if="products[allocation.productId]"
                :to="`/events/${products[allocation.productId].eventId}`"
              >
                {{ products[allocation.productId].name }}
              </RouterLink>
              <span v-else-if="products[allocation.productId] === undefined" class="muted">
                상품 정보를 불러오는 중…
              </span>
              <span v-else>상품 #{{ allocation.productId }}</span>
            </p>
            <div class="badges">
              <span class="badge status" :class="allocation.status">
                {{ ALLOCATION_STATUS_LABEL[allocation.status] }}
              </span>
              <span class="badge">{{ allocation.quantity }}개 배정</span>
            </div>
            <p
              v-if="isReserved(allocation)"
              class="timer"
              :class="{ over: isPastDeadline(allocation) }"
            >
              <Clock :size="16" aria-hidden="true" />
              <template v-if="isPastDeadline(allocation)">확정 기한이 지났어요</template>
              <template v-else>
                남은 시간 <strong class="time">{{ remainingText(allocation) }}</strong>
              </template>
              <span class="deadline">{{ formatEventDateTime(allocation.expiresAt) }}까지</span>
            </p>
            <p class="meta">
              {{ formatEventDateTime(allocation.allocatedAt) }} 배정
              <template v-if="resolvedText(allocation)"> · {{ resolvedText(allocation) }}</template>
            </p>
          </div>
          <div v-if="isExpiryCheckStalled(allocation)" class="item-actions">
            <BaseButton
              variant="secondary"
              class="small secondary"
              @click="recheckExpiredAllocations([allocation.allocationId])"
            >
              <RefreshCw :size="16" aria-hidden="true" />
              상태 다시 확인
            </BaseButton>
          </div>
          <div v-else-if="isReserved(allocation)" class="item-actions">
            <BaseButton
              class="small"
              :disabled="isPastDeadline(allocation)"
              @click="openAction(allocation, 'confirm')"
            >
              구매 확정
            </BaseButton>
            <BaseButton
              variant="secondary"
              class="small secondary"
              :disabled="isPastDeadline(allocation)"
              @click="openAction(allocation, 'reject')"
            >
              거절
            </BaseButton>
          </div>
        </li>
      </ul>
      <BasePagination
        class="pagination"
        :page="page"
        :total-pages="allocationPage?.totalPages ?? 0"
        @change="(nextPage) => (page = nextPage)"
      />
    </template>

    <BaseModal
      :open="actionType === 'confirm'"
      title="구매를 확정할까요?"
      :closable="!isSubmitting"
      @close="closeAction"
    >
      <template v-if="actionTarget">
        <p>
          배정받은 {{ productName(actionTarget.productId) }} {{ actionTarget.quantity }}개를
          구매해요.
        </p>
        <BaseAlert v-if="isCancelDeadlinePassed" tone="info" class="modal-alert">
          이 이벤트는 취소 기한이 지나서, 확정 후에는 취소할 수 없어요.
        </BaseAlert>
        <BaseAlert v-if="actionErrorMessage" tone="error" class="modal-alert">{{
          actionErrorMessage
        }}</BaseAlert>
      </template>
      <template #actions>
        <BaseButton variant="secondary" :disabled="isSubmitting" @click="closeAction">
          닫기
        </BaseButton>
        <BaseButton :loading="isSubmitting" @click="submitAction">
          {{ isSubmitting ? '확정하는 중' : '구매 확정' }}
        </BaseButton>
      </template>
    </BaseModal>

    <BaseModal
      :open="actionType === 'reject'"
      title="배정을 거절할까요?"
      :closable="!isSubmitting"
      @close="closeAction"
    >
      <template v-if="actionTarget">
        <p>
          {{ productName(actionTarget.productId) }} {{ actionTarget.quantity }}개 배정을 거절해요.
          거절하면 같은 상품의 남은 대기도 함께 취소되고, 재고는 다음 대기자에게 넘어가요.
        </p>
        <BaseAlert v-if="actionErrorMessage" tone="error" class="modal-alert">{{
          actionErrorMessage
        }}</BaseAlert>
      </template>
      <template #actions>
        <BaseButton variant="secondary" :disabled="isSubmitting" @click="closeAction">
          유지하기
        </BaseButton>
        <BaseButton :loading="isSubmitting" @click="submitAction">
          {{ isSubmitting ? '거절하는 중' : '배정 거절' }}
        </BaseButton>
      </template>
    </BaseModal>
  </section>
</template>

<style scoped>
.panel {
  margin-top: var(--space-7);
  padding: 32px 36px;
  border-radius: var(--radius-chunky);
  background: var(--color-white);
}

.panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 14px;
  margin-bottom: var(--space-5);
}

.panel-head .text-description {
  margin-top: var(--space-1);
}

.tabs {
  display: flex;
  gap: 6px;
  padding: 6px;
  border-radius: 999px;
  background: var(--color-cream);
}

.tab {
  height: var(--control-height-compact);
  padding: 0 18px;
  border-radius: 999px;
  font: var(--font-label);
  color: var(--color-navy-soft);
}

.tab.active {
  background: var(--color-navy);
  color: var(--color-white);
}

.notice {
  margin-bottom: var(--space-4);
}

.notice-link {
  margin-left: var(--space-2);
  font-weight: 700;
}

.list {
  display: grid;
  gap: var(--space-3);
  list-style: none;
  transition: opacity 0.15s;
}

.list.refreshing {
  opacity: 0.6;
}

.item {
  display: flex;
  align-items: center;
  gap: 18px;
  padding: 14px;
  border-radius: 22px;
  background: var(--color-cream);
}

.thumb {
  width: 96px;
  height: 96px;
  flex-shrink: 0;
}

.thumb :deep(.category-icon) {
  width: 40px;
  height: 40px;
}

.thumb :deep(.sparkle) {
  display: none;
}

.item-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.item-title a {
  text-decoration: none;
}

.item-title a:hover {
  text-decoration: underline;
}

.muted {
  font: var(--font-meta);
  color: var(--color-navy-faint);
}

.badges {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.badge {
  padding: var(--space-1) 10px;
  border-radius: 999px;
  background: var(--color-white);
  font: var(--font-meta);
}

.badge.status.RESERVED {
  background: var(--color-lime);
}

.badge.status.CONFIRMED {
  background: var(--color-green);
}

.timer {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  font: var(--font-label);
  color: var(--color-navy);
}

.timer .time {
  font-variant-numeric: tabular-nums;
}

.timer.over {
  color: var(--color-navy-soft);
}

.deadline {
  font: var(--font-meta);
  color: var(--color-navy-soft);
}

.meta {
  font: var(--font-meta);
  color: var(--color-navy-soft);
}

.item-actions {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  flex-shrink: 0;
}

.small {
  height: var(--control-height-compact);
  padding: 0 var(--space-4);
  font: var(--font-action-small);
}

.small.secondary {
  background: var(--color-white);
}

.modal-alert {
  margin-top: var(--space-3);
}

.pagination {
  margin-top: var(--space-6);
}

.state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  padding: var(--space-6);
  text-align: center;
}

.empty img {
  /* 섹션마다 쓰는 캐릭터 그림의 가로세로 비율이 달라서, 폭이 아니라 높이를 맞춘다. */
  width: auto;
  height: 100px;
}

.skeleton {
  height: 124px;
  border-radius: 22px;
  background: var(--color-cream);
  animation: pulse 1.2s ease-in-out infinite;
}

@keyframes pulse {
  50% {
    opacity: 0.5;
  }
}

@media (max-width: 720px) {
  .panel {
    padding: var(--space-6) var(--space-5);
  }

  /* 탭 글자가 두 줄로 꺾이지 않게 한 줄로 두고 가로로 스크롤한다. (내 주문·판매 현황 탭과 같은 방식) */
  .tabs {
    width: 100%;
    gap: var(--space-1);
    overflow-x: auto;
  }

  .tab {
    flex-shrink: 0;
    padding: 0 var(--space-3);
  }

  .item {
    flex-wrap: wrap;
  }

  .item-actions {
    flex-direction: row;
    width: 100%;
  }

  .item-actions > * {
    flex: 1;
  }
}
</style>
