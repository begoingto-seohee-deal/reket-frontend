<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { Building2, CalendarDays, Mail, Phone, RefreshCw } from 'lucide-vue-next'
import DefaultLayout from '@/layouts/DefaultLayout.vue'
import BaseAlert from '@/components/common/BaseAlert.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import StoreEventSection from '@/components/event/StoreEventSection.vue'
import chachaDuo from '@/assets/images/chacha-duo.png'
import chachaGreen from '@/assets/images/chacha-green.png'
import { getCategories } from '@/api/category'
import { getStore } from '@/api/store'
import { getApiErrorCode, getApiErrorMessage } from '@/utils/apiError'
import { formatDate } from '@/utils/format'

const route = useRoute()

const store = ref(null)
const categoryName = ref('')
const isLoading = ref(false)
const isNotFound = ref(false)
const errorMessage = ref('')
let latestRequestId = 0

const storeId = computed(() => {
  const value = Number(route.params.storeId)
  return Number.isInteger(value) && value > 0 ? value : null
})

// 상세 응답에는 categoryId만 있어 카테고리 목록에서 이름을 찾는다. 실패해도 상점 정보는 보여준다.
async function fetchCategoriesSafely() {
  try {
    return await getCategories()
  } catch {
    return []
  }
}

async function fetchStore() {
  const requestId = ++latestRequestId
  store.value = null
  categoryName.value = ''
  errorMessage.value = ''
  isNotFound.value = false

  if (!storeId.value) {
    isLoading.value = false
    isNotFound.value = true
    return
  }

  isLoading.value = true
  try {
    const [result, categories] = await Promise.all([
      getStore(storeId.value),
      fetchCategoriesSafely(),
    ])
    if (requestId !== latestRequestId) return
    store.value = result
    categoryName.value =
      categories.find((category) => category.categoryId === result.categoryId)?.name ?? ''
  } catch (error) {
    if (requestId !== latestRequestId) return
    if (getApiErrorCode(error) === 'STORE_NOT_FOUND') {
      isNotFound.value = true
    } else {
      errorMessage.value = getApiErrorMessage(error)
    }
  } finally {
    if (requestId === latestRequestId) isLoading.value = false
  }
}

const businessInfo = computed(() => {
  if (!store.value) return []
  const { phoneNumber, email, businessRegistrationNumber, createdAt } = store.value
  return [
    { label: '전화번호', value: phoneNumber, icon: Phone, href: `tel:${phoneNumber}` },
    { label: '이메일', value: email, icon: Mail, href: email ? `mailto:${email}` : null },
    { label: '사업자등록번호', value: businessRegistrationNumber, icon: Building2 },
    { label: '입점일', value: formatDate(createdAt), icon: CalendarDays },
  ].filter((item) => item.value)
})

watch(storeId, fetchStore, { immediate: true })
</script>

<template>
  <DefaultLayout>
    <div v-if="isLoading" class="skeleton" aria-busy="true" aria-label="상점 정보를 불러오는 중">
      <div class="skeleton-hero" />
      <div class="skeleton-info" />
    </div>

    <section v-else-if="isNotFound" class="state-box">
      <img :src="chachaGreen" alt="" />
      <h1>상점을 찾을 수 없어요</h1>
      <p>없거나 문을 닫은 상점이에요. 다른 이벤트를 둘러볼까요?</p>
      <RouterLink to="/" class="home-link">메인으로 가기</RouterLink>
    </section>

    <section v-else-if="errorMessage" class="state-box">
      <BaseAlert tone="error">{{ errorMessage }}</BaseAlert>
      <BaseButton variant="secondary" @click="fetchStore">
        <RefreshCw :size="18" aria-hidden="true" />
        다시 시도
      </BaseButton>
    </section>

    <template v-else-if="store">
      <section class="store-hero" aria-labelledby="store-name">
        <span class="sparkle sparkle-1" aria-hidden="true">✦</span>
        <span class="sparkle sparkle-2" aria-hidden="true">✦</span>
        <div class="store-image">
          <img v-if="store.imageUrl" :src="store.imageUrl" alt="" />
          <img v-else :src="chachaDuo" alt="" class="placeholder" />
        </div>
        <div class="store-text">
          <span v-if="categoryName" class="category">{{ categoryName }}</span>
          <h1 id="store-name">{{ store.name }}</h1>
          <p v-if="store.description" class="description">{{ store.description }}</p>
          <p v-else class="description muted">아직 상점 소개가 없어요.</p>
        </div>
      </section>

      <section class="info" aria-labelledby="business-info-title">
        <h2 id="business-info-title">사업자 정보</h2>
        <dl class="info-grid">
          <div v-for="item in businessInfo" :key="item.label" class="info-item">
            <component :is="item.icon" :size="22" class="info-icon" aria-hidden="true" />
            <dt>{{ item.label }}</dt>
            <dd>
              <a v-if="item.href" :href="item.href">{{ item.value }}</a>
              <template v-else>{{ item.value }}</template>
            </dd>
          </div>
        </dl>
      </section>

      <StoreEventSection :store-id="store.storeId" />
    </template>
  </DefaultLayout>
