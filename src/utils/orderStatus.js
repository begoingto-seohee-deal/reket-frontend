// 주문 상태·유형·미확보 사유 값은 API(OrderStatus, OrderType enum)를 따르고, 여기서는 화면 표시 문구만 정의한다.
export const ORDER_STATUS = Object.freeze({
  RESERVED: 'RESERVED',
  CONFIRMED: 'CONFIRMED',
  CANCELLED: 'CANCELLED',
  EXPIRED: 'EXPIRED',
})

export const ORDER_STATUS_TABS = [
  ORDER_STATUS.RESERVED,
  ORDER_STATUS.CONFIRMED,
  ORDER_STATUS.CANCELLED,
  ORDER_STATUS.EXPIRED,
]

export const ORDER_STATUS_LABEL = Object.freeze({
  [ORDER_STATUS.RESERVED]: '확보 중',
  [ORDER_STATUS.CONFIRMED]: '구매 확정',
  [ORDER_STATUS.CANCELLED]: '취소',
  [ORDER_STATUS.EXPIRED]: '시간 만료',
})

export const ORDER_TYPE_LABEL = Object.freeze({
  FIRST_COME: '선착순',
  WAITLIST: '대기 배정',
})

export const UNRESERVED_REASON_LABEL = Object.freeze({
  SOLD_OUT: '재고 부족',
  LIMIT_EXCEEDED: '구매 한도 초과',
})

// 확정·취소 사이에 서버 상태가 바뀌어 거절된 경우. 안내 후 주문을 다시 조회한다.
export const ORDER_STALE_ERROR_CODES = [
  'ORDER_EXPIRED',
  'INVALID_ORDER_STATUS',
  'CANCEL_DEADLINE_PASSED',
]

export function isOrderStatus(value) {
  return ORDER_STATUS_TABS.includes(value)
}
