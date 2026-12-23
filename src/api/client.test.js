import { AxiosError } from 'axios'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import client from './client'
import { confirmAllocation, getMyAllocations } from './allocation'
import { confirmOrder, createOrder } from './order'
import { applyWaitlist } from './waitlist'
import { getApiErrorMessage } from '@/utils/apiError'
import { getAccessToken, saveTokens } from '@/utils/tokenStorage'

const RETRIED_MESSAGE = '일시적으로 요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요.'
const SERVICE_UNAVAILABLE = { status: 503, data: { success: false, code: 'SERVICE_UNAVAILABLE' } }
const UNAUTHORIZED = { status: 401, data: { success: false, code: 'UNAUTHORIZED' } }
const REISSUED = {
  status: 200,
  data: { success: true, data: { accessToken: 'A2', refreshToken: 'R2', refreshExpiresIn: 3600 } },
}
const NETWORK_ERROR = 'NETWORK_ERROR'

function ok(data = { orderId: 1, items: [] }) {
  return { status: 200, data: { success: true, data } }
}

function fail(status, code) {
  return { status, data: { success: false, code } }
}

// 실제 client의 인터셉터를 거치고, 서버 응답만 준비한 순서대로 돌려준다.
let sentRequests = []
let scriptedResponses = []
let beforeSend = null

function respondWith(...responses) {
  scriptedResponses = responses
}

async function fakeAdapter(config) {
  beforeSend?.(config)
  sentRequests.push({
    url: config.url,
    method: config.method,
    data: config.data,
    idempotencyKey: config.headers.get('Idempotency-Key'),
    authorization: config.headers.get('Authorization'),
  })
  const next = scriptedResponses.shift()
  if (!next) throw new Error(`준비한 응답이 없습니다: ${config.url}`)
  if (next === NETWORK_ERROR) {
    throw new AxiosError('Network Error', AxiosError.ERR_NETWORK, config, {})
  }
  const response = { ...next, headers: {}, config, statusText: '' }
  if (next.status < 300) return response
  throw new AxiosError('Request failed', AxiosError.ERR_BAD_RESPONSE, config, {}, response)
}

// 재시도 대기(setTimeout)를 끝까지 흘려보내고 결과를 받는다.
async function settle(promise) {
  const outcome = promise.then(
    (result) => ({ result }),
    (error) => ({ error }),
  )
  await vi.runAllTimersAsync()
  return outcome
}

function login(accessToken = 'A1', refreshToken = 'R1') {
  saveTokens({ accessToken, refreshToken, refreshExpiresIn: 3600 })
}

function orderRequests() {
  return sentRequests.filter((request) => request.url.endsWith('/orders'))
}

const placeOrder = () => createOrder(7, [{ productId: 1, quantity: 2 }], 'order-key')

beforeEach(() => {
  const storage = new Map()
  vi.stubGlobal('localStorage', {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, String(value)),
    removeItem: (key) => storage.delete(key),
  })
  vi.useFakeTimers()
  vi.spyOn(Math, 'random').mockReturnValue(0.5)
  client.defaults.adapter = fakeAdapter
  sentRequests = []
  scriptedResponses = []
  beforeSend = null
  login()
})

