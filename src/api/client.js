import axios from 'axios'
import { clearTokens, getAccessToken, getRefreshToken, saveTokens } from '@/utils/tokenStorage'

const REISSUE_URL = '/api/v1/auth/reissue'
const ERROR_CODE_UNAUTHORIZED = 'UNAUTHORIZED'

// 개발 중에는 Vite proxy(/api → 백엔드)를 쓰므로 baseURL을 비워 같은 origin으로 요청한다.
const client = axios.create({
  baseURL: '',
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
})

// api 계층이 store·router를 직접 import하면 순환 참조가 생기므로, 세션 만료 처리는 main.js에서 주입받는다.
let sessionExpiredHandler = () => {}

export function setSessionExpiredHandler(handler) {
  sessionExpiredHandler = handler
}

// Refresh 토큰은 한 번 쓰면 폐기되므로(rotation), 동시에 여러 요청이 401을 받아도 재발급은 한 번만 보낸다.
let reissuePromise = null

function requestReissue() {
  if (!reissuePromise) {
    reissuePromise = client
      .post(REISSUE_URL, { refreshToken: getRefreshToken() }, { skipAuthRefresh: true })
      .then((response) => {
        saveTokens(response.data.data)
        return response.data.data.accessToken
      })
      .finally(() => {
        reissuePromise = null
      })
  }
  return reissuePromise
}

function isAccessTokenExpired(error) {
  return error.response?.status === 401 && error.response.data?.code === ERROR_CODE_UNAUTHORIZED
}

// 재발급 실패 중 401(INVALID_REFRESH_TOKEN 등)만 세션 만료로 본다. 503·네트워크 오류는 토큰을 지우지 않는다.
function isSessionExpired(reissueError) {
  return reissueError.response?.status === 401
}

client.interceptors.request.use((config) => {
  const accessToken = getAccessToken()
  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`
  }
  return config
})

client.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config

    if (
      !originalRequest ||
      originalRequest.skipAuthRefresh ||
      originalRequest.hasRetriedAfterReissue ||
      !isAccessTokenExpired(error)
    ) {
      return Promise.reject(error)
    }

    if (!getRefreshToken()) {
      clearTokens()
      sessionExpiredHandler()
      return Promise.reject(error)
    }

    // 401 UNAUTHORIZED는 보안 필터에서 거부된 것이라 서버 로직이 실행되지 않았으므로, 주문 등 상태 변경 요청도 1회 재시도해도 안전하다.
    try {
      const newAccessToken = await requestReissue()
      originalRequest.hasRetriedAfterReissue = true
      originalRequest.headers.Authorization = `Bearer ${newAccessToken}`
      return client(originalRequest)
    } catch (reissueError) {
      if (isSessionExpired(reissueError)) {
        clearTokens()
        sessionExpiredHandler()
      }
      return Promise.reject(reissueError)
    }
  },
)

export default client
