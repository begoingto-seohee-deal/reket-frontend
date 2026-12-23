<script setup>
import { computed, ref, watch } from 'vue'
import dayjs from 'dayjs'
import { Package, RefreshCw } from 'lucide-vue-next'
import BaseAlert from '@/components/common/BaseAlert.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BasePagination from '@/components/common/BasePagination.vue'
import { getEventProductStocks } from '@/api/event'
import { getEventOrders } from '@/api/order'
import { getApiErrorMessage } from '@/utils/apiError'
import { formatDate, formatEventDateTime, formatPrice } from '@/utils/format'
import {
  ORDER_STATUS,
  ORDER_STATUS_LABEL,
  ORDER_STATUS_TABS,
  ORDER_TYPE_LABEL,
} from '@/utils/orderStatus'

const props = defineProps({
  eventId: {
    type: Number,
    required: true,
  },
})

// 새로고침을 누르면 부모의 상품 목록도 함께 다시 불러오게 알린다.
const emit = defineEmits(['refresh'])

const ORDER_PAGE_SIZE = 10
// 상태 필터 없이 전체 주문을 보는 탭. API에는 status를 보내지 않는다.
const ALL_STATUS = 'ALL'
const STATUS_TABS = [ALL_STATUS, ...ORDER_STATUS_TABS]
const TAB_LABEL = Object.freeze({ [ALL_STATUS]: '전체', ...ORDER_STATUS_LABEL })

// 수량은 모두 서버 값이다. 프론트는 상품별 값을 더하기만 하고 추정하지 않는다. (AGENTS.md 8장)
const STOCK_FIELDS = [
  { key: 'totalStock', label: '총 재고', caption: '나머지 네 수량의 합이에요.' },
  { key: 'availableStock', label: '판매 가능', caption: '지금 바로 살 수 있어요.' },
  // 판매자 입장에서는 "구매자가 확정하면 팔리는 수량"이라 구매자 화면의 "확보 중" 대신 확정 대기로 부른다.
  { key: 'holdStock', label: '확정 대기', caption: '구매자가 확정하기 전 잡혀 있는 수량이에요.' },
  { key: 'confirmedStock', label: '판매 확정', caption: '구매가 확정됐어요.' },
  { key: 'pendingStock', label: '배정 보류', caption: '취소로 돌아와 대기자에게 갈 수량이에요.' },
]

// ---- 재고 ----

const stocks = ref([])
const isStockLoading = ref(false)
const stockErrorMessage = ref('')
// 마지막으로 재고를 받은 시각. 안내용이라 사용자 기기 시각을 쓴다.
const stockCheckedAt = ref(null)
let latestStockRequestId = 0

async function fetchStocks() {
  const requestId = ++latestStockRequestId
  isStockLoading.value = true
  try {
    const result = await getEventProductStocks(props.eventId)
    if (requestId !== latestStockRequestId) return
    stocks.value = result
    stockCheckedAt.value = new Date()
    stockErrorMessage.value = ''
  } catch (error) {
    if (requestId === latestStockRequestId) stockErrorMessage.value = getApiErrorMessage(error)
  } finally {
    if (requestId === latestStockRequestId) isStockLoading.value = false
  }
}

const stockTotals = computed(() =>
  Object.fromEntries(
    STOCK_FIELDS.map(({ key }) => [key, stocks.value.reduce((sum, stock) => sum + stock[key], 0)]),
  ),
)
const checkedAtText = computed(() =>
  stockCheckedAt.value ? dayjs(stockCheckedAt.value).format('HH:mm:ss') : '',
)

// ---- 주문 ----

const status = ref(ALL_STATUS)
const page = ref(1)
const orderPage = ref(null)
const isOrderLoading = ref(false)
const orderErrorMessage = ref('')
let latestOrderRequestId = 0

