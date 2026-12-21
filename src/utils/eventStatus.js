// 판매 상태 값은 API(EventStatus enum)를 따르고, 여기서는 화면 표시 문구만 정의한다.
export const EVENT_STATUS = Object.freeze({
  OPEN: 'OPEN',
  UPCOMING: 'UPCOMING',
  CLOSED: 'CLOSED',
})

export const EVENT_STATUS_TABS = [EVENT_STATUS.OPEN, EVENT_STATUS.UPCOMING, EVENT_STATUS.CLOSED]

export const EVENT_STATUS_LABEL = Object.freeze({
  [EVENT_STATUS.OPEN]: '진행 중',
  [EVENT_STATUS.UPCOMING]: '오픈 예정',
  [EVENT_STATUS.CLOSED]: '판매 종료',
})

export function isEventStatus(value) {
  return EVENT_STATUS_TABS.includes(value)
}
