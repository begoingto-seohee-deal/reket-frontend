<script setup>
import { computed, reactive, ref, watch } from 'vue'
import dayjs from 'dayjs'
import { useRoute, useRouter } from 'vue-router'
import { Check, Link, Pencil, Sparkles, Store } from 'lucide-vue-next'
import SellerLayout from '@/layouts/SellerLayout.vue'
import BaseAlert from '@/components/common/BaseAlert.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import AiDescriptionDialog from '@/components/seller/AiDescriptionDialog.vue'
import ImageUrlDialog from '@/components/seller/ImageUrlDialog.vue'
import SellerBreadcrumb from '@/components/seller/SellerBreadcrumb.vue'
import SellerImage from '@/components/seller/SellerImage.vue'
import { createEvent, getEvent, updateEvent } from '@/api/event'
import { getMyStores } from '@/api/store'
import { parseServerDateTime, useServerClock } from '@/composables/useServerClock'
import { getApiErrorCode, getApiErrorMessage } from '@/utils/apiError'
import {
  EVENT_SCHEDULE_FIELDS,
  EVENT_SCHEDULE_LOCK_MINUTES,
  EVENT_TITLE_MAX_LENGTH,
  formatDuration,
  getSchedulePhases,
  toInputDateTime,
  toServerDateTime,
  validateEventSchedule,
} from '@/utils/eventSchedule'
import { validateImageUrl } from '@/utils/storeValidation'

// 짧은 구간(취소·재배정 마감까지)도 타임라인에서 보이도록 최소 비율을 둔다.
const MIN_PHASE_RATIO = 0.18

const route = useRoute()
const router = useRouter()
const { now, serverZone } = useServerClock()

// /seller/events/:eventId/edit 이면 같은 화면을 이벤트 수정에 쓴다.
const editingEventId = computed(() => {
  if (route.params.eventId === undefined) return null
  const value = Number(route.params.eventId)
  return Number.isInteger(value) && value > 0 ? value : 0
})
const isEdit = computed(() => editingEventId.value !== null)

const stores = ref([])
const isLoadingStores = ref(true)
const loadErrorMessage = ref('')
const isEventMissing = ref(false)
// 수정 전 값. 바뀐 항목만 보내고, 판매 시작이 가까운지 판단하는 데 쓴다.
const originalEvent = ref(null)

const form = reactive({
  storeId: null,
  title: '',
  imageUrl: '',
  description: '',
  startAt: '',
  endAt: '',
  cancelDeadlineAt: '',
  allocationEndAt: '',
})

const isImageDialogOpen = ref(false)
const isAiDialogOpen = ref(false)
const hasTriedSubmit = ref(false)
const isSubmitting = ref(false)
const serverError = ref('')
const scheduleServerError = ref('')

const titleError = computed(() => {
  const title = form.title.trim()
  if (!title) return '이벤트 제목을 입력해 주세요.'
  if (title.length > EVENT_TITLE_MAX_LENGTH)
    return `이벤트 제목은 ${EVENT_TITLE_MAX_LENGTH}자 이하로 입력해 주세요.`
  return ''
})
const imageUrlError = computed(() => validateImageUrl(form.imageUrl))

// 백엔드는 판매 시작 10분 전부터 일정 수정·삭제를 막고(EVENT_UPDATE_RESTRICTED), 상품은 판매 시작 전에만 등록할 수 있다.
// 그보다 가까운 시작 시각으로 등록하면 상품도 일정도 바꿀 수 없는 이벤트가 열리므로, 등록·수정 모두
// 새 시작 시각은 지금부터 10분 뒤 이후여야 한다(INVALID_EVENT_START_AT). 서버가 입력 시각을 서버 시간대로 해석하므로 서버 보정 시각으로 비교한다.
const MS_PER_MINUTE = 60 * 1000
// 입력은 분 단위라, 가장 이른 시작 시각을 다음 분으로 올려 고를 수 있는 최솟값과 검사 기준을 맞춘다.
const earliestStartAtMs = computed(
  () =>
    Math.ceil((now.value + EVENT_SCHEDULE_LOCK_MINUTES * MS_PER_MINUTE) / MS_PER_MINUTE) *
    MS_PER_MINUTE,
)
// 수정 중인 이벤트의 판매 시작이 10분 안으로 다가오면 일정은 바꿀 수 없고 제목·설명·이미지만 바꿀 수 있다.
const isScheduleLocked = computed(() => {
  if (!originalEvent.value) return false
  const startAtMs = parseServerDateTime(originalEvent.value.startAt).valueOf()
  return now.value >= startAtMs - EVENT_SCHEDULE_LOCK_MINUTES * MS_PER_MINUTE
})
const isStartAtChanged = computed(
  () => !originalEvent.value || form.startAt !== toInputDateTime(originalEvent.value.startAt),
)
const startAtTooSoonIssue = computed(() => {
  if (!form.startAt || !isStartAtChanged.value) return null
  if (parseServerDateTime(form.startAt).valueOf() >= earliestStartAtMs.value) return null
  return {
    field: 'startAt',
    kind: 'too-soon',
    message: `판매 시작은 지금부터 ${EVENT_SCHEDULE_LOCK_MINUTES}분 이후로 정해 주세요.`,
  }
})
// 일정을 바꿀 수 없는 상태에서는 일정을 보내지 않으므로 검사하지 않는다.
const scheduleIssue = computed(() =>
  isScheduleLocked.value ? null : (startAtTooSoonIssue.value ?? validateEventSchedule(form)),
)

