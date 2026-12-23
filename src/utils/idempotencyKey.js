// 주문 생성·대기 신청처럼 두 번 처리되면 안 되는 요청의 Idempotency-Key는 요청하는 쪽(프론트)이 만든다.
// 응답이 유실됐을 때 "아까 그 요청"이라고 서버에 알려 줄 수 있는 쪽이 요청한 쪽뿐이기 때문이다.

const UUID_BYTE_LENGTH = 16
const UUID_VERSION_BYTE = 6
const UUID_VARIANT_BYTE = 8

// randomUUID는 HTTPS·localhost에서만 제공되므로, 그 밖에서는 getRandomValues로 같은 형식(UUID v4)을 만든다.
export function createIdempotencyKey() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()

  const bytes = crypto.getRandomValues(new Uint8Array(UUID_BYTE_LENGTH))
  bytes[UUID_VERSION_BYTE] = (bytes[UUID_VERSION_BYTE] & 0x0f) | 0x40
  bytes[UUID_VARIANT_BYTE] = (bytes[UUID_VARIANT_BYTE] & 0x3f) | 0x80
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

/**
 * 같은 내용의 요청에는 같은 키를, 새 요청에는 새 키를 쓰게 한다. (API 명세: 요청마다 새로 만들고 재시도에는 같은 값)
 * - 내용이 같으면 성공 응답을 받기 전까지 같은 키를 쓴다. 응답만 유실돼 서버에 주문이 이미 생겼다면
 *   다시 보낸 요청은 그 주문을 돌려받고, 생긴 것이 없다면 서버가 새 요청으로 처리한다.
 * - 내용이 바뀌면 새 키를 만든다. 서버는 같은 키에 다른 내용이 와도 이벤트가 다를 때만 거절하므로
 *   (회의록 2026-12-22), 바뀐 선택에 이전 키를 쓰면 이전 주문이 그대로 돌아온다.
 * - 성공 응답을 받으면 release()로 키를 버려 다음 요청이 새 요청이 되게 한다.
 */
export function createIdempotencyKeyTracker() {
  let current = null

  function keyFor(payload) {
    const signature = JSON.stringify(payload)
    if (current?.signature !== signature) {
      current = { signature, key: createIdempotencyKey() }
    }
    return current.key
  }

  function release() {
    current = null
  }

  return { keyFor, release }
}
