<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { RefreshCw } from 'lucide-vue-next'
import DefaultLayout from '@/layouts/DefaultLayout.vue'
import BaseAlert from '@/components/common/BaseAlert.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BasePagination from '@/components/common/BasePagination.vue'
import EventCard from '@/components/event/EventCard.vue'
import EventHeroBanner from '@/components/event/EventHeroBanner.vue'
import chachaGreen from '@/assets/images/chacha-green.png'
import { getCategories } from '@/api/category'
import { getEvents } from '@/api/event'
import { getApiErrorMessage } from '@/utils/apiError'
import {
  EVENT_STATUS,
  EVENT_STATUS_LABEL,
  EVENT_STATUS_TABS,
  isEventStatus,
} from '@/utils/eventStatus'

const EVENT_PAGE_SIZE = 20
const DEFAULT_STATUS = EVENT_STATUS.OPEN
// 여러 카드의 카운트다운이 동시에 끝나도 목록은 한 번만 다시 조회한다.
const COUNTDOWN_REFETCH_DELAY_MS = 1000
// 응답이 빠를 때는 로딩 표시를 켰다 끄는 것이 오히려 깜박임으로 보이므로, 이 시간을 넘길 때만 로딩을 보여준다.
const LOADING_INDICATOR_DELAY_MS = 200
// 결과 수에 따라 페이지 길이와 푸터 위치가 달라지지 않도록 카드 한 줄과 안내 상자가 들어갈 높이를 확보한다.

const route = useRoute()
const router = useRouter()

function toPositiveInteger(value) {
  const number = Number(value)
  return Number.isInteger(number) && number > 0 ? number : null
}

// 검색 조건은 URL 쿼리가 원본이다. (새로고침·뒤로 가기 시 유지)
const searchCondition = computed(() => {
  const { keyword, categoryId, status, page } = route.query
  return {
    keyword: typeof keyword === 'string' ? keyword.trim() : '',
    categoryId: toPositiveInteger(categoryId),
    status: isEventStatus(status) ? status : DEFAULT_STATUS,
    page: toPositiveInteger(page) ?? 1,
  }
})

function updateSearchCondition(changes, { replace = false } = {}) {
  const next = { ...searchCondition.value, page: 1, ...changes }
  const location = {
    name: 'event-list',
    query: {
      keyword: next.keyword || undefined,
      categoryId: next.categoryId ?? undefined,
      status: next.status === DEFAULT_STATUS ? undefined : next.status,
      page: next.page > 1 ? next.page : undefined,
    },
  }
  return replace ? router.replace(location) : router.push(location)
}

const categories = ref([])

async function fetchCategories() {
  try {
    categories.value = await getCategories()
  } catch {
    // 카테고리를 못 불러와도 목록 조회는 가능하므로 '전체' 칩만 보여준다.
    categories.value = []
  }
}

const eventPage = ref(null)
const isLoading = ref(false)
// 조회가 LOADING_INDICATOR_DELAY_MS를 넘겨 화면에 로딩을 보여줘야 하는 상태
const isLoadingSlow = ref(false)
// 화면에 보이는 목록이 어떤 조건의 결과인지 함께 보관해, 조회 중에 탭·검색어만 바뀌어 보이는 불일치를 막는다.
const loadedSummary = ref('')
const errorMessage = ref('')
let latestRequestId = 0
let loadingIndicatorTimerId = null

function buildResultSummary({ status, keyword }, count) {
  const summary = `${EVENT_STATUS_LABEL[status]} 이벤트 ${count}개`
  return keyword ? `${summary} · '${keyword}' 검색 결과` : summary
}

async function fetchEvents() {
  const requestId = ++latestRequestId
  const condition = { ...searchCondition.value }
  isLoading.value = true
  errorMessage.value = ''
  clearTimeout(loadingIndicatorTimerId)
  loadingIndicatorTimerId = setTimeout(() => {
    if (requestId === latestRequestId) isLoadingSlow.value = true
  }, LOADING_INDICATOR_DELAY_MS)
  try {
    const result = await getEvents({ ...condition, size: EVENT_PAGE_SIZE })
    // 조건을 빠르게 바꿨을 때 늦게 도착한 이전 응답이 화면을 덮지 않도록 한다.
    if (requestId !== latestRequestId) return
    // 직접 입력한 URL 등으로 마지막 페이지를 넘어서면 마지막 페이지로 옮긴다.
    if (
      !result.content.length &&
      result.totalPages > 0 &&
      searchCondition.value.page > result.totalPages
    ) {
      updateSearchCondition({ page: result.totalPages }, { replace: true })
      return
    }
    eventPage.value = result
    loadedSummary.value = buildResultSummary(condition, result.totalElements)
  } catch (error) {
    if (requestId === latestRequestId) errorMessage.value = getApiErrorMessage(error)
  } finally {
    if (requestId === latestRequestId) {
      clearTimeout(loadingIndicatorTimerId)
      isLoading.value = false
      isLoadingSlow.value = false
    }
  }
}

