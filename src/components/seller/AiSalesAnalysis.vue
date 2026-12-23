<script setup>
import { onBeforeUnmount, ref, watch } from 'vue'
import { analyzeEventSales } from '@/api/ai'
import chachaPink from '@/assets/images/chacha-pink.png'
import BaseAlert from '@/components/common/BaseAlert.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import { getApiErrorCode, getApiErrorMessage } from '@/utils/apiError'

const QUESTION_MAX_LENGTH = 200
const EXAMPLE_QUESTIONS = [
  '어떤 상품이 잘 팔렸어?',
  '안 팔린 상품은 뭐가 달라?',
  '다음 판매 때 뭘 바꾸면 좋을까?',
]

const props = defineProps({
  eventId: {
    type: Number,
    required: true,
  },
})

const question = ref('')
// 답변 위에 어떤 질문의 답인지 함께 보여준다. { question, analysis }
const answer = ref(null)
const errorMessage = ref('')
const isAnalyzing = ref(false)

// 다른 이벤트로 옮기거나 화면을 떠나면 늘린다. 그 전에 보낸 요청의 응답은 버린다.
let latestRequestId = 0

watch(
  () => props.eventId,
  () => {
    latestRequestId += 1
    isAnalyzing.value = false
    question.value = ''
    answer.value = null
    errorMessage.value = ''
  },
)
onBeforeUnmount(() => {
  latestRequestId += 1
})

function getErrorMessage(error) {
  // 503 공통 문구는 재시도를 안내하지만, AI가 꺼져 있을 때는 다시 눌러도 같으므로 서버 안내를 그대로 보여준다.
  if (getApiErrorCode(error) === 'AI_NOT_CONFIGURED') return error.response.data.message
  return getApiErrorMessage(error)
}

async function ask() {
  const askedQuestion = question.value.trim()
  if (!askedQuestion || isAnalyzing.value) return
  latestRequestId += 1
  const requestId = latestRequestId
  isAnalyzing.value = true
  errorMessage.value = ''
  try {
    const { analysis } = await analyzeEventSales(props.eventId, askedQuestion)
    if (requestId === latestRequestId) answer.value = { question: askedQuestion, analysis }
  } catch (error) {
    // 새 질문이 실패해도 앞서 받은 답은 그대로 둔다.
    if (requestId === latestRequestId) errorMessage.value = getErrorMessage(error)
  } finally {
    if (requestId === latestRequestId) isAnalyzing.value = false
  }
}

function askExample(example) {
  question.value = example
  ask()
}
</script>

<template>
  <section class="analysis" aria-labelledby="ai-analysis-title">
    <div class="head">
      <img :src="chachaPink" alt="" class="chacha" />
      <div class="head-text">
        <h2 id="ai-analysis-title" class="card-heading">차차에게 물어보기</h2>
        <p class="text-description">지금까지의 판매 데이터를 보고 AI가 답해 드려요.</p>
      </div>
    </div>

    <div class="examples" role="group" aria-label="예시 질문">
      <button
        v-for="example in EXAMPLE_QUESTIONS"
        :key="example"
        type="button"
        class="example"
        :disabled="isAnalyzing"
        @click="askExample(example)"
      >
        {{ example }}
      </button>
    </div>

    <form class="ask" @submit.prevent="ask">
      <div class="question">
        <BaseInput
          v-model="question"
          label="질문"
          placeholder="예: 왜 이 상품만 안 팔렸어?"
          :maxlength="QUESTION_MAX_LENGTH"
          :disabled="isAnalyzing"
        />
      </div>
      <BaseButton type="submit" class="submit" :loading="isAnalyzing" :disabled="!question.trim()">
        {{ isAnalyzing ? '살펴보는 중' : '물어보기' }}
      </BaseButton>
    </form>

    <BaseAlert v-if="errorMessage" tone="error">{{ errorMessage }}</BaseAlert>

    <div aria-live="polite">
      <div v-if="answer" class="answer" :class="{ refreshing: isAnalyzing }">
        <h3 class="answer-question">{{ answer.question }}</h3>
        <p class="answer-text">{{ answer.analysis }}</p>
        <p class="note">AI의 답은 틀릴 수 있어요. 정확한 숫자는 판매 현황에서 확인해 주세요.</p>
      </div>
    </div>
  </section>
</template>

<style scoped>
.analysis {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.head {
  display: flex;
  align-items: center;
  gap: var(--space-3);
}

.chacha {
  width: 48px;
  flex-shrink: 0;
}

.head-text {
  display: grid;
  gap: var(--space-1);
}

.examples {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.example {
  min-height: var(--control-height-compact);
  padding: 0 var(--space-4);
  border-radius: 999px;
  background: var(--color-sky);
  font: var(--font-action-small);
}

.example:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.ask {
  display: flex;
  align-items: flex-end;
  gap: var(--space-3);
}

.question {
  flex: 1;
  min-width: 0;
}

.submit {
  height: var(--control-height);
  flex-shrink: 0;
}

.answer {
  padding: var(--space-5);
  border-radius: var(--radius-card);
  display: grid;
  gap: var(--space-3);
  background: var(--color-sky);
}

.answer.refreshing {
  opacity: 0.6;
}

.answer-question {
  font: var(--font-value);
  overflow-wrap: anywhere;
}

.answer-text {
  font: var(--font-body);
  line-height: var(--leading-prose);
  white-space: pre-line;
  overflow-wrap: anywhere;
}

.note {
  font: var(--font-meta);
  color: var(--color-navy-soft);
}

@media (max-width: 640px) {
  .ask {
    flex-direction: column;
    align-items: stretch;
  }
}
</style>
