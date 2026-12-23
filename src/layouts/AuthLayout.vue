<script setup>
import chachaDuo from '@/assets/images/chacha-duo.png'
import chachaPink from '@/assets/images/chacha-pink.png'

defineProps({
  title: {
    type: String,
    required: true,
  },
  description: {
    type: String,
    default: '',
  },
})
</script>

<template>
  <div class="auth-layout">
    <section class="auth-visual" aria-hidden="true">
      <span class="sparkle sparkle-large">✦</span>
      <span class="sparkle sparkle-small">✦</span>
      <span class="sparkle sparkle-white">✦</span>
      <div class="visual-blob" />
      <p class="visual-copy">
        한정 수량도 놓치지 않게<br />
        <mark>차례대로</mark> 챙겨줄게!
      </p>
      <img class="visual-mascot" :src="chachaDuo" alt="" />
    </section>

    <main class="auth-panel">
      <RouterLink to="/" class="logo">
        <img :src="chachaPink" alt="" />
        <span>RE:KET</span>
      </RouterLink>

      <header class="auth-header">
        <h1 class="page-title">{{ title }}</h1>
        <p v-if="description" class="text-description">{{ description }}</p>
      </header>

      <div class="auth-body">
        <slot />
      </div>

      <p v-if="$slots.footer" class="auth-footer">
        <slot name="footer" />
      </p>
    </main>
  </div>
</template>

<style scoped>
.auth-layout {
  min-height: 100vh;
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(420px, 520px);
  gap: 24px;
  padding: 24px;
}

.auth-visual {
  position: relative;
  overflow: hidden;
  border-radius: 40px;
  background: var(--color-sky);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 32px;
  padding: 48px;
}

.visual-blob {
  position: absolute;
  width: 420px;
  height: 420px;
  border-radius: 50%;
  background: var(--color-green);
  bottom: -230px;
  right: -60px;
}

.visual-copy {
  position: relative;
  font-size: 32px;
  font-weight: 800;
  line-height: var(--leading-compact);
  letter-spacing: -1px;
  text-align: center;
}

.visual-copy mark {
  background: var(--color-red);
  color: inherit;
  padding: 0 10px;
  border-radius: 14px;
}

.visual-mascot {
  position: relative;
  width: min(420px, 80%);
}

.sparkle {
  position: absolute;
  line-height: 1;
  color: var(--color-navy);
}

.sparkle-large {
  top: 64px;
  left: 18%;
  font-size: 30px;
}

.sparkle-small {
  bottom: 96px;
  left: 24%;
  font-size: 16px;
}

.sparkle-white {
  top: 48px;
  right: 56px;
  font-size: 34px;
  color: var(--color-white);
}

.auth-panel {
  background: var(--color-white);
  border-radius: 40px;
  padding: 48px 48px 40px;
  display: flex;
  flex-direction: column;
  justify-content: center;
}

.logo {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 24px;
  font-weight: 800;
  text-decoration: none;
  margin-bottom: 36px;
  align-self: flex-start;
}

.logo img {
  height: 32px;
}

.auth-header {
  margin-bottom: 28px;
}

.auth-header h1 {
  font-size: 1.875rem;
}

.auth-header p {
  margin-top: 8px;
}

.auth-body :slotted(form) {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.auth-body :deep(form .base-button) {
  margin-top: 8px;
}

.auth-footer {
  margin-top: 24px;
  text-align: center;
  font-weight: 600;
  color: var(--color-navy-soft);
}

.auth-footer :slotted(a) {
  margin-left: 6px;
  color: var(--color-navy);
  font-weight: 800;
  text-decoration: none;
  background: var(--color-green);
  padding: 2px 8px;
  border-radius: 8px;
}

@media (max-width: 900px) {
  .auth-layout {
    grid-template-columns: minmax(0, 1fr);
  }

  .auth-visual {
    display: none;
  }
}

@media (max-width: 480px) {
  .auth-layout {
    padding: 12px;
  }

  .auth-panel {
    padding: 32px 20px;
  }
}
</style>