const heroEvent = ref(null)

async function fetchHeroEvent() {
  try {
    // 오픈 예정 중 시작 시각이 가장 가까운 이벤트 하나 (서버 정렬)
    const result = await getEvents({ status: EVENT_STATUS.UPCOMING, sort: 'startAt', size: 1 })
    heroEvent.value = result.content[0] ?? null
  } catch {
    // 히어로는 보조 영역이라 실패하면 기본 문구를 보여준다.
    heroEvent.value = null
  }
}

let countdownRefetchTimerId = null

function handleCardCountdownEnd() {
  clearTimeout(countdownRefetchTimerId)
  countdownRefetchTimerId = setTimeout(fetchEvents, COUNTDOWN_REFETCH_DELAY_MS)
}

function handleHeroCountdownEnd() {
  fetchHeroEvent()
  handleCardCountdownEnd()
}

function handlePageChange(page) {
  updateSearchCondition({ page })
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

function resetFilters() {
  router.push({ name: 'event-list', query: {} })
}

const events = computed(() => eventPage.value?.content ?? [])
const hasFilter = computed(() =>
  Boolean(searchCondition.value.keyword || searchCondition.value.categoryId),
)
// 처음 조회이거나 조회가 오래 걸릴 때만 "불러오는 중"을 보여주고, 빠른 조회에서는 이전 문구를 유지한다.
const summaryText = computed(() => {
  if (errorMessage.value) return '이벤트를 불러오지 못했어요'
  if (isLoadingSlow.value || (isLoading.value && !eventPage.value)) return '불러오는 중…'
  return loadedSummary.value
})

// 다른 화면으로 이동하는 중에 바뀐 쿼리로 목록을 다시 조회하지 않도록 이 화면일 때만 조회한다.
watch(
  searchCondition,
  () => {
    if (route.name === 'event-list') fetchEvents()
  },
  { immediate: true },
)

// 회원 탈퇴 직후에는 history state로 완료를 전달받아 한 번만 안내한다. 새로고침하면 다시 보이지 않게 state를 지운다.
const isWithdrawnNoticeVisible = ref(Boolean(window.history.state?.withdrawn))
if (isWithdrawnNoticeVisible.value) {
  window.history.replaceState({ ...window.history.state, withdrawn: undefined }, '')
}

onMounted(() => {
  fetchCategories()
  fetchHeroEvent()
})

onBeforeUnmount(() => {
  clearTimeout(countdownRefetchTimerId)
  clearTimeout(loadingIndicatorTimerId)
})
</script>

<template>
  <DefaultLayout>
    <BaseAlert v-if="isWithdrawnNoticeVisible" tone="success" class="withdrawn-notice">
      회원 탈퇴가 완료됐어요. 그동안 RE:KET을 이용해 주셔서 감사해요.
    </BaseAlert>
    <EventHeroBanner :event="heroEvent" @countdown-end="handleHeroCountdownEnd" />

    <section class="event-section" aria-labelledby="event-section-title">
      <div class="section-head">
        <div>
          <h2 class="section-title" id="event-section-title">판매 이벤트</h2>
          <p class="summary" aria-live="polite">{{ summaryText }}</p>
        </div>
        <div class="tabs" role="tablist" aria-label="판매 상태">
          <button
            v-for="status in EVENT_STATUS_TABS"
            :key="status"
            type="button"
            role="tab"
            class="tab"
            :class="{ active: searchCondition.status === status }"
            :aria-selected="searchCondition.status === status"
            @click="updateSearchCondition({ status })"
          >
            {{ EVENT_STATUS_LABEL[status] }}
          </button>
        </div>
      </div>

      <div class="chips" role="group" aria-label="카테고리">
        <button
          type="button"
          class="chip"
          :class="{ active: !searchCondition.categoryId }"
          :aria-pressed="!searchCondition.categoryId"
          @click="updateSearchCondition({ categoryId: null })"
        >
          전체
        </button>
        <button
          v-for="category in categories"
          :key="category.categoryId"
          type="button"
          class="chip"
          :class="{ active: searchCondition.categoryId === category.categoryId }"
          :aria-pressed="searchCondition.categoryId === category.categoryId"
          @click="updateSearchCondition({ categoryId: category.categoryId })"
        >
          {{ category.name }}
        </button>
      </div>

      <div class="results">
        <div v-if="errorMessage" class="state-box">
          <BaseAlert tone="error">{{ errorMessage }}</BaseAlert>
          <BaseButton variant="secondary" @click="fetchEvents">
            <RefreshCw :size="18" aria-hidden="true" />
            다시 시도
          </BaseButton>
        </div>

        <div
          v-else-if="(isLoading && !eventPage) || (isLoadingSlow && !events.length)"
          class="grid"
          aria-hidden="true"
        >
          <div v-for="index in 8" :key="index" class="skeleton-card">
            <div class="skeleton-thumb" />
            <div class="skeleton-line" />
            <div class="skeleton-line short" />
          </div>
        </div>

        <div v-else-if="!events.length" class="state-box empty">
          <img :src="chachaGreen" alt="" />
          <h3>조건에 맞는 이벤트가 없어요</h3>
          <p>
            {{
              hasFilter
                ? '검색어나 카테고리를 바꿔서 다시 찾아볼까요?'
                : '다른 판매 상태 탭도 확인해 보세요.'
            }}
          </p>
          <BaseButton v-if="hasFilter" @click="resetFilters">조건 초기화</BaseButton>
        </div>

        <template v-else>
          <div class="grid" :class="{ refreshing: isLoadingSlow }">
            <EventCard
              v-for="event in events"
              :key="event.eventId"
              :event="event"
              @countdown-end="handleCardCountdownEnd"
            />
          </div>
          <BasePagination
            class="pagination"
            :page="searchCondition.page"
            :total-pages="eventPage?.totalPages ?? 0"
            @change="handlePageChange"
          />
        </template>
      </div>
    </section>
  </DefaultLayout>
</template>

<style scoped>
.withdrawn-notice {
  margin-bottom: var(--space-4);
}

.event-section {
  margin-top: 52px;
}

.section-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 20px;
}

