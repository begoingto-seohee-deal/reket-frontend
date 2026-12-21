<script setup>
import { computed, watch } from 'vue'
import EventThumbnail from '@/components/event/EventThumbnail.vue'
import { useCountdown } from '@/composables/useCountdown'
import { EVENT_STATUS, EVENT_STATUS_LABEL } from '@/utils/eventStatus'
import { formatEventDateTime, formatRemainingTime } from '@/utils/format'

const props = defineProps({
  event: {
    type: Object,
    required: true,
  },
})

const emit = defineEmits(['countdown-end'])

const CTA_LABEL = {
  [EVENT_STATUS.OPEN]: '구매하러 가기',
  [EVENT_STATUS.UPCOMING]: '오픈 예정',
  [EVENT_STATUS.CLOSED]: '판매 종료',
}

const isOpen = computed(() => props.event.status === EVENT_STATUS.OPEN)
const isUpcoming = computed(() => props.event.status === EVENT_STATUS.UPCOMING)
const isClosed = computed(() => props.event.status === EVENT_STATUS.CLOSED)

const countdownTarget = computed(() => {
  if (isOpen.value) return props.event.endAt
  if (isUpcoming.value) return props.event.startAt
  return null
})
const { parts, isFinished } = useCountdown(countdownTarget)

const timerLabel = computed(() =>
  isOpen.value ? '종료까지' : isUpcoming.value ? '오픈까지' : '종료',
)
const timerValue = computed(() =>
  isClosed.value ? formatEventDateTime(props.event.endAt) : formatRemainingTime(parts.value),
)

// 시간이 다 되면 상태를 화면에서 바꾸지 않고, 서버에 다시 물어보도록 알린다.
watch(isFinished, (finished, wasFinished) => {
  if (finished && wasFinished === false && !isClosed.value) emit('countdown-end')
})
</script>

<template>
  <RouterLink :to="`/events/${event.eventId}`" class="event-card" :class="{ closed: isClosed }">
    <EventThumbnail
      class="thumbnail"
      :image-url="event.imageUrl"
      :category-id="event.categoryId"
      :color-seed="event.eventId"
      :dimmed="isClosed"
    >
      <span class="status" :class="event.status">{{ EVENT_STATUS_LABEL[event.status] }}</span>
      <div class="timer">
        <span>{{ timerLabel }}</span>
        <strong>{{ timerValue }}</strong>
      </div>
    </EventThumbnail>

    <div class="card-body">
      <p class="meta">
        <span>{{ event.categoryName }}</span>
        <span aria-hidden="true">·</span>
        <span>{{ event.storeName }}</span>
      </p>
      <h3>{{ event.title }}</h3>
      <p class="period">
        {{ formatEventDateTime(event.startAt) }} ~ {{ formatEventDateTime(event.endAt) }}
      </p>
      <span class="cta" :class="event.status">{{ CTA_LABEL[event.status] }}</span>
    </div>
  </RouterLink>
</template>

<style scoped>
.event-card {
  display: flex;
  flex-direction: column;
  background: var(--color-white);
  border-radius: var(--radius-card);
  overflow: hidden;
  text-decoration: none;
  transition: transform 0.15s;
}

.event-card:hover {
  transform: translateY(-6px);
}

.thumbnail {
  height: 180px;
  margin: 10px 10px 0;
}

.status {
  position: absolute;
  top: 12px;
  left: 12px;
  padding: 6px 12px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 900;
  background: var(--color-white);
}

.status.OPEN {
  background: var(--color-navy);
  color: var(--color-white);
}

.status.CLOSED {
  background: var(--color-cream);
  color: var(--color-navy-soft);
}

.timer {
  position: absolute;
  left: 12px;
  right: 12px;
  bottom: 12px;
  height: 34px;
  padding: 0 12px;
  border-radius: 12px;
  background: var(--color-white);
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 13px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}

.timer span {
  color: var(--color-navy-soft);
}

.card-body {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 16px 18px 18px;
}

.meta {
  display: flex;
  gap: 6px;
  font-size: 13px;
  font-weight: 700;
  color: var(--color-navy-soft);
}

h3 {
  min-height: 46px;
  font-size: 17px;
  font-weight: 900;
  line-height: 1.35;
  letter-spacing: -0.4px;
  word-break: keep-all;
}

.period {
  margin-bottom: 12px;
  font-size: 13px;
  color: var(--color-navy-soft);
}

.cta {
  margin-top: auto;
  height: 48px;
  border-radius: 16px;
  display: grid;
  place-items: center;
  font-size: 15px;
  font-weight: 900;
  background: var(--color-sky);
}

.cta.OPEN {
  background: var(--color-red);
}

.cta.CLOSED {
  background: var(--color-cream);
  color: var(--color-navy-faint);
}
</style>
