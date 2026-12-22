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