</template>

<style scoped>
.store-hero {
  position: relative;
  overflow: hidden;
  display: flex;
  align-items: center;
  gap: 40px;
  padding: 44px 52px;
  border-radius: 40px;
  background: var(--color-sky);
}

.sparkle {
  position: absolute;
  line-height: 1;
}

.sparkle-1 {
  top: 32px;
  right: 56px;
  font-size: 30px;
  color: var(--color-white);
}

.sparkle-2 {
  bottom: 36px;
  right: 30%;
  font-size: 16px;
}

.store-image {
  flex-shrink: 0;
  width: 220px;
  height: 220px;
  border-radius: 32px;
  overflow: hidden;
  background: var(--color-green);
  display: grid;
  place-items: center;
}

.store-image img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.store-image img.placeholder {
  width: 86%;
  height: auto;
  object-fit: contain;
}

.store-text {
  position: relative;
  min-width: 0;
}

.category {
  display: inline-block;
  margin-bottom: 14px;
  padding: 8px 16px;
  border-radius: 999px;
  background: var(--color-white);
  font-size: 14px;
  font-weight: 800;
}

h1 {
  font-size: 38px;
  font-weight: 900;
  letter-spacing: -1.2px;
  line-height: 1.25;
  word-break: keep-all;
}

.description {
  margin-top: 14px;
  max-width: 640px;
  font-size: 16px;
  font-weight: 600;
  line-height: 1.6;
  color: var(--color-navy-soft);
  white-space: pre-line;
  word-break: keep-all;
}

.description.muted {
  color: var(--color-navy-faint);
}

.info {
  margin-top: 32px;
  padding: 32px 36px;
  border-radius: var(--radius-chunky);
  background: var(--color-white);
}

h2 {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 20px;
  font-size: 22px;
  font-weight: 900;
}

h2::after {
  content: '✦';
  font-size: 15px;
  color: var(--color-red);
}

.info-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

.info-item {
  display: grid;
  grid-template-columns: auto 1fr;
  grid-template-rows: auto auto;
  column-gap: 14px;
  row-gap: 2px;
  align-items: center;
  padding: 18px 20px;
  border-radius: 20px;
  background: var(--color-cream);
}

.info-icon {
  grid-row: span 2;
  width: 44px;
  height: 44px;
  padding: 11px;
  border-radius: 14px;
  background: var(--color-white);
}

dt {
  font-size: 13px;
  font-weight: 700;
  color: var(--color-navy-soft);
}

dd {
  font-size: 16px;
  font-weight: 800;
  overflow-wrap: anywhere;
}

dd a {
  text-decoration: none;
}

dd a:hover {
  text-decoration: underline;
}

.state-box {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
  padding: 64px 24px;
  border-radius: var(--radius-chunky);
  background: var(--color-white);
  text-align: center;
}

.state-box img {
  width: 150px;
}

.state-box h1 {
  font-size: 24px;
}

.state-box p {
  margin-top: -6px;
  font-weight: 600;
  color: var(--color-navy-soft);
}

.home-link {
  display: inline-flex;
  align-items: center;
  height: 56px;
  padding: 0 28px;
  border-radius: 999px;
  background: var(--color-red);
  font-size: 16px;
  font-weight: 900;
  text-decoration: none;
}

.skeleton-hero,
.skeleton-info {
  border-radius: 40px;
  background: var(--color-white);
  animation: pulse 1.2s ease-in-out infinite;
}

.skeleton-hero {
  height: 308px;
}

.skeleton-info {
  height: 220px;
  margin-top: 32px;
  border-radius: var(--radius-chunky);
}

@keyframes pulse {
  50% {
    opacity: 0.5;
  }
}

@media (max-width: 900px) {
  .store-hero {
    flex-direction: column;
    align-items: flex-start;
    padding: 32px;
  }

  .info-grid {
    grid-template-columns: 1fr;
  }
}
</style>
