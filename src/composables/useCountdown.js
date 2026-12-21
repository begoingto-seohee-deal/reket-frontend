import { computed, onScopeDispose, ref, toValue } from 'vue'
import dayjs from 'dayjs'

const TICK_INTERVAL_MS = 1000
const MS_PER_SECOND = 1000
const MS_PER_MINUTE = 60 * MS_PER_SECOND
const MS_PER_HOUR = 60 * MS_PER_MINUTE
const MS_PER_DAY = 24 * MS_PER_HOUR

// 카드마다 타이머를 만들지 않도록, 구독자가 있는 동안 하나의 1초 타이머를 공유한다.
const now = ref(Date.now())
let subscriberCount = 0
let tickTimerId = null

function subscribe() {
  subscriberCount += 1
  if (subscriberCount === 1) {
    now.value = Date.now()
    tickTimerId = setInterval(() => {
      now.value = Date.now()
    }, TICK_INTERVAL_MS)
  }
}

function unsubscribe() {
  subscriberCount -= 1
  if (subscriberCount === 0) {
    clearInterval(tickTimerId)
    tickTimerId = null
  }
}

/**
 * 목표 시각까지 남은 시간을 계산한다.
 * 서버 시각 API가 없어 브라우저 시계를 쓰므로 사용자 안내용으로만 사용하고,
 * 판매 상태(OPEN/UPCOMING/CLOSED) 판단은 서버 응답을 따른다.
 */
export function useCountdown(target) {
  subscribe()
  onScopeDispose(unsubscribe)

  const remainingMs = computed(() => {
    const targetTime = dayjs(toValue(target))
    if (!targetTime.isValid()) return 0
    return Math.max(0, targetTime.valueOf() - now.value)
  })

  const parts = computed(() => {
    const ms = remainingMs.value
    return {
      days: Math.floor(ms / MS_PER_DAY),
      hours: Math.floor((ms % MS_PER_DAY) / MS_PER_HOUR),
      minutes: Math.floor((ms % MS_PER_HOUR) / MS_PER_MINUTE),
      seconds: Math.floor((ms % MS_PER_MINUTE) / MS_PER_SECOND),
    }
  })

  const isFinished = computed(() => remainingMs.value === 0)

  return { remainingMs, parts, isFinished }
}
