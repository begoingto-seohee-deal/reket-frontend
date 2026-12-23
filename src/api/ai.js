import client from './client'

// AI 응답은 몇 초 걸려 기본 제한 시간(10초)을 넘을 수 있다. 서버의 AI 대기 시간(30초)보다 길게 잡아
// 서버가 알려 주는 실패 안내를 먼저 받는다.
const AI_TIMEOUT_MS = 40000

// 이벤트 소개글 초안을 만든다. 저장하지 않으며, 이벤트 등록·수정 API로 저장해야 반영된다.
// 요청: { storeId, title, keywords(선택, 200자 이하), tone: 'FRIENDLY' | 'CLEAN' | 'EMOTIONAL' }
// 응답 data: { description }
// 에러: 400 INVALID_INPUT, 403 STORE_ACCESS_DENIED, 404 STORE_NOT_FOUND, 429 AI_DAILY_LIMIT_EXCEEDED,
//   502 AI_GENERATION_FAILED, 503 AI_NOT_CONFIGURED
// 호출마다 비용이 들어 자동으로 다시 보내지 않는다.
export function generateEventDescription(payload) {
  return client
    .post('/api/v1/ai/event-descriptions', payload, { timeout: AI_TIMEOUT_MS })
    .then((response) => response.data.data)
}

// 이벤트의 판매 데이터를 근거로 질문에 답한다. 이벤트를 가진 판매자만 쓸 수 있고, 횟수는 소개글과 함께 센다.
// 요청: { question(200자 이하) }, 응답 data: { analysis }
// 에러: 400 INVALID_INPUT, 403 STORE_ACCESS_DENIED, 404 EVENT_NOT_FOUND, 429 AI_DAILY_LIMIT_EXCEEDED,
//   502 AI_GENERATION_FAILED, 503 AI_NOT_CONFIGURED
export function analyzeEventSales(eventId, question) {
  return client
    .post(`/api/v1/events/${eventId}/ai/analysis`, { question }, { timeout: AI_TIMEOUT_MS })
    .then((response) => response.data.data)
}
