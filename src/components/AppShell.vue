<script setup lang="ts">
// ログイン後の画面の枠：PCは左にメニュー、スマホは下にメニュー
// 画面を足したら items に1行足す（アイコンは 24x24・線の太さ2 の SVG パス）
// マイページはメニューに出さず、各画面の右上（AccountButton）から開く
import { useRoute } from 'vue-router'

const route = useRoute()

const items = [
  {
    to: '/',
    label: 'さがす',
    icon: '<circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" />',
    match: (p: string) => p === '/' || /^\/(monster|item|skill|deco|armor|weapon|quest|map)\//.test(p),
  },
  {
    to: '/holdings',
    label: '手持ち',
    icon: '<rect x="3" y="7" width="18" height="13" rx="2" /><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /><path d="M3 12h18" />',
    match: (p: string) => p.startsWith('/holdings'),
  },
  {
    to: '/build',
    label: '装備をくむ',
    icon: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" /><path d="M9 12l2 2 4-4" />',
    match: (p: string) => p.startsWith('/build'),
  },
]
</script>

<template>
  <div class="shell">
    <nav class="side" aria-label="メイン">
      <RouterLink
        v-for="it in items"
        :key="it.to"
        :to="it.to"
        class="nav-item"
        :class="{ current: it.match(route.path) }"
        :aria-current="it.match(route.path) ? 'page' : undefined"
      >
        <!-- v-html はこのファイルに書いた固定のアイコンだけに使う（利用者の入力は入れない） -->
        <span class="icw"><svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" v-html="it.icon"></svg></span>
        {{ it.label }}
      </RouterLink>
    </nav>
    <div class="main"><slot /></div>
  </div>
</template>

<style scoped>
.shell { height: 100%; display: flex; }
.side {
  width: 84px; flex-shrink: 0; padding: 16px 6px 12px;
  display: flex; flex-direction: column; align-items: center; gap: 6px;
  background: var(--nav-bg); border-right: 1px solid var(--border);
}
.nav-item {
  position: relative; width: 72px; height: 64px; padding: 0;
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px;
  background: transparent; color: var(--text-sub); border: none; border-radius: var(--radius-m);
  font-size: 12px; font-weight: 500; white-space: nowrap; text-decoration: none; cursor: pointer;
  transition: background 0.15s, color 0.15s;
}
.nav-item:hover { color: var(--text); }
.nav-item.current { color: var(--accent-ink); font-weight: 800; }
.nav-item.current:hover { color: var(--accent-ink); }
/* 今いる画面：アイコンをオレンジの札に入れる（アイコン札と同じ形） */
.icw { width: 40px; height: 32px; border-radius: 6px; display: flex; align-items: center; justify-content: center; }
.nav-item.current .icw { background: var(--accent); color: var(--on-accent); }
.ic { width: 22px; height: 22px; }
.main { flex: 1; min-width: 0; display: flex; flex-direction: column; }

/* スマホ：メニューを下に並べる */
@media (max-width: 640px) {
  .shell { flex-direction: column-reverse; }
  .side {
    width: 100%; height: 60px; padding: 4px 8px calc(4px + env(safe-area-inset-bottom));
    flex-direction: row; justify-content: space-around;
    border-right: none; border-top: 1px solid var(--border);
  }
  .nav-item { width: 56px; height: 52px; gap: 3px; font-size: 10px; }
  .icw { width: 36px; height: 28px; }
  .ic { width: 20px; height: 20px; }
  .main { min-height: 0; }
}
</style>
