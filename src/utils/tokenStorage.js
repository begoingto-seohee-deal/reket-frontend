// Refresh 토큰은 추후 HttpOnly 쿠키로 바뀔 수 있어, 저장 방식을 이 파일에만 모아둔다.
const ACCESS_TOKEN_KEY = 'reket.accessToken'
const REFRESH_TOKEN_KEY = 'reket.refreshToken'
const REFRESH_EXPIRES_AT_KEY = 'reket.refreshExpiresAt'
const MS_PER_SECOND = 1000

export function getAccessToken() {
  return localStorage.getItem(ACCESS_TOKEN_KEY)
}

export function getRefreshToken() {
  return localStorage.getItem(REFRESH_TOKEN_KEY)
}

// refreshExpiresIn: Refresh 토큰 유효 기간(초). 로그인·재발급 응답에 모두 포함된다.
export function saveTokens({ accessToken, refreshToken, refreshExpiresIn }) {
  localStorage.setItem(ACCESS_TOKEN_KEY, accessToken)
  localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken)
  localStorage.setItem(REFRESH_EXPIRES_AT_KEY, Date.now() + refreshExpiresIn * MS_PER_SECOND)
}

export function clearTokens() {
  localStorage.removeItem(ACCESS_TOKEN_KEY)
  localStorage.removeItem(REFRESH_TOKEN_KEY)
  localStorage.removeItem(REFRESH_EXPIRES_AT_KEY)
}

// 만료 토큰이 남아 있을 때 로그인 상태로 보이지 않게 하는 화면용 판단이며, 실제 유효성은 서버가 검증한다.
// 만료 시각 기록이 없는 토큰은 만료 여부를 알 수 없으므로 만료된 것으로 본다.
export function hasUnexpiredRefreshToken() {
  const expiresAt = Number(localStorage.getItem(REFRESH_EXPIRES_AT_KEY))
  return Boolean(getRefreshToken()) && Date.now() < expiresAt
}
