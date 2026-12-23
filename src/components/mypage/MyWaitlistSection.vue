<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { Minus, Plus, RefreshCw } from 'lucide-vue-next'
import BaseAlert from '@/components/common/BaseAlert.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseModal from '@/components/common/BaseModal.vue'
import BasePagination from '@/components/common/BasePagination.vue'
import EventThumbnail from '@/components/event/EventThumbnail.vue'
import chachaGreen from '@/assets/images/chacha-green.png'
import { getProduct } from '@/api/product'
import { cancelWaitlist, decreaseWaitlistQuantity, getMyWaitlists } from '@/api/waitlist'
import { getApiErrorCode, getApiErrorMessage } from '@/utils/apiError'
import { formatDate } from '@/utils/format'
import {
  WAITLIST_STALE_ERROR_CODES,
  WAITLIST_STATUS,
  WAITLIST_STATUS_LABEL,
  WAITLIST_STATUS_TABS,
} from '@/utils/waitlistStatus'

const WAITLIST_PAGE_SIZE = 20

const status = ref(WAITLIST_STATUS.ACTIVE)
const page = ref(1)
const waitlistPage = ref(null)
const isLoading = ref(false)
const loadErrorMessage = ref('')
const noticeMessage = ref('')
const noticeTone = ref('success')
let latestRequestId = 0

async function fetchWaitlists() {
  const requestId = ++latestRequestId
  isLoading.value = true
  loadErrorMessage.value = ''
  try {
    const result = await getMyWaitlists({
      status: status.value,
      page: page.value,
      size: WAITLIST_PAGE_SIZE,
    })
    if (requestId !== latestRequestId) return
    // 마지막 페이지의 마지막 항목을 취소하면 그 페이지가 비므로 마지막 페이지로 옮긴다. (watch가 다시 조회)
    if (!result.content.length && result.totalPages > 0 && page.value > result.totalPages) {
      page.value = result.totalPages
      return
    }
    waitlistPage.value = result
    loadProducts(result.content)
  } catch (error) {
    if (requestId === latestRequestId) loadErrorMessage.value = getApiErrorMessage(error)
  } finally {
    if (requestId === latestRequestId) isLoading.value = false
  }
}

// 대기 응답에는 productId만 있어 상품 상세로 이름·이미지·이벤트를 채운다. 같은 상품은 한 번만 조회한다.
// 값: undefined(조회 전), 상품 객체, null(조회 실패)
const products = reactive({})

