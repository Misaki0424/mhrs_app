<script setup lang="ts">
import { useRouter } from 'vue-router'
import { PageHeader } from '@/components/ui'

const router = useRouter()
function back() {
  if (window.history.state?.back) router.back()
  else void router.push('/')
}
</script>

<template>
  <div class="terms">
    <PageHeader title="利用規約" back @back="back" />
    <main class="body">
      <!-- TODO：公開前に本文を書く（プライバシーポリシーの「メールアドレスは本人確認にだけ使い、保存しない」も入れる） -->
      <p>利用規約はこれから書きます。</p>
      <p class="sub">このアプリは非公式のファンツールです。株式会社カプコンとは関係ありません。</p>
    </main>
  </div>
</template>

<style scoped>
.terms { height: 100%; display: flex; flex-direction: column; }
.body { flex: 1; overflow-y: auto; padding: 24px var(--gutter) 48px; max-width: 720px; display: flex; flex-direction: column; gap: var(--sp-item); }
.body p { margin: 0; font-size: 14px; line-height: 1.8; }
.body .sub { font-size: 12px; color: var(--text-sub); }
</style>
