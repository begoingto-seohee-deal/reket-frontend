<script setup>
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { ArrowUp, X } from 'lucide-vue-next'
import { analyzeEventSales } from '@/api/ai'
import chachaPink from '@/assets/images/chacha-pink.png'
import { getApiErrorCode, getApiErrorMessage } from '@/utils/apiError'
import { parseSalesAnswer } from '@/utils/salesAnswer'

const QUESTION_MAX_LENGTH = 200
const EXAMPLE_QUESTIONS = [
  '어떤 상품이 잘 팔렸어?',
  '안 팔린 상품은 뭐가 달라?',
  '다음엔 뭘 바꾸면 좋을까?',
]

const props = defineProps({
  eventId: {
    type: Number,
    required: true,
  },
})

const isOpen = ref(false)
const question = ref('')
// { id, type: 'question' | 'answer' | 'error', text, answer }. 화면을 떠나면 사라진다.
const messages = ref([])
const isAnalyzing = ref(false)
const openButton = ref(null)
const questionInput = ref(null)
const messageList = ref(null)

let nextMessageId = 0
// 다른 이벤트로 옮기거나 화면을 떠나면 늘린다. 그 전에 보낸 요청의 응답은 버린다.
let latestRequestId = 0

watch(
  () => props.eventId,
  () => {
    latestRequestId += 1
    isAnalyzing.value = false
    question.value = ''
    messages.value = []
  },
)
onBeforeUnmount(() => {
  latestRequestId += 1
})

async function open() {
  isOpen.value = true
  await nextTick()
  questionInput.value?.focus()
  scrollToEnd()
}

// 창만 닫는다. 대화는 남고, 기다리던 답도 계속 받는다.
async function close() {
  isOpen.value = false
  await nextTick()
  openButton.value?.focus()
}

function scrollToEnd() {
  if (messageList.value) messageList.value.scrollTop = messageList.value.scrollHeight
}

async function addMessage(message) {
  nextMessageId += 1
  messages.value.push({ id: nextMessageId, ...message })
  await nextTick()
  scrollToEnd()
}

function getErrorMessage(error) {
  // 503 공통 문구는 재시도를 안내하지만, AI가 꺼져 있을 때는 다시 눌러도 같으므로 서버 안내를 그대로 보여준다.
  if (getApiErrorCode(error) === 'AI_NOT_CONFIGURED') return error.response.data.message
  return getApiErrorMessage(error)
}

async function ask(text) {
  const askedQuestion = text.trim()
  if (!askedQuestion || isAnalyzing.value) return
  latestRequestId += 1
  const requestId = latestRequestId
  isAnalyzing.value = true
  question.value = ''
  addMessage({ type: 'question', text: askedQuestion })
  try {
    const { analysis } = await analyzeEventSales(props.eventId, askedQuestion)
    if (requestId !== latestRequestId) return
    isAnalyzing.value = false
    addMessage({ type: 'answer', answer: parseSalesAnswer(analysis) })
  } catch (error) {
    if (requestId !== latestRequestId) return
    isAnalyzing.value = false
    // 다시 보내기 쉽게 질문을 입력칸에 돌려놓는다. 그사이 새로 쓴 글이 있으면 건드리지 않는다.
    if (!question.value) question.value = askedQuestion
    addMessage({ type: 'error', text: getErrorMessage(error) })
  }
}

// 한글을 조합하는 중의 Enter는 글자를 확정하는 키다. 마지막 글자가 빠진 채 보내지 않게 막는다.
function handleEnter(event) {
  if (event.isComposing) event.preventDefault()
}
</script>