function loadProducts(waitlists) {
  const productIds = new Set(waitlists.map((waitlist) => waitlist.productId))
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

function changeStatus(nextStatus) {
  if (status.value === nextStatus) return
  noticeMessage.value = ''
  status.value = nextStatus
  page.value = 1
}

watch([status, page], fetchWaitlists, { immediate: true })

const waitlists = computed(() => waitlistPage.value?.content ?? [])

function canChange(waitlist) {
  return waitlist.status === WAITLIST_STATUS.ACTIVE && waitlist.remainingQuantity > 0
}

// 미배정 수량이 0이면 배정 처리 중이라 순번이 없다.
function rankText(waitlist) {
  if (waitlist.status !== WAITLIST_STATUS.ACTIVE) return null
  if (waitlist.remainingQuantity === 0) return '배정 처리 중'
  if (waitlist.currentRank == null) return null
  return `현재 ${waitlist.currentRank}번째`
}

// 수량 줄이기·취소 공통 처리. 상태 변경 요청은 자동으로 다시 보내지 않는다.
const actionTarget = ref(null)
const actionType = ref(null) // 'decrease' | 'cancel'
const nextQuantity = ref(1)
const isSubmitting = ref(false)
const actionErrorMessage = ref('')

function openDecrease(waitlist) {
  actionTarget.value = waitlist
  actionType.value = 'decrease'
  nextQuantity.value = waitlist.remainingQuantity - 1
  actionErrorMessage.value = ''
}

function openCancel(waitlist) {
  actionTarget.value = waitlist
  actionType.value = 'cancel'
  actionErrorMessage.value = ''
}

function closeAction() {
  if (isSubmitting.value) return
  actionTarget.value = null
  actionType.value = null
}

const maxNextQuantity = computed(() => (actionTarget.value?.remainingQuantity ?? 1) - 1)

function changeNextQuantity(delta) {
  nextQuantity.value = Math.min(maxNextQuantity.value, Math.max(1, nextQuantity.value + delta))
}

function productName(productId) {
  return products[productId]?.name ?? `상품 #${productId}`
}

async function submitAction() {
  const waitlist = actionTarget.value
  isSubmitting.value = true
  actionErrorMessage.value = ''
  try {
    if (actionType.value === 'decrease') {
      await decreaseWaitlistQuantity(waitlist.waitlistId, nextQuantity.value)
      noticeMessage.value = `${productName(waitlist.productId)} 대기 수량을 ${nextQuantity.value}개로 줄였어요. 순번은 그대로예요.`
    } else {
      await cancelWaitlist(waitlist.waitlistId)
      noticeMessage.value = `${productName(waitlist.productId)} 대기를 취소했어요.`
    }
    noticeTone.value = 'success'
    isSubmitting.value = false
    closeAction()
    fetchWaitlists()
  } catch (error) {
    isSubmitting.value = false
    // 그사이 배정·취소 등으로 서버 상태가 바뀌었으면 안내하고 최신 목록을 다시 불러온다.
    if (WAITLIST_STALE_ERROR_CODES.includes(getApiErrorCode(error))) {
      noticeMessage.value = getApiErrorMessage(error)
      noticeTone.value = 'error'
      closeAction()
      fetchWaitlists()
    } else {
      actionErrorMessage.value = getApiErrorMessage(error)
    }
  }
}

// 배정을 거절·확정하면 같은 상품의 대기 상태가 바뀌어, 마이페이지가 이 목록을 다시 불러오게 한다.
defineExpose({ refresh: fetchWaitlists })
</script>

<template>
  <section class="panel" aria-labelledby="my-waitlist-title">
    <div class="panel-head">
      <h2 id="my-waitlist-title" class="section-title">내 대기 신청</h2>
      <div class="tabs" role="group" aria-label="대기 상태">
        <button
          v-for="tabStatus in WAITLIST_STATUS_TABS"
          :key="tabStatus"
          type="button"
          class="tab"
          :class="{ active: status === tabStatus }"
          :aria-pressed="status === tabStatus"
          @click="changeStatus(tabStatus)"
        >
          {{ WAITLIST_STATUS_LABEL[tabStatus] }}
        </button>
      </div>
    </div>

    <BaseAlert v-if="noticeMessage" :tone="noticeTone" class="notice">{{
      noticeMessage
    }}</BaseAlert>

    <div v-if="loadErrorMessage" class="state">
      <BaseAlert tone="error">{{ loadErrorMessage }}</BaseAlert>
      <BaseButton variant="secondary" @click="fetchWaitlists">
        <RefreshCw :size="18" aria-hidden="true" />
        다시 시도
      </BaseButton>
    </div>

    <ul v-else-if="isLoading && !waitlists.length" class="list" aria-hidden="true">
      <li v-for="index in 3" :key="index" class="skeleton" />
    </ul>

    <div v-else-if="!waitlists.length" class="state empty">
      <img :src="chachaGreen" alt="" />
      <p class="text-description">{{ WAITLIST_STATUS_LABEL[status] }} 상태의 대기 신청이 없어요.</p>
      <RouterLink v-if="status === WAITLIST_STATUS.ACTIVE" to="/" class="home-link">
        이벤트 둘러보기
      </RouterLink>
    </div>

    <template v-else>
      <ul class="list" :class="{ refreshing: isLoading }">
        <li v-for="waitlist in waitlists" :key="waitlist.waitlistId" class="item">
          <EventThumbnail
            class="thumb"
            :image-url="products[waitlist.productId]?.imageUrl ?? null"
            :color-seed="waitlist.productId"
            :dimmed="waitlist.status !== WAITLIST_STATUS.ACTIVE"
          />
          <div class="item-body">
            <p class="card-title item-title">
              <RouterLink
                v-if="products[waitlist.productId]"
                :to="`/events/${products[waitlist.productId].eventId}`"
              >
                {{ products[waitlist.productId].name }}
              </RouterLink>
              <span v-else-if="products[waitlist.productId] === undefined" class="muted">
                상품 정보를 불러오는 중…
              </span>
              <span v-else>상품 #{{ waitlist.productId }}</span>
            </p>
            <div class="badges">
              <span class="badge status" :class="waitlist.status">
                {{ WAITLIST_STATUS_LABEL[waitlist.status] }}
              </span>
              <span v-if="rankText(waitlist)" class="badge rank">{{ rankText(waitlist) }}</span>
              <span class="badge">고정 순번 #{{ waitlist.queueSequence }}</span>
            </div>
            <p class="meta">
              신청 {{ waitlist.requestedQuantity }}개 · 남은 수량 {{ waitlist.remainingQuantity }}개
              · {{ formatDate(waitlist.createdAt) }} 신청
            </p>
          </div>
          <div v-if="canChange(waitlist)" class="item-actions">
            <BaseButton
              variant="secondary"
              class="small"
              :disabled="waitlist.remainingQuantity <= 1"
              :title="
                waitlist.remainingQuantity <= 1
                  ? '1개는 더 줄일 수 없어요. 취소를 이용해 주세요.'
                  : undefined
              "
              @click="openDecrease(waitlist)"
            >
              수량 줄이기
            </BaseButton>
            <BaseButton variant="secondary" class="small" @click="openCancel(waitlist)">
              대기 취소
            </BaseButton>
          </div>
        </li>
      </ul>
      <BasePagination
        class="pagination"
        :page="page"
        :total-pages="waitlistPage?.totalPages ?? 0"
        @change="(nextPage) => (page = nextPage)"
      />
    </template>

    <BaseModal
      :open="actionType === 'decrease'"
      title="대기 수량 줄이기"
      :closable="!isSubmitting"
      @close="closeAction"
    >
      <template v-if="actionTarget">
        <p>
          {{ productName(actionTarget.productId) }}의 남은 대기 수량을 줄여요. 지금 순번은 그대로
          유지돼요.
        </p>
        <div class="stepper" role="group" aria-label="변경할 수량">
          <button
            type="button"
            aria-label="1개 줄이기"
            :disabled="nextQuantity <= 1 || isSubmitting"
            @click="changeNextQuantity(-1)"
          >
            <Minus :size="18" aria-hidden="true" />
          </button>
          <output aria-live="polite">{{ nextQuantity }}개</output>
          <button
            type="button"
            aria-label="1개 늘리기"
            :disabled="nextQuantity >= maxNextQuantity || isSubmitting"
            @click="changeNextQuantity(1)"
          >
            <Plus :size="18" aria-hidden="true" />
          </button>
        </div>
        <p class="hint">
          현재 {{ actionTarget.remainingQuantity }}개 → {{ nextQuantity }}개 (늘리려면 새로 신청해
          주세요)
        </p>
        <BaseAlert v-if="actionErrorMessage" tone="error">{{ actionErrorMessage }}</BaseAlert>
      </template>
      <template #actions>
        <BaseButton variant="secondary" :disabled="isSubmitting" @click="closeAction">
          닫기
        </BaseButton>
        <BaseButton :loading="isSubmitting" @click="submitAction">
          {{ isSubmitting ? '변경하는 중' : '수량 변경' }}
        </BaseButton>
      </template>
    </BaseModal>

    <BaseModal
      :open="actionType === 'cancel'"
      title="대기를 취소할까요?"
      :closable="!isSubmitting"
      @close="closeAction"
    >
      <template v-if="actionTarget">
        <p>
          {{ productName(actionTarget.productId) }}의 남은 대기
          {{ actionTarget.remainingQuantity }}개를 취소해요. 취소하면 지금 순번이 사라지고, 다시
          신청하면 맨 뒤 순번을 받아요.
        </p>
        <BaseAlert v-if="actionErrorMessage" tone="error">{{ actionErrorMessage }}</BaseAlert>
      </template>
      <template #actions>
        <BaseButton variant="secondary" :disabled="isSubmitting" @click="closeAction">
          유지하기
        </BaseButton>
        <BaseButton :loading="isSubmitting" @click="submitAction">
          {{ isSubmitting ? '취소하는 중' : '대기 취소' }}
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

.tabs {
  display: flex;
  gap: 6px;
  padding: 6px;
  border-radius: 999px;
  background: var(--color-cream);
}

.tab {
  height: 40px;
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

.badge.status.ACTIVE {
  background: var(--color-navy);
  color: var(--color-white);
}

.badge.status.COMPLETED {
  background: var(--color-green);
}

.badge.rank {
  background: var(--color-lime);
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
  height: 40px;
  padding: 0 var(--space-4);
  font: var(--font-action-small);
  background: var(--color-white);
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
  width: 110px;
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
  height: 124px;
  border-radius: 22px;
  background: var(--color-cream);
  animation: pulse 1.2s ease-in-out infinite;
}

.stepper {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 18px;
  margin: 18px 0 var(--space-2);
}

.stepper button {
  width: 48px;
  height: 48px;
  border-radius: 16px;
  background: var(--color-sky);
  display: grid;
  place-items: center;
  color: var(--color-navy);
}

.stepper button:disabled {
  color: var(--color-navy-faint);
  cursor: not-allowed;
}

.stepper output {
  min-width: 72px;
  text-align: center;
  font: var(--font-number-large);
  color: var(--color-navy);
}

.hint {
  text-align: center;
  font: var(--font-meta);
  margin-bottom: var(--space-3);
}

@keyframes pulse {
  50% {
    opacity: 0.5;
  }
}

@media (max-width: 720px) {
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
