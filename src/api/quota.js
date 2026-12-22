import client from './client'

// 응답 data: [{ productId, purchaseLimit, confirmedQuantity, heldQuantity, waitingQuantity, remainingQuantity }] (productId 오름차순)
// remainingQuantity = purchaseLimit - (확정 + 임시 확보 + 미배정 대기), 0 미만이면 0. (POL-LMT-002~003)
// 수량 선택 안내용이며, 최종 한도 검증은 주문·대기 신청 때 서버가 다시 한다.
export function getMyQuotas(eventId) {
  return client.get(`/api/v1/events/${eventId}/quotas/me`).then((response) => response.data.data)
}
