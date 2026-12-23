import dayjs from 'dayjs'

export const EVENT_TITLE_MAX_LENGTH = 150

// 백엔드는 판매 시작 10분 전부터 일정 수정·이벤트 삭제를 막고(EVENT_UPDATE_RESTRICTED·EVENT_DELETE_RESTRICTED),
// 새 판매 시작 시각도 지금부터 10분 뒤 이후여야 한다(INVALID_EVENT_START_AT).
export const EVENT_SCHEDULE_LOCK_MINUTES = 10

const MS_PER_MINUTE = 60 * 1000
const MINUTES_PER_HOUR = 60
const MINUTES_PER_DAY = 24 * MINUTES_PER_HOUR

// 판매 이벤트의 네 시각. 순서대로 입력받고 타임라인 구간 색과 짝을 맞춘다.
export const EVENT_SCHEDULE_FIELDS = [
  { key: 'startAt', label: '판매 시작', tip: '선착순 구매와 대기 신청이 열려요', tone: 'red' },
  { key: 'endAt', label: '판매 종료', tip: '새 구매와 대기 신청이 닫혀요', tone: 'red' },
  {
    key: 'cancelDeadlineAt',
    label: '주문 취소 마감',
    tip: '확정 주문을 취소할 수 있는 마지막 시각',
    tone: 'sky',
  },
  {
    key: 'allocationEndAt',
    label: '재배정 마감',
    tip: '취소 재고를 대기자에게 새로 배정하는 마지막 시각',
    tone: 'lime',
  },
]

/**
 * 백엔드 규칙(시작 < 종료 ≤ 취소 마감 ≤ 재배정 마감)과 같은 순서 검사를 한다.
 * 입력 중 안내용이며, 최종 판단은 서버의 INVALID_EVENT_PERIOD 응답을 따른다.
 * 문제가 없으면 null, 있으면 { field, kind: 'missing' | 'order', message }를 돌려준다.
 */
export function validateEventSchedule(schedule) {
  const missingField = EVENT_SCHEDULE_FIELDS.find(({ key }) => !schedule[key])
  if (missingField) {
    return {
      field: missingField.key,
      kind: 'missing',
      message: `${missingField.label} 시각을 입력해 주세요.`,
    }
  }

  const start = dayjs(schedule.startAt)
  const end = dayjs(schedule.endAt)
  const cancelDeadline = dayjs(schedule.cancelDeadlineAt)
  const allocationEnd = dayjs(schedule.allocationEndAt)

  if (!start.isBefore(end)) {
    return { field: 'endAt', kind: 'order', message: '판매 종료는 판매 시작보다 늦어야 해요.' }
  }
  if (end.isAfter(cancelDeadline)) {
    return {
      field: 'cancelDeadlineAt',
      kind: 'order',
      message: '주문 취소 마감은 판매 종료와 같거나 늦어야 해요.',
    }
  }
  if (cancelDeadline.isAfter(allocationEnd)) {
    return {
      field: 'allocationEndAt',
      kind: 'order',
      message: '재배정 마감은 주문 취소 마감과 같거나 늦어야 해요.',
    }
  }
  return null
}

// 순서가 맞는 일정의 구간별 길이(ms). 순서가 틀리거나 비어 있으면 null이다.
export function getSchedulePhases(schedule) {
  if (validateEventSchedule(schedule)) return null
  const start = dayjs(schedule.startAt)
  const end = dayjs(schedule.endAt)
  const cancelDeadline = dayjs(schedule.cancelDeadlineAt)
  const allocationEnd = dayjs(schedule.allocationEndAt)
  return {
    sale: end.diff(start),
    cancel: cancelDeadline.diff(end),
    allocation: allocationEnd.diff(cancelDeadline),
  }
}

// 구간 길이를 "7일 18시간", "2시간 30분"처럼 보여준다.
export function formatDuration(milliseconds) {
  if (milliseconds === 0) return '같은 시각'
  const totalMinutes = Math.round(milliseconds / MS_PER_MINUTE)
  const days = Math.floor(totalMinutes / MINUTES_PER_DAY)
  const hours = Math.floor((totalMinutes % MINUTES_PER_DAY) / MINUTES_PER_HOUR)
  const minutes = totalMinutes % MINUTES_PER_HOUR
  return [days && `${days}일`, hours && `${hours}시간`, minutes && `${minutes}분`]
    .filter(Boolean)
    .join(' ')
}

// datetime-local 입력값(2026-12-17T00:00)을 서버 LocalDateTime 형식으로 바꾼다.
export function toServerDateTime(value) {
  return dayjs(value).format('YYYY-MM-DDTHH:mm:ss')
}

// 서버 LocalDateTime(2026-12-17T00:00:00.123)을 datetime-local 입력값(2026-12-17T00:00)으로 바꾼다.
// 둘 다 서버 시간대 기준의 벽시계 시각이라 시간대 변환 없이 분 단위까지만 남긴다.
export function toInputDateTime(value) {
  return value ? dayjs(value).format('YYYY-MM-DDTHH:mm') : ''
}
