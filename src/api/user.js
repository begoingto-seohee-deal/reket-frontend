import client from './client'

// 응답 data: { userId, email, name, phoneNumber }
export function getMyInfo() {
  return client.get('/api/v1/users/me').then((response) => response.data.data)
}

// 이름·전화번호만 바꿀 수 있다. (이메일·비밀번호는 이 API로 변경 불가)
export function updateMyInfo({ name, phoneNumber }) {
  return client
    .patch('/api/v1/users/me', { name, phoneNumber })
    .then((response) => response.data.data)
}

// 회원 탈퇴. 비밀번호를 다시 확인한다. refreshToken을 보내면 이 기기의 Refresh 토큰을 바로 폐기한다.
// 거절: PASSWORD_MISMATCH(400), WITHDRAWAL_STORE_EXISTS·WITHDRAWAL_RESERVED_ALLOCATION·WITHDRAWAL_ACTIVE_WAITLIST(409)
export function withdraw({ password, refreshToken }) {
  return client.delete('/api/v1/users/me', { data: { password, refreshToken } })
}
