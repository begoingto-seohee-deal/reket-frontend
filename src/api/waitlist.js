import client from './client'

// 품절 등으로 원하는 수량을 확보하지 못한 상품에 대기를 신청한다. 수량은 판매 가능 수량보다 많고 잔여 한도 이하여야 한다.
// 같은 Idempotency-Key로 다시 보내면 처음 결과를 돌려준다(새 신청 201, 재요청 200).
// 503 SERVICE_UNAVAILABLE이면 client.js가 같은 키로 최대 2회 자동 재시도한다.
// 응답 data: WaitlistResponse
export function applyWaitlist({ productId, quantity }, idempotencyKey) {
  return client
    .post(
      '/api/v1/waitlists',
      { productId, quantity },
      { headers: { 'Idempotency-Key': idempotencyKey }, retryOnServiceUnavailable: true },
    )
    .then((response) => response.data.data)
}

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
