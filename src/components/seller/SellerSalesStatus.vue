<script setup>
import { computed } from 'vue'
import dayjs from 'dayjs'
import { RefreshCw } from 'lucide-vue-next'
import BaseButton from '@/components/common/BaseButton.vue'

const props = defineProps({
  // 상품 목록 응답. 지금 API로 알 수 있는 값은 판매 가능 수량(availableStock)뿐이다.
  products: {
    type: Array,
    required: true,
  },
  // 마지막으로 상품 목록을 받은 시각. 안내용이라 사용자 기기 시각을 쓴다.
  checkedAt: {
    type: Date,
    default: null,
  },
  refreshing: {
    type: Boolean,
    default: false,
  },
})

defineEmits(['refresh'])

const totalAvailableStock = computed(() =>
  props.products.reduce((sum, product) => sum + product.availableStock, 0),
)
const soldOutCount = computed(
  () => props.products.filter((product) => product.availableStock === 0).length,
)
const checkedAtText = computed(() =>
  props.checkedAt ? dayjs(props.checkedAt).format('HH:mm:ss') : '',
)
</script>

<template>
  <section class="sales-status" aria-labelledby="sales-status-title">
    <div class="head">
      <div class="head-text">
        <h2 id="sales-status-title" class="card-title">판매 현황</h2>
        <p v-if="checkedAtText" class="caption" role="status">{{ checkedAtText }} 기준</p>
      </div>
      <BaseButton
        variant="secondary"
        class="refresh"
        :loading="refreshing"
        @click="$emit('refresh')"
      >
        <RefreshCw :size="16" aria-hidden="true" />
        새로고침
      </BaseButton>
    </div>

    <dl class="tiles">
      <div class="tile">
        <dt>판매 가능 수량</dt>
        <dd class="number">{{ totalAvailableStock.toLocaleString('ko-KR') }}개</dd>
        <dd class="caption">모든 상품의 합계예요.</dd>
      </div>
      <div class="tile">
        <dt>품절 상품</dt>
        <dd class="number">{{ soldOutCount }}개</dd>
        <dd class="caption">전체 {{ products.length }}개 중이에요.</dd>
      </div>
      <div class="tile pending">
        <dt>주문 현황</dt>
        <dd class="number">준비 중</dd>
        <dd class="caption">판매자용 주문 조회가 생기면 여기에 보여요.</dd>
      </div>
    </dl>
  </section>
</template>

<style scoped>
.sales-status {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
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
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: var(--space-3);
}

.tile {
  display: grid;
  align-content: start;
  gap: var(--space-1);
  padding: var(--space-4);
  border-radius: var(--radius-card);
  background: var(--color-cream);
}

.tile dt {
  font: var(--font-label);
  color: var(--color-navy-soft);
}

.number {
  font: var(--font-number-large);
}

.pending .number {
  color: var(--color-navy-soft);
}

.caption {
  font: var(--font-meta);
  color: var(--color-navy-soft);
}
</style>
