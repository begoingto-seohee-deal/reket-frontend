<script setup>
import { ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import DefaultLayout from '@/layouts/DefaultLayout.vue'
import MyAllocationSection from '@/components/mypage/MyAllocationSection.vue'
import MyInfoSection from '@/components/mypage/MyInfoSection.vue'
import MyOrderSection from '@/components/mypage/MyOrderSection.vue'
import MyWaitlistSection from '@/components/mypage/MyWaitlistSection.vue'
import WithdrawDialog from '@/components/mypage/WithdrawDialog.vue'
import chachaPink from '@/assets/images/chacha-pink.png'
import { useAuthStore } from '@/stores/useAuthStore'
import { useNotificationStore } from '@/stores/useNotificationStore'

const route = useRoute()
const authStore = useAuthStore()
const notificationStore = useNotificationStore()
const orderSection = ref(null)
const allocationSection = ref(null)
const waitlistSection = ref(null)
const isWithdrawOpen = ref(false)

// 배정을 확정하면 새 주문이 생기고, 거절·확정하면 같은 상품의 대기가 바뀐다. 두 목록을 함께 다시 불러온다.
function refreshAfterAllocationChange() {
  orderSection.value?.refresh()
  waitlistSection.value?.refresh()
}

// 보던 중 실시간으로 배정 알림이 오면 새 배정이 생기고 그 대기의 남은 수량이 줄었으므로 두 목록을 다시 불러온다. (#66)
// 배정 알림은 allocationId가 있다. 같은 알림의 재전송은 알림 스토어가 걸러 새 알림일 때만 맨 앞이 바뀐다.
watch(
  () => notificationStore.streamedNotifications[0]?.notificationId,
  (notificationId) => {
    if (notificationId == null) return
    if (notificationStore.streamedNotifications[0].allocationId == null) return
    allocationSection.value?.refresh()
    waitlistSection.value?.refresh()
  },
)
</script>

<template>
  <DefaultLayout>
    <h1 class="page-title title">마이페이지</h1>

    <!-- 비로그인 진입은 라우트 가드(requiresAuth)가 막고, 화면에 있는 동안 세션이 끝난 경우에만 이 안내가 보인다. -->
    <section v-if="!authStore.isLoggedIn" class="login-required">
      <img :src="chachaPink" alt="" />
      <p class="text-description">
        로그인하면 내 정보와 주문, 대기 신청, 배정 내역을 볼 수 있어요.
      </p>
      <RouterLink :to="{ name: 'login', query: { redirect: route.fullPath } }" class="login-link">
        로그인하기
      </RouterLink>
    </section>

    <template v-else>
      <MyInfoSection />
      <MyOrderSection ref="orderSection" />
      <MyAllocationSection ref="allocationSection" @changed="refreshAfterAllocationChange" />
      <MyWaitlistSection ref="waitlistSection" />
      <div class="account-actions">
        <button type="button" class="withdraw-button" @click="isWithdrawOpen = true">
          회원 탈퇴
        </button>
      </div>
      <WithdrawDialog :open="isWithdrawOpen" @close="isWithdrawOpen = false" />
    </template>
  </DefaultLayout>
</template>

<style scoped>
.title {
  margin: var(--space-3) 0 var(--space-6);
}

/* 자주 쓰는 기능이 아니라 눈에 띄지 않게 맨 아래 오른쪽에 작은 글자 버튼으로 둔다. */
.account-actions {
  display: flex;
  justify-content: flex-end;
  margin-top: var(--space-6);
}

.withdraw-button {
  font: var(--font-meta);
  color: var(--color-navy-soft);
  text-decoration: underline;
  text-underline-offset: 3px;
}

.withdraw-button:hover {
  color: var(--color-navy);
}

.login-required {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-4);
  padding: 56px var(--space-6);
  border-radius: var(--radius-chunky);
  background: var(--color-white);
  text-align: center;
}

.login-required img {
  width: 120px;
}

.login-link {
  display: inline-flex;
  align-items: center;
  height: 52px;
  padding: 0 26px;
  border-radius: 999px;
  background: var(--color-red);
  font: var(--font-action);
  text-decoration: none;
}
</style>
