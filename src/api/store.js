import client from './client'

// 응답 data: { storeId, categoryId, name, description, imageUrl, phoneNumber, email, businessRegistrationNumber, createdAt }
// 에러: 404 STORE_NOT_FOUND (없거나 삭제된 상점)
export function getStore(storeId) {
  return client.get(`/api/v1/stores/${storeId}`).then((response) => response.data.data)
}
