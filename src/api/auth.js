import client from './client'

// 응답 data: { userId, email, name, phoneNumber }
export function signup({ email, password, name, phoneNumber }) {
  return client
    .post('/api/v1/auth/signup', { email, password, name, phoneNumber })
    .then((response) => response.data.data)
}

// 응답 data: { accessToken, tokenType, expiresIn, refreshToken, refreshExpiresIn }
export function login({ email, password }) {
  return client
    .post('/api/v1/auth/login', { email, password }, { skipAuthRefresh: true })
    .then((response) => response.data.data)
}

// 만료된 Access 토큰으로 재발급하면 Refresh 토큰이 교체돼 정작 로그아웃할 토큰이 서버에 남으므로 재발급하지 않는다.
export function logout(refreshToken) {
  return client.post('/api/v1/auth/logout', { refreshToken }, { skipAuthRefresh: true })
}
