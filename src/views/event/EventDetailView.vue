<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import DefaultLayout from '@/layouts/DefaultLayout.vue'
import BaseAlert from '@/components/common/BaseAlert.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import EventThumbnail from '@/components/event/EventThumbnail.vue'
import { getEvent, getEventProducts } from '@/api/event'
import { getStore } from '@/api/store'
import { useCountdown } from '@/composables/useCountdown'
import { formatEventDateTime, formatRemainingTime } from '@/utils/format'
import { getApiErrorCode, getApiErrorMessage } from '@/utils/apiError'

const route = useRoute()
const event = ref(null)
const products = ref([])
const storeName = ref('')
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

watch(
  () => route.params.eventId,
  () => {
    event.value = null
    products.value = []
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
    if (!id) return
    try {
      const store = await getStore(id)
      if (active) storeName.value = store.name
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
    <RouterLink to="/" class="back text-link">← 이벤트 목록</RouterLink>
    <p v-if="loading && !event" role="status">이벤트를 불러오는 중이에요.</p>
    <h1 v-else-if="missing" class="page-title">이벤트를 찾을 수 없어요</h1>
    <div v-else-if="errorMessage && !event" class="error">
      <BaseAlert tone="error">{{ errorMessage }}</BaseAlert>
      <BaseButton variant="secondary" @click="loadDetail">다시 시도</BaseButton>
    </div>
    <!-- 오픈 시각의 재조회 중이거나 실패해도 보고 있던 정보는 유지한다. -->
    <template v-else-if="event">
      <div v-if="errorMessage" class="error refresh-error">
        <BaseAlert tone="error">최신 정보를 불러오지 못했어요. {{ errorMessage }}</BaseAlert>
        <BaseButton variant="secondary" @click="loadDetail">다시 시도</BaseButton>
      </div>
      <section class="hero" aria-labelledby="event-title">
        <EventThumbnail class="cover" :image-url="event.imageUrl" :color-seed="event.eventId" />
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
            </div>
          </li>
        </ul>
      </section>
    </template>
  </DefaultLayout>
</template>

<style scoped>
.back {
  font: var(--font-navigation);
  display: inline-block;
  margin-bottom: 24px;
}
.error,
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
  grid-template-columns: minmax(180px, 1fr) 2fr;
  gap: 32px;
  align-items: center;
  background: var(--color-sky);
  padding: clamp(20px, 4vw, 44px);
  border-radius: var(--radius-chunky);
}
.cover {
  width: 100%;
  aspect-ratio: 4 / 3;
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
  align-items: center;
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
