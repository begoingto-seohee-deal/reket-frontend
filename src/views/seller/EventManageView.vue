<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ChevronRight, Plus, Tag } from 'lucide-vue-next'
import SellerLayout from '@/layouts/SellerLayout.vue'
import BaseAlert from '@/components/common/BaseAlert.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BasePagination from '@/components/common/BasePagination.vue'
import EventThumbnail from '@/components/event/EventThumbnail.vue'
import SellerImage from '@/components/seller/SellerImage.vue'
import chachaGreen from '@/assets/images/chacha-green.png'
import { getCategories } from '@/api/category'
import { getEvents } from '@/api/event'
import { getMyStores } from '@/api/store'
import { getApiErrorMessage } from '@/utils/apiError'
import {
  EVENT_STATUS,
  EVENT_STATUS_LABEL,
  EVENT_STATUS_TABS,
  isEventStatus,
} from '@/utils/eventStatus'
import { formatDate, formatEventDateTime } from '@/utils/format'

const PAGE_SIZE = 10
const STATUS_FILTERS = [
  { value: null, label: '전체' },
  ...EVENT_STATUS_TABS.map((status) => ({ value: status, label: EVENT_STATUS_LABEL[status] })),
]

const route = useRoute()
const router = useRouter()

const stores = ref([])
const categoryNames = ref(new Map())
const isLoadingStores = ref(true)
const storesErrorMessage = ref('')

const eventPage = ref(null)
const isLoadingEvents = ref(false)
const eventsErrorMessage = ref('')
let latestEventsRequestId = 0

// 고른 상점·상태·페이지는 URL 쿼리에 두어 새로고침하거나 뒤로 가도 그대로 보이게 한다.
const selectedStore = computed(() => {
  const queryStoreId = Number(route.query.storeId)
  return stores.value.find((store) => store.storeId === queryStoreId) ?? stores.value[0] ?? null
})
const selectedStatus = computed(() =>
  isEventStatus(route.query.status) ? route.query.status : null,
)
const currentPage = computed(() => {
  const page = Number(route.query.page)
  return Number.isInteger(page) && page > 0 ? page : 1
})

const selectedCategoryName = computed(
  () => categoryNames.value.get(selectedStore.value?.categoryId) ?? '',
)
const events = computed(() => eventPage.value?.content ?? [])

function updateQuery(changes) {
  router.replace({
    query: {
      storeId: selectedStore.value?.storeId,
      status: selectedStatus.value ?? undefined,
      page: currentPage.value > 1 ? currentPage.value : undefined,
      ...changes,
    },
  })
}

function selectStore(storeId) {
  updateQuery({ storeId, status: undefined, page: undefined })
}

function selectStatus(status) {
  updateQuery({ status: status ?? undefined, page: undefined })
}

function changePage(page) {
  updateQuery({ page: page > 1 ? page : undefined })
}

async function fetchCategoryNames() {
  try {
    const categories = await getCategories()
    return new Map(categories.map((category) => [category.categoryId, category.name]))
  } catch {
    return new Map()
  }
}

async function loadStores() {
  isLoadingStores.value = true
  storesErrorMessage.value = ''
  try {
    const [myStores, names] = await Promise.all([getMyStores(), fetchCategoryNames()])
    stores.value = myStores
    categoryNames.value = names
  } catch (error) {
    storesErrorMessage.value = getApiErrorMessage(error)
  } finally {
    isLoadingStores.value = false
  }
}

async function loadEvents() {
  const storeId = selectedStore.value?.storeId
  if (!storeId) return
  const requestId = ++latestEventsRequestId
  isLoadingEvents.value = true
  eventsErrorMessage.value = ''
  try {
    const result = await getEvents({
      storeId,
      status: selectedStatus.value ?? undefined,
      page: currentPage.value,
      size: PAGE_SIZE,
    })
    if (requestId !== latestEventsRequestId) return
    // 북마크한 페이지가 이벤트가 줄어 사라졌으면 마지막 페이지로 옮긴다. (쿼리가 바뀌면 watch가 다시 조회)
    if (!result.content.length && result.totalPages > 0 && currentPage.value > result.totalPages) {
      changePage(result.totalPages)
      return
    }
    eventPage.value = result
  } catch (error) {
    if (requestId !== latestEventsRequestId) return
    eventPage.value = null
    eventsErrorMessage.value = getApiErrorMessage(error)
  } finally {
    if (requestId === latestEventsRequestId) isLoadingEvents.value = false
  }
}