<template>
  <Teleport to="body">
    <button
      v-show="!isOpen"
      ref="openButton"
      type="button"
      class="open-button"
      aria-haspopup="dialog"
      @click="open"
    >
      <img :src="chachaPink" alt="" />
      차차에게 물어보기
    </button>

    <!-- 판매 현황을 보면서 물어볼 수 있게 화면을 막지 않는 창으로 띄운다. -->
    <section
      v-if="isOpen"
      class="chat"
      role="dialog"
      aria-labelledby="ai-chat-title"
      @keydown.esc="close"
    >
      <header class="chat-head">
        <img :src="chachaPink" alt="" />
        <div>
          <h2 id="ai-chat-title" class="card-title">차차에게 물어보기</h2>
          <p class="note">이 이벤트의 판매 데이터를 보고 답해요</p>
        </div>
        <button type="button" class="close-button" aria-label="채팅 닫기" @click="close">
          <X :size="20" aria-hidden="true" />
        </button>
      </header>

      <div
        ref="messageList"
        class="messages"
        role="log"
        aria-live="polite"
        aria-label="대화"
        tabindex="0"
      >
        <p class="bubble answer">
          안녕하세요, 차차예요! 이 이벤트의 판매에 대해 궁금한 걸 물어보세요.
        </p>
        <template v-for="message in messages" :key="message.id">
          <div v-if="message.type === 'answer'" class="bubble answer">
            <p class="summary">{{ message.answer.summary }}</p>
            <ul v-if="message.answer.points.length" class="points">
              <li v-for="(point, index) in message.answer.points" :key="index">{{ point }}</li>
            </ul>
            <p v-if="message.answer.suggestion" class="suggestion">
              <strong>해볼 일</strong>
              {{ message.answer.suggestion }}
            </p>
          </div>
          <p v-else class="bubble" :class="message.type === 'error' ? 'failure' : 'question'">
            {{ message.text }}
          </p>
        </template>
        <p v-if="isAnalyzing" class="bubble answer waiting">판매 데이터를 살펴보고 있어요…</p>
      </div>

      <div class="examples" role="group" aria-label="예시 질문">
        <button
          v-for="example in EXAMPLE_QUESTIONS"
          :key="example"
          type="button"
          class="example"
          :disabled="isAnalyzing"
          @click="ask(example)"
        >
          {{ example }}
        </button>
      </div>

      <form class="ask" @submit.prevent="ask(question)">
        <input
          ref="questionInput"
          v-model="question"
          type="text"
          aria-label="질문"
          placeholder="궁금한 걸 물어보세요"
          autocomplete="off"
          :maxlength="QUESTION_MAX_LENGTH"
          @keydown.enter="handleEnter"
        />
        <button
          type="submit"
          class="send-button"
          aria-label="보내기"
          :disabled="isAnalyzing || !question.trim()"
        >
          <ArrowUp :size="20" aria-hidden="true" />
        </button>
      </form>
      <p class="note foot">앞 질문은 기억하지 못해요. AI의 답은 틀릴 수 있어요.</p>
    </section>
  </Teleport>
</template>

<style scoped>
.open-button,
.chat {
  position: fixed;
  right: var(--space-6);
  bottom: var(--space-6);
  z-index: 20;
  box-shadow: 0 8px 28px rgba(12, 26, 77, 0.18);
}

.open-button {
  height: var(--control-height-large);
  padding: 0 var(--space-5) 0 var(--space-4);
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  background: var(--color-lime);
  color: var(--color-navy);
  font: var(--font-action);
}

.open-button img {
  width: 32px;
}

.chat {
  width: min(380px, calc(100vw - 32px));
  height: min(600px, calc(100dvh - 48px));
  border-radius: var(--radius-chunky);
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-5);
  background: var(--color-white);
  color: var(--color-navy);
}

.chat-head {
  display: flex;
  align-items: center;
  gap: var(--space-3);
}

.chat-head img {
  width: 40px;
}

.close-button {
  width: var(--control-height-compact);
  height: var(--control-height-compact);
  margin-left: auto;
  border-radius: 50%;
  display: grid;
  place-items: center;
}

.close-button:hover {
  background: var(--color-cream);
}

.messages {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  scrollbar-width: thin;
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.bubble {
  max-width: 88%;
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-card);
  font: var(--font-body);
  line-height: var(--leading-prose);
  white-space: pre-line;
  overflow-wrap: anywhere;
}

.bubble.answer {
  align-self: flex-start;
  background: var(--color-sky);
}

.bubble.question {
  align-self: flex-end;
  background: var(--color-navy);
  color: var(--color-white);
}

.bubble.failure {
  align-self: flex-start;
  background: var(--color-red);
}

.waiting {
  color: var(--color-navy-soft);
}

.summary {
  font-weight: 700;
}

.points {
  margin-top: var(--space-2);
  padding-left: var(--space-4);
}

.suggestion {
  margin-top: var(--space-3);
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-small);
  background: var(--color-white);
}

.suggestion strong {
  display: block;
  font: var(--font-label);
  color: var(--color-navy-soft);
}

.examples {
  display: flex;
  flex-wrap: wrap;
  flex-shrink: 0;
  gap: var(--space-2);
}

.example {
  height: var(--control-height-compact);
  padding: 0 var(--space-3);
  border-radius: 999px;
  background: var(--color-cream);
  font: var(--font-label);
}

.example:disabled,
.send-button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.ask {
  display: flex;
  gap: var(--space-2);
}

.ask input {
  flex: 1;
  min-width: 0;
  height: var(--control-height);
  padding: 0 var(--space-4);
  border: none;
  border-radius: var(--radius-input);
  background: var(--color-cream);
  font: var(--font-body);
}

.send-button {
  width: var(--control-height);
  height: var(--control-height);
  border-radius: 50%;
  display: grid;
  place-items: center;
  flex-shrink: 0;
  background: var(--color-red);
}

.note {
  font: var(--font-meta);
  color: var(--color-navy-soft);
}

.foot {
  text-align: center;
}

@media (max-width: 640px) {
  .open-button,
  .chat {
    right: var(--space-4);
    bottom: var(--space-4);
  }
}
</style>