// 이른 시작 시각과 순서 오류는 입력하는 즉시 알려주고, 빈 칸은 제출을 시도한 뒤에 알려준다.
const visibleScheduleIssue = computed(() => {
  const issue = scheduleIssue.value
  if (!issue) return null
  return issue.kind !== 'missing' || hasTriedSubmit.value ? issue : null
})
// 달력에서 너무 이른 시각을 고르지 않도록 서버 시간대 기준 최솟값을 준다.
const minStartAt = computed(() =>
  dayjs(earliestStartAtMs.value).tz(serverZone.value).format('YYYY-MM-DDTHH:mm'),
)
const scheduleMessage = computed(
  () => scheduleServerError.value || visibleScheduleIssue.value?.message || '',
)

const phases = computed(() => getSchedulePhases(form))
const timeline = computed(() => {
  const segments = [
    { key: 'sale', label: '선착순 판매 · 대기 신청', tone: 'red' },
    { key: 'cancel', label: '취소 마감까지', tone: 'sky' },
    { key: 'allocation', label: '재배정 마감까지', tone: 'lime' },
  ]
  const total = phases.value ? phases.value.sale + phases.value.cancel + phases.value.allocation : 0
  return segments.map((segment) => {
    const duration = phases.value?.[segment.key]
    const ratio = total > 0 ? Math.max(duration / total, MIN_PHASE_RATIO) : 1
    return {
      ...segment,
      flex: ratio,
      duration: phases.value ? formatDuration(duration) : '-',
    }
  })
})

const scheduleStatus = computed(() => {
  if (visibleScheduleIssue.value?.kind === 'too-soon')
    return { ok: false, label: '시작 시각을 확인해 주세요' }
  if (scheduleServerError.value || visibleScheduleIssue.value?.kind === 'order')
    return { ok: false, label: '순서를 확인해 주세요' }
  if (phases.value) return { ok: true, label: '순서가 맞아요' }
  return null
})

function isScheduleFieldInvalid(key) {
  return visibleScheduleIssue.value?.field === key
}

async function loadStores() {
  isLoadingStores.value = true
  loadErrorMessage.value = ''
  isEventMissing.value = false
  originalEvent.value = null
  hasRevertedSchedule.value = false
  try {
    if (isEdit.value) {
      await loadEditingEvent()
      return
    }
    stores.value = await getMyStores()
    // 이벤트 관리에서 고른 상점을 미리 선택한다. 내 상점이 아니면 첫 상점을 고른다.
    const queryStoreId = Number(route.query.storeId)
    const preselected = stores.value.find((store) => store.storeId === queryStoreId)
    form.storeId = (preselected ?? stores.value[0])?.storeId ?? null
  } catch (error) {
    if (getApiErrorCode(error) === 'EVENT_NOT_FOUND') isEventMissing.value = true
    else loadErrorMessage.value = getApiErrorMessage(error)
  } finally {
    isLoadingStores.value = false
  }
}