afterEach(() => {
  expect(scriptedResponses).toEqual([])
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('503 SERVICE_UNAVAILABLE 자동 재시도', () => {
  it('정상 응답이면 한 번만 보낸다', async () => {
    respondWith(ok())
    const { result } = await settle(placeOrder())
    expect(result.orderId).toBe(1)
    expect(sentRequests).toHaveLength(1)
  })

  it('503 다음 성공하면 두 번 보내고 같은 멱등 키·본문을 쓴다', async () => {
    respondWith(SERVICE_UNAVAILABLE, ok())
    const { result } = await settle(placeOrder())
    expect(result.orderId).toBe(1)
    expect(sentRequests).toHaveLength(2)
    for (const request of sentRequests) {
      expect(request).toMatchObject({
        url: sentRequests[0].url,
        method: 'post',
        data: sentRequests[0].data,
        idempotencyKey: 'order-key',
      })
    }
  })

  it('503 두 번 다음 성공하면 세 번 보낸다', async () => {
    respondWith(SERVICE_UNAVAILABLE, SERVICE_UNAVAILABLE, ok())
    const { result } = await settle(placeOrder())
    expect(result.orderId).toBe(1)
    expect(sentRequests).toHaveLength(3)
  })

  it('503이 세 번이면 최종 실패하고 재시도 안내 문구를 준다', async () => {
    respondWith(SERVICE_UNAVAILABLE, SERVICE_UNAVAILABLE, SERVICE_UNAVAILABLE)
    const { error } = await settle(placeOrder())
    expect(sentRequests).toHaveLength(3)
    expect(error.response.status).toBe(503)
    expect(getApiErrorMessage(error)).toBe(RETRIED_MESSAGE)
  })

  it('재시도 중 업무 오류를 받으면 바로 끝낸다', async () => {
    respondWith(SERVICE_UNAVAILABLE, fail(409, 'EVENT_NOT_ON_SALE'))
    const { error } = await settle(placeOrder())
    expect(sentRequests).toHaveLength(2)
    expect(error.response.status).toBe(409)
  })

  it.each([
    ['403 ADMISSION_REQUIRED', fail(403, 'ADMISSION_REQUIRED')],
    ['400', fail(400, 'INVALID_INPUT')],
    ['500', fail(500, 'INTERNAL_SERVER_ERROR')],
    ['502', fail(502, null)],
    ['코드가 다른 503', fail(503, 'OTHER')],
    ['네트워크 오류', NETWORK_ERROR],
  ])('%s은 재시도하지 않는다', async (_label, response) => {
    respondWith(response)
    const { error } = await settle(placeOrder())
    expect(error).toBeDefined()
    expect(sentRequests).toHaveLength(1)
  })

  it.each([
    ['멱등 키 없는 주문', () => createOrder(7, [{ productId: 1, quantity: 1 }], undefined)],
    ['빈 멱등 키 주문', () => createOrder(7, [{ productId: 1, quantity: 1 }], '  ')],
    ['주문 확정', () => confirmOrder(1)],
    ['배정 확정', () => confirmAllocation(1)],
    ['조회', () => getMyAllocations()],
    [
      '키는 있고 옵션이 없는 요청',
      () => client.post('/x', {}, { headers: { 'Idempotency-Key': 'k' } }),
    ],
  ])('%s은 재시도하지 않는다', async (_label, send) => {
    respondWith(SERVICE_UNAVAILABLE)
    const { error } = await settle(send())
    expect(error.response.status).toBe(503)
    expect(sentRequests).toHaveLength(1)
  })

  it('재시도를 허용하지 않은 요청의 503은 기존 문구를 쓴다', async () => {
    respondWith(SERVICE_UNAVAILABLE)
    const { error } = await settle(confirmOrder(1))
    expect(getApiErrorMessage(error)).not.toBe(RETRIED_MESSAGE)
  })

  it('대기 신청도 같은 키로 재시도한다', async () => {
    respondWith(SERVICE_UNAVAILABLE, ok({ waitlistId: 3 }))
    const { result } = await settle(applyWaitlist({ productId: 1, quantity: 2 }, 'waitlist-key'))
    expect(result.waitlistId).toBe(3)
    expect(sentRequests.map((request) => request.idempotencyKey)).toEqual([
      'waitlist-key',
      'waitlist-key',
    ])
  })

  it('1차는 0.5~1.5초, 2차는 1~3초 사이에서 기다린다', async () => {
    const delays = []
    const realSetTimeout = globalThis.setTimeout
    vi.spyOn(globalThis, 'setTimeout').mockImplementation((callback, delay) => {
      delays.push(delay)
      return realSetTimeout(callback, delay)
    })
    for (const randomValue of [0, 0.999999]) {
      Math.random.mockReturnValue(randomValue)
      respondWith(SERVICE_UNAVAILABLE, SERVICE_UNAVAILABLE, SERVICE_UNAVAILABLE)
      await settle(placeOrder())
    }
    expect(delays[0]).toBe(500)
    expect(delays[1]).toBe(1000)
    expect(delays[2]).toBeCloseTo(1500, 0)
    expect(delays[3]).toBeCloseTo(3000, 0)
  })

  it('동시에 실패한 요청은 재시도 횟수를 따로 센다', async () => {
    const responsesByKey = {
      a: [SERVICE_UNAVAILABLE, SERVICE_UNAVAILABLE, ok()],
      b: [SERVICE_UNAVAILABLE, ok()],
    }
    client.defaults.adapter = async (config) => {
      const key = config.headers.get('Idempotency-Key')
      sentRequests.push({ url: config.url, idempotencyKey: key })
      const next = responsesByKey[key].shift()
      const response = { ...next, headers: {}, config, statusText: '' }
      if (next.status < 300) return response
      throw new AxiosError('Request failed', AxiosError.ERR_BAD_RESPONSE, config, {}, response)
    }
    const [first, second] = await Promise.all([
      settle(createOrder(1, [{ productId: 1, quantity: 1 }], 'a')),
      settle(createOrder(2, [{ productId: 2, quantity: 1 }], 'b')),
    ])
    expect(first.result).toBeDefined()
    expect(second.result).toBeDefined()
    expect(sentRequests.filter((request) => request.idempotencyKey === 'a')).toHaveLength(3)
    expect(sentRequests.filter((request) => request.idempotencyKey === 'b')).toHaveLength(2)
  })
})

describe('503 재시도와 사용자 변경', () => {
  it('기다리는 동안 로그아웃하면 다시 보내지 않는다', async () => {
    respondWith(SERVICE_UNAVAILABLE)
    const pending = placeOrder()
    await vi.advanceTimersByTimeAsync(0)
    localStorage.removeItem('reket.accessToken')
    localStorage.removeItem('reket.refreshToken')
    const { error } = await settle(pending)
    expect(error.response.status).toBe(503)
    expect(sentRequests).toHaveLength(1)
  })

  it('기다리는 동안 다른 계정으로 로그인하면 다시 보내지 않는다', async () => {
    respondWith(SERVICE_UNAVAILABLE)
    const pending = placeOrder()
    await vi.advanceTimersByTimeAsync(0)
    login('B1', 'RB1')
    const { error } = await settle(pending)
    expect(error.response.status).toBe(503)
    expect(sentRequests).toHaveLength(1)
  })
})

describe('401 토큰 재발급과 503 재시도', () => {
  it('503 → 401 → 재발급 → 성공: 새 토큰으로 같은 키·본문을 보낸다', async () => {
    respondWith(SERVICE_UNAVAILABLE, UNAUTHORIZED, REISSUED, ok())
    const { result } = await settle(placeOrder())
    expect(result.orderId).toBe(1)
    expect(sentRequests.map((request) => request.url)).toEqual([
      '/api/v1/events/7/orders',
      '/api/v1/events/7/orders',
      '/api/v1/auth/reissue',
      '/api/v1/events/7/orders',
    ])
    const lastOrder = sentRequests[3]
    expect(lastOrder.authorization).toBe('Bearer A2')
    expect(lastOrder.idempotencyKey).toBe('order-key')
    expect(lastOrder.data).toBe(sentRequests[0].data)
  })

  it('401 → 재발급 → 503 세 번: 503 재시도는 2회까지만 한다', async () => {
    respondWith(
      UNAUTHORIZED,
      REISSUED,
      SERVICE_UNAVAILABLE,
      SERVICE_UNAVAILABLE,
      SERVICE_UNAVAILABLE,
    )
    const { error } = await settle(placeOrder())
    expect(error.response.status).toBe(503)
    expect(orderRequests()).toHaveLength(4)
  })

  it('503 → 401 → 재발급 → 503 → 503: 재발급 후에도 503 횟수가 이어진다', async () => {
    respondWith(
      SERVICE_UNAVAILABLE,
      UNAUTHORIZED,
      REISSUED,
      SERVICE_UNAVAILABLE,
      SERVICE_UNAVAILABLE,
    )
    const { error } = await settle(placeOrder())
    expect(error.response.status).toBe(503)
    expect(orderRequests()).toHaveLength(4)
  })

  it('재발급 API가 503이면 재시도하지 않고 토큰을 유지한다', async () => {
    respondWith(UNAUTHORIZED, SERVICE_UNAVAILABLE)
    const { error } = await settle(placeOrder())
    expect(error.response.status).toBe(503)
    expect(sentRequests).toHaveLength(2)
    expect(getAccessToken()).toBe('A1')
  })

  it('동시에 401을 받아도 재발급은 한 번만 보낸다', async () => {
    client.defaults.adapter = async (config) => {
      sentRequests.push({ url: config.url, authorization: config.headers.get('Authorization') })
      const response =
        config.url === '/api/v1/auth/reissue'
          ? REISSUED
          : config.headers.get('Authorization') === 'Bearer A2'
            ? ok()
            : UNAUTHORIZED
      const full = { ...response, headers: {}, config, statusText: '' }
      if (response.status < 300) return full
      throw new AxiosError('Request failed', AxiosError.ERR_BAD_RESPONSE, config, {}, full)
    }
    const results = await Promise.all([settle(confirmOrder(1)), settle(confirmOrder(2))])
    expect(results.every((outcome) => outcome.result)).toBe(true)
    expect(sentRequests.filter((request) => request.url === '/api/v1/auth/reissue')).toHaveLength(1)
  })
})
