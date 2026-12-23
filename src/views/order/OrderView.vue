<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import DefaultLayout from '@/layouts/DefaultLayout.vue'
import BaseAlert from '@/components/common/BaseAlert.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseModal from '@/components/common/BaseModal.vue'
import { releaseAdmission } from '@/api/admission'
import { cancelOrder, confirmOrder, getOrder } from '@/api/order'
import { useCountdown } from '@/composables/useCountdown'
import { parseServerDateTime, useServerClock } from '@/composables/useServerClock'
import { getApiErrorCode, getApiErrorMessage } from '@/utils/apiError'
import { formatEventDateTime, formatPrice, formatRemainingTime } from '@/utils/format'
import {
  ORDER_STALE_ERROR_CODES,
  ORDER_STATUS,
  ORDER_STATUS_LABEL,
  ORDER_TYPE_LABEL,
  UNRESERVED_REASON_LABEL,
} from '@/utils/orderStatus'

const PAGE_TITLE = Object.freeze({
  [ORDER_STATUS.RESERVED]: '주문 확인',
  [ORDER_STATUS.CONFIRMED]: '구매 완료',
  [ORDER_STATUS.CANCELLED]: '취소된 주문',
  [ORDER_STATUS.EXPIRED]: '확보 시간이 지난 주문',
})

const route = useRoute()
const { now } = useServerClock()
const order = ref(null)
const loading = ref(false)
const missing = ref(false)
const errorMessage = ref('')
let requestId = 0

// 확정·취소는 자동으로 다시 보내지 않는다. 서버는 이미 처리된 요청에 같은 결과를 돌려주므로 사용자가 다시 눌러도 된다.
const pendingAction = ref(null) // 'confirm' | 'cancel'
const isCancelDialogOpen = ref(false)
const noticeMessage = ref('')
const actionErrorMessage = ref('')

// 미확보 수량은 주문 생성 응답에만 있어 이벤트 상세에서 이동할 때 history.state로 받는다.
// 새로고침 등으로 없으면 주문 상세 API의 확보 내역만 보여준다.
const reservation = ref(null)

// 확보 시간이 끝난 뒤 만료 상태를 다시 확인한 횟수. 주문이 바뀌면 처음부터 센다.
const EXPIRY_RECHECK_DELAY_MS = 2000
const EXPIRY_RECHECK_MAX_COUNT = 5
const expiryRecheckCount = ref(0)
let expiryRecheckTimer = null

function resetExpiryRecheck() {
  clearTimeout(expiryRecheckTimer)
  expiryRecheckTimer = null
  expiryRecheckCount.value = 0
}

async function loadOrder() {
  const id = route.params.orderId
  const currentRequest = ++requestId
  errorMessage.value = ''
  missing.value = !/^[1-9]\d*$/.test(id)
  loading.value = !missing.value
  if (missing.value) return

  try {
    const detail = await getOrder(id)
    if (currentRequest !== requestId) return
    order.value = detail
  } catch (error) {
    if (currentRequest !== requestId) return
    const code = getApiErrorCode(error)
    missing.value = code === 'ORDER_NOT_FOUND' || code === 'ORDER_ACCESS_DENIED'
    if (!missing.value) errorMessage.value = getApiErrorMessage(error)
  } finally {
    if (currentRequest === requestId) loading.value = false
  }
}

watch(
  () => route.params.orderId,
  (id) => {
    const state = window.history.state?.reservation
    reservation.value = state && String(state.orderId) === String(id) ? state : null
    order.value = null
    noticeMessage.value = ''
    actionErrorMessage.value = ''
    resetExpiryRecheck()
    loadOrder()
  },
  { immediate: true },
)

const isReserved = computed(() => order.value?.status === ORDER_STATUS.RESERVED)
const { parts, isFinished } = useCountdown(
  computed(() => (isReserved.value ? order.value.expiresAt : null)),
)

