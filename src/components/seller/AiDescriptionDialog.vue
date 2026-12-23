<script setup>
import { computed, onBeforeUnmount, ref, useId, watch } from 'vue'
import { generateEventDescription } from '@/api/ai'
import BaseAlert from '@/components/common/BaseAlert.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import BaseModal from '@/components/common/BaseModal.vue'
import { getApiErrorCode, getApiErrorMessage } from '@/utils/apiError'

const KEYWORDS_MAX_LENGTH = 200
const TONES = [
  { value: 'FRIENDLY', label: '친근하게' },
  { value: 'CLEAN', label: '깔끔하게' },
  { value: 'EMOTIONAL', label: '감성적으로' },
]

const open = defineModel('open', { type: Boolean, default: false })

const props = defineProps({
  storeId: {
    type: Number,
    default: null,
  },
  title: {
    type: String,
    default: '',
  },
  // 이미 작성한 설명이 있으면 적용할 때 바뀐다는 것을 미리 알린다.
  hasDescription: {
    type: Boolean,
    default: false,
  },
})

const emit = defineEmits(['apply'])

const toneName = useId()
const keywords = ref('')
const tone = ref(TONES[0].value)
const draft = ref('')
const errorMessage = ref('')
const isGenerating = ref(false)

// 창을 닫거나 다시 생성하면 늘린다. 그 전에 보낸 요청의 응답은 버린다.
let latestRequestId = 0

const generateLabel = computed(() => {
  if (isGenerating.value) return '차차가 쓰는 중이에요'
  return draft.value ? '다시 생성' : '소개글 생성'
})

// 제목이나 상점이 바뀌었을 수 있어 열 때마다 이전 초안은 비우고, 고른 말투와 키워드는 남긴다.
watch(open, () => {
  latestRequestId += 1
  isGenerating.value = false
  draft.value = ''
  errorMessage.value = ''
})
onBeforeUnmount(() => {
  latestRequestId += 1
})

function getErrorMessage(error) {
  // 503 공통 문구는 재시도를 안내하지만, AI가 꺼져 있을 때는 다시 눌러도 같으므로 서버 안내를 그대로 보여준다.
  if (getApiErrorCode(error) === 'AI_NOT_CONFIGURED') return error.response.data.message
  return getApiErrorMessage(error)
}

async function generate() {
  if (isGenerating.value) return
  latestRequestId += 1
  const requestId = latestRequestId
  isGenerating.value = true
  errorMessage.value = ''
  try {
    const { description } = await generateEventDescription({
      storeId: props.storeId,
      title: props.title.trim(),
      keywords: keywords.value.trim() || null,
      tone: tone.value,
    })
    if (requestId === latestRequestId) draft.value = description
  } catch (error) {
    // 다시 생성이 실패해도 앞서 받은 초안은 그대로 둔다.
    if (requestId === latestRequestId) errorMessage.value = getErrorMessage(error)
  } finally {
    if (requestId === latestRequestId) isGenerating.value = false
  }
}

// 한글을 조합하는 중의 Enter는 글자를 확정하는 키다. 이때 보내면 마지막 글자가 빠진 채 하루 횟수를 쓴다.
function handleEnter(event) {
  if (!event.isComposing) generate()
}

function close() {
  open.value = false
}

function apply() {
  emit('apply', draft.value)
  close()
}
</script>

<template>
  <BaseModal :open="open" title="차차에게 맡기기" @close="close">
    <div class="stack">
      <p class="guide">
        <strong class="event-title">{{ title }}</strong> 소개글을 써 드려요. 초안을 확인하고 고쳐 쓸
        수 있어요.
      </p>

      <BaseInput
        v-model="keywords"
        label="키워드 (선택)"
        placeholder="예: 버터쿠키, 선물 포장"
        :maxlength="KEYWORDS_MAX_LENGTH"
        :disabled="isGenerating"
        @keydown.enter.prevent="handleEnter"
      />

      <fieldset class="tones" :disabled="isGenerating">
        <legend>말투</legend>
        <label v-for="option in TONES" :key="option.value" class="tone">
          <input v-model="tone" type="radio" :name="toneName" :value="option.value" />
          <span>{{ option.label }}</span>
        </label>
      </fieldset>

      <BaseButton
        :variant="draft ? 'secondary' : 'primary'"
        :loading="isGenerating"
        block
        @click="generate"
      >
        {{ generateLabel }}
      </BaseButton>

      <BaseAlert v-if="errorMessage" tone="error">{{ errorMessage }}</BaseAlert>

      <div aria-live="polite">
        <div v-if="draft" class="draft">
          <h3 class="draft-title">차차의 초안</h3>
          <p class="draft-text" role="region" tabindex="0" aria-label="차차의 초안">{{ draft }}</p>
        </div>
      </div>
      <p v-if="draft" class="note">
        <template v-if="hasDescription">사용하면 지금 작성한 설명이 이 문구로 바뀌어요. </template>
        이벤트를 저장해야 구매자에게 보여요.
      </p>
    </div>

    <template #actions>
      <BaseButton variant="secondary" @click="close">닫기</BaseButton>
      <BaseButton v-if="draft" :disabled="isGenerating" @click="apply">이 문구 사용하기</BaseButton>
    </template>
  </BaseModal>
</template>

<style scoped>
/* 모달 본문은 설명용 옅은 글자색이라, 버튼과 입력한 글자가 흐려지지 않게 기본 글자색으로 되돌린다. */
.stack {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  color: var(--color-navy);
}

.guide,
.note {
  color: var(--color-navy-soft);
}

.event-title {
  color: var(--color-navy);
}

.tones {
  min-width: 0;
  padding: 0;
  border: none;
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.tones legend {
  margin-bottom: var(--space-2);
  padding: 0;
  font: var(--font-label);
}

.tone {
  position: relative;
  cursor: pointer;
}

/* 키보드로 고를 수 있게 라디오를 없애지 않고 글자 뒤에 겹쳐 둔다. */
.tone input {
  position: absolute;
  inset: 0;
  opacity: 0;
  cursor: inherit;
}

.tone span {
  height: var(--control-height-compact);
  padding: 0 var(--space-4);
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  background: var(--color-cream);
  font: var(--font-action-small);
}

.tone input:checked + span {
  background: var(--color-green);
}

.tone input:focus-visible + span {
  outline: 3px solid var(--color-lime);
  outline-offset: 2px;
}

.tones:disabled .tone {
  cursor: not-allowed;
}

.draft {
  padding: var(--space-4);
  border-radius: var(--radius-input);
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  background: var(--color-sky);
}

.draft-title {
  font: var(--font-label);
}

/* 초안이 길어도 "이 문구 사용하기" 버튼이 화면 밖으로 밀리지 않게 초안 안에서만 스크롤한다. */
.draft-text {
  max-height: 24vh;
  padding-right: var(--space-2);
  overflow-y: auto;
  font: var(--font-body);
  line-height: var(--leading-prose);
  white-space: pre-line;
  overflow-wrap: anywhere;
}

.note {
  font: var(--font-meta);
}
</style>
