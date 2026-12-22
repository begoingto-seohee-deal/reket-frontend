import client from './client'

export function getEvent(eventId) {
  return client.get(`/api/v1/events/${eventId}`).then((response) => response.data.data)
}

export function getEventProducts(eventId) {
  return client.get(`/api/v1/events/${eventId}/products`).then((response) => response.data.data)
}

// 응답 data: { content: EventListResponse[], page, size, totalElements, totalPages, hasNext }
// EventListResponse: { eventId, title, imageUrl, startAt, endAt, storeId, storeName, categoryId, categoryName, status }
// sort: 'startAt'이면 시작 시각 오름차순, 없으면 생성 최신순 (백엔드 #36)
export function getEvents({ keyword, categoryId, storeId, status, sort, page, size } = {}) {
  return client
    .get('/api/v1/events', {
      params: { keyword: keyword || undefined, categoryId, storeId, status, sort, page, size },
    })
    .then((response) => response.data.data)
}

// 요청: { storeId, title, description, imageUrl, startAt, endAt, cancelDeadlineAt, allocationEndAt }
// 응답 data: 생성된 이벤트 ID
// 에러: 400 INVALID_INPUT·INVALID_EVENT_PERIOD, 403 STORE_ACCESS_DENIED, 404 STORE_NOT_FOUND
export function createEvent(payload) {
  return client.post('/api/v1/events', payload).then((response) => response.data.data)
}
