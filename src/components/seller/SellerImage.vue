<script setup>
import { computed, ref, watch } from 'vue'
import chachaGreen from '@/assets/images/chacha-green.png'
import { isHttpUrl } from '@/utils/storeValidation'

const props = defineProps({
  imageUrl: {
    type: String,
    default: null,
  },
  // 이미지가 없을 때 차차 기본 이미지 뒤에 깔 배경
  tone: {
    type: String,
    default: 'green',
    validator: (value) => ['green', 'sky', 'white'].includes(value),
  },
  // 상점·이벤트 대표 이미지임을 강조하는 ✦ 배지
  sparkle: {
    type: Boolean,
    default: false,
  },
})

// 주소가 없거나, 형식이 틀리거나, 불러오지 못하면 차차 기본 이미지로 보여준다.
const hasLoadError = ref(false)
watch(
  () => props.imageUrl,
  () => {
    hasLoadError.value = false
  },
)

const showsImage = computed(() => isHttpUrl(props.imageUrl) && !hasLoadError.value)
</script>

<template>
  <div class="seller-image" :class="tone">
    <img v-if="showsImage" :src="imageUrl" alt="" class="photo" @error="hasLoadError = true" />
    <img v-else :src="chachaGreen" alt="" class="fallback" />
    <span v-if="sparkle" class="sparkle" aria-hidden="true">✦</span>
  </div>
</template>

<style scoped>
.seller-image {
  position: relative;
  display: grid;
  place-items: center;
  border-radius: var(--radius-card);
}

.green {
  background: var(--color-green);
}

.sky {
  background: var(--color-sky);
}

.white {
  background: var(--color-white);
}

.photo {
  width: 100%;
  height: 100%;
  object-fit: cover;
  border-radius: inherit;
}

.fallback {
  width: 60%;
  height: 60%;
  object-fit: contain;
}

.sparkle {
  position: absolute;
  top: -8px;
  right: -8px;
  width: 30px;
  height: 30px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(--color-red);
  font-size: 15px;
  font-weight: 800;
}
</style>