// 남은 시간은 안내용이다. 0이 되면 버튼을 막고 다시 조회해 만료 여부는 서버 상태를 따른다.
// 서버 만료 처리보다 조회가 조금 앞서거나(보정 시계 오차) 다른 조회 중에 0이 되면 아직 RESERVED로 남으므로,
// 조회가 끝날 때마다 다시 확인하고 정해진 횟수까지 잠시 뒤 한 번 더 조회한다.
watch([isFinished, loading], ([finished, isLoading], [wasFinished]) => {
  if (!finished || !isReserved.value || isLoading || expiryRecheckTimer) return
  if (expiryRecheckCount.value >= EXPIRY_RECHECK_MAX_COUNT) return
  // 보던 중 카운트다운이 0이 된 순간에만 바로 조회한다. 주문을 열 때 이미 만료 시각이 지났다면
  // 방금 조회한 결과를 받은 직후라 같은 조회를 또 보내지 않고, 서버 만료 처리를 기다렸다가 조회한다.
  const justFinished = !wasFinished
  const delay = justFinished && expiryRecheckCount.value === 0 ? 0 : EXPIRY_RECHECK_DELAY_MS
  expiryRecheckCount.value += 1
  expiryRecheckTimer = setTimeout(() => {
    expiryRecheckTimer = null
    loadOrder()
  }, delay)
})

// 정해진 횟수만큼 확인해도 바뀌지 않으면 계속 조회하지 않고 사용자가 직접 다시 확인하게 한다.
const isExpiryCheckStalled = computed(
  () =>
    isReserved.value &&
    isFinished.value &&
    !loading.value &&
    expiryRecheckCount.value >= EXPIRY_RECHECK_MAX_COUNT,
)

onBeforeUnmount(() => clearTimeout(expiryRecheckTimer))

const unreservedItems = computed(
  () => reservation.value?.items.filter((item) => item.unreservedQuantity > 0) ?? [],
)

const canConfirm = computed(() => isReserved.value && !isFinished.value)

// 확보 중이면 만료 전, 확정이면 취소 마감 전까지 취소할 수 있다. 최종 판단은 서버가 한다.
const canCancel = computed(() => {
  if (!order.value) return false
  if (isReserved.value) return !isFinished.value
  if (order.value.status !== ORDER_STATUS.CONFIRMED || !order.value.cancelDeadlineAt) return false
  return now.value < parseServerDateTime(order.value.cancelDeadlineAt).valueOf()
})

async function runAction(action) {
  if (pendingAction.value) return
  pendingAction.value = action
  noticeMessage.value = ''
  actionErrorMessage.value = ''
  try {
    const request = action === 'confirm' ? confirmOrder : cancelOrder
    order.value = await request(order.value.orderId)
    noticeMessage.value = action === 'confirm' ? '구매를 확정했어요.' : '주문을 취소했어요.'
    isCancelDialogOpen.value = false
    // 구매는 이미 끝났으므로 기다리거나 실패를 알리지 않는다. 줄을 서지 않은 주문이면 404이고, 실패해도 서버가 5분 뒤 자리를 비운다.
    if (action === 'confirm') releaseAdmission(order.value.eventId).catch(() => {})
  } catch (error) {
    actionErrorMessage.value = getApiErrorMessage(error)
    if (ORDER_STALE_ERROR_CODES.includes(getApiErrorCode(error))) {
      isCancelDialogOpen.value = false
      loadOrder()
    }
  } finally {
    pendingAction.value = null
  }
}

function closeCancelDialog() {
  if (pendingAction.value) return
  isCancelDialogOpen.value = false
}
</script>

