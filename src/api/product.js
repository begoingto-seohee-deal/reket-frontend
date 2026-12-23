import client from './client'

// 응답 data: { productId, eventId, name, description, imageUrl, price, purchaseLimit, availableStock }
export function getProduct(productId) {
  return client.get(`/api/v1/products/${productId}`).then((response) => response.data.data)
}

// 요청: { name, description, imageUrl, price, purchaseLimit, initialStock } (판매 시작 전에만 등록)
// 응답 data: 생성된 상품 ID
// 에러: 400 INVALID_INPUT, 403 STORE_ACCESS_DENIED, 404 EVENT_NOT_FOUND, 409 PRODUCT_REGISTRATION_CLOSED
export function createProduct(eventId, payload) {
  return client
    .post(`/api/v1/events/${eventId}/products`, payload)
    .then((response) => response.data.data)
}

// 요청: 바꿀 항목만 보낸다. 판매 시작 후에는 이름·설명·이미지만 바꿀 수 있다(가격·구매 한도·초기 재고 불가).
// 응답 data: 수정된 상품 상세
// 에러: 400 EMPTY_PRODUCT_UPDATE, 403 STORE_ACCESS_DENIED, 404 PRODUCT_NOT_FOUND, 409 PRODUCT_UPDATE_RESTRICTED
export function updateProduct(productId, payload) {
  return client
    .patch(`/api/v1/products/${productId}`, payload)
    .then((response) => response.data.data)
}

// 판매 시작 전에만 삭제할 수 있다. 응답 data: null
// 에러: 403 STORE_ACCESS_DENIED, 404 PRODUCT_NOT_FOUND, 409 PRODUCT_DELETE_RESTRICTED
export function deleteProduct(productId) {
  return client.delete(`/api/v1/products/${productId}`)
}
