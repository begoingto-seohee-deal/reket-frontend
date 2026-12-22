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
