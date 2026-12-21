import client from './client'

// 응답 data: [{ categoryId, name }] (categoryId 순)
export function getCategories() {
  return client.get('/api/v1/categories').then((response) => response.data.data)
}
