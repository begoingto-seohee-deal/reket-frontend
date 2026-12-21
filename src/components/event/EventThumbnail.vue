<script setup>
import { computed } from 'vue'
import { Apple, CakeSlice, Gift, Headphones, Lamp, Package, Shirt, Sparkles } from 'lucide-vue-next'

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

// 이미지가 없는 이벤트는 카테고리 아이콘으로 대신한다. (카테고리는 seed로만 관리, 12/14 합의)
const CATEGORY_ICONS = {
  1: CakeSlice,
  2: Apple,
  3: Shirt,
  4: Sparkles,
  5: Lamp,
  6: Headphones,
  7: Gift,
  8: Package,
}
const BACKGROUND_COLORS = [
  'var(--color-sky)',
  'var(--color-green)',
  'var(--color-red)',
  'var(--color-lime)',
]

const categoryIcon = computed(() => CATEGORY_ICONS[props.categoryId] ?? Package)
const backgroundColor = computed(() =>
  props.dimmed
    ? 'var(--color-cream-deep)'
    : BACKGROUND_COLORS[props.colorSeed % BACKGROUND_COLORS.length],
)
</script>

<template>
  <div class="event-thumbnail" :class="{ dimmed }" :style="{ background: backgroundColor }">
    <img v-if="imageUrl" :src="imageUrl" alt="" loading="lazy" />
    <template v-else>
      <component :is="categoryIcon" class="category-icon" :stroke-width="1.6" aria-hidden="true" />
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
