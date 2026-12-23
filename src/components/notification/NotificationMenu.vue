<script setup>
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { useRouter } from 'vue-router'
import { Bell, CheckCheck, RefreshCw } from 'lucide-vue-next'
import BaseAlert from '@/components/common/BaseAlert.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import chachaGreen from '@/assets/images/chacha-green.png'
import { getMyNotifications, readAllNotifications, readNotification } from '@/api/notification'
import { useNotificationStore } from '@/stores/useNotificationStore'
import { getApiErrorMessage } from '@/utils/apiError'
import { formatEventDateTime } from '@/utils/format'

const NOTIFICATION_PAGE_SIZE = 10

const BADGE_MAX_COUNT = 99

const router = useRouter()
const notificationStore = useNotificationStore()

// 개수는 처음 한 번만 서버에 묻고, 실시간 알림 구독은 로그인한 동안 하나만 유지한다. (스토어가 중복을 막는다)
onMounted(() => {
  notificationStore.loadUnreadCount()
  notificationStore.startStream()
})

const badgeText = computed(() => {
  const count = notificationStore.unreadCount
  if (!count) return ''
  return count > BADGE_MAX_COUNT ? `${BADGE_MAX_COUNT}+` : String(count)
})
const bellLabel = computed(() =>
  notificationStore.unreadCount ? `알림, 안 읽은 알림 ${notificationStore.unreadCount}개` : '알림',
)
const panelId = useId()
const rootElement = ref(null)
const toggleButton = ref(null)
const isOpen = ref(false)

const notifications = ref([])
const nextPage = ref(1)
const hasNext = ref(false)
const isLoading = ref(false)
const loadErrorMessage = ref('')
const actionErrorMessage = ref('')
const isReadingAll = ref(false)
let latestRequestId = 0

// 처음 페이지부터 다시 불러오면 목록을 바꾸고, 더 보기는 뒤에 붙인다.
async function fetchNotifications({ reset }) {
  const requestId = ++latestRequestId
  const page = reset ? 1 : nextPage.value
  isLoading.value = true
  loadErrorMessage.value = ''
  try {
    const result = await getMyNotifications({ page, size: NOTIFICATION_PAGE_SIZE })
    if (requestId !== latestRequestId) return
    // 더 보기 사이에 새 알림이 생기면 페이지가 밀려 같은 알림이 다시 올 수 있어 겹치는 것은 뺀다.
    const loadedIds = new Set(reset ? [] : notifications.value.map((item) => item.notificationId))
    const newItems = result.content.filter((item) => !loadedIds.has(item.notificationId))
    notifications.value = reset ? newItems : [...notifications.value, ...newItems]
    nextPage.value = page + 1
    hasNext.value = result.hasNext
  } catch (error) {
    if (requestId === latestRequestId) loadErrorMessage.value = getApiErrorMessage(error)
  } finally {
    if (requestId === latestRequestId) isLoading.value = false
  }
}

watch(
  () => notificationStore.streamedNotifications,
  (streamed) => {
    if (!isOpen.value) return
    const loadedIds = new Set(notifications.value.map((item) => item.notificationId))
    const newItems = streamed.filter((item) => !loadedIds.has(item.notificationId))
    if (newItems.length) notifications.value = [...newItems, ...notifications.value]
  },
)

const hasUnread = computed(() => notifications.value.some((item) => !item.read))

// 열 때마다 최신 알림을 다시 불러온다. 열려 있는 동안 실시간으로 온 알림은 맨 위에 넣는다.
function open() {
  isOpen.value = true
  actionErrorMessage.value = ''
  fetchNotifications({ reset: true })
}

function close({ restoreFocus = false } = {}) {
  isOpen.value = false
  if (restoreFocus) toggleButton.value?.focus()
}

function toggle() {
  if (isOpen.value) close()
  else open()
}

function handleDocumentPointerDown(event) {
  if (!rootElement.value?.contains(event.target)) close()
}

// 버튼을 눌러도 포커스가 가지 않는 브라우저(Safari)가 있어, Esc는 패널 안이 아니라 문서 전체에서 받는다.
function handleDocumentKeydown(event) {
  if (event.key === 'Escape') close({ restoreFocus: true })
}

function removeDocumentListeners() {
  document.removeEventListener('pointerdown', handleDocumentPointerDown)
  document.removeEventListener('keydown', handleDocumentKeydown)
}