<template>
  <DefaultLayout>
    <RouterLink
      v-if="order"
      :to="{ name: 'event-detail', params: { eventId: order.eventId } }"
      class="back text-link"
      >← 이벤트로 돌아가기</RouterLink
    >
    <RouterLink v-else to="/" class="back text-link">← 이벤트 목록</RouterLink>
    <p v-if="loading && !order" role="status">주문을 불러오는 중이에요.</p>
    <h1 v-else-if="missing" class="page-title">주문을 찾을 수 없어요</h1>
    <div v-else-if="errorMessage && !order" class="error-state">
      <BaseAlert tone="error">{{ errorMessage }}</BaseAlert>
      <BaseButton variant="secondary" @click="loadOrder">다시 시도</BaseButton>
    </div>
    <template v-else-if="order">
      <div v-if="errorMessage" class="error-state refresh-error">
        <BaseAlert tone="error">최신 주문 상태를 불러오지 못했어요. {{ errorMessage }}</BaseAlert>
        <BaseButton variant="secondary" @click="loadOrder">다시 시도</BaseButton>
      </div>

      <header class="head">
        <span class="status" :class="order.status.toLowerCase()">
          {{ ORDER_STATUS_LABEL[order.status] ?? order.status }}
        </span>
        <h1 class="page-title">{{ PAGE_TITLE[order.status] ?? '주문 상세' }}</h1>
        <p class="text-description">
          {{ order.eventTitle }} · {{ ORDER_TYPE_LABEL[order.orderType] ?? order.orderType }} 주문
        </p>
      </header>

      <section v-if="isReserved" class="timer-box" aria-labelledby="timer-title">
        <h2 id="timer-title" class="timer-label">구매 확정까지 남은 시간</h2>
        <strong v-if="!isFinished" class="timer" role="timer">
          {{ formatRemainingTime(parts) }}
        </strong>
        <strong v-else class="timer" role="status">시간 종료 · 상태 확인 중</strong>
        <p>시간 안에 구매를 확정하지 않으면 확보한 수량이 다른 사람에게 돌아가요.</p>
        <!-- 카드 배경(하늘색)과 보조 버튼이 같은 색이라 묻히므로, 꼭 찾아야 하는 이 버튼은 기본(빨강) 버튼을 쓴다. -->
        <BaseButton v-if="isExpiryCheckStalled" @click="loadOrder"> 상태 다시 확인 </BaseButton>
      </section>

      <BaseAlert v-if="noticeMessage" tone="success">{{ noticeMessage }}</BaseAlert>
      <BaseAlert v-if="actionErrorMessage && !isCancelDialogOpen" tone="error">
        {{ actionErrorMessage }}
      </BaseAlert>

      <section aria-labelledby="items-title">
        <h2 id="items-title" class="section-title">
          {{ isReserved ? '확보한 상품' : '주문 상품' }}
        </h2>
        <ul class="items" :class="{ refreshing: loading }" :aria-busy="loading">
          <li v-for="item in order.items" :key="item.orderItemId">
            <span class="card-title">{{ item.productName }}</span>
            <span class="meta">{{ formatPrice(item.unitPrice) }} × {{ item.quantity }}개</span>
            <strong class="price">{{ formatPrice(item.unitPrice * item.quantity) }}</strong>
          </li>
        </ul>
        <p class="total">
          <span>총 결제 금액</span>
          <strong>{{ formatPrice(order.totalPrice) }}</strong>
        </p>
      </section>

      <section v-if="unreservedItems.length" aria-labelledby="unreserved-title">
        <h2 id="unreserved-title" class="section-title">확보하지 못한 상품</h2>
        <ul class="items unreserved">
          <li v-for="item in unreservedItems" :key="item.productId">
            <span class="card-title">{{ item.productName }}</span>
            <span class="meta">
              요청 {{ item.requestedQuantity }}개 중 {{ item.unreservedQuantity }}개 미확보
            </span>
            <strong class="reason">
              {{ UNRESERVED_REASON_LABEL[item.unreservedReason] ?? '확보하지 못함' }}
            </strong>
            <!-- 재고 부족으로 못 산 상품은 이벤트 상세에서 대기 신청 모달을 열어 이어서 신청할 수 있다. (WBS 6.16) -->
            <RouterLink
              v-if="item.unreservedReason === 'SOLD_OUT'"
              :to="{
                name: 'event-detail',
                params: { eventId: order.eventId },
                query: { waitlist: item.productId },
              }"
              class="text-link"
            >
              대기 신청하기
            </RouterLink>
          </li>
        </ul>
      </section>

      <dl class="times">
        <dt>확보 시각</dt>
        <dd>{{ formatEventDateTime(order.reservedAt) }}</dd>
        <template v-if="isReserved">
          <dt>확정 마감</dt>
          <dd>{{ formatEventDateTime(order.expiresAt) }}</dd>
        </template>
        <template v-if="order.confirmedAt">
          <dt>구매 확정</dt>
          <dd>{{ formatEventDateTime(order.confirmedAt) }}</dd>
        </template>
        <template v-if="order.cancelledAt">
          <dt>취소</dt>
          <dd>{{ formatEventDateTime(order.cancelledAt) }}</dd>
        </template>
        <template v-if="order.status === ORDER_STATUS.CONFIRMED && order.cancelDeadlineAt">
          <dt>취소 마감</dt>
          <dd>{{ formatEventDateTime(order.cancelDeadlineAt) }}</dd>
        </template>
      </dl>

      <div v-if="canConfirm || canCancel" class="actions">
        <BaseButton
          v-if="canConfirm"
          :loading="pendingAction === 'confirm'"
          :disabled="Boolean(pendingAction)"
          @click="runAction('confirm')"
        >
          구매 확정하기
        </BaseButton>
        <BaseButton
          v-if="canCancel"
          variant="secondary"
          :disabled="Boolean(pendingAction)"
          @click="isCancelDialogOpen = true"
        >
          주문 취소
        </BaseButton>
      </div>
      <RouterLink to="/mypage" class="orders-link text-link">내 주문 목록 보기 →</RouterLink>
    </template>

    <BaseModal
      :open="isCancelDialogOpen"
      title="주문을 취소할까요?"
      :closable="!pendingAction"
      @close="closeCancelDialog"
    >
      <p>주문 전체가 취소돼요. 취소한 수량은 대기 중인 사람에게 먼저 돌아가요.</p>
      <BaseAlert v-if="actionErrorMessage" tone="error">{{ actionErrorMessage }}</BaseAlert>
      <template #actions>
        <BaseButton
          variant="secondary"
          :disabled="Boolean(pendingAction)"
          @click="closeCancelDialog"
        >
          돌아가기
        </BaseButton>
        <BaseButton :loading="pendingAction === 'cancel'" @click="runAction('cancel')">
          주문 취소
        </BaseButton>
      </template>
    </BaseModal>
  </DefaultLayout>
