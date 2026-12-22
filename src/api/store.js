import client from './client'

// 응답 data: { storeId, categoryId, name, description, imageUrl, phoneNumber, email, businessRegistrationNumber, createdAt }
// 에러: 404 STORE_NOT_FOUND (없거나 삭제된 상점)
export function getStore(storeId) {
  return client.get(`/api/v1/stores/${storeId}`).then((response) => response.data.data)
}

// 로그인 사용자가 소유한 상점 목록 (최신순, 페이지 없음). 상점이 없으면 빈 배열이다.
export function getMyStores() {
  return client.get('/api/v1/users/me/stores').then((response) => response.data.data)
}

// 요청: { categoryId, name, description, imageUrl, phoneNumber, email, businessRegistrationNumber }
// 응답 data: 등록된 상점 (getStore 응답과 같은 형식)
// 에러: 400 INVALID_INPUT, 404 CATEGORY_NOT_FOUND
export function createStore(payload) {
  return client.post('/api/v1/stores', payload).then((response) => response.data.data)
}

// 전체 값을 보내며, 선택 항목(description, imageUrl, email)을 비우면 null로 저장된다.
// 응답 data: 수정된 상점 전체 (getStore 응답과 같은 형식). 화면은 이 값으로 상점 정보를 바로 갱신한다.
// 에러: 400 INVALID_INPUT, 403 STORE_ACCESS_DENIED, 404 STORE_NOT_FOUND·CATEGORY_NOT_FOUND
export function updateStore(storeId, payload) {
  return client.patch(`/api/v1/stores/${storeId}`, payload).then((response) => response.data.data)
}

// 소프트 삭제라 이후 조회·목록에서 제외된다. 에러: 403 STORE_ACCESS_DENIED, 404 STORE_NOT_FOUND
export function deleteStore(storeId) {
  return client.delete(`/api/v1/stores/${storeId}`)
}
