import { computed, toValue } from 'vue'
import { parseServerDateTime, useServerClock } from '@/composables/useServerClock'

const MS_PER_SECOND = 1000
const MS_PER_MINUTE = 60 * MS_PER_SECOND
const MS_PER_HOUR = 60 * MS_PER_MINUTE
const MS_PER_DAY = 24 * MS_PER_HOUR

/**
 * 목표 시각(서버 LocalDateTime)까지 남은 시간을 서버 기준 시각으로 계산한다.
 * 사용자 안내용이며, 판매 상태(OPEN/UPCOMING/CLOSED) 판단은 서버 응답을 따른다.
 */
export function useCountdown(target) {
  const { now } = useServerClock()

  const remainingMs = computed(() => {
    const value = toValue(target)
    if (!value) return 0
    const targetTime = parseServerDateTime(value)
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
