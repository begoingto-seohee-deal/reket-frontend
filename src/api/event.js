import client from './client'

export function getEvent(eventId) {
  return client.get(`/api/v1/events/${eventId}`).then((response) => response.data.data)
}

export function getEventProducts(eventId) {
  return client.get(`/api/v1/events/${eventId}/products`).then((response) => response.data.data)
}

// 응답 data: { content: EventListResponse[], page, size, totalElements, totalPages, hasNext }
// EventListResponse: { eventId, title, imageUrl, startAt, endAt, storeId, storeName, categoryId, categoryName, status }
export function getEvents({ keyword, categoryId, status, page, size } = {}) {
  return client
    .get('/api/v1/events', {
      params: { keyword: keyword || undefined, categoryId, status, page, size },
    })
    .then((response) => response.data.data)
}
