import { createRouter, createWebHistory } from 'vue-router'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      name: 'event-list',
      component: () => import('@/views/event/EventListView.vue'),
    },
    {
      path: '/events/:eventId',
      name: 'event-detail',
      component: () => import('@/views/event/EventDetailView.vue'),
    },
    {
      path: '/login',
      name: 'login',
      component: () => import('@/views/auth/LoginView.vue'),
    },
    {
      path: '/signup',
      name: 'signup',
      component: () => import('@/views/auth/SignupView.vue'),
    },
    {
      path: '/stores/:storeId',
      name: 'store-detail',
      component: () => import('@/views/store/StoreDetailView.vue'),
    },
  ],
})

export default router