// 상점 목록을 받아 첫 상점이 정해지는 순간에도 이 감시가 이벤트 조회를 시작한다.
watch(() => [selectedStore.value?.storeId, selectedStatus.value, currentPage.value], loadEvents)

onMounted(loadStores)
</script>

<template>
  <SellerLayout>
    <div class="page">
      <div class="head-text">
        <h1 class="page-heading">이벤트 관리</h1>
        <p class="text-description">
          상점을 고르면 그 상점의 판매 이벤트를 보고 새 이벤트를 등록할 수 있어요.
        </p>
      </div>

      <p v-if="isLoadingStores" role="status">상점 목록을 불러오는 중이에요.</p>

      <div v-else-if="storesErrorMessage" class="error-state">
        <BaseAlert tone="error">{{ storesErrorMessage }}</BaseAlert>
        <BaseButton variant="secondary" @click="loadStores">다시 시도</BaseButton>
      </div>

      <section v-else-if="!selectedStore" class="empty" aria-labelledby="no-store-title">
        <img :src="chachaGreen" alt="" />
        <h2 id="no-store-title" class="section-title">먼저 상점을 등록해 주세요</h2>
        <p class="text-description">판매 이벤트는 내 상점에서 열 수 있어요.</p>
        <RouterLink :to="{ name: 'seller-store-new' }" class="primary-link">
          <Plus :size="20" aria-hidden="true" />
          상점 등록하기
        </RouterLink>
      </section>

      <template v-else>
        <section class="store-picker" aria-labelledby="store-picker-title">
          <h2 id="store-picker-title" class="picker-title">상점</h2>
          <div class="chips" role="group" aria-label="상점 고르기">
            <button
              v-for="store in stores"
              :key="store.storeId"
              type="button"
              class="store-chip"
              :aria-pressed="store.storeId === selectedStore.storeId"
              @click="selectStore(store.storeId)"
            >
              <SellerImage class="chip-image" :image-url="store.imageUrl" />
              {{ store.name }}
            </button>
          </div>
        </section>

        <section class="hero" aria-labelledby="selected-store-name">
          <SellerImage class="hero-image" :image-url="selectedStore.imageUrl" sparkle />
          <div class="hero-text">
            <span v-if="selectedCategoryName" class="category">
              <Tag :size="14" aria-hidden="true" />
              {{ selectedCategoryName }}
            </span>
            <h2 id="selected-store-name" class="store-name">{{ selectedStore.name }}</h2>
            <p class="meta">
              <template v-if="eventPage && !selectedStatus">
                판매 이벤트 {{ eventPage.totalElements }}개 ·
              </template>
              입점 {{ formatDate(selectedStore.createdAt) }}
            </p>
          </div>
          <div class="hero-actions">
            <RouterLink
              :to="{ name: 'seller-event-new', query: { storeId: selectedStore.storeId } }"
              class="primary-link"
            >
              <Plus :size="18" aria-hidden="true" />
              이벤트 등록
            </RouterLink>
            <RouterLink
              :to="{ name: 'seller-store-manage', params: { storeId: selectedStore.storeId } }"
              class="secondary-link"
            >
              상점 관리
            </RouterLink>
          </div>
        </section>

        <section class="events" aria-labelledby="events-title">
          <h2 id="events-title" class="events-title">판매 이벤트</h2>
          <div class="chips" role="group" aria-label="판매 상태로 거르기">
            <button
              v-for="filter in STATUS_FILTERS"
              :key="filter.label"
              type="button"
              class="status-chip"
              :aria-pressed="filter.value === selectedStatus"
              @click="selectStatus(filter.value)"
            >
              {{ filter.label }}
            </button>
          </div>

          <p v-if="isLoadingEvents" role="status">이벤트를 불러오는 중이에요.</p>
          <div v-else-if="eventsErrorMessage" class="error-state">
            <BaseAlert tone="error">{{ eventsErrorMessage }}</BaseAlert>
            <BaseButton variant="secondary" @click="loadEvents">다시 시도</BaseButton>
          </div>
          <div v-else-if="!events.length" class="no-events">
            <img :src="chachaGreen" alt="" />
            <strong class="card-title">{{
              selectedStatus ? '이 상태의 이벤트가 없어요' : '아직 등록된 이벤트가 없어요'
            }}</strong>
            <span class="meta">첫 판매 이벤트를 열어 보세요.</span>
          </div>
          <template v-else>
            <ul class="event-list">
              <li v-for="event in events" :key="event.eventId" class="event-row">
                <EventThumbnail
                  class="event-thumbnail"
                  :image-url="event.imageUrl"
                  :category-id="event.categoryId"
                  :color-seed="event.eventId"
                  :dimmed="event.status === EVENT_STATUS.CLOSED"
                />
                <div class="event-text">
                  <div class="event-title-row">
                    <span class="status-badge" :class="event.status">
                      {{ EVENT_STATUS_LABEL[event.status] }}
                    </span>
                    <h3 class="card-title">{{ event.title }}</h3>
                  </div>
                  <p class="period">
                    <time :datetime="event.startAt">{{ formatEventDateTime(event.startAt) }}</time>
                    ~
                    <time :datetime="event.endAt">{{ formatEventDateTime(event.endAt) }}</time>
                  </p>
                </div>
                <RouterLink
                  :to="{ name: 'seller-event-detail', params: { eventId: event.eventId } }"
                  class="secondary-link small"
                >
                  상품·일정 관리
                  <ChevronRight :size="16" aria-hidden="true" />
                </RouterLink>
              </li>
            </ul>
            <BasePagination
              :page="currentPage"
              :total-pages="eventPage.totalPages"
              @change="changePage"
            />
          </template>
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

