// 주문 생성 결과를 "보낸 수량" 기준으로 상품별 확보·미확보 수량으로 정리한다.
// 같은 Idempotency-Key로 다시 보낸 요청의 응답에는 확보된 상품만 오고 requestedQuantity = reservedQuantity라,
// 미확보 수량은 응답이 아니라 보낸 수량과 비교해 계산한다. (회의록 2026-12-22 주문 멱등 재요청 응답 한계)
// 이때 미확보 사유는 알 수 없어 null이다.
export function summarizeReservation(requestedItems, responseItems, productNames = {}) {
  const responseByProduct = new Map((responseItems ?? []).map((item) => [item.productId, item]))

  return requestedItems.map(({ productId, quantity }) => {
    const responseItem = responseByProduct.get(productId)
    const reservedQuantity = responseItem?.reservedQuantity ?? 0
    const unreservedQuantity = Math.max(0, quantity - reservedQuantity)
    return {
      productId,
      productName: responseItem?.productName ?? productNames[productId] ?? `상품 #${productId}`,
      requestedQuantity: quantity,
      reservedQuantity,
      unreservedQuantity,
      unreservedReason: unreservedQuantity > 0 ? (responseItem?.unreservedReason ?? null) : null,
    }
  })
}
