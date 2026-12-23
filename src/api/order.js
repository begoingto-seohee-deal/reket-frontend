import client from './client'

// 요청: items [{ productId, quantity }] (1개 이상, 같은 상품 중복 불가, 수량 1 이상), 헤더 Idempotency-Key(1~100자) 필수
// 응답 data: { orderId, status, reservedAt, expiresAt, totalPrice,
//   items: [{ productId, productName, unitPrice, requestedQuantity, reservedQuantity, unreservedQuantity, unreservedReason }] }
// - 201: 한 개 이상 확보해 주문을 만들었다. 확보 시간은 10분이다.
// - 200 + orderId null: 하나도 확보하지 못해 주문을 만들지 않았다. items에 상품별 미확보 수량과 사유가 있다.
// - 200: 같은 키로 다시 요청하면 처음 만든 주문을 돌려준다. 이때 items는 확보된 상품만 담기므로
//   미확보 수량은 보낸 수량과 비교해 계산한다. (회의록 2026-12-22)
// 에러: 400 INVALID_INPUT·IDEMPOTENCY_KEY_REQUIRED·DUPLICATE_ORDER_ITEM·INVALID_ORDER_ITEM,
//   404 EVENT_NOT_FOUND·PRODUCT_NOT_FOUND, 409 EVENT_NOT_ON_SALE·IDEMPOTENCY_KEY_CONFLICT,
//   503 SERVICE_UNAVAILABLE(접속 대기열 입장 확인 실패. client.js가 같은 키로 최대 2회 자동 재시도)
export function createOrder(eventId, items, idempotencyKey) {
  return client
    .post(
      `/api/v1/events/${eventId}/orders`,
      { items },
      { headers: { 'Idempotency-Key': idempotencyKey }, retryOnServiceUnavailable: true },
    )
    .then((response) => response.data.data)
}

// 응답 data: { content: OrderSummary[], page, size, totalElements, totalPages, hasNext }
// OrderSummary: { orderId, eventId, eventTitle, orderType, status, totalPrice, itemCount, reservedAt, expiresAt, confirmedAt, cancelledAt }
// 최신순. expiresAt이 지난 RESERVED 주문은 스케줄러 처리 전이라도 EXPIRED로 온다.
export function getMyOrders({ status, page, size } = {}) {
  return client
    .get('/api/v1/orders', { params: { status, page, size } })
    .then((response) => response.data.data)
}

// 응답 data: { orderId, eventId, eventTitle, orderType, status, totalPrice, reservedAt, expiresAt, confirmedAt, cancelledAt,
//   cancelDeadlineAt, items: [{ orderItemId, productId, productName, unitPrice, quantity }] }
// 에러: 403 ORDER_ACCESS_DENIED, 404 ORDER_NOT_FOUND
export function getOrder(orderId) {
  return client.get(`/api/v1/orders/${orderId}`).then((response) => response.data.data)
}

// 응답 data: 주문 상세(status CONFIRMED). 이미 확정된 주문은 같은 결과를 돌려준다.
// 에러: 409 ORDER_EXPIRED(expiresAt 정각 이후)·INVALID_ORDER_STATUS(취소된 주문)
export function confirmOrder(orderId) {
  return client.post(`/api/v1/orders/${orderId}/confirm`).then((response) => response.data.data)
}

// 응답 data: 주문 상세(status CANCELLED). 이미 취소된 주문은 같은 결과를 돌려준다.
// RESERVED는 만료 전, CONFIRMED는 cancelDeadlineAt 정각 전까지 취소할 수 있다.
// 에러: 409 CANCEL_DEADLINE_PASSED·ORDER_EXPIRED
export function cancelOrder(orderId) {
  return client.post(`/api/v1/orders/${orderId}/cancel`).then((response) => response.data.data)
}

// 판매자용 이벤트 주문 목록. 상점 소유자만 조회하고 구매자 정보는 없다. 최신순 (백엔드 #93)
// status: RESERVED·CONFIRMED·CANCELLED·EXPIRED, 없으면 전체. page 1부터, size 1~100
// 응답 data: { content: SellerOrder[], page, size, totalElements, totalPages, hasNext }
// SellerOrder: { orderId, orderType, status, totalPrice, reservedAt, expiresAt, confirmedAt, cancelledAt,
//   items: [{ orderItemId, productId, productName, unitPrice, quantity }] }
// 대기 배정 주문의 reservedAt은 배정받은 시각. 만료 시각이 지난 RESERVED는 EXPIRED로 온다.
// 에러: 400 INVALID_INPUT, 403 STORE_ACCESS_DENIED, 404 EVENT_NOT_FOUND
export function getEventOrders(eventId, { status, page, size } = {}) {
  return client
    .get(`/api/v1/events/${eventId}/orders`, { params: { status, page, size } })
    .then((response) => response.data.data)
}
