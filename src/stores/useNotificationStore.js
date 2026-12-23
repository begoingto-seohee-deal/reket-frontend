import { ref, watch } from 'vue'
import { defineStore } from 'pinia'
import { getUnreadNotificationCount } from '@/api/notification'
import { useAuthStore } from '@/stores/useAuthStore'

// 헤더 알림 배지의 안 읽은 알림 수. 화면마다 레이아웃이 다시 만들어져도 다시 조회하지 않도록 전역에 둔다.
// 로그인·새로고침 때 한 번 조회하고, 이후에는 읽음·모두 읽음 응답으로 줄인다. (백엔드 #82)
// 실시간 알림(SSE, 백엔드 #69)이 연결되면 알림이 올 때마다 늘린다.
export const useNotificationStore = defineStore('notification', () => {
  const authStore = useAuthStore()
  // null: 아직 모름(조회 전이거나 실패). 배지를 그리지 않는다.
  const unreadCount = ref(null)
  let loadPromise = null
  // 로그아웃할 때마다 바뀐다. 조회 중에 로그아웃·재로그인하면 이전 사용자의 개수를 버린다.
  let session = 0

  function loadUnreadCount() {
    if (unreadCount.value !== null || loadPromise) return loadPromise
    const requestSession = session
    loadPromise = getUnreadNotificationCount()
      .then(({ count }) => {
        if (requestSession === session && authStore.isLoggedIn) unreadCount.value = count
      })
      .catch(() => {
        // 배지는 안내용이라 조회에 실패하면 그리지 않고, 다음에 다시 부를 때 재시도한다.
      })
      .finally(() => {
        loadPromise = null
      })
    return loadPromise
  }

  // 서버가 읽음 처리한 만큼만 줄인다. 0 아래로는 내려가지 않는다.
  function decreaseUnreadCount(amount) {
    if (unreadCount.value === null || amount <= 0) return
    unreadCount.value = Math.max(0, unreadCount.value - amount)
  }

  // 로그아웃하면 다음 사용자에게 이전 개수가 보이지 않게 비운다.
  watch(
    () => authStore.isLoggedIn,
    (isLoggedIn) => {
      if (isLoggedIn) return
      session += 1
      unreadCount.value = null
      loadPromise = null
    },
  )

  return { unreadCount, loadUnreadCount, decreaseUnreadCount }
})
