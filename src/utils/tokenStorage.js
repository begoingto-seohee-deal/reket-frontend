// Refresh 토큰은 추후 HttpOnly 쿠키로 바뀔 수 있어, 저장 방식을 이 파일에만 모아둔다.
const ACCESS_TOKEN_KEY = 'reket.accessToken'
const REFRESH_TOKEN_KEY = 'reket.refreshToken'

export function getAccessToken() {
  return localStorage.getItem(ACCESS_TOKEN_KEY)
}

export function getRefreshToken() {
  return localStorage.getItem(REFRESH_TOKEN_KEY)
}

export function saveTokens({ accessToken, refreshToken }) {
  localStorage.setItem(ACCESS_TOKEN_KEY, accessToken)
  localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken)
}

export function clearTokens() {
  localStorage.removeItem(ACCESS_TOKEN_KEY)
  localStorage.removeItem(REFRESH_TOKEN_KEY)
}

export function hasRefreshToken() {
  return Boolean(getRefreshToken())
}
