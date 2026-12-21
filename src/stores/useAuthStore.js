import { ref } from 'vue'
import { defineStore } from 'pinia'
import { login as requestLogin, logout as requestLogout } from '@/api/auth'
import { clearTokens, getRefreshToken, hasRefreshToken, saveTokens } from '@/utils/tokenStorage'

// 토큰 원본은 tokenStorage에만 두고, 스토어는 화면 표시용 로그인 여부만 관리한다.
export const useAuthStore = defineStore('auth', () => {
  // Access 토큰이 만료돼도 Refresh 토큰이 있으면 재발급으로 이어갈 수 있으므로 로그인 상태로 본다.
  const isLoggedIn = ref(hasRefreshToken())

  async function login(credentials) {
    const tokens = await requestLogin(credentials)
    saveTokens(tokens)
    isLoggedIn.value = true
  }

  // 서버 요청이 실패해도 이 기기의 로그인 상태는 반드시 해제한다.
  async function logout() {
    const refreshToken = getRefreshToken()
    try {
      if (refreshToken) {
        await requestLogout(refreshToken)
      }
    } finally {
      clearSession()
    }
  }

  function clearSession() {
    clearTokens()
    isLoggedIn.value = false
  }

  return { isLoggedIn, login, logout, clearSession }
})
