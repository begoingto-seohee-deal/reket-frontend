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

// 요청: 바꿀 항목만 보낸다. { title, description, imageUrl, startAt, endAt, cancelDeadlineAt, allocationEndAt }
// 일정 항목이 하나라도 있으면 판매 시작 10분 전까지만 수정할 수 있다. 제목·설명·이미지는 언제든 수정할 수 있다.
// 응답 data: 수정된 이벤트 상세
// 에러: 400 EMPTY_EVENT_UPDATE·INVALID_EVENT_START_AT·INVALID_EVENT_PERIOD, 403 STORE_ACCESS_DENIED,
//   404 EVENT_NOT_FOUND, 409 EVENT_UPDATE_RESTRICTED
export function updateEvent(eventId, payload) {
  return client.patch(`/api/v1/events/${eventId}`, payload).then((response) => response.data.data)
}

// 판매 시작 10분 전까지만 삭제할 수 있다. 응답 data: null
// 에러: 403 STORE_ACCESS_DENIED, 404 EVENT_NOT_FOUND, 409 EVENT_DELETE_RESTRICTED
export function deleteEvent(eventId) {
  return client.delete(`/api/v1/events/${eventId}`)
}

// 상점 소유자만 조회한다. 상품 ID 오름차순, 삭제한 상품 제외, 상품이 없으면 빈 배열 (백엔드 #87)
// 응답 data: [{ productId, name, totalStock, availableStock, holdStock, confirmedStock, pendingStock }]
// totalStock은 나머지 네 값의 합. holdStock은 확정 전 주문과 확정 전 대기 배정, pendingStock은 대기자에게 갈 배정 보류.
// 에러: 403 STORE_ACCESS_DENIED, 404 EVENT_NOT_FOUND
export function getEventProductStocks(eventId) {
  return client
    .get(`/api/v1/events/${eventId}/products/stocks`)
    .then((response) => response.data.data)
}
