<script setup>
import { ref, watch, computed } from 'vue'
import { RefreshCw } from 'lucide-vue-next'
import BaseAlert from '@/components/common/BaseAlert.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BasePagination from '@/components/common/BasePagination.vue'
import chachaDuo from '@/assets/images/chacha-duo.png'
import { getMyOrders } from '@/api/order'
import { getApiErrorMessage } from '@/utils/apiError'
import { formatDate, formatEventDateTime, formatPrice } from '@/utils/format'
import {
  ORDER_STATUS,
  ORDER_STATUS_LABEL,
  ORDER_STATUS_TABS,
  ORDER_TYPE_LABEL,
} from '@/utils/orderStatus'

const ORDER_PAGE_SIZE = 10
// 상태 필터 없이 전체 주문을 보는 탭. API에는 status를 보내지 않는다.
const ALL_STATUS = 'ALL'
const STATUS_TABS = [ALL_STATUS, ...ORDER_STATUS_TABS]
const TAB_LABEL = Object.freeze({ [ALL_STATUS]: '전체', ...ORDER_STATUS_LABEL })

const status = ref(ALL_STATUS)
const page = ref(1)
const orderPage = ref(null)
const isLoading = ref(false)
const loadErrorMessage = ref('')
let latestRequestId = 0

async function fetchOrders() {
  const requestId = ++latestRequestId
  isLoading.value = true
  loadErrorMessage.value = ''
  try {
    const result = await getMyOrders({
      status: status.value === ALL_STATUS ? undefined : status.value,
      page: page.value,
      size: ORDER_PAGE_SIZE,
    })
    if (requestId !== latestRequestId) return
    // 보고 있던 페이지가 사라졌으면(취소·만료로 목록이 줄어든 경우) 마지막 페이지로 옮긴다. (watch가 다시 조회)
    if (!result.content.length && result.totalPages > 0 && page.value > result.totalPages) {
      page.value = result.totalPages
      return
    }
    orderPage.value = result
  } catch (error) {
    if (requestId === latestRequestId) loadErrorMessage.value = getApiErrorMessage(error)
  } finally {
    if (requestId === latestRequestId) isLoading.value = false
  }
}

watch([status, page], fetchOrders, { immediate: true })

const orders = computed(() => orderPage.value?.content ?? [])

function changeStatus(nextStatus) {
  if (status.value === nextStatus) return
  status.value = nextStatus
  page.value = 1
}

// 목록의 상태는 서버 값을 그대로 보여준다. (만료 처리 전이라도 expiresAt이 지나면 EXPIRED로 온다)
function orderTimeText(order) {
  if (order.status === ORDER_STATUS.RESERVED) {
    return `${formatEventDateTime(order.expiresAt)}까지 확정`
  }
  if (order.status === ORDER_STATUS.CONFIRMED) return `${formatDate(order.confirmedAt)} 확정`
  if (order.status === ORDER_STATUS.CANCELLED) return `${formatDate(order.cancelledAt)} 취소`
  return `${formatDate(order.reservedAt)} 주문`
}

// 마이페이지에서 배정을 확정하면 새 주문이 생겨, 마이페이지가 이 목록을 다시 불러오게 한다.
defineExpose({ refresh: fetchOrders })
</script>

<template>
  <section class="panel" aria-labelledby="my-order-title">
    <div class="panel-head">
      <h2 id="my-order-title" class="section-title">내 주문</h2>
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

    <div v-if="loadErrorMessage" class="state">
      <BaseAlert tone="error">{{ loadErrorMessage }}</BaseAlert>
      <BaseButton variant="secondary" @click="fetchOrders">
        <RefreshCw :size="18" aria-hidden="true" />
        다시 시도
      </BaseButton>
    </div>

    <ul v-else-if="isLoading && !orders.length" class="list" aria-hidden="true">
      <li v-for="index in 3" :key="index" class="skeleton" />
    </ul>

    <div v-else-if="!orders.length" class="state empty">
      <img :src="chachaDuo" alt="" />
      <p class="text-description">
        {{
          status === ALL_STATUS
            ? '아직 주문이 없어요.'
            : `${TAB_LABEL[status]} 상태의 주문이 없어요.`
        }}
      </p>
      <RouterLink to="/" class="home-link">이벤트 둘러보기</RouterLink>
    </div>

    <template v-else>
      <ul class="list" :class="{ refreshing: isLoading }">
        <li v-for="order in orders" :key="order.orderId" class="item">
          <div class="item-body">
            <p class="card-title">{{ order.eventTitle }}</p>
            <div class="badges">
              <span class="badge status" :class="order.status">
                {{ ORDER_STATUS_LABEL[order.status] ?? order.status }}
              </span>
              <span class="badge">{{ ORDER_TYPE_LABEL[order.orderType] ?? order.orderType }}</span>
            </div>
            <p class="meta">
              상품 {{ order.itemCount }}종 · {{ formatPrice(order.totalPrice) }} ·
              {{ orderTimeText(order) }}
            </p>
          </div>
          <RouterLink
            class="detail-link"
            :to="{ name: 'order-detail', params: { orderId: order.orderId } }"
          >
            {{ order.status === ORDER_STATUS.RESERVED ? '구매 확정하기' : '주문 보기' }}
          </RouterLink>
        </li>
      </ul>
      <BasePagination
        class="pagination"
        :page="page"
        :total-pages="orderPage?.totalPages ?? 0"
        @change="(nextPage) => (page = nextPage)"
      />
    </template>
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

.tabs {
  display: flex;
  flex-wrap: wrap;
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
  padding: 18px 20px;
  border-radius: 22px;
  background: var(--color-cream);
}

.item-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  overflow-wrap: anywhere;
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

.meta {
  font: var(--font-meta);
  color: var(--color-navy-soft);
}

.detail-link {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  height: var(--control-height-compact);
  padding: 0 var(--space-4);
  border-radius: 999px;
  background: var(--color-white);
  font: var(--font-action-small);
  text-decoration: none;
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

.home-link {
  display: inline-flex;
  align-items: center;
  height: 48px;
  padding: 0 var(--space-6);
  border-radius: 999px;
  background: var(--color-red);
  font: var(--font-action);
  text-decoration: none;
}

.skeleton {
  height: 104px;
  border-radius: 22px;
  background: var(--color-cream);
  animation: pulse 1.2s ease-in-out infinite;
}

@keyframes pulse {
  50% {
    opacity: 0.5;
  }
}

@media (max-width: 640px) {
  .panel {
    padding: var(--space-6) var(--space-5);
  }

  /* 탭이 두 줄로 넘어가지 않게 한 줄로 두고 가로로 스크롤한다. (판매 현황 탭과 같은 방식) */
  .tabs {
    width: 100%;
    flex-wrap: nowrap;
    gap: var(--space-1);
    overflow-x: auto;
  }

  .tab {
    flex-shrink: 0;
    padding: 0 var(--space-3);
  }

  .detail-link {
    justify-content: center;
  }

  .item {
    flex-direction: column;
    align-items: stretch;
  }
}
</style>
