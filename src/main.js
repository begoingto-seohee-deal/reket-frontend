import './assets/main.css'

import { createApp } from 'vue'
import { createPinia } from 'pinia'

import App from './App.vue'
import router from './router'
import { setSessionExpiredHandler } from './api/client'
import { useAuthStore } from './stores/useAuthStore'

const app = createApp(App)

app.use(createPinia())
app.use(router)

// Refresh 토큰까지 만료되면 로그인 상태를 해제하고, 로그인 후 돌아올 수 있도록 현재 경로를 넘긴다.
setSessionExpiredHandler(() => {
  useAuthStore().clearSession()
  router.push({ name: 'login', query: { redirect: router.currentRoute.value.fullPath } })
})

app.mount('#app')
