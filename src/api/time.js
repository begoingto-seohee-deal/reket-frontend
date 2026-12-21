import client from './client'

// 응답 data: { epochMillis, zone } — 화면 표시용 서버 기준 시각 (백엔드 #26)
// 공개 API이고 실패해도 브라우저 시계로 대신하므로, 401이어도 토큰 재발급·로그인 이동을 하지 않는다.
export function getServerTime() {
  return client
    .get('/api/v1/time', { skipAuthRefresh: true })
    .then((response) => response.data.data)
}
