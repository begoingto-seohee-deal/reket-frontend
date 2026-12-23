<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { Link, Pencil } from 'lucide-vue-next'
import BaseAlert from '@/components/common/BaseAlert.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import ImageUrlDialog from '@/components/seller/ImageUrlDialog.vue'
import SellerImage from '@/components/seller/SellerImage.vue'
import {
  STORE_DESCRIPTION_MAX_LENGTH,
  STORE_NAME_MAX_LENGTH,
  hasFormError,
  toStorePayload,
  validateStoreForm,
} from '@/utils/storeValidation'

const props = defineProps({
  // 수정할 때 채울 기존 상점 정보. 등록할 때는 null
  initialStore: {
    type: Object,
    default: null,
  },
  categories: {
    type: Array,
    required: true,
  },
  submitting: {
    type: Boolean,
    default: false,
  },
  submitLabel: {
    type: String,
    required: true,
  },
  // 서버가 돌려준 폼 전체 오류 문구
  serverError: {
    type: String,
    default: '',
  },
  // 서버가 특정 항목을 거절한 경우 (예: CATEGORY_NOT_FOUND)
  serverFieldErrors: {
    type: Object,
    default: () => ({}),
  },
})

const emit = defineEmits(['submit', 'cancel'])

function toFormValues(store) {
  return {
    categoryId: store?.categoryId ?? null,
    name: store?.name ?? '',
    imageUrl: store?.imageUrl ?? '',
    phoneNumber: store?.phoneNumber ?? '',
    businessRegistrationNumber: store?.businessRegistrationNumber ?? '',
    email: store?.email ?? '',
    description: store?.description ?? '',
  }
}

const form = reactive(toFormValues(props.initialStore))
watch(
  () => props.initialStore,
  (store) => Object.assign(form, toFormValues(store)),
)

// 첫 제출 전에는 입력 중에 오류를 띄우지 않고, 제출을 시도한 뒤부터 바로바로 알려준다.
const hasTriedSubmit = ref(false)
const clientErrors = computed(() => validateStoreForm(form))
// 서버 오류는 제출한 값에 대한 판단이므로, 사용자가 그 칸을 고치면 다음 제출 전이라도 감춘다.
const submittedValues = ref({})
const errors = computed(() => {
  const visible = hasTriedSubmit.value ? { ...clientErrors.value } : {}
  for (const [field, message] of Object.entries(props.serverFieldErrors)) {
    if (message && form[field] === submittedValues.value[field]) visible[field] = message
  }
  return visible
})

const isImageDialogOpen = ref(false)
const imageButtonLabel = computed(() =>
  form.imageUrl ? '이미지 주소 바꾸기' : '대표 이미지 주소 설정',
)

function handleSubmit() {
  hasTriedSubmit.value = true
  if (hasFormError(clientErrors.value)) return
  submittedValues.value = { ...form }
  emit('submit', toStorePayload(form))
}
</script>

<template>
  <form class="store-form" novalidate @submit.prevent="handleSubmit">
    <section class="card identity" aria-label="상점 이름과 대표 이미지">
      <button
        type="button"
        class="image-button"
        aria-label="대표 이미지 주소 설정"
        @click="isImageDialogOpen = true"
      >
        <SellerImage class="image" :image-url="form.imageUrl" />
        <span class="image-edit" aria-hidden="true"><Pencil :size="18" /></span>
      </button>

      <div class="identity-fields">
        <div class="label-row">
          <label for="store-name">상점 이름 *</label>
          <span class="counter">{{ form.name.length }} / {{ STORE_NAME_MAX_LENGTH }}</span>
        </div>
        <input
          id="store-name"
          v-model="form.name"
          class="name-input"
          type="text"
          :maxlength="STORE_NAME_MAX_LENGTH"
          placeholder="상점 이름을 입력해 주세요"
          :aria-invalid="Boolean(errors.name)"
          :aria-describedby="errors.name ? 'store-name-error' : undefined"
        />
        <p v-if="errors.name" id="store-name-error" class="field-error" role="alert">
          {{ errors.name }}
        </p>
        <div class="image-row">
          <button type="button" class="chip-button" @click="isImageDialogOpen = true">
            <Link :size="16" aria-hidden="true" />
            {{ imageButtonLabel }}
          </button>
          <span class="hint">{{
            form.imageUrl ? '대표 이미지를 설정했어요' : '비워 두면 차차 기본 이미지로 보여요'
          }}</span>
        </div>
        <p v-if="errors.imageUrl" class="field-error" role="alert">{{ errors.imageUrl }}</p>
      </div>
    </section>

    <section class="card" aria-labelledby="store-info-title">
      <h2 id="store-info-title" class="card-heading">상점 정보</h2>
      <div class="rows">
        <div class="row">
          <label for="store-category" class="row-label">카테고리 *</label>
          <div class="row-control">
            <select
              id="store-category"
              v-model="form.categoryId"
              class="control category"
              :aria-invalid="Boolean(errors.categoryId)"
            >
              <option :value="null" disabled>선택</option>
              <option
                v-for="category in categories"
                :key="category.categoryId"
                :value="category.categoryId"
              >
                {{ category.name }}
              </option>
            </select>
            <p v-if="errors.categoryId" class="field-error" role="alert">
              {{ errors.categoryId }}
            </p>
          </div>
        </div>
        <div class="row">
          <label for="store-phone" class="row-label">전화번호 *</label>
          <div class="row-control">
            <input
              id="store-phone"
              v-model="form.phoneNumber"
              class="control"
              type="tel"
              placeholder="02-123-4567"
              autocomplete="tel"
              :aria-invalid="Boolean(errors.phoneNumber)"
            />
            <p v-if="errors.phoneNumber" class="field-error" role="alert">
              {{ errors.phoneNumber }}
            </p>
          </div>
        </div>
        <div class="row">
          <label for="store-brn" class="row-label">사업자등록번호 *</label>
          <div class="row-control">
            <input
              id="store-brn"
              v-model="form.businessRegistrationNumber"
              class="control"
              type="text"
              inputmode="numeric"
              placeholder="000-00-00000"
              :aria-invalid="Boolean(errors.businessRegistrationNumber)"
            />
            <p v-if="errors.businessRegistrationNumber" class="field-error" role="alert">
              {{ errors.businessRegistrationNumber }}
            </p>
          </div>
        </div>
        <div class="row">
          <label for="store-email" class="row-label">이메일</label>
          <div class="row-control">
            <input
              id="store-email"
              v-model="form.email"
              class="control"
              type="email"
              placeholder="store@reket.com"
              autocomplete="email"
              :aria-invalid="Boolean(errors.email)"
            />
            <p v-if="errors.email" class="field-error" role="alert">{{ errors.email }}</p>
          </div>
        </div>
      </div>

      <div class="description">
        <div class="label-row">
          <label for="store-description">상점 소개</label>
          <span class="counter"
            >{{ form.description.length }} / {{ STORE_DESCRIPTION_MAX_LENGTH }}</span
          >
        </div>
        <textarea
          id="store-description"
          v-model="form.description"
          class="control textarea"
          rows="4"
          :maxlength="STORE_DESCRIPTION_MAX_LENGTH"
          :aria-invalid="Boolean(errors.description)"
        />
        <p v-if="errors.description" class="field-error" role="alert">
          {{ errors.description }}
        </p>
      </div>
    </section>

    <BaseAlert v-if="serverError" tone="error">{{ serverError }}</BaseAlert>

    <div class="actions">
      <slot name="extra-actions" />
      <div class="buttons">
        <BaseButton variant="secondary" :disabled="submitting" @click="emit('cancel')">
          취소
        </BaseButton>
        <BaseButton type="submit" :loading="submitting">{{ submitLabel }}</BaseButton>
      </div>
    </div>

    <ImageUrlDialog
      v-model:open="isImageDialogOpen"
      :initial-url="form.imageUrl"
      @apply="(url) => (form.imageUrl = url)"
    />
  </form>
