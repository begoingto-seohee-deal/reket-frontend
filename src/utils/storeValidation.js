// 백엔드 상점 등록·수정 검증 규칙과 맞춘다. 화면 안내용이며 최종 판단은 서버 응답을 따른다.
export const STORE_NAME_MAX_LENGTH = 100
export const STORE_DESCRIPTION_MAX_LENGTH = 2000
const IMAGE_URL_MAX_LENGTH = 500
const EMAIL_MAX_LENGTH = 255

const HTTP_URL_PATTERN = /^https?:\/\/\S+$/
// 0X(X)-XXX(X)-XXXX (예: 02-123-4567, 010-1234-5678)
const PHONE_NUMBER_PATTERN = /^0\d{1,2}-\d{3,4}-\d{4}$/
const BUSINESS_REGISTRATION_NUMBER_PATTERN = /^\d{3}-\d{2}-\d{5}$/
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function isHttpUrl(value) {
  return HTTP_URL_PATTERN.test(value?.trim() ?? '')
}

// 이미지 주소는 선택 항목이라 비어 있으면 통과한다. (업로드 API가 없어 URL로 받는다)
export function validateImageUrl(value) {
  const trimmed = value?.trim() ?? ''
  if (!trimmed) return ''
  if (trimmed.length > IMAGE_URL_MAX_LENGTH)
    return `이미지 주소는 ${IMAGE_URL_MAX_LENGTH}자 이하로 입력해 주세요.`
  if (!isHttpUrl(trimmed)) return 'http:// 또는 https://로 시작하는 주소를 넣어 주세요.'
  return ''
}

export function validateStoreForm(form) {
  const errors = {
    categoryId: form.categoryId ? '' : '카테고리를 골라 주세요.',
    name: '',
    phoneNumber: '',
    businessRegistrationNumber: '',
    email: '',
    imageUrl: validateImageUrl(form.imageUrl),
    description: '',
  }

  const name = form.name.trim()
  if (!name) errors.name = '상점 이름을 입력해 주세요.'
  else if (name.length > STORE_NAME_MAX_LENGTH)
    errors.name = `상점 이름은 ${STORE_NAME_MAX_LENGTH}자 이하로 입력해 주세요.`

  const phoneNumber = form.phoneNumber.trim()
  if (!phoneNumber) errors.phoneNumber = '전화번호를 입력해 주세요.'
  else if (!PHONE_NUMBER_PATTERN.test(phoneNumber))
    errors.phoneNumber = '02-123-4567 형식으로 입력해 주세요.'

  const businessRegistrationNumber = form.businessRegistrationNumber.trim()
  if (!businessRegistrationNumber)
    errors.businessRegistrationNumber = '사업자등록번호를 입력해 주세요.'
  else if (!BUSINESS_REGISTRATION_NUMBER_PATTERN.test(businessRegistrationNumber))
    errors.businessRegistrationNumber = '000-00-00000 형식으로 입력해 주세요.'

  const email = form.email.trim()
  if (email.length > EMAIL_MAX_LENGTH)
    errors.email = `이메일은 ${EMAIL_MAX_LENGTH}자 이하로 입력해 주세요.`
  else if (email && !EMAIL_PATTERN.test(email)) errors.email = '이메일 형식이 올바르지 않아요.'

  if (form.description.length > STORE_DESCRIPTION_MAX_LENGTH)
    errors.description = `상점 소개는 ${STORE_DESCRIPTION_MAX_LENGTH}자 이하로 입력해 주세요.`

  return errors
}

export function hasFormError(errors) {
  return Object.values(errors).some(Boolean)
}

// 선택 항목은 비우면 null로 보내 서버에 "값 없음"으로 저장되게 한다.
export function toStorePayload(form) {
  const toNullable = (value) => value.trim() || null
  return {
    categoryId: form.categoryId,
    name: form.name.trim(),
    description: toNullable(form.description),
    imageUrl: toNullable(form.imageUrl),
    phoneNumber: form.phoneNumber.trim(),
    email: toNullable(form.email),
    businessRegistrationNumber: form.businessRegistrationNumber.trim(),
  }
}

const STORE_FORM_FIELDS = [
  'categoryId',
  'name',
  'phoneNumber',
  'businessRegistrationNumber',
  'email',
  'imageUrl',
  'description',
]

// 서버 INVALID_INPUT 메시지는 "필드: 메시지" 형식이라, 상점 폼 항목이면 그 칸 아래에 보여준다.
export function toStoreFieldError(message) {
  const match = /^(\w+): (.+)$/.exec(message ?? '')
  if (!match || !STORE_FORM_FIELDS.includes(match[1])) return null
  return { [match[1]]: match[2] }
}
