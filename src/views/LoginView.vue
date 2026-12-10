<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { renderGoogleButton } from '@/lib/google'
import { useAuthStore } from '@/stores/auth'
import { safeNext } from '@/lib/route-guard'
import AppMark from '@/components/AppMark.vue'

const auth = useAuthStore()
const router = useRouter()
const route = useRoute()
const buttonEl = ref<HTMLElement | null>(null)
const busy = ref(false)
const error = ref('')


async function onCredential(credential: string, nonce: string) {
  busy.value = true
  error.value = ''
  try {
    await auth.signInWithGoogleCredential(credential, nonce)
    // 外部サイトへ飛ばされないよう、戻り先はアプリ内のパスだけ受け付ける
    const next = safeNext(route.query.next)
    await router.replace(auth.hasProfile ? next : { name: 'welcome', query: next !== '/' ? { next } : {} })
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'ログインに失敗しました'
    // 使い捨ての値を作り直すため、ボタンを出し直す
    if (buttonEl.value) await renderGoogleButton(buttonEl.value, onCredential)
  } finally {
    busy.value = false
  }
}

onMounted(async () => {
  try {
    if (buttonEl.value) await renderGoogleButton(buttonEl.value, onCredential)
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'ログインの準備に失敗しました'
  }
})
</script>

<template>
  <main class="login">
    <div class="column">
      <div class="card">
        <div class="brand">
          <AppMark :size="48" />
          <h1>[アプリ名]</h1>
        </div>
        <div ref="buttonEl" class="google" :aria-busy="busy"></div>
        <p v-if="busy" class="sub">ログインしています…</p>
        <p v-if="error" class="error" role="alert">{{ error }}</p>
        <p class="sub">
          ログインすると、<RouterLink to="/terms">利用規約</RouterLink>に同意したものとみなされます。
          Googleアカウントのメールアドレスは本人確認にだけ使い、保存しません。
        </p>
      </div>
      <p class="disclaimer">このアプリは非公式のファンツールです。株式会社カプコンとは関係ありません。</p>
    </div>
  </main>
</template>

<style scoped>
.login { min-height: 100%; display: flex; align-items: center; justify-content: center; position: relative; padding: 24px; }
.column { width: 380px; max-width: 100%; display: flex; flex-direction: column; align-items: stretch; gap: 16px; }
.card {
  padding: 24px var(--sp-pad); display: flex; flex-direction: column; gap: 16px;
  background: var(--card); border: var(--card-border); border-radius: var(--card-radius); box-shadow: var(--card-shadow);
}
h1 { margin: 0; font-size: 26px; line-height: 1.4; }
.brand { display: flex; align-items: center; gap: 12px; }
.google { min-height: 44px; }
.sub { margin: 0; font-size: 11px; line-height: 1.8; color: var(--text-sub); }
.disclaimer { margin: 24px 0 0; font-size: 11px; color: var(--text-faint); }
</style>