.head-text {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.page-heading {
  font-size: 28px;
  font-weight: 800;
  letter-spacing: -0.03em;
  line-height: var(--leading-title);
}

.error-state {
  display: grid;
  justify-items: start;
  gap: var(--space-3);
}

.empty {
  padding: 48px 32px;
  border-radius: var(--radius-chunky);
  background: var(--color-sky);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-4);
  text-align: center;
}

.empty img,
.no-events img {
  width: 96px;
  height: 96px;
  object-fit: contain;
}

.primary-link,
.secondary-link {
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  text-decoration: none;
}

.primary-link {
  height: 52px;
  padding: 0 var(--space-6);
  background: var(--color-red);
  font: var(--font-action);
}

.secondary-link {
  height: 44px;
  padding: 0 var(--space-5);
  background: var(--color-white);
  font: var(--font-action-small);
}

.secondary-link.small {
  padding: 0 18px;
  background: var(--color-sky);
}

.store-picker {
  padding: 18px var(--space-5);
  border-radius: var(--radius-card);
  background: var(--color-white);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-3) var(--space-4);
}

.picker-title {
  font: var(--font-value);
}

.chips {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.store-chip,
.status-chip {
  border-radius: 999px;
  border: 2px solid var(--color-cream-deep);
  background: var(--color-white);
  display: inline-flex;
  align-items: center;
}

.store-chip {
  height: 44px;
  padding: 0 var(--space-4) 0 6px;
  gap: var(--space-2);
  font: var(--font-action-small);
}

.store-chip[aria-pressed='true'] {
  border-color: var(--color-navy);
  background: var(--color-sky);
}

.chip-image {
  width: 32px;
  height: 32px;
  border-radius: 50%;
}

.status-chip {
  height: 40px;
  padding: 0 var(--space-4);
  font: var(--font-label);
}

.status-chip[aria-pressed='true'] {
  border-color: var(--color-navy);
  background: var(--color-navy);
  color: var(--color-cream);
}

.hero {
  padding: var(--space-7);
  border-radius: var(--radius-chunky);
  background: var(--color-sky);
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
  background: var(--color-white);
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

.hero-actions {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.events {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.events-title {
  font-size: 22px;
  font-weight: 800;
  letter-spacing: -0.03em;
}

.no-events {
  padding: 40px var(--space-6);
  border: 2px dashed var(--color-navy-faint);
  border-radius: var(--radius-card);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-2);
  text-align: center;
}

.event-list {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.event-row {
  padding: 18px;
  border-radius: var(--radius-card);
  background: var(--color-white);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 18px;
}

.event-thumbnail {
  width: 112px;
  height: 84px;
  flex-shrink: 0;
  border-radius: var(--space-4);
}

/* 목록용 작은 썸네일이라 카테고리 아이콘과 반짝이를 줄인다. */
.event-thumbnail :deep(.category-icon) {
  width: 40px;
  height: 40px;
}

.event-thumbnail :deep(.sparkle) {
  top: 10px;
  right: 10px;
}

.event-text {
  flex: 1 1 260px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.event-title-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
  overflow-wrap: anywhere;
}

/* 판매 상태 색은 메인 이벤트 카드와 맞춘다. */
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

.period {
  font: var(--font-label);
  font-variant-numeric: tabular-nums;
}
</style>
