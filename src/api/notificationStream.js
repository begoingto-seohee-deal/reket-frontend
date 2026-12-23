import { EventStreamContentType, fetchEventSource } from '@microsoft/fetch-event-source'
import { getAccessToken } from '@/utils/tokenStorage'

const STREAM_URL = '/api/v1/users/me/notifications/stream'
const EVENT_CONNECTED = 'connected'
const EVENT_NOTIFICATION = 'notification'
const RETRY_BASE_DELAY_MS = 1000
const RETRY_MAX_DELAY_MS = 30000
const HTTP_UNAUTHORIZED = 401
const HTTP_TOO_MANY_REQUESTS = 429

// Access 토큰이 만료돼 거절됨. 부르는 쪽이 토큰을 재발급한 뒤 새로 연결한다.
export class NotificationStreamAuthError extends Error {}
// 다시 연결해도 소용없는 거절(404 등). 연결을 멈춘다.
export class NotificationStreamFatalError extends Error {}

/**
 * 실시간 알림(SSE) 구독. 브라우저 기본 EventSource는 Authorization 헤더를 못 보내서 fetch 기반으로 연결한다. (백엔드 #69)
 * - 이벤트: "connected"(연결 직후), "notification"(id = notificationId, data = NotificationResponse)
 * - 끊기면 점점 늘어나는 간격으로 다시 연결하고, 마지막으로 받은 id를 Last-Event-ID로 보내 놓친 알림을 먼저 받는다.
 * - 서버는 30분마다 연결을 닫으므로 정상 종료도 다시 연결한다.
 * - 탭이 숨겨지면 연결을 닫고 다시 보이면 연결한다(라이브러리 기본 동작).
 * signal로 중단하거나 인증·치명 오류가 나면 끝난다(NotificationStream*Error로 reject).
 */
export function openNotificationStream({
  signal,
  lastEventId,
  onConnected,
  onNotification,
  onEventId,
}) {
  let retryCount = 0
  const headers = { Authorization: `Bearer ${getAccessToken()}` }
  // 라이브러리가 받은 id를 소문자 키(last-event-id)로 덮어쓴다. 키를 맞추지 않으면 두 값이 함께 보내진다.
  if (lastEventId) headers['last-event-id'] = String(lastEventId)

  return fetchEventSource(STREAM_URL, {
    signal,
    headers,
    async onopen(response) {
      const contentType = response.headers.get('content-type') ?? ''
      if (response.ok && contentType.startsWith(EventStreamContentType)) {
        retryCount = 0
        return
      }
      if (response.status === HTTP_UNAUTHORIZED) throw new NotificationStreamAuthError()
      const isClientError = response.status >= 400 && response.status < 500
      if (isClientError && response.status !== HTTP_TOO_MANY_REQUESTS) {
        throw new NotificationStreamFatalError(`알림 구독 거절: ${response.status}`)
      }
      throw new Error(`알림 구독 실패: ${response.status}`)
    },
    onmessage(message) {
      if (message.id) onEventId?.(message.id)
      if (message.event === EVENT_CONNECTED) onConnected?.()
      else if (message.event === EVENT_NOTIFICATION) onNotification?.(JSON.parse(message.data))
    },
    onclose() {
      // 서버가 정상 종료해도(30분 제한) 다시 연결하도록 오류로 넘긴다.
      throw new Error('알림 구독이 끊겼어요')
    },
    onerror(error) {
      if (error instanceof NotificationStreamAuthError) throw error
      if (error instanceof NotificationStreamFatalError) throw error
      const delay = Math.min(RETRY_MAX_DELAY_MS, RETRY_BASE_DELAY_MS * 2 ** retryCount)
      retryCount += 1
      return delay
    },
  })
}
