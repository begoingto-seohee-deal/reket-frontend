<script setup>
import { computed, watch } from 'vue'
import chachaDuo from '@/assets/images/chacha-duo.png'
import { useCountdown } from '@/composables/useCountdown'
import { formatEventDateTime, padTimeUnit } from '@/utils/format'

const props = defineProps({
  // 오픈 예정 이벤트 중 시작 시각이 가장 가까운 이벤트. 없으면 기본 문구를 보여준다.
  event: {
    type: Object,
    default: null,
  },
})

const emit = defineEmits(['countdown-end'])

const { parts, isFinished } = useCountdown(computed(() => props.event?.startAt))

// 하루 이상 남았으면 일 단위까지 보여준다.
const countdownBoxes = computed(() => {
  const { days, hours, minutes, seconds } = parts.value
  const boxes = [
    { unit: '시간', value: hours },
    { unit: '분', value: minutes },
    { unit: '초', value: seconds },
  ]
  return days > 0 ? [{ unit: '일', value: days }, ...boxes] : boxes
})

watch(isFinished, (finished, wasFinished) => {
  if (finished && wasFinished === false && props.event) emit('countdown-end')
})
</script>

<template>
  <section class="hero" aria-label="곧 오픈하는 이벤트">
    <div class="blob blob-green" aria-hidden="true" />
    <div class="blob blob-white" aria-hidden="true" />
    <span class="sparkle sparkle-1" aria-hidden="true">✦</span>
    <span class="sparkle sparkle-2" aria-hidden="true">✦</span>
    <span class="sparkle sparkle-3" aria-hidden="true">✦</span>

    <div v-if="event" class="hero-text">
      <span class="chip"><span class="dot" />곧 오픈 · {{ event.categoryName }}</span>
      <h1 class="hero-title">{{ event.title }}</h1>
      <p class="description text-description">
        <RouterLink :to="`/stores/${event.storeId}`" class="text-link">{{
          event.storeName
        }}</RouterLink>
        · {{ formatEventDateTime(event.startAt) }} 오픈 · 품절돼도 대기 신청으로 취소 재고를 먼저
        받아요
      </p>
      <div class="countdown" role="timer" aria-label="오픈까지 남은 시간">
        <span class="countdown-label">오픈까지</span>
        <template v-for="(box, index) in countdownBoxes" :key="box.unit">
          <span v-if="index > 0" class="separator" aria-hidden="true">:</span>
          <div class="countdown-box">
            <strong>{{ padTimeUnit(box.value) }}</strong>
            <span>{{ box.unit }}</span>
          </div>
        </template>
      </div>
      <RouterLink :to="`/events/${event.eventId}`" class="hero-link">자세히 보기</RouterLink>
    </div>

    <div v-else class="hero-text">
      <span class="chip"><span class="dot" />RE:KET</span>
      <h1 class="hero-title">한정 수량도<br /><mark>차례대로</mark> 챙겨줄게</h1>
      <p class="description text-description">
        선착순으로 열리는 이벤트를 만나 보세요. 품절돼도 대기 신청으로 취소 재고를 먼저 받아요.
      </p>
    </div>

    <div class="mascot">
      <p class="bubble">품절돼도 괜찮아!<br /><b>대기 신청</b>하면 차례대로 챙겨줄게</p>
      <img :src="chachaDuo" alt="캐릭터 차차 두 명" />
    </div>
  </section>
</template>

<style scoped>
.hero {
  position: relative;
  overflow: hidden;
  min-height: 340px;
  padding: 52px 60px;
  border-radius: 40px;
  background: var(--color-sky);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
}

.blob {
  position: absolute;
  border-radius: 50%;
}

.blob-green {
  width: 300px;
  height: 300px;
  right: 40px;
  bottom: -150px;
  background: var(--color-green);
}

.blob-white {
  width: 120px;
  height: 120px;
  right: 380px;
  top: -50px;
  background: var(--color-white);
}

.sparkle {
  position: absolute;
  line-height: var(--leading-number);
}

.sparkle-1 {
  left: 46%;
  top: 36px;
  font-size: 22px;
}

.sparkle-2 {
  left: 52%;
  bottom: 48px;
  font-size: 14px;
}

.sparkle-3 {
  right: 44px;
  top: 40px;
  font-size: 30px;
  color: var(--color-white);
}

.hero-text {
  min-width: 0;
  position: relative;
  z-index: 1;
  max-width: 560px;
}

.chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 18px;
  padding: 8px 16px;
  border-radius: 999px;
  background: var(--color-white);
  font: var(--font-label);
}

.dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: var(--color-lime);
}

h1 {
  margin-bottom: 12px;
}

h1 mark {
  padding: 0 10px;
  border-radius: 16px;
  background: var(--color-red);
  color: inherit;
}

.description {
  margin-bottom: 26px;
}

.countdown {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 28px;
}

.countdown-label {
  margin-right: 6px;
  font: var(--font-label);
}

.countdown-box {
  min-width: 78px;
  padding: 12px 10px;
  border-radius: 20px;
  background: var(--color-white);
  text-align: center;
}

.countdown-box strong {
  display: block;
  font-size: 32px;
  font-weight: 800;
  line-height: 1;
  font-variant-numeric: tabular-nums;
}

.countdown-box span {
  font-size: 12px;
  font-weight: 700;
  color: var(--color-navy-soft);
}

.separator {
  font-size: 26px;
  font-weight: 800;
  color: var(--color-navy-faint);
}

.hero-link {
  display: inline-flex;
  align-items: center;
  height: 56px;
  padding: 0 28px;
  border-radius: 999px;
  background: var(--color-red);
  font: var(--font-action);
  text-decoration: none;
  transition: transform 0.12s;
}

.hero-link:hover {
  transform: translateY(-2px);
}

.mascot {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  flex-shrink: 0;
}

.mascot img {
  width: 380px;
}

.bubble {
  align-self: flex-start;
  margin: 0 0 14px 40px;
  padding: 14px 20px;
  border-radius: 24px 24px 24px 6px;
  background: var(--color-white);
  font: var(--font-navigation);
  line-height: var(--leading-body);
}

.bubble b {
  padding: 0 6px;
  border-radius: 8px;
  background: var(--color-green);
}

@media (max-width: 1100px) {
  .mascot {
    display: none;
  }
  /* 마스코트가 없으면 큰 초록 원이 글자와 겹치므로 오른쪽 아래 모서리의 작은 장식으로 줄인다. */
  .blob-green {
    width: 160px;
    height: 160px;
    right: -40px;
    bottom: -90px;
  }
}

@media (max-width: 680px) {
  .hero {
    padding: 28px 20px;
  }
  .countdown {
    flex-wrap: wrap;
    gap: 4px;
  }
  .countdown-label {
    flex-basis: 100%;
  }
  .countdown-box {
    min-width: 0;
    flex: 1;
    padding: 10px 4px;
    border-radius: 12px;
  }
  .countdown-box strong {
    font-size: 1.25rem;
  }
  .separator {
    font-size: 1rem;
  }
}
</style>
