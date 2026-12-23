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

  // 탈퇴가 성공했을 때만 이 기기의 로그인 상태를 해제한다. 거절되면(비밀번호 불일치 등) 로그인 상태를 유지한다.
  async function withdraw(password) {
    await requestWithdraw({ password, refreshToken: getRefreshToken() ?? undefined })
    clearSession()
  }

  function clearSession() {
    clearTokens()
    isLoggedIn.value = false
  }

  return { isLoggedIn, login, logout, withdraw, clearSession }
})
