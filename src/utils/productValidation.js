import { validateImageUrl } from '@/utils/storeValidation'

// 백엔드 상품 등록·수정 검증 규칙과 맞춘다. 화면 안내용이며 최종 판단은 서버 응답을 따른다.
export const PRODUCT_NAME_MAX_LENGTH = 100
// 구매 한도·초기 재고는 서버에서 Integer라 그 범위를 넘으면 요청 자체가 실패한다.
const INTEGER_MAX = 2_147_483_647
const WHOLE_NUMBER_PATTERN = /^\d+$/

// 입력칸 값(문자열)을 정수로 바꾼다. 비었거나 정수가 아니면 null이다.
export function toWholeNumber(value) {
  const text = String(value ?? '').trim()
  if (!WHOLE_NUMBER_PATTERN.test(text)) return null
  const number = Number(text)
  return Number.isSafeInteger(number) ? number : null
}

// 오류 문구는 해당 입력칸 바로 아래에 보이므로 항목 이름 없이 쓴다.
function validateCount(value) {
  const number = toWholeNumber(value)
  if (number === null || number < 1) return '1개 이상의 숫자로 입력해 주세요.'
  if (number > INTEGER_MAX) return '너무 큰 수예요.'
  return ''
}

/**
 * 판매 시작 후에는 가격·구매 한도·초기 재고를 바꿀 수 없어(PRODUCT_UPDATE_RESTRICTED) 검사하지 않는다.
 * 문제가 없으면 모든 값이 빈 문자열인 객체를 돌려준다.
 */
export function validateProductForm(form, { saleStarted = false } = {}) {
  const name = form.name.trim()
  const errors = {
    name: '',
    price: '',
    purchaseLimit: '',
    initialStock: '',
    imageUrl: validateImageUrl(form.imageUrl),
  }

  if (!name) errors.name = '상품 이름을 입력해 주세요.'
  else if (name.length > PRODUCT_NAME_MAX_LENGTH)
    errors.name = `상품 이름은 ${PRODUCT_NAME_MAX_LENGTH}자 이하로 입력해 주세요.`

  if (!saleStarted) {
    if (toWholeNumber(form.price) === null) errors.price = '0원 이상의 숫자로 입력해 주세요.'
    errors.purchaseLimit = validateCount(form.purchaseLimit)
    errors.initialStock = validateCount(form.initialStock)
  }

  return errors
}

export function hasProductFormError(errors) {
  return Object.values(errors).some(Boolean)
}
