import { describe, expect, it } from 'vitest'
import { parseSalesAnswer } from './salesAnswer'

describe('parseSalesAnswer', () => {
  it('결론, 근거, 해볼 일로 나눈다', () => {
    const text =
      '말차 모찌가 가장 잘 팔렸어요.\n- 말차 모찌: 판매율 20%\n- 딸기 모찌: 판매율 0%\n해볼 일: 재고를 나눠 봐요.'
    expect(parseSalesAnswer(text)).toEqual({
      summary: '말차 모찌가 가장 잘 팔렸어요.',
      points: ['말차 모찌: 판매율 20%', '딸기 모찌: 판매율 0%'],
      suggestion: '재고를 나눠 봐요.',
    })
  })

  it('결론만 있어도 된다', () => {
    expect(parseSalesAnswer('데이터로는 알 수 없어요.')).toEqual({
      summary: '데이터로는 알 수 없어요.',
      points: [],
      suggestion: '',
    })
  })

  it('형식에 맞지 않는 줄도 버리지 않는다', () => {
    expect(parseSalesAnswer('첫 문장이에요.\n\n둘째 문장이에요.').summary).toBe(
      '첫 문장이에요.\n둘째 문장이에요.',
    )
  })
})
