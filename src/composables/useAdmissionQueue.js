import { computed, onScopeDispose, ref, toValue, watch } from 'vue'
import { enterQueue, getMyQueueStatus, leaveQueue } from '@/api/admission'
import { useCountdown } from '@/composables/useCountdown'
import { ADMISSION_STATUS } from '@/utils/admissionStatus'
import { getApiErrorCode } from '@/utils/apiError'

// 대기 중 순번 조회 간격. 이 조회가 서버에 "아직 기다리는 중"이라는 신호다(90초 넘게 없으면 이탈로 본다).
const POLL_INTERVAL_MS = 3000
const ERROR_CODE_NOT_ENTERED = 'ADMISSION_NOT_ENTERED'

/**
 * 판매 이벤트 접속 대기열 상태. 순번·입장 여부·입장 만료는 서버 응답을 따르고,
 * 남은 입장 시간은 서버 시각 기준 안내용이다. (백엔드 5.7, WBS 6.27)
 * - 줄 서기(enter)는 부르는 쪽이 사용자 동작(구매하기)으로만 한다.
 * - 대기 중이면 3초마다 내 상태를 조회하고, 입장하면 조회를 멈춘다.
 * - 화면을 벗어나면 조회만 멈추고 줄에서 나가지는 않는다. 새로고침해도 서버 상태로 이어서 기다린다.
 */
export function useAdmissionQueue(eventId) {
  // null: 줄에도 입장 목록에도 없음
  const status = ref(null)
  const rank = ref(null)
  const waitingCount = ref(null)
  const admittedUntil = ref(null)
  const isLeaving = ref(false)
  // 대기 중 순번 조회가 실패했을 때의 안내. 조회는 계속한다.
  const pollErrorMessage = ref('')
  // 기다리는 동안 줄에서 빠졌는지(오래 조회하지 않아 이탈 처리됨). 다시 줄을 서야 한다.
  const wasDropped = ref(false)
  // 입장했지만 주문하지 않은 채 입장 시간이 지났는지. 다시 줄을 서야 한다.
  const wasAdmissionExpired = ref(false)

  let pollTimerId = null
  // 이벤트가 바뀌거나 상태를 비우면 늘린다. 그 전에 보낸 요청의 응답은 버린다.
  let generation = 0

  const isWaiting = computed(() => status.value === ADMISSION_STATUS.WAITING)
  const isAdmitted = computed(() => status.value === ADMISSION_STATUS.ADMITTED)
  // rank는 내 앞 사람 수 + 1이다.
  const aheadCount = computed(() => (rank.value == null ? null : Math.max(0, rank.value - 1)))

  function stopPolling() {
    clearTimeout(pollTimerId)
    pollTimerId = null
  }

  function schedulePoll() {
    stopPolling()
    pollTimerId = setTimeout(() => {
      pollTimerId = null
      refreshStatus()
    }, POLL_INTERVAL_MS)
  }

  function clearState() {
    stopPolling()
    status.value = null
    rank.value = null
    waitingCount.value = null
    admittedUntil.value = null
    pollErrorMessage.value = ''
  }

  function apply(result) {
    status.value = result.status
    rank.value = result.rank ?? null
    waitingCount.value = result.waitingCount ?? null
    admittedUntil.value = result.admittedUntil ?? null
    pollErrorMessage.value = ''
    if (result.status === ADMISSION_STATUS.WAITING) schedulePoll()
    else stopPolling()
  }

  // 줄 서기. 바로 입장할 수도 있다. 실패하면 오류를 그대로 던져 부르는 쪽이 안내한다(409 ADMISSION_NOT_ON_SALE 등).
  async function enter() {
    const requestGeneration = generation
    wasDropped.value = false
    wasAdmissionExpired.value = false
    const result = await enterQueue(toValue(eventId))
    if (requestGeneration !== generation) return null
    apply(result)
    return result.status
  }

  // 서버의 내 상태로 맞춘다. 화면을 다시 열었을 때(새로고침 등) 이어서 기다리는 데도 쓴다.
  async function refreshStatus() {
    const requestGeneration = generation
    const wasWaiting = isWaiting.value
    const wasAdmitted = isAdmitted.value
    try {
      const result = await getMyQueueStatus(toValue(eventId))
      if (requestGeneration !== generation) return
      apply(result)
    } catch (error) {
      if (requestGeneration !== generation) return
      if (getApiErrorCode(error) === ERROR_CODE_NOT_ENTERED) {
        clearState()
        wasDropped.value = wasWaiting
        wasAdmissionExpired.value = wasAdmitted
        return
      }
      // 일시적인 실패면 기다리던 자리를 지키도록 계속 조회한다.
      if (wasWaiting) {
        pollErrorMessage.value = '순번을 확인하지 못했어요. 잠시 뒤 다시 확인할게요.'
        schedulePoll()
      }
    }
  }

  // 대기를 그만두거나 입장을 반납한다. 요청이 실패해도 조회를 멈추므로 서버가 곧 이탈로 처리한다.
  async function leave() {
    isLeaving.value = true
    // 나가는 동안 예약된 조회가 시작돼 그 응답이 늦게 오면 다시 대기 상태가 되므로 먼저 멈춘다. (PR #62 리뷰)
    stopPolling()
    generation += 1
    try {
      await leaveQueue(toValue(eventId))
    } catch {
      // 조회를 멈추면 90초 뒤 서버가 이탈로 처리하므로 화면은 그대로 나간 상태로 둔다.
    } finally {
      clearState()
      wasDropped.value = false
      wasAdmissionExpired.value = false
      isLeaving.value = false
    }
  }

  // 주문이 403 ADMISSION_REQUIRED로 거절되면 입장이 끝난 것이므로 상태를 비운다.
  function markNotAdmitted() {
    generation += 1
    clearState()
  }

  function reset() {
    generation += 1
    clearState()
    wasDropped.value = false
    wasAdmissionExpired.value = false
  }

  // 입장 만료 시각이 지나면 서버 상태로 확인한다(만료면 404로 비워진다).
  const { parts: admittedRemainingParts, isFinished: isAdmissionTimeOver } =
    useCountdown(admittedUntil)
  watch(
    () => isAdmitted.value && isAdmissionTimeOver.value,
    (isExpired) => {
      if (isExpired) refreshStatus()
    },
  )

  // 숨긴 탭은 타이머가 느려진다. 다시 보이면 바로 확인해 순번을 최신으로 맞추고 자리를 지킨다.
  function handleVisibilityChange() {
    if (document.visibilityState === 'visible' && isWaiting.value) refreshStatus()
  }
  document.addEventListener('visibilitychange', handleVisibilityChange)

  watch(() => toValue(eventId), reset)

  onScopeDispose(() => {
    // 화면을 떠난 뒤 도착한 응답(조회·줄 서기)은 버린다. 남기면 조회가 다시 시작되거나 주문까지 이어진다. (PR #62 리뷰)
    generation += 1
    stopPolling()
    document.removeEventListener('visibilitychange', handleVisibilityChange)
  })

  return {
    status,
    rank,
    aheadCount,
    waitingCount,
    admittedUntil,
    admittedRemainingParts,
    isWaiting,
    isAdmitted,
    isLeaving,
    pollErrorMessage,
    wasDropped,
    wasAdmissionExpired,
    enter,
    refreshStatus,
    leave,
    markNotAdmitted,
    reset,
  }
}
