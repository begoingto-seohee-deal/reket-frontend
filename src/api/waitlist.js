import client from './client'

// 응답 data: { content: WaitlistResponse[], page, size, totalElements, totalPages, hasNext }
// WaitlistResponse: { waitlistId, productId, queueSequence, requestedQuantity, remainingQuantity, status, currentRank, createdAt }
export function getMyWaitlists({ status, page, size } = {}) {
  return client
    .get('/api/v1/users/me/waitlists', { params: { status, page, size } })
    .then((response) => response.data.data)
}

// quantity는 "변경 후" 미배정 수량이다. 1 이상, 현재 미배정 수량보다 작아야 하며 순번은 유지된다.
export function decreaseWaitlistQuantity(waitlistId, quantity) {
  return client
    .patch(`/api/v1/waitlists/${waitlistId}`, { quantity })
    .then((response) => response.data.data)
}

export function cancelWaitlist(waitlistId) {
  return client.delete(`/api/v1/waitlists/${waitlistId}`)
}
