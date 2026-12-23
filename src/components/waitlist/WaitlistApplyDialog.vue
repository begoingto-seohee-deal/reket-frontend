<script setup>
import { computed, ref, watch } from 'vue'
import BaseAlert from '@/components/common/BaseAlert.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseModal from '@/components/common/BaseModal.vue'
import QuantityStepper from '@/components/common/QuantityStepper.vue'
import { applyWaitlist } from '@/api/waitlist'
import { getApiErrorCode, getApiErrorMessage, isNetworkError } from '@/utils/apiError'
import { createIdempotencyKeyTracker } from '@/utils/idempotencyKey'

const props = defineProps({
  open: {
    type: Boolean,
    default: false,
  },
  // { productId, name, availableStock }
  product: {
    type: Object,
    default: null,
  },
  // 내 잔여 구매 한도 = 한도 - (확정 + 임시 확보 + 미배정 대기). 대기 신청 최대 수량이다. (POL-LMT-002~003)
  remainingQuantity: {
    type: Number,
    default: 0,
  },
})

// applied: 신청 성공(WaitlistResponse), stale: 재고·한도·판매 기간이 바뀌어 거절됨(안내 문구)
const emit = defineEmits(['close', 'applied', 'stale'])

// 서버가 재고·한도·판매 기간이 바뀌었다고 거절한 경우. 화면 정보를 다시 불러와야 한다.
const STALE_ERROR_CODES = [
  'STOCK_AVAILABLE_FOR_PURCHASE',
  'PURCHASE_LIMIT_EXCEEDED',
  'SALE_NOT_STARTED',
  'SALE_ENDED',
]

// 판매 가능 수량만큼은 지금 살 수 있으므로, 대기는 그보다 많은 수량부터 신청할 수 있다. (백엔드 #43 리뷰 합의)
const minQuantity = computed(() => (props.product?.availableStock ?? 0) + 1)
const maxQuantity = computed(() => props.remainingQuantity)
const canApply = computed(() => maxQuantity.value >= minQuantity.value)
const isSoldOut = computed(() => props.product?.availableStock === 0)

const quantity = ref(1)
const isSubmitting = ref(false)
const errorMessage = ref('')
// 응답이 유실돼 다시 누르면 같은 키로 보내, 대기가 두 번 생기지 않게 한다. 성공하면 키를 버린다.
const keyTracker = createIdempotencyKeyTracker()

watch(
  () => props.open,
  (isOpen) => {
    if (!isOpen) return
    quantity.value = minQuantity.value
    errorMessage.value = ''
  },
)

function close() {
  if (isSubmitting.value) return
  emit('close')
}

function describeError(error) {
  if (isNetworkError(error)) {
    return '신청 결과를 받지 못했어요. 수량을 바꾸지 않고 다시 누르면 같은 신청으로 처리돼요.'
  }
  if (getApiErrorCode(error) === 'IDEMPOTENCY_KEY_CONFLICT') {
    return '앞서 보낸 신청을 처리하고 있어요. 잠시 후 다시 눌러 주세요.'
  }
  return getApiErrorMessage(error)
}

async function submit() {
  if (isSubmitting.value || !canApply.value) return
  const payload = { productId: props.product.productId, quantity: quantity.value }
  const idempotencyKey = keyTracker.keyFor(payload)
  isSubmitting.value = true
  errorMessage.value = ''
  try {
    const waitlist = await applyWaitlist(payload, idempotencyKey)
    keyTracker.release()
    isSubmitting.value = false
    emit('applied', waitlist)
  } catch (error) {
    isSubmitting.value = false
    if (STALE_ERROR_CODES.includes(getApiErrorCode(error))) {
      keyTracker.release()
      emit('stale', getApiErrorMessage(error))
      return
    }
    errorMessage.value = describeError(error)
  }
}
</script>

<template>
  <BaseModal :open="open" title="대기 신청" :closable="!isSubmitting" @close="close">
    <template v-if="product">
      <p>
        {{ product.name }}
        {{ isSoldOut ? '품절이에요.' : `판매 가능 수량은 ${product.availableStock}개예요.` }}
        대기 신청하면 취소된 재고가 생길 때 신청 순서대로 배정되고, 배정되면 3시간 안에 구매를
        확정할 수 있어요.
      </p>
      <template v-if="canApply">
        <div class="stepper">
          <QuantityStepper
            v-model="quantity"
            :label="`${product.name} 대기 수량`"
            :min="minQuantity"
            :max="maxQuantity"
            :disabled="isSubmitting"
          />
        </div>
        <p class="hint">
          {{ minQuantity === maxQuantity ? `${maxQuantity}개` : `${minQuantity}~${maxQuantity}개` }}
          신청할 수 있어요.
          <template v-if="!isSoldOut">판매 가능 수량까지는 바로 구매해 주세요.</template>
        </p>
      </template>
      <BaseAlert v-else-if="remainingQuantity === 0" tone="info" class="alert">
        구매 한도를 모두 사용해서 더 신청할 수 없어요.
      </BaseAlert>
      <BaseAlert v-else tone="info" class="alert">
        지금 구매할 수 있는 재고가 있어요. 대기 신청 대신 구매해 주세요.
      </BaseAlert>
      <BaseAlert v-if="errorMessage" tone="error" class="alert">{{ errorMessage }}</BaseAlert>
    </template>
    <template #actions>
      <BaseButton variant="secondary" :disabled="isSubmitting" @click="close">닫기</BaseButton>
      <BaseButton v-if="canApply" :loading="isSubmitting" @click="submit">
        {{ isSubmitting ? '신청하는 중' : `${quantity}개 대기 신청` }}
      </BaseButton>
    </template>
  </BaseModal>
</template>

<style scoped>
.stepper {
  display: flex;
  justify-content: center;
  margin: var(--space-5) 0 var(--space-2);
}

.hint {
  text-align: center;
  font: var(--font-meta);
  color: var(--color-navy-soft);
}

.alert {
  margin-top: var(--space-3);
}
</style>