watch(isOpen, (value) => {
  if (!value) {
    removeDocumentListeners()
    return
  }
  document.addEventListener('pointerdown', handleDocumentPointerDown)
  document.addEventListener('keydown', handleDocumentKeydown)
})

onBeforeUnmount(removeDocumentListeners)

function replaceNotification(updated) {
  notifications.value = notifications.value.map((item) =>
    item.notificationId === updated.notificationId ? updated : item,
  )
}

// 앱 안의 경로만 따라간다. 외부 주소나 프로토콜 상대 주소(//)는 이동하지 않는다.
function isInternalPath(path) {
  return typeof path === 'string' && path.startsWith('/') && !path.startsWith('//')
}

// 안 읽은 알림은 읽음 처리한 뒤 이동한다. 읽음 표시는 서버 응답으로만 바꾸고,
// 읽음 요청이 실패해도 알림이 가리키는 화면으로는 이동한다.
// 다른 탭·기기에서 먼저 읽은 알림이면 서버 개수에서 이미 빠져 있어, 하나 줄이지 않고 개수를 다시 받는다. (PR #41 리뷰)
async function handleSelect(notification) {
  actionErrorMessage.value = ''
  const hasTarget = isInternalPath(notification.targetUrl)
  if (!notification.read) {
    try {
      const updated = await readNotification(notification.notificationId)
      replaceNotification(updated)
      notificationStore.loadUnreadCount({ force: true })
    } catch (error) {
      if (!hasTarget) {
        actionErrorMessage.value = getApiErrorMessage(error)
        return
      }
    }
  }
  if (!hasTarget) return
  close()
  router.push(notification.targetUrl)
}

async function handleReadAll() {
  isReadingAll.value = true
  actionErrorMessage.value = ''
  try {
    const { readCount } = await readAllNotifications()
    notificationStore.decreaseUnreadCount(readCount)
    await fetchNotifications({ reset: true })
  } catch (error) {
    actionErrorMessage.value = getApiErrorMessage(error)
  } finally {
    isReadingAll.value = false
  }
}
</script>

<template>
  <div ref="rootElement" class="notification-menu">
    <button
      ref="toggleButton"
      type="button"
      class="bell"
      :aria-label="bellLabel"
      :aria-expanded="isOpen"
      :aria-controls="panelId"
      @click="toggle"
    >
      <Bell :size="18" aria-hidden="true" />
      <span v-if="badgeText" class="badge" aria-hidden="true">{{ badgeText }}</span>
    </button>

    <section
      v-show="isOpen"
      :id="panelId"
      class="panel"
      role="region"
      aria-labelledby="notification-panel-title"
    >
      <div class="panel-head">
        <h2 id="notification-panel-title" class="card-title">알림</h2>
        <button
          type="button"
          class="read-all"
          :disabled="!hasUnread || isReadingAll"
          @click="handleReadAll"
        >
          <CheckCheck :size="16" aria-hidden="true" />
          {{ isReadingAll ? '처리하는 중' : '모두 읽음' }}
        </button>
      </div>

      <BaseAlert v-if="actionErrorMessage" tone="error" class="alert">{{
        actionErrorMessage
      }}</BaseAlert>

      <div v-if="loadErrorMessage && !notifications.length" class="state">
        <BaseAlert tone="error">{{ loadErrorMessage }}</BaseAlert>
        <BaseButton variant="secondary" @click="fetchNotifications({ reset: true })">
          <RefreshCw :size="18" aria-hidden="true" />
          다시 시도
        </BaseButton>
      </div>

      <p v-else-if="isLoading && !notifications.length" class="state" role="status">
        알림을 불러오는 중이에요.
      </p>

      <div v-else-if="!notifications.length" class="state">
        <img :src="chachaGreen" alt="" />
        <p class="text-description">아직 받은 알림이 없어요.</p>
      </div>

      <template v-else>
        <ul class="list" :class="{ refreshing: isLoading }">
          <li v-for="notification in notifications" :key="notification.notificationId">
            <button
              type="button"
              class="item"
              :class="{ unread: !notification.read }"
              @click="handleSelect(notification)"
            >
              <span class="item-title">
                <span v-if="!notification.read" class="unread-dot" aria-hidden="true" />
                <span v-if="!notification.read" class="visually-hidden">안 읽음.</span>
                {{ notification.title }}
              </span>
              <span class="item-content">{{ notification.content }}</span>
              <time class="item-time" :datetime="notification.createdAt">
                {{ formatEventDateTime(notification.createdAt) }}
              </time>
            </button>
          </li>
        </ul>
        <BaseAlert v-if="loadErrorMessage" tone="error" class="alert">{{
          loadErrorMessage
        }}</BaseAlert>
        <button
          v-if="hasNext"
          type="button"
          class="more"
          :disabled="isLoading"
          @click="fetchNotifications({ reset: false })"
        >
          {{ isLoading ? '불러오는 중' : '더 보기' }}
        </button>
      </template>
    </section>
  </div>
