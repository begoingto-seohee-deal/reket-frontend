<script setup>
import { computed } from 'vue'
import { Package } from 'lucide-vue-next'
import beautyPerfume from '@/assets/images/default/beauty-perfume.svg'
import dessertBlueberryMochi from '@/assets/images/default/dessert-blueberry-mochi.svg'
import dessertCake from '@/assets/images/default/dessert-cake.svg'
import dessertMatchaMochi from '@/assets/images/default/dessert-matcha-mochi.svg'
import dessertMochiSet from '@/assets/images/default/dessert-mochi-set.svg'
import dessertStrawberryMochi from '@/assets/images/default/dessert-strawberry-mochi.svg'
import digitalHeadphone from '@/assets/images/default/digital-headphone.svg'
import etcGift from '@/assets/images/default/etc-gift.svg'
import fashionHoodie from '@/assets/images/default/fashion-hoodie.svg'
import foodTangerine from '@/assets/images/default/food-tangerine.svg'
import hobbyPalette from '@/assets/images/default/hobby-palette.svg'
import livingMug from '@/assets/images/default/living-mug.svg'

const props = defineProps({
  imageUrl: {
    type: String,
    default: null,
  },
  categoryId: {
    type: Number,
    default: null,
  },
  colorSeed: {
    type: Number,
    default: 0,
  },
  dimmed: {
    type: Boolean,
    default: false,
  },
})

// 이미지가 없는 이벤트는 카테고리에 맞는 기본 그림으로 대신한다. (카테고리는 seed로만 관리, 12/14 합의)
// 다른 종류의 상품으로 오해하지 않게 같은 카테고리의 그림 중에서만 고른다.
const DEFAULT_IMAGES = {
  1: [
    dessertMochiSet,
    dessertCake,
    dessertStrawberryMochi,
    dessertBlueberryMochi,
    dessertMatchaMochi,
  ],
  2: [foodTangerine],
  3: [fashionHoodie],
  4: [beautyPerfume],
  5: [livingMug],
  6: [digitalHeadphone],
  7: [hobbyPalette],
  8: [etcGift],
}
// 카테고리를 모르는 화면(마이페이지의 상품 등)에서는 아이콘을 보여준다.
const BACKGROUND_COLORS = [
  'var(--color-sky)',
  'var(--color-green)',
  'var(--color-red)',
  'var(--color-lime)',
]

// 목록과 상세에서 같은 그림이 보이도록 무작위 대신 번호(colorSeed)로 고른다.
const displayImage = computed(() => {
  if (props.imageUrl) return props.imageUrl
  const images = DEFAULT_IMAGES[props.categoryId]
  return images ? images[props.colorSeed % images.length] : null
})
const backgroundColor = computed(() =>
  props.dimmed
    ? 'var(--color-cream-deep)'
    : BACKGROUND_COLORS[props.colorSeed % BACKGROUND_COLORS.length],
)
</script>

<template>
  <div class="event-thumbnail" :class="{ dimmed }" :style="{ background: backgroundColor }">
    <img v-if="displayImage" :src="displayImage" alt="" loading="lazy" />
    <template v-else>
      <Package class="category-icon" :stroke-width="1.6" aria-hidden="true" />
      <span class="sparkle" aria-hidden="true">✦</span>
    </template>
    <slot />
  </div>
</template>

<style scoped>
.event-thumbnail {
  position: relative;
  display: grid;
  place-items: center;
  overflow: hidden;
  border-radius: 18px;
}

img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.dimmed img {
  filter: grayscale(0.9);
  opacity: 0.6;
}

.category-icon {
  width: 72px;
  height: 72px;
  color: var(--color-navy);
}

.dimmed .category-icon {
  color: var(--color-navy-faint);
}

.sparkle {
  position: absolute;
  right: 18px;
  top: 46px;
  font-size: 16px;
  line-height: 1;
}
</style>
