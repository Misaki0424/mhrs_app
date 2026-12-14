import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { decideRedirect } from '@/lib/route-guard'

// 画面を足すときは、ここに1行足す。ログインが必要な画面は meta.requiresAuth: true（メニュー付きの枠に入る）
const routes: RouteRecordRaw[] = [
  { path: '/login', name: 'login', component: () => import('@/views/LoginView.vue') },
  { path: '/welcome', name: 'welcome', component: () => import('@/views/OnboardingView.vue') },
  { path: '/terms', name: 'terms', component: () => import('@/views/TermsView.vue'), meta: { title: '利用規約' } },

  // さがす：ログインなしでも使える（meta.shell でメニュー付きの枠に入る）
  { path: '/', name: 'home', component: () => import('@/views/SearchView.vue'), meta: { shell: true, title: 'さがす' } },
  { path: '/monster/:id', name: 'monster', component: () => import('@/views/MonsterView.vue'), meta: { shell: true } },
  { path: '/item/:id', name: 'item', component: () => import('@/views/ItemView.vue'), meta: { shell: true } },
  { path: '/skill/:id', name: 'skill', component: () => import('@/views/SkillView.vue'), meta: { shell: true } },
  { path: '/deco/:id', name: 'deco', component: () => import('@/views/DecoView.vue'), meta: { shell: true } },
  { path: '/armor/:id', name: 'armor', component: () => import('@/views/ArmorView.vue'), meta: { shell: true } },
  { path: '/weapon/:id', name: 'weapon', component: () => import('@/views/WeaponView.vue'), meta: { shell: true } },
  { path: '/quest/:id', name: 'quest', component: () => import('@/views/QuestView.vue'), meta: { shell: true } },
  { path: '/map/:id', name: 'map', component: () => import('@/views/MapView.vue'), meta: { shell: true } },
  // 手持ち・装備をくむ：記録は Supabase に置くので、ログインが必要
  { path: '/holdings', name: 'holdings', component: () => import('@/views/HoldingsView.vue'), meta: { requiresAuth: true, title: '手持ち' } },
  { path: '/build', name: 'build', component: () => import('@/views/BuildView.vue'), meta: { requiresAuth: true, title: '装備をくむ' } },
  // 読み取りのお試し（ログインなしで開ける。スマホで https のページから開く）
  { path: '/lab/scan', name: 'scan-lab', component: () => import('@/views/ScanLabView.vue'), meta: { title: '読み取りのお試し' } },
  { path: '/mypage', name: 'mypage', component: () => import('@/views/MyPageView.vue'), meta: { requiresAuth: true, title: 'マイページ' } },
  // 部品の見本帳（開発中だけ）
  ...(import.meta.env.DEV ? [{ path: '/ui', name: 'ui', component: () => import('@/views/UiCatalogView.vue') }] : []),
  { path: '/:pathMatch(.*)*', redirect: '/' },
]

export const router = createRouter({ history: createWebHistory(), routes })

router.beforeEach(async (to) => {
  const auth = useAuthStore()
  await auth.init()
  const target = decideRedirect(
    { signedIn: auth.signedIn, hasProfile: auth.hasProfile },
    { name: String(to.name ?? ''), requiresAuth: !!to.meta.requiresAuth },
  )
  if (target && target !== to.name) {
    // ログイン・初回設定のあとに、もともと開こうとしていた画面へ戻れるようにする
    if (target === 'login' || target === 'welcome') {
      const next = to.name === 'login' || to.name === 'welcome' ? to.query.next : to.fullPath
      return { name: target, query: typeof next === 'string' && next !== '/' ? { next } : {} }
    }
    return { name: target }
  }
  return true
})
