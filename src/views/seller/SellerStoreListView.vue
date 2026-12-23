<script setup>
import { computed, onMounted, ref } from 'vue'
import { ChevronRight, Plus } from 'lucide-vue-next'
import SellerLayout from '@/layouts/SellerLayout.vue'
import BaseAlert from '@/components/common/BaseAlert.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import SellerImage from '@/components/seller/SellerImage.vue'
import chachaGreen from '@/assets/images/chacha-green.png'
import { getCategories } from '@/api/category'
import { getMyStores } from '@/api/store'
import { getApiErrorMessage } from '@/utils/apiError'
import { formatDate } from '@/utils/format'

const SELLING_STEPS = [
  { title: '상점 등록', description: '카테고리, 연락처, 사업자등록번호를 입력해요.' },
  { title: '판매 이벤트 등록', description: '판매 기간과 취소·재배정 마감 시각을 정해요.' },
  { title: '상품 등록', description: '가격, 재고, 1인당 구매 한도를 정해요.' },
]

const stores = ref([])
const categoryNames = ref(new Map())
const isLoading = ref(true)
const errorMessage = ref('')

// 상점 응답에는 categoryId만 있어 카테고리 목록에서 이름을 찾는다. 실패해도 상점 목록은 보여준다.
async function fetchCategoryNames() {
  try {
    const categories = await getCategories()
    return new Map(categories.map((category) => [category.categoryId, category.name]))
  } catch {
    return new Map()
  }
}

async function loadStores() {
  isLoading.value = true
  errorMessage.value = ''
  try {
    const [myStores, names] = await Promise.all([getMyStores(), fetchCategoryNames()])
    stores.value = myStores
    categoryNames.value = names
  } catch (error) {
    errorMessage.value = getApiErrorMessage(error)
  } finally {
    isLoading.value = false
  }
}

const hasStores = computed(() => stores.value.length > 0)

onMounted(loadStores)
</script>

<template>
  <SellerLayout>
    <div class="page">
      <div class="page-head">
        <div class="head-text">
          <h1 class="page-title">
            나의 상점
            <span v-if="hasStores" class="count">{{ stores.length }}</span>
          </h1>
          <p class="text-description">
            {{
              hasStores
                ? '상점을 골라 정보를 관리해요.'
                : '상점을 등록하면 한정 수량 판매 이벤트를 열 수 있어요.'
            }}
          </p>
        </div>
        <RouterLink v-if="hasStores" :to="{ name: 'seller-store-new' }" class="primary-link">
          <Plus :size="20" aria-hidden="true" />
          상점 등록
        </RouterLink>
      </div>

      <p v-if="isLoading" role="status">상점 목록을 불러오는 중이에요.</p>

      <div v-else-if="errorMessage" class="error-state">
        <BaseAlert tone="error">{{ errorMessage }}</BaseAlert>
        <BaseButton variant="secondary" @click="loadStores">다시 시도</BaseButton>
      </div>

      <template v-else-if="!hasStores">
        <section class="empty" aria-labelledby="empty-title">
          <img :src="chachaGreen" alt="" />
          <h2 id="empty-title" class="section-title">아직 등록된 상점이 없어요</h2>
          <p class="text-description">
            상점을 먼저 등록해야 판매 이벤트와 상품을 등록할 수 있어요.
          </p>
          <RouterLink :to="{ name: 'seller-store-new' }" class="primary-link">
            <Plus :size="20" aria-hidden="true" />
            상점 등록하기
          </RouterLink>
        </section>

        <section class="steps" aria-labelledby="steps-title">
          <h2 id="steps-title" class="section-title">판매까지 세 단계</h2>
          <ol>
            <li v-for="(step, index) in SELLING_STEPS" :key="step.title">
              <span class="step-number" :class="{ first: index === 0 }">{{ index + 1 }}</span>
              <strong class="card-title">{{ step.title }}</strong>
              <span class="step-description">{{ step.description }}</span>
            </li>
          </ol>
        </section>
      </template>

      <ul v-else class="store-grid" aria-label="내 상점 목록">
        <li v-for="store in stores" :key="store.storeId" class="store-card">
          <SellerImage class="store-image" :image-url="store.imageUrl" />
          <div class="store-info">
            <span v-if="categoryNames.get(store.categoryId)" class="category">
              {{ categoryNames.get(store.categoryId) }}
            </span>
            <h2 class="card-title">{{ store.name }}</h2>
            <p class="meta">{{ store.phoneNumber }} · 입점 {{ formatDate(store.createdAt) }}</p>
          </div>
          <RouterLink
            :to="{ name: 'seller-store-manage', params: { storeId: store.storeId } }"
            class="manage-link"
          >
            상점 관리
            <ChevronRight :size="18" aria-hidden="true" />
          </RouterLink>
        </li>
        <li class="add-card">
          <RouterLink :to="{ name: 'seller-store-new' }" class="add-link">
            <span class="add-icon"><Plus :size="22" aria-hidden="true" /></span>
            <strong>새 상점 등록</strong>
            <span class="meta">한 계정으로 여러 상점을 운영할 수 있어요</span>
          </RouterLink>
        </li>
      </ul>
    </div>
  </SellerLayout>
</template>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: var(--space-7);
}

.page-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: var(--space-4);
}

.head-text {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.page-title {
  display: flex;
  align-items: center;
  gap: 10px;
}

.count {
  padding: 2px 12px;
  border-radius: 999px;
  background: var(--color-green);
  font-size: 18px;
}

.primary-link {
  height: 56px;
  padding: 0 28px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  background: var(--color-red);
  font: var(--font-action);
  text-decoration: none;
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

.empty img {
  width: 120px;
  height: 120px;
  object-fit: contain;
}

.empty .primary-link {
  margin-top: var(--space-2);
}

.steps {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.steps ol {
  list-style: none;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: var(--space-4);
}

.steps li {
  padding: var(--space-6);
  border-radius: var(--radius-card);
  background: var(--color-white);
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.step-number {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(--color-sky);
  font: var(--font-action-small);
}

.step-number.first {
  background: var(--color-red);
}

.step-description,
.meta {
  font: var(--font-meta);
  color: var(--color-navy-soft);
}

.store-grid {
  list-style: none;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: var(--space-4);
}

.store-card {
  padding: var(--space-5);
  border-radius: var(--radius-card);
  background: var(--color-white);
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.store-image {
  width: 100%;
  aspect-ratio: 16 / 9;
  border-radius: 18px;
}

.store-info {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
  overflow-wrap: anywhere;
}

.category {
  align-self: flex-start;
  padding: var(--space-1) 10px;
  border-radius: 999px;
  background: var(--color-sky);
  font: var(--font-meta);
}

.manage-link {
  margin-top: auto;
  height: 48px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  background: var(--color-sky);
  font: var(--font-action-small);
  text-decoration: none;
}

.add-card {
  border: 2px dashed var(--color-navy-faint);
  border-radius: var(--radius-card);
  display: flex;
}

.add-link {
  flex: 1;
  min-height: 240px;
  padding: var(--space-5);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  text-align: center;
  text-decoration: none;
}

.add-icon {
  width: 48px;
  height: 48px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(--color-red);
}
</style>
