import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { releaseAdmission } from './admission'
import client from './client'

function respondWithStatus(status) {
  vi.spyOn(client, 'get').mockResolvedValue({ data: { data: { status } } })
}

describe('releaseAdmission', () => {
  beforeEach(() => {
    vi.spyOn(client, 'delete').mockResolvedValue({ status: 204 })
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('입장해 있으면 자리를 반납한다', async () => {
    respondWithStatus('ADMITTED')
    await releaseAdmission(7)
    expect(client.delete).toHaveBeenCalledWith('/api/v1/events/7/queue/me')
  })

  it('다시 줄을 서서 기다리는 중이면 순번을 잃지 않게 나가지 않는다', async () => {
    respondWithStatus('WAITING')
    await releaseAdmission(7)
    expect(client.delete).not.toHaveBeenCalled()
  })
})