.summary {
  margin-top: 4px;
  font-size: 15px;
  font-weight: 600;
  color: var(--color-navy-soft);
}

.tabs {
  display: flex;
  gap: 6px;
  padding: 4px;
  border-radius: 999px;
  background: var(--color-white);
}

.tab {
  height: var(--control-height-compact);
  padding: 0 20px;
  border-radius: 999px;
  font: var(--font-navigation);
  color: var(--color-navy-soft);
}

.tab:hover {
  color: var(--color-navy);
}

.tab.active {
  background: var(--color-navy);
  color: var(--color-white);
}

.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 30px;
}

.chip {
  height: var(--control-height-compact);
  padding: 0 16px;
  border-radius: 999px;
  background: var(--color-white);
  font: var(--font-navigation);
  color: var(--color-navy-soft);
}

.chip:hover {
  background: var(--color-sky);
  color: var(--color-navy);
}

.chip.active {
  background: var(--color-green);
  color: var(--color-navy);
  font-weight: 700;
}

.results {
  min-height: 420px;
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
  margin-top: 48px;
}

.state-box {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
  padding: 48px 24px;
  border-radius: var(--radius-chunky);
  background: var(--color-white);
  text-align: center;
}

.empty img {
  width: 150px;
}

.empty h3 {
  font-size: 20px;
  font-weight: 800;
}

.empty p {
  margin-top: -8px;
  font-weight: 600;
  color: var(--color-navy-soft);
}

.skeleton-card {
  padding: 10px 10px 18px;
  border-radius: var(--radius-card);
  background: var(--color-white);
}

.skeleton-thumb,
.skeleton-line {
  border-radius: 14px;
  background: var(--color-cream);
  animation: pulse 1.2s ease-in-out infinite;
}

.skeleton-thumb {
  height: 180px;
  margin-bottom: 16px;
}

.skeleton-line {
  height: 18px;
  margin: 0 8px 10px;
}

.skeleton-line.short {
  width: 60%;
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

  .section-head {
    flex-direction: column;
    align-items: flex-start;
  }
}

@media (max-width: 640px) {
  .grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .tabs {
    width: 100%;
  }
  .tab {
    flex: 1;
    padding-inline: 4px;
  }
}
</style>
