import { ref, watch } from 'vue'
import { defineStore } from 'pinia'
import { getUnreadNotificationCount } from '@/api/notification'
import { NotificationStreamAuthError, openNotificationStream } from '@/api/notificationStream'
import { useAuthStore } from '@/stores/useAuthStore'
import { getAccessToken } from '@/utils/tokenStorage'

// 실시간으로 받은 알림 중 화면(알림 패널)에 넘겨줄 최근 개수
const STREAMED_NOTIFICATION_LIMIT = 50
// 토큰 재발급이 네트워크 오류 등으로 안 됐을 때 구독을 다시 시도하기까지 기다리는 시간
const AUTH_RETRY_DELAY_MS = 30000

// 헤더 알림 배지의 안 읽은 알림 수와 실시간 알림(SSE) 연결. 화면마다 레이아웃이 다시 만들어져도
// 다시 조회하거나 구독이 겹치지 않도록 전역에 둔다.
// - 개수: 로그인·새로고침 때 한 번 조회하고(백엔드 #82), 읽음 응답으로 줄이고, 실시간 알림으로 늘린다.
// - 연결이 끊겼다 다시 붙으면 그사이 바뀐 상태를 맞추려고 개수를 서버에서 다시 받는다.
// - 로그아웃하면 연결을 끊고 모두 비운다.
export const useNotificationStore = defineStore('notification', () => {
  const authStore = useAuthStore()
  // null: 아직 모름(조회 전이거나 실패). 배지를 그리지 않는다.
  const unreadCount = ref(null)
  // 실시간으로 받은 알림(최신이 앞). 알림 패널이 열려 있으면 목록 맨 위에 넣는다.
  const streamedNotifications = ref([])
  let loadPromise = null
  // 로그아웃할 때마다 바뀐다. 조회 중에 로그아웃·재로그인하면 이전 사용자의 응답을 버린다.
  let session = 0

  function loadUnreadCount({ force = false } = {}) {
    if (loadPromise) return loadPromise
    if (!force && unreadCount.value !== null) return Promise.resolve()
    const requestSession = session
    loadPromise = getUnreadNotificationCount()
      .then(({ count }) => {
        if (requestSession === session && authStore.isLoggedIn) unreadCount.value = count
      })
      .catch(() => {
        // 배지는 안내용이라 조회에 실패하면 그대로 두고, 다음에 다시 부를 때 재시도한다.
      })
      .finally(() => {
        loadPromise = null
      })
    return loadPromise
  }

  // 서버가 읽음 처리한 만큼만 줄인다. 0 아래로는 내려가지 않는다.
  function decreaseUnreadCount(amount) {
    if (unreadCount.value === null || amount <= 0) return
    unreadCount.value = Math.max(0, unreadCount.value - amount)
  }

  // 개수를 다시 받는 중이면 그 결과에 이번 알림이 들어 있을 수 있어 더하지 않는다(재연결 직후 놓친 알림 재전송 등).
  // 서버가 개수를 센 뒤에 생긴 알림이면 1건이 빠질 수 있지만, 더하면 재전송 알림을 두 번 세게 된다.
  // 빠진 1건은 다음 재연결·새로고침 때 서버 개수로 맞춰지므로 중복보다 누락 쪽을 택한다. (PR #41 리뷰)
  function increaseUnreadCount() {
    if (unreadCount.value === null || loadPromise) return
    unreadCount.value += 1
  }

  // --- 실시간 알림(SSE, 백엔드 #69) ---
  let streamController = null
  let lastEventId = null
  let hasConnected = false
  // 401이면 토큰을 재발급하고 한 번만 다시 연결한다. 연결에 성공하면 다시 쓸 수 있다.
  let hasRetriedAuth = false
  let authRetryTimerId = null
  const receivedIds = new Set()

  function handleStreamNotification(notification) {
    // 다시 연결하며 이미 받은 알림이 다시 올 수 있다.
    if (receivedIds.has(notification.notificationId)) return
    receivedIds.add(notification.notificationId)
    streamedNotifications.value = [notification, ...streamedNotifications.value].slice(
      0,
      STREAMED_NOTIFICATION_LIMIT,
    )
    if (!notification.read) increaseUnreadCount()
  }

  function handleConnected() {
    hasRetriedAuth = false
    // 처음 연결이 아니면(재연결, 숨겼던 탭 복귀) 끊긴 사이 읽음·새 알림이 있었을 수 있어 개수를 다시 받는다.
    if (hasConnected) loadUnreadCount({ force: true })
    hasConnected = true
  }

  // 이미 연결 중이면 아무것도 하지 않는다. 같은 구독이 겹쳐 생기지 않게 한다.
  function startStream() {
    if (streamController || !authStore.isLoggedIn) return
    const controller = new AbortController()
    const requestSession = session
    streamController = controller

    openNotificationStream({
      signal: controller.signal,
      lastEventId,
      onEventId: (id) => {
        lastEventId = id
      },
      onConnected: handleConnected,
      onNotification: handleStreamNotification,
    }).catch(async (error) => {
      // 로그아웃 등으로 이미 멈췄거나 다른 연결로 바뀌었으면 손대지 않는다.
      if (streamController !== controller) return
      streamController = null
      if (!(error instanceof NotificationStreamAuthError) || hasRetriedAuth) return
      // 공통 Axios 요청을 하나 보내면 인터셉터가 Access 토큰을 재발급한다. 재발급이 401이면 세션 만료로 로그아웃된다.
      const tokenBeforeReissue = getAccessToken()
      await loadUnreadCount({ force: true })
      if (requestSession !== session || !authStore.isLoggedIn) return
      if (getAccessToken() !== tokenBeforeReissue) {
        // 새 토큰으로 한 번만 다시 연결한다. 그래도 401이면 멈춘다.
        hasRetriedAuth = true
        startStream()
        return
      }
      // 네트워크 오류 등으로 재발급이 안 됐으면 기회를 쓰지 않고 잠시 뒤 다시 시도한다. 조용히 멈추지 않게 한다. (PR #41 리뷰)
      authRetryTimerId = setTimeout(() => {
        authRetryTimerId = null
        if (requestSession === session) startStream()
      }, AUTH_RETRY_DELAY_MS)
    })
  }

  function stopStream() {
    clearTimeout(authRetryTimerId)
    authRetryTimerId = null
    streamController?.abort()
    streamController = null
    lastEventId = null
    hasConnected = false
    hasRetriedAuth = false
    receivedIds.clear()
    streamedNotifications.value = []
  }

  // 로그아웃(세션 만료 포함)하면 연결을 끊고, 다음 사용자에게 이전 개수·알림이 보이지 않게 비운다.
  watch(
    () => authStore.isLoggedIn,
    (isLoggedIn) => {
      if (isLoggedIn) return
      session += 1
      stopStream()
      unreadCount.value = null
      loadPromise = null
    },
  )

  return {
    unreadCount,
    streamedNotifications,
    loadUnreadCount,
    decreaseUnreadCount,
    startStream,
  }
})
