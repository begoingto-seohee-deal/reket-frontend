import axios from 'axios'
import { clearTokens, getAccessToken, getRefreshToken, saveTokens } from '@/utils/tokenStorage'

const REISSUE_URL = '/api/v1/auth/reissue'
const ERROR_CODE_UNAUTHORIZED = 'UNAUTHORIZED'
const ERROR_CODE_SERVICE_UNAVAILABLE = 'SERVICE_UNAVAILABLE'
const IDEMPOTENCY_KEY_HEADER = 'Idempotency-Key'
// 503 자동 재시도 대기 시간(ms). 항목 수가 최대 재시도 횟수다(최초 요청 포함 최대 3회).
// 고정 간격이면 동시에 실패한 사용자들이 같은 순간에 다시 몰리므로 범위 안에서 무작위로 기다린다. (5.7 접속 대기열 합의)
const SERVICE_UNAVAILABLE_RETRY_DELAYS = [
  { min: 500, max: 1500 },
  { min: 1000, max: 3000 },
]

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

// 접속 대기열은 Redis 입장 확인이 실패하면 주문 처리 전에 503 SERVICE_UNAVAILABLE로 막는다(fail-closed).
// 서버가 아무것도 처리하지 않았고 같은 Idempotency-Key로 보내면 두 번 처리되지 않으므로, 호출할 때
// retryOnServiceUnavailable로 허용한 요청만 같은 설정(주소·본문·멱등 키)으로 다시 보낸다.
function shouldRetryServiceUnavailable(error) {
  const config = error.config
  if (!config?.retryOnServiceUnavailable) return false
  if (error.response?.status !== 503) return false
  if (error.response.data?.code !== ERROR_CODE_SERVICE_UNAVAILABLE) return false
  const idempotencyKey = config.headers?.get?.(IDEMPOTENCY_KEY_HEADER)
  if (typeof idempotencyKey !== 'string' || !idempotencyKey.trim()) return false
  // 횟수는 요청 설정에 담겨 401 재발급 후 다시 보낸 요청에도 이어진다. 전역으로 세지 않는다.
  return (config.serviceUnavailableRetryCount ?? 0) < SERVICE_UNAVAILABLE_RETRY_DELAYS.length
}

function wait(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds))
}

async function retryAfterServiceUnavailable(error) {
  const config = error.config
  const retryCount = config.serviceUnavailableRetryCount ?? 0
  const { min, max } = SERVICE_UNAVAILABLE_RETRY_DELAYS[retryCount]
  config.serviceUnavailableRetryCount = retryCount + 1
  // 기다리는 동안 로그아웃하거나 다른 계정으로 바뀌었다면 이전 사용자의 요청을 보내지 않는다.
  // 로그아웃·로그인·재발급 모두 Refresh 토큰을 바꾸므로 그 값으로 확인한다. 다른 요청의 재발급으로
  // 멈추는 경우도 있지만, 사용자가 다시 누르면 같은 키로 보내지므로 보내지 않는 쪽을 택한다.
  const refreshTokenBeforeWait = getRefreshToken()
  await wait(min + Math.random() * (max - min))
  if (!getAccessToken() || getRefreshToken() !== refreshTokenBeforeWait) throw error
  return client(config)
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

    if (shouldRetryServiceUnavailable(error)) {
      return retryAfterServiceUnavailable(error)
    }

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