async function fetchOrders() {
  const requestId = ++latestOrderRequestId
  isOrderLoading.value = true
  try {
    const result = await getEventOrders(props.eventId, {
      status: status.value === ALL_STATUS ? undefined : status.value,
      page: page.value,
      size: ORDER_PAGE_SIZE,
    })
    if (requestId !== latestOrderRequestId) return
    // 보고 있던 페이지가 사라졌으면(취소·만료로 목록이 줄어든 경우) 마지막 페이지로 옮긴다. (watch가 다시 조회)
    if (!result.content.length && result.totalPages > 0 && page.value > result.totalPages) {
      page.value = result.totalPages
      return
    }
    orderPage.value = result
    orderErrorMessage.value = ''
  } catch (error) {
    if (requestId === latestOrderRequestId) orderErrorMessage.value = getApiErrorMessage(error)
  } finally {
    if (requestId === latestOrderRequestId) isOrderLoading.value = false
  }
}

const orders = computed(() => orderPage.value?.content ?? [])
const orderCountText = computed(() =>
  orderPage.value && !isOrderLoading.value && !orderErrorMessage.value
    ? ` ${orderPage.value.totalElements.toLocaleString('ko-KR')}건`
    : '',
)

function changeStatus(nextStatus) {
  if (status.value === nextStatus) return
  status.value = nextStatus
  page.value = 1
}

function itemsText(order) {
  return order.items.map((item) => `${item.productName} ${item.quantity}개`).join(', ')
}

// 목록의 상태는 서버 값을 그대로 보여준다. (만료 처리 전이라도 expiresAt이 지나면 EXPIRED로 온다)
function orderTimeText(order) {
  if (order.status === ORDER_STATUS.RESERVED) {
    return `${formatEventDateTime(order.expiresAt)}까지 확정 대기`
  }
  if (order.status === ORDER_STATUS.CONFIRMED) return `${formatDate(order.confirmedAt)} 확정`
  if (order.status === ORDER_STATUS.CANCELLED) return `${formatDate(order.cancelledAt)} 취소`
  return `${formatDate(order.reservedAt)} 주문`
}

// ---- 불러오기 ----

watch(() => props.eventId, fetchStocks, { immediate: true })
// 같은 화면에서 이벤트만 바뀌면(컴포넌트 재사용) 이전 이벤트의 탭·페이지로 조회하지 않게 처음으로 되돌린다.
// 아래 주문 감시보다 먼저 등록해야, 같은 갱신 안에서 되돌린 값으로 한 번만 조회한다. (PR #54 리뷰)
watch(
  () => props.eventId,
  () => {
    status.value = ALL_STATUS
    page.value = 1
  },
)
watch([() => props.eventId, status, page], fetchOrders, { immediate: true })

// 새로고침 버튼의 진행 표시는 버튼으로 시작한 새로고침만 따른다. (탭·페이지 이동에는 돌지 않게)
const isRefreshing = ref(false)

function refresh() {
  return Promise.all([fetchStocks(), fetchOrders()])
}

async function handleRefreshClick() {
  isRefreshing.value = true
  emit('refresh')
  await refresh()
  isRefreshing.value = false
}

// 부모가 상품을 등록·수정·삭제한 뒤 판매 현황도 다시 불러오게 한다.
defineExpose({ refresh })
</script>