// 수정은 내 상점의 이벤트만 다룬다. 내 상점 목록에 없으면 찾을 수 없음으로 보여주고, 권한은 서버가 최종 검증한다.
async function loadEditingEvent() {
  if (!editingEventId.value) {
    isEventMissing.value = true
    return
  }
  const [detail, myStores] = await Promise.all([getEvent(editingEventId.value), getMyStores()])
  stores.value = myStores.filter((store) => store.storeId === detail.storeId)
  if (!stores.value.length) {
    isEventMissing.value = true
    return
  }
  originalEvent.value = detail
  Object.assign(form, {
    storeId: detail.storeId,
    title: detail.title,
    imageUrl: detail.imageUrl ?? '',
    description: detail.description ?? '',
    ...Object.fromEntries(
      EVENT_SCHEDULE_FIELDS.map((field) => [field.key, toInputDateTime(detail[field.key])]),
    ),
  })
}

function clearScheduleServerError() {
  scheduleServerError.value = ''
}

function goToEventManage() {
  if (isEdit.value && originalEvent.value) {
    router.push({ name: 'seller-event-detail', params: { eventId: editingEventId.value } })
    return
  }
  router.push({ name: 'seller-events', query: { storeId: form.storeId ?? undefined } })
}

function getChangedScheduleFields() {
  const original = originalEvent.value
  return EVENT_SCHEDULE_FIELDS.filter(
    (field) => form[field.key] !== toInputDateTime(original[field.key]),
  )
}

// 화면을 연 채 잠금 시각이 지나면 일정 칸은 고칠 수 없게 된다. 바꾼 일정이 말없이 빠지지 않도록
// 그 순간 원래 값으로 되돌리고, 일정 칸 위 작은 안내로 알린다. 제목·설명·이미지는 그대로 저장할 수 있다.
const hasRevertedSchedule = ref(false)
watch(isScheduleLocked, (locked) => {
  if (!locked || !originalEvent.value) return
  const changedFields = getChangedScheduleFields()
  if (!changedFields.length) return
  for (const field of changedFields) {
    form[field.key] = toInputDateTime(originalEvent.value[field.key])
  }
  hasRevertedSchedule.value = true
})

// 수정은 바뀐 항목만 보낸다. 바뀌지 않은 일정까지 보내면 판매 시작이 가까울 때 서버가 거절한다(EVENT_UPDATE_RESTRICTED).
function toUpdatePayload() {
  const original = originalEvent.value
  const next = {
    title: form.title.trim(),
    description: form.description.trim(),
    imageUrl: form.imageUrl.trim(),
  }
  const payload = Object.fromEntries(
    Object.entries(next).filter(([key, value]) => value !== (original[key] ?? '')),
  )
  for (const field of getChangedScheduleFields()) {
    payload[field.key] = toServerDateTime(form[field.key])
  }
  return payload
}

// 일정 관련 서버 오류는 판매 일정 카드에 보여준다.
const SCHEDULE_ERROR_CODES = [
  'INVALID_EVENT_PERIOD',
  'INVALID_EVENT_START_AT',
  'EVENT_UPDATE_RESTRICTED',
]

// 이벤트 등록은 상태 변경 요청이라 실패해도 자동으로 다시 보내지 않는다.
async function handleSubmit() {
  hasTriedSubmit.value = true
  serverError.value = ''
  scheduleServerError.value = ''
  if (titleError.value || imageUrlError.value || scheduleIssue.value || !form.storeId) return

  isSubmitting.value = true
  try {
    let eventId = editingEventId.value
    if (isEdit.value) {
      const payload = toUpdatePayload()
      if (Object.keys(payload).length) await updateEvent(eventId, payload)
    } else {
      eventId = await createEvent({
        storeId: form.storeId,
        title: form.title.trim(),
        description: form.description.trim() || null,
        imageUrl: form.imageUrl.trim() || null,
        startAt: toServerDateTime(form.startAt),
        endAt: toServerDateTime(form.endAt),
        cancelDeadlineAt: toServerDateTime(form.cancelDeadlineAt),
        allocationEndAt: toServerDateTime(form.allocationEndAt),
      })
    }
    // 등록 후에는 바로 상품을 추가할 수 있게 그 이벤트의 관리 화면으로 간다.
    router.replace({ name: 'seller-event-detail', params: { eventId } })
  } catch (error) {
    if (SCHEDULE_ERROR_CODES.includes(getApiErrorCode(error))) {
      scheduleServerError.value = getApiErrorMessage(error)
    } else {
      serverError.value = getApiErrorMessage(error)
    }
  } finally {
    isSubmitting.value = false
  }
}

