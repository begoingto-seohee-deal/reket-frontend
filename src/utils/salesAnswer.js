const POINT_PREFIX = '- '
const SUGGESTION_PREFIX = '해볼 일:'

// AI 답변을 결론, 근거 목록, 해볼 일로 나눈다. 형식은 백엔드 프롬프트(AiAnalysisServiceImpl)가 정한다.
// AI가 형식을 어겨도 글이 사라지지 않게, 어디에도 맞지 않는 줄은 결론에 이어 붙인다.
export function parseSalesAnswer(text) {
  const answer = { summary: '', points: [], suggestion: '' }
  const summaryLines = []
  for (const line of text.split('\n').map((item) => item.trim())) {
    if (!line) continue
    if (line.startsWith(SUGGESTION_PREFIX)) {
      answer.suggestion = line.slice(SUGGESTION_PREFIX.length).trim()
    } else if (line.startsWith(POINT_PREFIX)) {
      answer.points.push(line.slice(POINT_PREFIX.length).trim())
    } else {
      summaryLines.push(line)
    }
  }
  answer.summary = summaryLines.join('\n')
  return answer
}
