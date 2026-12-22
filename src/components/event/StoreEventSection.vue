<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { RefreshCw } from 'lucide-vue-next'
import BaseAlert from '@/components/common/BaseAlert.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BasePagination from '@/components/common/BasePagination.vue'
import EventCard from '@/components/event/EventCard.vue'
import { getEvents } from '@/api/event'
import { getApiErrorMessage } from '@/utils/apiError'

const props = defineProps({
  storeId: {
    type: Number,
    required: true,
  },
})

// 상점 페이지는 이벤트 수가 많지 않아 한 줄(4개) 단위로 두 줄씩 보여준다.
const STORE_EVENT_PAGE_SIZE = 8
// 여러 카드의 카운트다운이 동시에 끝나도 한 번만 다시 조회한다.
const COUNTDOWN_REFETCH_DELAY_MS = 1000

const page = ref(1)
const eventPage = ref(null)
const isLoading = ref(false)
const errorMessage = ref('')
let latestRequestId = 0

async function fetchStoreEvents() {
  const requestId = ++latestRequestId
  isLoading.value = true
  errorMessage.value = ''
  try {
    const result = await getEvents({
      storeId: props.storeId,
      page: page.value,
      size: STORE_EVENT_PAGE_SIZE,
    })
    if (requestId !== latestRequestId) return
    eventPage.value = result
  } catch (error) {
    if (requestId === latestRequestId) errorMessage.value = getApiErrorMessage(error)
  } finally {
    if (requestId === latestRequestId) isLoading.value = false
  }
}

let countdownRefetchTimerId = null

function handleCountdownEnd() {
  clearTimeout(countdownRefetchTimerId)
  countdownRefetchTimerId = setTimeout(fetchStoreEvents, COUNTDOWN_REFETCH_DELAY_MS)
}

function handlePageChange(nextPage) {
  page.value = nextPage
}

const events = computed(() => eventPage.value?.content ?? [])
const totalCount = computed(() => eventPage.value?.totalElements ?? 0)

// 다른 상점으로 이동하면 첫 페이지부터 다시 조회한다.
watch(
  () => props.storeId,
  () => {
    eventPage.value = null
    if (page.value === 1) fetchStoreEvents()
    else page.value = 1
  },
)
watch(page, fetchStoreEvents, { immediate: true })

onBeforeUnmount(() => {
  clearTimeout(countdownRefetchTimerId)
})
</script>

<template>
  <section class="store-events" aria-labelledby="store-events-title">
    <div class="section-head">
      <h2 id="store-events-title" class="section-title">이 상점의 판매 이벤트</h2>
      <p v-if="eventPage && !errorMessage" class="summary">전체 {{ totalCount }}개</p>
    </div>

    <div v-if="errorMessage" class="state-box">
      <BaseAlert tone="error">{{ errorMessage }}</BaseAlert>
      <BaseButton variant="secondary" @click="fetchStoreEvents">
        <RefreshCw :size="18" aria-hidden="true" />
        다시 시도
      </BaseButton>
    </div>

    <div v-else-if="isLoading && !events.length" class="grid" aria-hidden="true">
      <div v-for="index in 4" :key="index" class="skeleton-card" />
    </div>

    <div v-else-if="!events.length" class="state-box">
      <p class="empty-text">아직 등록된 판매 이벤트가 없어요.</p>
    </div>

    <template v-else>
      <div class="grid" :class="{ refreshing: isLoading }">
        <EventCard
          v-for="event in events"
          :key="event.eventId"
          :event="event"
          @countdown-end="handleCountdownEnd"
        />
      </div>
      <BasePagination
        class="pagination"
        :page="page"
        :total-pages="eventPage?.totalPages ?? 0"
        @change="handlePageChange"
      />
    </template>
  </section>
</template>

<style scoped>
.store-events {
  margin-top: 32px;
}

.section-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 20px;
}

h2 {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 22px;
  font-weight: 900;
}

h2::after {
  content: '✦';
  font-size: 15px;
  color: var(--color-red);
}

.summary {
  font-size: 15px;
  font-weight: 600;
  color: var(--color-navy-soft);
}

.grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 24px;
  transition: opacity 0.15s;
}

.grid.refreshing {
  opacity: 0.6;
}

.pagination {
  margin-top: 32px;
}

.state-box {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
  padding: 40px 24px;
  border-radius: var(--radius-chunky);
  background: var(--color-white);
  text-align: center;
}

.empty-text {
  font-weight: 700;
  color: var(--color-navy-soft);
}

.skeleton-card {
  height: 360px;
  border-radius: var(--radius-card);
  background: var(--color-white);
  animation: pulse 1.2s ease-in-out infinite;
}

@keyframes pulse {
  50% {
    opacity: 0.5;
  }
}

@media (max-width: 1100px) {
  .grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