</template>

<style scoped>
.back {
  font: var(--font-navigation);
  display: inline-block;
  margin-bottom: var(--space-6);
}

.error-state {
  display: grid;
  justify-items: start;
  gap: var(--space-3);
}

.refresh-error {
  margin-bottom: var(--space-6);
}

.head {
  display: grid;
  justify-items: start;
  gap: var(--space-2);
  margin-bottom: var(--space-6);
}

.status {
  font: var(--font-label);
  padding: var(--space-1) var(--space-3);
  border-radius: 999px;
  background: var(--color-cream-deep);
  color: var(--color-navy);
}

.status.reserved {
  background: var(--color-lime);
}

.status.confirmed {
  background: var(--color-green);
}

.timer-box {
  display: grid;
  justify-items: start;
  gap: var(--space-2);
  background: var(--color-sky);
  padding: var(--space-6);
  border-radius: var(--radius-card);
  margin-bottom: var(--space-6);
}

.timer-label {
  font: var(--font-label);
}

.timer {
  font: var(--font-number-large);
  font-variant-numeric: tabular-nums;
}

.timer-box p,
.meta,
dt {
  font: var(--font-meta);
  color: var(--color-navy-soft);
}

.base-alert {
  margin-bottom: var(--space-4);
}

h2.section-title {
  margin: var(--space-6) 0 var(--space-4);
}

.items {
  list-style: none;
  display: grid;
  gap: var(--space-3);
}

.items.refreshing {
  opacity: 0.5;
}

.items li {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: var(--space-1) var(--space-4);
  align-items: center;
  background: var(--color-white);
  padding: var(--space-4) var(--space-5);
  border-radius: var(--radius-card);
  overflow-wrap: anywhere;
}

.items .meta {
  grid-column: 1;
}

.price,
.reason {
  grid-column: 2;
  grid-row: 1 / span 2;
  font: var(--font-value);
}

.unreserved li {
  background: var(--color-cream-deep);
}

.total {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  margin-top: var(--space-4);
  /* 왼쪽은 아래 시각 줄과, 오른쪽은 위 상품 금액과 맞춘다. */
  padding-right: var(--space-5);
  font: var(--font-label);
}

.total strong {
  font: var(--font-number-large);
}

.times {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: var(--space-2) var(--space-5);
  align-items: baseline;
  margin-top: var(--space-6);
}

dd {
  font: var(--font-value);
  font-variant-numeric: tabular-nums;
}

.orders-link {
  display: inline-block;
  margin-top: var(--space-6);
  font: var(--font-navigation);
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3);
  margin-top: var(--space-7);
}
</style>
