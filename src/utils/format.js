import dayjs from 'dayjs'

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']

// 서버 LocalDateTime(예: 2026-12-24T18:00:00)을 "12.24 (목) 18:00" 형식으로 보여준다.
export function formatEventDateTime(value) {
  const date = dayjs(value)
  if (!date.isValid()) return ''
  return `${date.format('MM.DD')} (${WEEKDAYS[date.day()]}) ${date.format('HH:mm')}`
}

// 서버 LocalDateTime을 "2026.12.17" 형식으로 보여준다.
export function formatDate(value) {
  const date = dayjs(value)
  return date.isValid() ? date.format('YYYY.MM.DD') : ''
}

// 금액을 "9,000원" 형식으로 보여준다.
export function formatPrice(value) {
  return `${Number(value ?? 0).toLocaleString('ko-KR')}원`
}

const pad = (value) => String(value).padStart(2, '0')

// 남은 시간을 "1일 05:59:59" 또는 "05:59:59" 형식으로 보여준다.
export function formatRemainingTime({ days, hours, minutes, seconds }) {
  const time = `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`
  return days > 0 ? `${days}일 ${time}` : time
}

export function padTimeUnit(value) {
  return pad(value)
}
