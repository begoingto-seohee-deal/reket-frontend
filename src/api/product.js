import client from './client'

// 응답 data: { productId, eventId, name, description, imageUrl, price, purchaseLimit, availableStock }
export function getProduct(productId) {
  return client.get(`/api/v1/products/${productId}`).then((response) => response.data.data)
}
