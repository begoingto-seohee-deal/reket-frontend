const NETWORK_ERROR_MESSAGE = '네트워크 연결을 확인한 뒤 다시 시도해 주세요.'
const SERVICE_UNAVAILABLE_MESSAGE =
  '일시적으로 서비스를 이용할 수 없습니다. 잠시 후 다시 시도해 주세요.'
const RETRIED_SERVICE_UNAVAILABLE_MESSAGE =
  '일시적으로 요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요.'
const DEFAULT_ERROR_MESSAGE = '요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.'

// 서버 공통 실패 응답: { success: false, code, message }
export function getApiErrorCode(error) {
  return error?.response?.data?.code ?? null
}

// 응답 자체가 없으면 서버 에러가 아니라 네트워크(연결 끊김, 타임아웃 등) 문제다.
export function isNetworkError(error) {
  return Boolean(error?.request) && !error?.response
}

// 503은 인증 저장소 장애 등 일시적 문제라 재로그인시키지 않고 재시도를 안내한다.
export function isServiceUnavailable(error) {
  return error?.response?.status === 503
}

export function getApiErrorMessage(error) {
  if (isNetworkError(error)) return NETWORK_ERROR_MESSAGE
  if (isServiceUnavailable(error)) {
    // 자동 재시도(api/client.js)를 허용한 요청의 503은 다시 시도를 안내하는 문구로 통일한다.
    return error.config?.retryOnServiceUnavailable
      ? RETRIED_SERVICE_UNAVAILABLE_MESSAGE
      : SERVICE_UNAVAILABLE_MESSAGE
  }
  return error?.response?.data?.message ?? DEFAULT_ERROR_MESSAGE
}