</template>

<style scoped>
.store-form {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
}

.card {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  padding: var(--space-7);
  border-radius: var(--radius-chunky);
  background: var(--color-white);
}

.identity {
  flex-direction: row;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-7);
}

.image-button {
  position: relative;
  width: 168px;
  height: 168px;
  flex-shrink: 0;
  padding: 0;
  border-radius: var(--radius-chunky);
}

.image {
  width: 100%;
  height: 100%;
  border-radius: inherit;
}

.image-edit {
  position: absolute;
  right: 10px;
  bottom: 10px;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(--color-white);
}

.identity-fields {
  flex: 1 1 320px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.label-row {
  display: flex;
  justify-content: space-between;
  gap: var(--space-2);
}

label {
  font: var(--font-label);
}

.counter,
.hint {
  font: var(--font-meta);
  color: var(--color-navy-soft);
}

.name-input {
  height: 68px;
  padding: 0 var(--space-5);
  border-radius: 20px;
  font-size: 26px;
  font-weight: 800;
  letter-spacing: -0.03em;
}

.image-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2) var(--space-3);
}

.chip-button {
  height: 44px;
  padding: 0 18px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  background: var(--color-sky);
  font: var(--font-action-small);
}

.card-heading {
  font-size: 18px;
  font-weight: 800;
  letter-spacing: -0.03em;
}

.rows {
  display: flex;
  flex-direction: column;
}

.row {
  padding: var(--space-3) 0;
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: var(--space-2) var(--space-4);
}

.row + .row {
  border-top: 2px solid var(--color-cream);
}

.row-label {
  flex: 0 0 150px;
  min-height: var(--control-height);
  display: flex;
  align-items: center;
  font: var(--font-value);
}

.row-control {
  flex: 1 1 280px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

input,
select,
textarea {
  width: 100%;
  border: 2px solid var(--color-cream-deep);
  background: var(--color-cream);
  outline: none;
}

input:focus,
select:focus,
textarea:focus {
  border-color: var(--color-lime);
  background: var(--color-white);
}

[aria-invalid='true'] {
  border-color: var(--color-red);
  background: var(--color-white);
}

.control {
  height: var(--control-height);
  padding: 0 var(--space-4);
  border-radius: var(--radius-input);
}

/* 카테고리 이름은 길어야 10자 정도라 줄 전체로 늘리지 않는다. */
.category {
  width: 200px;
  max-width: 100%;
}

.description {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.textarea {
  height: auto;
  padding: 14px var(--space-4);
  line-height: var(--leading-prose);
  resize: vertical;
}

/* 에러 문구는 붉은 글자 대신 남색 글자 + 붉은 점으로 표시해 대비를 확보한다. */
.field-error {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  font-weight: 700;
}

.field-error::before {
  content: '';
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--color-red);
  flex-shrink: 0;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
}

.buttons {
  margin-left: auto;
  display: flex;
  gap: var(--space-3);
}
</style>
