<script setup lang="ts">
// ログイン後の画面の枠：PCは左にメニュー、スマホは下にメニュー
// 画面を足したら items に1行足す（アイコンは 24x24・線の太さ2 の SVG パス）
import { useRoute } from 'vue-router'

const route = useRoute()

const items = [
  { to: '/', label: 'ホーム', icon: '<path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V20h14V9.5" /><path d="M10 20v-6h4v6" />', match: (p: string) => p === '/' },
  { to: '/mypage', label: 'マイページ', icon: '<circle cx="12" cy="8" r="4" /><path d="M4 21c1-4 4.5-6 8-6s7 2 8 6" />', match: (p: string) => p.startsWith('/mypage') },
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