</template>

<style scoped>
.notification-menu {
  position: relative;
}

.bell {
  position: relative;
  /* 상단 메뉴 버튼(.nav-button)과 같은 높이로 맞춘다. */
  width: var(--control-height-compact);
  height: var(--control-height-compact);
  border-radius: 999px;
  display: grid;
  place-items: center;
  background: var(--color-white);
  color: var(--color-navy);
}

.bell:hover,
.bell[aria-expanded='true'] {
  background: var(--color-sky);
}

.badge {
  position: absolute;
  top: -4px;
  right: -6px;
  min-width: 20px;
  height: 20px;
  padding: 0 5px;
  border: 2px solid var(--color-cream);
  border-radius: 999px;
  background: var(--color-red);
  font-size: 11px;
  font-weight: 700;
  line-height: 16px;
  text-align: center;
  color: var(--color-navy);
}

.panel {
  position: absolute;
  top: calc(100% + var(--space-2));
  right: 0;
  z-index: 30;
  width: min(380px, calc(100vw - 28px));
  max-height: min(560px, 70vh);
  overflow-y: auto;
  padding: var(--space-4);
  border-radius: var(--radius-card);
  background: var(--color-white);
  box-shadow: 0 12px 32px rgb(12 26 77 / 0.16);
}

.panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  margin-bottom: var(--space-3);
}

.read-all {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  height: var(--control-height-compact);
  padding: 0 var(--space-3);
  border-radius: 999px;
  background: var(--color-sky);
  font: var(--font-label);
  color: var(--color-navy);
}

.read-all:disabled {
  background: var(--color-cream);
  color: var(--color-navy-faint);
  cursor: not-allowed;
}

.alert {
  margin-bottom: var(--space-3);
}

.list {
  display: grid;
  gap: var(--space-2);
  list-style: none;
  transition: opacity 0.15s;
}

.list.refreshing {
  opacity: 0.6;
}

.item {
  width: 100%;
  display: grid;
  gap: var(--space-1);
  padding: var(--space-3);
  border-radius: var(--radius-card);
  background: var(--color-cream);
  text-align: left;
  color: var(--color-navy);
}

.item:hover {
  background: var(--color-sky);
}

.item.unread {
  background: var(--color-sky);
}

.item.unread:hover {
  background: var(--color-green);
}

.item-title {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  font: var(--font-label);
}

.unread-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--color-red);
  flex-shrink: 0;
}

.item-content {
  font: var(--font-meta);
  overflow-wrap: anywhere;
}

.item-time {
  font: var(--font-meta);
  color: var(--color-navy-soft);
}

.more {
  width: 100%;
  height: var(--control-height-compact);
  margin-top: var(--space-3);
  border-radius: 999px;
  background: var(--color-cream);
  font: var(--font-label);
  color: var(--color-navy);
}

.state {
  display: grid;
  justify-items: center;
  gap: var(--space-3);
  padding: var(--space-5) var(--space-3);
  text-align: center;
  font: var(--font-meta);
}

.state img {
  width: 80px;
}

/* 좁은 화면에서는 알림 버튼이 메뉴 맨 앞에 와서, 버튼 기준으로 펼치면 화면 왼쪽 밖으로 나간다.
   위치 기준을 상단 헤더(sticky)로 넘겨 헤더 바로 아래에 화면 폭으로 펼친다. */
@media (max-width: 820px) {
  .notification-menu {
    position: static;
  }

  .panel {
    top: 100%;
    left: 14px;
    right: 14px;
    width: auto;
    margin-top: 0;
  }
}

.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}
</style>