watch(editingEventId, loadStores, { immediate: true })
</script>

<template>
  <SellerLayout>
    <div class="page">
      <SellerBreadcrumb
        v-if="isEdit && originalEvent"
        :parent="{
          label: originalEvent.title,
          to: { name: 'seller-event-detail', params: { eventId: originalEvent.eventId } },
        }"
        current="이벤트 수정"
      />
      <SellerBreadcrumb
        v-else
        :parent="{
          label: '이벤트 관리',
          to: { name: 'seller-events', query: { storeId: form.storeId ?? undefined } },
        }"
        :current="isEdit ? '이벤트 수정' : '이벤트 등록'"
      />

      <p v-if="isLoadingStores" role="status">
        {{ isEdit ? '이벤트 정보를 불러오는 중이에요.' : '상점 목록을 불러오는 중이에요.' }}
      </p>

      <div v-else-if="loadErrorMessage" class="stack">
        <BaseAlert tone="error">{{ loadErrorMessage }}</BaseAlert>
        <BaseButton variant="secondary" @click="loadStores">다시 시도</BaseButton>
      </div>

      <div v-else-if="isEventMissing" class="stack">
        <BaseAlert tone="info">
          이벤트를 찾을 수 없어요. 삭제됐거나 내 상점의 이벤트가 아닐 수 있어요.
        </BaseAlert>
        <RouterLink :to="{ name: 'seller-events' }" class="text-link"
          >이벤트 관리로 가기</RouterLink
        >
      </div>

      <div v-else-if="!stores.length" class="stack">
        <BaseAlert tone="info"
          >판매 이벤트는 내 상점에서 열 수 있어요. 먼저 상점을 등록해 주세요.</BaseAlert
        >
        <RouterLink :to="{ name: 'seller-store-new' }" class="text-link">상점 등록하기</RouterLink>
      </div>

      <form v-else class="form" novalidate @submit.prevent="handleSubmit">
        <section class="card identity" aria-label="이벤트 제목과 대표 이미지">
          <button
            type="button"
            class="image-button"
            aria-label="대표 이미지 주소 설정"
            @click="isImageDialogOpen = true"
          >
            <SellerImage class="image" :image-url="form.imageUrl" tone="sky" />
            <span class="image-edit" aria-hidden="true"><Pencil :size="18" /></span>
          </button>

          <div class="identity-fields">
            <div class="label-row">
              <label for="event-title">이벤트 제목 *</label>
              <span class="counter">{{ form.title.length }} / {{ EVENT_TITLE_MAX_LENGTH }}</span>
            </div>
            <input
              id="event-title"
              v-model="form.title"
              class="title-input"
              type="text"
              :maxlength="EVENT_TITLE_MAX_LENGTH"
              placeholder="이벤트 제목을 입력해 주세요"
              :aria-invalid="hasTriedSubmit && Boolean(titleError)"
              :aria-describedby="hasTriedSubmit && titleError ? 'event-title-error' : undefined"
            />
            <p
              v-if="hasTriedSubmit && titleError"
              id="event-title-error"
              class="field-error"
              role="alert"
            >
              {{ titleError }}
            </p>
            <div class="sub-row">
              <label for="event-store" class="store-label">
                <Store :size="16" aria-hidden="true" />
                판매할 상점 *
              </label>
              <select
                id="event-store"
                v-model="form.storeId"
                class="store-select"
                :disabled="isEdit"
              >
                <option v-for="store in stores" :key="store.storeId" :value="store.storeId">
                  {{ store.name }}
                </option>
              </select>
              <button type="button" class="chip-button" @click="isImageDialogOpen = true">
                <Link :size="16" aria-hidden="true" />
                {{ form.imageUrl ? '이미지 주소 바꾸기' : '대표 이미지 주소' }}
              </button>
            </div>
            <p v-if="hasTriedSubmit && imageUrlError" class="field-error" role="alert">
              {{ imageUrlError }}
            </p>
          </div>
        </section>

        <section class="card" aria-labelledby="schedule-title">
          <div class="schedule-head">
            <h2 id="schedule-title" class="card-heading large">판매 일정</h2>
            <span
              v-if="scheduleStatus"
              class="schedule-status"
              :class="{ ok: scheduleStatus.ok }"
              role="status"
            >
              <Check v-if="scheduleStatus.ok" :size="14" aria-hidden="true" />
              {{ scheduleStatus.label }}
            </span>
          </div>
          <p v-if="isScheduleLocked" class="info-tip" role="status">
            <span class="info-tip-mark" aria-hidden="true">!</span>
            <span>
              판매 시작 {{ EVENT_SCHEDULE_LOCK_MINUTES }}분 전부터는 일정을 바꿀 수 없어요{{
                hasRevertedSchedule ? '. 바꾼 일정은 원래대로 되돌려 뒀어요' : ''
              }}. 제목·설명·이미지는 수정할 수 있어요.
            </span>
          </p>
          <p class="schedule-guide">
            판매 시작 → 판매 종료 → 주문 취소 마감 → 재배정 마감 순서로 정해요. 상품은 이벤트를
            등록한 뒤에 추가하고, 판매가 시작되면 상품의 가격·재고·1인당 구매 한도는 바꿀 수 없어요.
          </p>

          <div class="timeline">
            <div class="timeline-bar" aria-hidden="true">
              <span
                v-for="segment in timeline"
                :key="segment.key"
                class="segment"
                :class="segment.tone"
                :style="{ flex: segment.flex }"
              />
            </div>
            <div class="timeline-labels">
              <div
                v-for="segment in timeline"
                :key="segment.key"
                class="timeline-label"
                :style="{ flex: segment.flex }"
              >
                <span>{{ segment.label }}</span>
                <strong>{{ segment.duration }}</strong>
              </div>
            </div>
          </div>

          <ol class="schedule-rows">
            <li
              v-for="(field, index) in EVENT_SCHEDULE_FIELDS"
              :key="field.key"
              class="schedule-row"
            >
              <label :for="`event-${field.key}`" class="schedule-label">
                <span class="dot" :class="field.tone" aria-hidden="true">{{ index + 1 }}</span>
                {{ field.label }} *
              </label>
              <input
                :id="`event-${field.key}`"
                v-model="form[field.key]"
                class="datetime"
                type="datetime-local"
                :min="field.key === 'startAt' && isStartAtChanged ? minStartAt : undefined"
                :disabled="isScheduleLocked"
                :aria-invalid="isScheduleFieldInvalid(field.key)"
                :aria-describedby="`event-${field.key}-tip`"
                @input="clearScheduleServerError"
              />
              <span :id="`event-${field.key}-tip`" class="tip">{{ field.tip }}</span>
            </li>
          </ol>

          <p v-if="scheduleMessage" class="field-error" role="alert">{{ scheduleMessage }}</p>
        </section>

        <section class="card" aria-labelledby="description-title">
          <div class="description-head">
            <div class="description-text">
              <h2 id="description-title" class="card-heading">설명</h2>
              <label for="event-description" class="counter"
                >구매자가 이벤트 상세에서 보는 안내예요</label
              >
            </div>
            <button
              type="button"
              class="ai-button"
              :disabled="Boolean(titleError) || !form.storeId"
              aria-describedby="ai-note"
              @click="isAiDialogOpen = true"
            >
              <Sparkles :size="18" aria-hidden="true" />
              차차에게 맡기기
            </button>
          </div>
          <textarea id="event-description" v-model="form.description" class="textarea" rows="10" />
          <p id="ai-note" class="counter">
            {{
              titleError || !form.storeId
                ? '상점을 고르고 이벤트 제목을 입력하면 차차가 소개글 초안을 써 드려요.'
                : '차차가 AI로 소개글 초안을 써 드려요. 내용은 꼭 확인해 주세요.'
            }}
          </p>
        </section>

        <BaseAlert v-if="serverError" tone="error">{{ serverError }}</BaseAlert>

        <div class="actions">
          <BaseButton variant="secondary" :disabled="isSubmitting" @click="goToEventManage">
            취소
          </BaseButton>
          <BaseButton type="submit" :loading="isSubmitting">
            {{ isEdit ? '수정 내용 저장' : '이벤트 등록하기' }}
          </BaseButton>
        </div>

        <ImageUrlDialog
          v-model:open="isImageDialogOpen"
          :initial-url="form.imageUrl"
          tone="sky"
          @apply="(url) => (form.imageUrl = url)"
        />
        <AiDescriptionDialog
          v-model:open="isAiDialogOpen"
          :store-id="form.storeId"
          :title="form.title"
          :has-description="Boolean(form.description.trim())"
          @apply="(description) => (form.description = description)"
        />
      </form>
    </div>
  </SellerLayout>
