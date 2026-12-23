import client from './client'

// 판매 이벤트 접속 대기열(백엔드 5.7). 모두 로그인 필요. 사용자 기준이라 여러 탭에서 불러도 자리는 하나다.
// 응답 data: { status, rank, waitingCount, admittedUntil }
// - WAITING: rank(1이면 다음 차례), waitingCount(전체 대기 인원), admittedUntil은 null
// - ADMITTED: admittedUntil(이 시각 전까지 주문 가능), rank·waitingCount는 null

// 줄 서기. 여러 번 보내도 처음 순번을 유지해 항상 200이다. 에러: 409 ADMISSION_NOT_ON_SALE
export function enterQueue(eventId) {
  return client.post(`/api/v1/events/${eventId}/queue`).then((response) => response.data.data)
}

// 내 상태. 이 조회가 "아직 기다리는 중"이라는 신호라, 대기 중에는 몇 초마다 부른다(90초 넘게 없으면 이탈로 본다).
// 에러: 404 ADMISSION_NOT_ENTERED(줄에도 입장 목록에도 없음. 다시 줄을 서야 함)
export function getMyQueueStatus(eventId) {
  return client.get(`/api/v1/events/${eventId}/queue/me`).then((response) => response.data.data)
}

// 줄에서 나가기 / 입장 반납. 줄에 없어도 204.
export function leaveQueue(eventId) {
  return client.delete(`/api/v1/events/${eventId}/queue/me`)
}
