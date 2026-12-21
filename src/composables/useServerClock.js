import { onScopeDispose, readonly, ref } from 'vue'
import dayjs from 'dayjs'
import utc from 'dayjs/plugin/utc'
import timezone from 'dayjs/plugin/timezone'
import { getServerTime } from '@/api/time'

dayjs.extend(utc)
dayjs.extend(timezone)

const TICK_INTERVAL_MS = 1000
// 서버 응답 전이나 조회 실패 시 사용할 기본 시간대 (서버 LocalDateTime의 기준)
const DEFAULT_SERVER_ZONE = 'Asia/Seoul'

// 서버 시각 - 브라우저 시각. 기기 시계가 틀려도 카운트다운이 서버 기준으로 흐르게 한다.
const offsetMs = ref(0)
const serverZone = ref(DEFAULT_SERVER_ZONE)
const now = ref(Date.now())

let subscriberCount = 0
let tickTimerId = null
let syncPromise = null
let hasSynced = false

function tick() {
  now.value = Date.now() + offsetMs.value
}

export function syncServerTime() {
  if (syncPromise) return syncPromise
  syncPromise = (async () => {
    const requestedAt = Date.now()
    try {
      const { epochMillis, zone } = await getServerTime()
      const respondedAt = Date.now()
      // 왕복 시간의 절반을 응답 지연으로 보고, 서버가 응답한 시점을 요청과 응답의 중간으로 추정한다.
      offsetMs.value = epochMillis - (requestedAt + respondedAt) / 2
      if (zone) serverZone.value = zone
      hasSynced = true
      tick()
    } catch {
      // 보정에 실패하면 브라우저 시계로 안내한다. 판매 상태는 어차피 서버 응답을 따른다.
    } finally {
      syncPromise = null
    }
  })()
  return syncPromise
}

// 절전 후 돌아오면 기기 시계가 바뀌었을 수 있어 다시 보정한다.
function handleVisibilityChange() {
  if (document.visibilityState === 'visible') syncServerTime()
}

function start() {
  tick()
  tickTimerId = setInterval(tick, TICK_INTERVAL_MS)
  document.addEventListener('visibilitychange', handleVisibilityChange)
  if (!hasSynced) syncServerTime()
}

function stop() {
  clearInterval(tickTimerId)
  tickTimerId = null
  document.removeEventListener('visibilitychange', handleVisibilityChange)
}

// 서버 LocalDateTime(시간대 없음)을 서버 시간대 기준의 시각으로 해석한다.
export function parseServerDateTime(value) {
  return dayjs.tz(value, serverZone.value)
}

/**
 * 서버 시각으로 보정한 현재 시각(1초마다 갱신)을 제공한다.
 * 구독자가 있는 동안 타이머 하나와 서버 시각 조회 한 번을 공유한다.
 * 화면 표시용이며, 구매·대기 신청 가능 여부는 서버가 판단한다.
 */
export function useServerClock() {
  subscriberCount += 1
  if (subscriberCount === 1) start()

  onScopeDispose(() => {
    subscriberCount -= 1
    if (subscriberCount === 0) stop()
  })

  return { now: readonly(now), serverZone: readonly(serverZone) }
}