<template>
  <section class="sales-status" aria-labelledby="sales-status-title">
    <div class="head">
      <div class="head-text">
        <h2 id="sales-status-title" class="card-heading">판매 현황</h2>
        <p v-if="checkedAtText" class="meta" role="status">{{ checkedAtText }} 기준</p>
      </div>
      <BaseButton
        variant="secondary"
        class="refresh"
        :loading="isRefreshing"
        @click="handleRefreshClick"
      >
        <RefreshCw :size="16" aria-hidden="true" />
        새로고침
      </BaseButton>
    </div>

    <!-- 재고 -->
    <div v-if="stockErrorMessage" class="state">
      <BaseAlert tone="error">재고 현황을 불러오지 못했어요. {{ stockErrorMessage }}</BaseAlert>
      <BaseButton variant="secondary" :loading="isStockLoading" @click="fetchStocks">
        <RefreshCw :size="16" aria-hidden="true" />
        다시 시도
      </BaseButton>
    </div>

    <div
      v-else-if="isStockLoading && !stockCheckedAt"
      class="tiles"
      aria-busy="true"
      aria-label="재고 현황을 불러오는 중"
    >
      <div v-for="field in STOCK_FIELDS" :key="field.key" class="tile skeleton" />
    </div>

    <!-- 상품이 없으면 0개 타일 대신 빈 상태 하나만 보여준다. -->
    <div v-else-if="!stocks.length" class="empty">
      <Package :size="28" aria-hidden="true" />
      <p class="text-description">상품을 등록하면 재고 현황이 보여요.</p>
    </div>

    <template v-else>
      <dl class="tiles" :class="{ refreshing: isStockLoading }">
        <div v-for="field in STOCK_FIELDS" :key="field.key" class="tile" :class="field.key">
          <dt>{{ field.label }}</dt>
          <dd class="number">{{ stockTotals[field.key].toLocaleString('ko-KR') }}개</dd>
          <dd class="meta">{{ field.caption }}</dd>
        </div>
      </dl>

      <!-- 좁은 화면에서는 가로로 스크롤한다. 키보드로도 스크롤할 수 있게 초점을 받는다. -->
      <div class="table-wrap" role="region" aria-labelledby="stock-table-caption" tabindex="0">
        <table class="stock-table">
          <caption id="stock-table-caption">
            상품별 재고
          </caption>
          <thead>
            <tr>
              <th scope="col">상품</th>
              <th v-for="field in STOCK_FIELDS" :key="field.key" scope="col">
                {{ field.label }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="stock in stocks" :key="stock.productId">
              <th scope="row">{{ stock.name }}</th>
              <td v-for="field in STOCK_FIELDS" :key="field.key">
                {{ stock[field.key].toLocaleString('ko-KR') }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>

    <!-- 주문 -->
    <div class="orders-head">
      <!-- 탭을 바꾸는 동안이나 오류일 때는 이전 탭의 개수가 보이지 않게 숨긴다. -->
      <h3 class="card-title">주문{{ orderCountText }}</h3>
      <div class="tabs" role="group" aria-label="주문 상태">
        <button
          v-for="tabStatus in STATUS_TABS"
          :key="tabStatus"
          type="button"
          class="tab"
          :class="{ active: status === tabStatus }"
          :aria-pressed="status === tabStatus"
          @click="changeStatus(tabStatus)"
        >
          {{ TAB_LABEL[tabStatus] }}
        </button>
      </div>
    </div>

    <div v-if="orderErrorMessage" class="state">
      <BaseAlert tone="error">주문을 불러오지 못했어요. {{ orderErrorMessage }}</BaseAlert>
      <BaseButton variant="secondary" :loading="isOrderLoading" @click="fetchOrders">
        <RefreshCw :size="16" aria-hidden="true" />
        다시 시도
      </BaseButton>
    </div>

    <ul
      v-else-if="isOrderLoading && !orders.length"
      class="orders"
      aria-busy="true"
      aria-label="주문을 불러오는 중"
    >
      <li v-for="index in 3" :key="index" class="order skeleton" />
    </ul>

    <div v-else-if="!orders.length" class="empty">
      <Package :size="28" aria-hidden="true" />
      <p class="text-description">
        {{
          status === ALL_STATUS
            ? '아직 주문이 없어요.'
            : `${TAB_LABEL[status]} 상태의 주문이 없어요.`
        }}
      </p>
    </div>

    <template v-else>
      <ul class="orders" :class="{ refreshing: isOrderLoading }">
        <li v-for="order in orders" :key="order.orderId" class="order">
          <div class="order-head">
            <span class="order-id">주문 #{{ order.orderId }}</span>
            <span class="badge status" :class="order.status">
              {{ ORDER_STATUS_LABEL[order.status] ?? order.status }}
            </span>
            <span class="badge">{{ ORDER_TYPE_LABEL[order.orderType] ?? order.orderType }}</span>
          </div>
          <p class="order-items">{{ itemsText(order) }}</p>
          <p class="meta">{{ formatPrice(order.totalPrice) }} · {{ orderTimeText(order) }}</p>
        </li>
      </ul>
      <BasePagination
        :page="page"
        :total-pages="orderPage?.totalPages ?? 0"
        @change="(nextPage) => (page = nextPage)"
      />
    </template>
  </section>
</template>

<style scoped>
.sales-status {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.head,
.orders-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
}

.orders-head {
  margin-top: var(--space-4);
}

.head-text {
  display: grid;
  gap: var(--space-1);
}

.refresh {
  height: var(--control-height-compact);
  padding: 0 var(--space-4);
  font: var(--font-action-small);
}

.tiles {
  display: grid;
  /* 좁은 화면(카드 안쪽 약 300px)에서도 두 칸씩 놓이는 폭 */
  grid-template-columns: repeat(auto-fit, minmax(128px, 1fr));
  gap: var(--space-3);
  transition: opacity 0.15s;
}

.tile {
  display: grid;
  align-content: start;
  gap: var(--space-1);
  padding: var(--space-4);
  border-radius: var(--radius-card);
  background: var(--color-cream);
}

.tile.availableStock {
  background: var(--color-sky);
}

.tile .meta {
  /* 한글 설명이 단어 중간에서 끊기지 않게 한다. */
  word-break: keep-all;
}

.tile dt {
  font: var(--font-label);
  color: var(--color-navy-soft);
}

.number {
  font: var(--font-number-large);
}

.meta {
  font: var(--font-meta);
  color: var(--color-navy-soft);
}

.table-wrap {
  overflow-x: auto;
}

.stock-table {
  width: 100%;
  border-collapse: collapse;
  font: var(--font-value);
  font-variant-numeric: tabular-nums;
}

.stock-table th,
.stock-table td {
  padding: var(--space-2) var(--space-3);
  text-align: right;
  white-space: nowrap;
}

.stock-table thead th {
  font: var(--font-label);
  color: var(--color-navy-soft);
}

.stock-table caption {
  padding-bottom: var(--space-2);
  text-align: left;
  font: var(--font-label);
  color: var(--color-navy-soft);
}

/* 상품명이 길면 줄을 바꿔 표가 지나치게 넓어지지 않게 한다. */
.stock-table th[scope='row'] {
  min-width: 120px;
  white-space: normal;
  overflow-wrap: anywhere;
}

.stock-table th[scope='row'],
.stock-table thead th:first-child {
  text-align: left;
}

.stock-table tbody tr {
  border-top: 2px solid var(--color-cream);
}

.tabs {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1);
  padding: var(--space-1);
  border-radius: 999px;
  background: var(--color-cream);
}

.tab {
  height: var(--control-height-compact);
  padding: 0 var(--space-4);
  border-radius: 999px;
  font: var(--font-label);
  color: var(--color-navy-soft);
}

.tab.active {
  background: var(--color-navy);
  color: var(--color-white);
}

.orders {
  display: grid;
  gap: var(--space-3);
  list-style: none;
  transition: opacity 0.15s;
}

.refreshing {
  opacity: 0.6;
}

.order {
  display: grid;
  gap: var(--space-2);
  padding: var(--space-4);
  border-radius: var(--radius-card);
  background: var(--color-cream);
  overflow-wrap: anywhere;
}

.order-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
}

.order-id {
  font: var(--font-value);
}

.order-items {
  font: var(--font-value);
}

.badge {
  padding: var(--space-1) var(--space-3);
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

.state {
  display: grid;
  justify-items: start;
  gap: var(--space-3);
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

@media (max-width: 640px) {
  /* 다섯 칸이 2·2·1로 놓여 한 칸이 남지 않게, 총 재고를 맨 위 한 줄로 둔다. */
  .tile:first-child {
    grid-column: 1 / -1;
  }

  /* 탭이 두 줄로 넘어가면 둥근 틀 안에서 한 개만 떨어진다. 한 줄로 두고 가로로 스크롤한다. */
  .tabs {
    width: 100%;
    flex-wrap: nowrap;
    overflow-x: auto;
  }

  .tab {
    flex-shrink: 0;
  }
}

.skeleton {
  min-height: 96px;
  animation: pulse 1.2s ease-in-out infinite;
}

.order.skeleton {
  min-height: 88px;
}

@keyframes pulse {
  50% {
    opacity: 0.5;
  }
}
</style>
