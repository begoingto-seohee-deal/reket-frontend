import client from './client'

// 최신순(createdAt 내림차순). page는 1부터.
// 응답 data: { content: NotificationResponse[], page, size, totalElements, totalPages, hasNext }
// NotificationResponse: { notificationId, type, title, content, targetUrl, allocationId, read, readAt, createdAt }
export function getMyNotifications({ page, size } = {}) {
  return client
    .get('/api/v1/users/me/notifications', { params: { page, size } })
    .then((response) => response.data.data)
}

// 이미 읽은 알림이면 처음 읽은 시각을 그대로 돌려준다. 응답 data: NotificationResponse
export function readNotification(notificationId) {
  return client
    .patch(`/api/v1/notifications/${notificationId}/read`)
    .then((response) => response.data.data)
}

// 응답 data: { readCount } — 이번 요청으로 새로 읽음 처리된 수
export function readAllNotifications() {
  return client
    .patch('/api/v1/users/me/notifications/read-all')
    .then((response) => response.data.data)
}

// 헤더 배지용 안 읽은 알림 수. 응답 data: { count }
export function getUnreadNotificationCount() {
  return client
    .get('/api/v1/users/me/notifications/unread-count')
    .then((response) => response.data.data)
}
