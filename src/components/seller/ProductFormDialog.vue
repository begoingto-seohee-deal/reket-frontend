<script setup>
import { computed, reactive, ref, useId, watch } from 'vue'
import BaseAlert from '@/components/common/BaseAlert.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import BaseModal from '@/components/common/BaseModal.vue'
import {
  PRODUCT_NAME_MAX_LENGTH,
  hasProductFormError,
  toWholeNumber,
  validateProductForm,
} from '@/utils/productValidation'

const open = defineModel('open', { type: Boolean, default: false })

const props = defineProps({
  // 수정할 상품. 없으면 새 상품 등록이다.
  product: {
    type: Object,
    default: null,
  },
  // 판매 시작 후에는 상품의 가격·구매 한도·재고를 바꿀 수 없다. (PRODUCT_UPDATE_RESTRICTED)
  // 등록은 판매 시작 후 서버가 PRODUCT_REGISTRATION_CLOSED로 막으므로 이 값과 상관없이 모든 값을 보낸다.
  saleStarted: {
    type: Boolean,
    default: false,
  },
  submitting: {
    type: Boolean,
    default: false,
  },
  errorMessage: {
    type: String,
    default: '',
  },
})

const emit = defineEmits(['submit'])

const form = reactive({
  name: '',
  description: '',
  imageUrl: '',
  price: '',
  purchaseLimit: '',
  initialStock: '',
})
const hasTriedSubmit = ref(false)
const lockedNotice = ref('')
const formId = useId()
const descriptionId = `${formId}-description`

// 판매 시작 전에는 주문이 없어 판매 가능 수량이 곧 초기 재고다. 그래서 수정할 때 초기 재고 칸을 그 값으로 채운다.
function toLockedFormValues(product) {
  return {
    price: product ? String(product.price) : '',
    purchaseLimit: product ? String(product.purchaseLimit) : '',
    initialStock: product ? String(product.availableStock) : '',
  }
}

function fillForm(product) {
  form.name = product?.name ?? ''
  form.description = product?.description ?? ''
  form.imageUrl = product?.imageUrl ?? ''
  Object.assign(form, toLockedFormValues(product))
  hasTriedSubmit.value = false
  lockedNotice.value = ''
}

watch(open, (isOpen) => {
  if (isOpen) fillForm(props.product)
})

const isEdit = computed(() => Boolean(props.product))
const isPriceLocked = computed(() => isEdit.value && props.saleStarted)
const errors = computed(() => validateProductForm(form, { saleStarted: isPriceLocked.value }))

// 모달을 연 채 판매가 시작되면 잠긴 칸을 되돌릴 수 없다. 말없이 빼고 저장하지 않도록
// 바꾼 가격·한도·재고를 원래 값으로 되돌리고 알린 뒤, 다시 저장하면 나머지 항목만 저장되게 한다.
function revertLockedChanges() {
  const original = toLockedFormValues(props.product)
  const changedKeys = Object.keys(original).filter((key) => form[key] !== original[key])
  if (!changedKeys.length) return false
  Object.assign(form, original)
  lockedNotice.value =
    '판매가 시작돼 바꾼 가격·1인당 구매 한도·재고를 원래대로 되돌렸어요. 다시 저장하면 이름·설명·이미지만 저장돼요.'
  return true
}
const visibleErrors = computed(() =>
  hasTriedSubmit.value
    ? errors.value
    : Object.fromEntries(Object.keys(errors.value).map((key) => [key, ''])),
)

function handleSubmit() {
  hasTriedSubmit.value = true
  if (isPriceLocked.value && revertLockedChanges()) return
  if (hasProductFormError(errors.value)) return
  emit('submit', {
    name: form.name.trim(),
    description: form.description.trim(),
    imageUrl: form.imageUrl.trim(),
    price: toWholeNumber(form.price),
    purchaseLimit: toWholeNumber(form.purchaseLimit),
    initialStock: toWholeNumber(form.initialStock),
  })
}

function close() {
  if (!props.submitting) open.value = false
}
</script>

<template>
  <BaseModal
    :open="open"
    :title="isEdit ? '상품 수정' : '상품 등록'"
    :closable="!submitting"
    @close="close"
  >
    <form :id="formId" class="form" novalidate @submit.prevent="handleSubmit">
      <BaseAlert v-if="lockedNotice" tone="error">{{ lockedNotice }}</BaseAlert>
      <BaseAlert v-else-if="isPriceLocked" tone="info">
        판매가 시작돼 가격·1인당 구매 한도·재고는 바꿀 수 없어요. 이름·설명·이미지만 수정할 수
        있어요.
      </BaseAlert>
      <BaseInput
        v-model="form.name"
        label="상품 이름 *"
        :maxlength="PRODUCT_NAME_MAX_LENGTH"
        :error="visibleErrors.name"
      />
      <BaseInput
        v-model="form.price"
        label="가격(원) *"
        type="number"
        inputmode="numeric"
        min="0"
        :disabled="isPriceLocked"
        :error="visibleErrors.price"
      />
      <div class="number-row">
        <BaseInput
          v-model="form.purchaseLimit"
          label="1인당 구매 한도 *"
          type="number"
          inputmode="numeric"
          min="1"
          :disabled="isPriceLocked"
          :error="visibleErrors.purchaseLimit"
        />
        <BaseInput
          v-model="form.initialStock"
          :label="isPriceLocked ? '판매 가능 수량' : '초기 재고 *'"
          type="number"
          inputmode="numeric"
          min="1"
          :disabled="isPriceLocked"
          :error="visibleErrors.initialStock"
        />
      </div>
      <BaseInput
        v-model="form.imageUrl"
        label="이미지 주소"
        type="url"
        placeholder="https://"
        :error="visibleErrors.imageUrl"
      />
      <div class="textarea-field">
        <label :for="descriptionId">설명</label>
        <textarea :id="descriptionId" v-model="form.description" rows="3" />
      </div>
      <BaseAlert v-if="errorMessage" tone="error">{{ errorMessage }}</BaseAlert>
    </form>
    <template #actions>
      <BaseButton variant="secondary" :disabled="submitting" @click="close">취소</BaseButton>
      <BaseButton type="submit" :form="formId" :loading="submitting">
        {{ isEdit ? '수정하기' : '등록하기' }}
      </BaseButton>
    </template>
  </BaseModal>
</template>

<style scoped>
.form {
  display: grid;
  gap: var(--space-4);
}

.number-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-3);
  align-items: start;
}

.textarea-field {
  display: grid;
  gap: var(--space-2);
}

.textarea-field label {
  font: var(--font-label);
}

textarea {
  width: 100%;
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-input);
  border: 3px solid transparent;
  background: var(--color-cream);
  font: var(--font-body);
  resize: vertical;
}

textarea:focus {
  outline: none;
  border-color: var(--color-lime);
  background: var(--color-white);
}

@media (max-width: 480px) {
  .number-row {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
