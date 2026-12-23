import { ref } from 'vue'
import { defineStore } from 'pinia'
import { login as requestLogin, logout as requestLogout } from '@/api/auth'
import { withdraw as requestWithdraw } from '@/api/user'
import {
  clearTokens,
  getRefreshToken,
  hasUnexpiredRefreshToken,
  saveTokens,
} from '@/utils/tokenStorage'

// 토큰 원본은 tokenStorage에만 두고, 스토어는 화면 표시용 로그인 여부만 관리한다.
export const useAuthStore = defineStore('auth', () => {
  // Access 토큰이 만료돼도 Refresh 토큰이 있으면 재발급으로 이어갈 수 있으므로 로그인 상태로 본다.
  const isLoggedIn = ref(hasUnexpiredRefreshToken())
  // 접속 시 이미 만료된 토큰은 지워, 이후 요청에 실리거나 재발급에 쓰이지 않게 한다.
  if (!isLoggedIn.value) clearTokens()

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

  // 탈퇴 요청만 보낸다. 이 기기의 Refresh 토큰을 함께 보내 서버가 바로 폐기하게 한다.
  // 로그인 상태 해제(clearSession)는 부르는 쪽이 화면을 옮긴 뒤에 한다. 먼저 해제하면 보고 있던
  // 로그인 전용 화면이 이동 전에 로그인 안내로 바뀌어 깜박인다. (PR #52 리뷰)
  async function withdraw(password) {
    await requestWithdraw({ password, refreshToken: getRefreshToken() ?? undefined })
  }

  function clearSession() {
    clearTokens()
    isLoggedIn.value = false
  }

  return { isLoggedIn, login, logout, withdraw, clearSession }
})
