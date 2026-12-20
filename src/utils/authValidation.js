// 백엔드 SignUpRequest의 검증 규칙과 동일하게 맞춘다. 화면 안내용이며 최종 판단은 서버 응답을 따른다.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const EMAIL_MAX_LENGTH = 255
const PASSWORD_PATTERN = /^(?=.*[A-Za-z])(?=.*\d)(?=.*[^A-Za-z\d\s])\S{8,20}$/
const NAME_MAX_LENGTH = 50
const PHONE_NUMBER_PATTERN = /^01[016789]-\d{3,4}-\d{4}$/

export function validateEmail(email) {
  if (!email.trim()) return '이메일을 입력해 주세요.'
  if (email.length > EMAIL_MAX_LENGTH) return `이메일은 ${EMAIL_MAX_LENGTH}자 이하로 입력해 주세요.`
  if (!EMAIL_PATTERN.test(email)) return '이메일 형식이 올바르지 않아요.'
  return ''
}

export function validatePassword(password) {
  if (!password) return '비밀번호를 입력해 주세요.'
  if (!PASSWORD_PATTERN.test(password))
    return '영문, 숫자, 특수문자를 포함해 8~20자로 입력해 주세요.'
  return ''
}

export function validatePasswordConfirm(password, passwordConfirm) {
  if (!passwordConfirm) return '비밀번호를 한 번 더 입력해 주세요.'
  if (password !== passwordConfirm) return '비밀번호가 일치하지 않아요.'
  return ''
}

export function validateName(name) {
  if (!name.trim()) return '이름을 입력해 주세요.'
  if (name.length > NAME_MAX_LENGTH) return `이름은 ${NAME_MAX_LENGTH}자 이하로 입력해 주세요.`
  return ''
}

export function validatePhoneNumber(phoneNumber) {
  if (!phoneNumber) return '전화번호를 입력해 주세요.'
  if (!PHONE_NUMBER_PATTERN.test(phoneNumber)) return '010-1234-5678 형식으로 입력해 주세요.'
  return ''
}

// 숫자만 입력해도 하이픈 형식(010-1234-5678)으로 맞춰 준다.
export function formatPhoneNumber(value) {
  const digits = value.replace(/\D/g, '').slice(0, 11)
  if (digits.length < 4) return digits
  if (digits.length < 8) return `${digits.slice(0, 3)}-${digits.slice(3)}`
  if (digits.length < 11) return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`
  return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`
}
