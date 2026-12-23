<script setup>
import { computed } from 'vue'
import BaseAlert from '@/components/common/BaseAlert.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseModal from '@/components/common/BaseModal.vue'
import chachaDuo from '@/assets/images/chacha-duo.png'

const props = defineProps({
  open: {
    type: Boolean,
    default: false,
  },
  // 내 앞에 있는 사람 수 (서버 rank - 1)
  aheadCount: {
    type: Number,
    default: null,
  },
  waitingCount: {
    type: Number,
    default: null,
  },
  errorMessage: {
    type: String,
    default: '',
  },
  leaving: {
    type: Boolean,
    default: false,
  },
})

defineEmits(['leave'])

const aheadText = computed(() => {
  if (props.aheadCount == null) return '순번을 확인하는 중이에요'
  if (props.aheadCount === 0) return '곧 내 차례예요'
  return `내 앞에 ${props.aheadCount.toLocaleString('ko-KR')}명`
})
</script>

<template>
  <!-- Esc나 바깥을 눌러 닫으면 기다리는지 그만뒀는지 헷갈리므로, 나가기는 버튼으로만 한다. -->
  <BaseModal :open="open" title="구매 대기 중이에요" :closable="false">
    <div class="queue">
      <img :src="chachaDuo" alt="" class="mascot" />
      <p class="ahead" role="status" aria-live="polite">{{ aheadText }}</p>
      <p v-if="waitingCount != null" class="total">
        지금 {{ waitingCount.toLocaleString('ko-KR') }}명이 기다리고 있어요
      </p>
      <p class="text-description guide">
        차례가 되면 이 창이 닫히고 바로 구매할 수 있어요. 이 화면을 오래 떠나 있으면 순서가 사라질
        수 있어요.
      </p>
      <BaseAlert v-if="errorMessage" tone="error">{{ errorMessage }}</BaseAlert>
    </div>
    <template #actions>
      <BaseButton variant="secondary" :loading="leaving" @click="$emit('leave')">
        대기 그만하기
      </BaseButton>
    </template>
  </BaseModal>
</template>

<style scoped>
.queue {
  display: grid;
  justify-items: center;
  gap: var(--space-3);
  text-align: center;
}

.mascot {
  width: 140px;
}

.ahead {
  font: var(--font-number-large);
  color: var(--color-navy);
}

.total {
  font: var(--font-label);
  color: var(--color-navy-soft);
}

.guide {
  max-width: 320px;
}
</style>