</template>

<style scoped>
.page,
.form {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
}

.stack {
  display: grid;
  justify-items: start;
  gap: var(--space-3);
}

.card {
  padding: var(--space-7);
  border-radius: var(--radius-chunky);
  background: var(--color-white);
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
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

.counter {
  font: var(--font-meta);
  color: var(--color-navy-soft);
}

input,
select,
textarea {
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

.title-input {
  width: 100%;
  height: 68px;
  padding: 0 var(--space-5);
  border-radius: 20px;
  font-size: 26px;
  font-weight: 800;
  letter-spacing: -0.03em;
}

.sub-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2) 10px;
}

.store-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.store-select {
  height: 44px;
  min-width: 180px;
  padding: 0 14px;
  border-radius: 999px;
  font: var(--font-value);
}

.chip-button {
  height: 44px;
  padding: 0 var(--space-4);
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  background: var(--color-sky);
  font: var(--font-action-small);
}

.card-heading.large {
  font-size: 22px;
}

.schedule-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
}

.schedule-status {
  padding: 6px var(--space-3);
  border-radius: 999px;
  border: 2px solid var(--color-red);
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font: var(--font-meta);
  font-weight: 800;
}

.schedule-status.ok {
  border-color: var(--color-green);
  background: var(--color-green);
}

