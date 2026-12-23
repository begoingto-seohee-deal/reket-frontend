import client from './client'

// 응답 data: { content: AllocationResponse[], page, size, totalElements, totalPages, hasNext }
// AllocationResponse: { allocationId, waitlistId, productId, quantity, status, allocatedAt, expiresAt, resolvedAt }
export function getMyAllocations({ status, page, size } = {}) {
  return client
    .get('/api/v1/users/me/allocations', { params: { status, page, size } })
    .then((response) => response.data.data)
}

// 확정·거절은 상태 기반으로 한 번만 성공한다(재요청은 409 ALLOCATION_NOT_RESERVED). Idempotency-Key를 보내지 않는다.
// 응답 data: { allocation: AllocationResponse, orderId } — orderId는 확정으로 생긴 WAITLIST 주문
export function confirmAllocation(allocationId) {
  return client
    .post(`/api/v1/allocations/${allocationId}/confirm`)
    .then((response) => response.data.data)
}

// 응답 data: AllocationResponse
export function rejectAllocation(allocationId) {
  return client
    .post(`/api/v1/allocations/${allocationId}/reject`)
    .then((response) => response.data.data)
}
