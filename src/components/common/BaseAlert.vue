<script setup>
defineProps({
  tone: {
    type: String,
    default: 'info',
    validator: (value) => ['info', 'success', 'error'].includes(value),
  },
})
</script>

<template>
  <div class="base-alert" :class="tone" :role="tone === 'error' ? 'alert' : 'status'">
    <span class="mark" aria-hidden="true">✦</span>
    <p><slot /></p>
  </div>
</template>

<style scoped>
.base-alert {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 14px 18px;
  border-radius: var(--radius-input);
  font-size: 14px;
  font-weight: 700;
  line-height: 1.5;
}

.info {
  background: var(--color-sky);
}

.success {
  background: var(--color-green);
}

.error {
  background: var(--color-pink);
}

.mark {
  line-height: 1.5;
}
</style>