.schedule-guide {
  margin-top: calc(-1 * var(--space-2));
  font: var(--font-description);
  font-size: 14px;
  color: var(--color-navy-soft);
}

.timeline {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.timeline-bar,
.timeline-labels {
  display: flex;
  gap: var(--space-1);
}

.timeline-bar {
  height: 18px;
}

.segment {
  border-radius: var(--space-1);
  transition: flex 0.2s;
}

.segment:first-child {
  border-radius: 999px var(--space-1) var(--space-1) 999px;
}

.segment:last-child {
  border-radius: var(--space-1) 999px 999px var(--space-1);
}

.segment.red {
  background: var(--color-red);
}

.segment.sky {
  background: var(--color-sky);
}

.segment.lime {
  background: var(--color-lime);
}

.timeline-label {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.timeline-label span {
  font-size: 12px;
  font-weight: 700;
}

.timeline-label strong {
  font: var(--font-value);
  font-variant-numeric: tabular-nums;
}

/* 날짜 입력 줄은 여백이 많이 필요 없어 compact 간격과 높이를 쓴다. */
.schedule-rows {
  list-style: none;
  padding: 2px var(--space-4);
  border-radius: 20px;
  background: var(--color-cream);
}

.schedule-row {
  min-height: 52px;
  padding: var(--space-1) 0;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2) var(--space-4);
}

.schedule-row + .schedule-row {
  border-top: 2px solid var(--color-cream-deep);
}

.schedule-label {
  flex: 0 0 160px;
  display: flex;
  align-items: center;
  gap: var(--space-2);
  font: var(--font-value);
}

.dot {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-size: 12px;
  font-weight: 800;
}

.dot.red {
  background: var(--color-red);
}

.dot.sky {
  background: var(--color-sky);
  box-shadow: inset 0 0 0 2px var(--color-navy);
}

.dot.lime {
  background: var(--color-lime);
}

.datetime {
  flex: 0 1 240px;
  min-width: 0;
  height: var(--control-height-compact);
  padding: 0 var(--space-3);
  border-radius: 12px;
  background: var(--color-white);
  font: var(--font-label);
  font-variant-numeric: tabular-nums;
}

/* 잠긴 일정은 흰 입력칸과 구분되게 흐리게 보여 줘서, 안내 팁을 읽기 전에도 바꿀 수 없다는 걸 알 수 있게 한다. */
.datetime:disabled {
  background: var(--color-cream-deep);
  color: var(--color-navy-faint);
  cursor: not-allowed;
}

.tip {
  flex: 1 1 180px;
  font-size: 12px;
  font-weight: 700;
  line-height: 1.45;
  color: var(--color-navy-soft);
}

.description-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
}

.description-text {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}

.ai-button {
  height: 44px;
  padding: 0 18px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  background: var(--color-lime);
  font: var(--font-action-small);
}

.ai-button:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.textarea {
  width: 100%;
  padding: 14px var(--space-4);
  border-radius: var(--radius-input);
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
  justify-content: flex-end;
  gap: var(--space-3);
}
</style>
