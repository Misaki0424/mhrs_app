<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { PageHeader, SectionTitle, UiButton } from '@/components/ui'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import { useAuthStore } from '@/stores/auth'
import meta from '@/data/generated/meta.json'

const auth = useAuthStore()
const router = useRouter()
const name = ref(auth.profile?.name ?? '')
const busy = ref(false)
const message = ref('')
const error = ref('')
const askSignOut = ref(false)

async function saveName() {
  if (busy.value) return
  busy.value = true
  message.value = ''
  error.value = ''
  try {
    await auth.updateName(name.value)
    message.value = '保存しました'
  } catch (e) {
    error.value = e instanceof Error ? e.message : '保存できませんでした'
  } finally {
    busy.value = false
  }
}

async function signOut() {
  askSignOut.value = false
  await auth.signOut()
  await router.replace({ name: 'login' })
}
</script>

<template>
  <PageHeader title="マイページ" />
  <main class="body">
    <section class="group">
      <SectionTitle><template #title>名前</template></SectionTitle>
      <form class="row" @submit.prevent="saveName">
        <input v-model="name" class="input" type="text" aria-label="名前" maxlength="30" autocomplete="nickname" />
        <UiButton variant="primary" type="submit" :disabled="busy || !name.trim()">保存</UiButton>
      </form>
      <p v-if="message" class="sub" role="status">{{ message }}</p>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
    </section>

    <section class="group">
      <SectionTitle><template #title>データについて</template></SectionTitle>
      <p class="sub">
        ゲームのデータ（Ver{{ meta.gameVersion }}）は <a :href="meta.sourceUrl" target="_blank" rel="noopener noreferrer">MHRice</a> の公開データから作っています。
        株式会社カプコンとは関係ありません。
      </p>
    </section>

    <section class="group">
      <SectionTitle><template #title>アカウント</template></SectionTitle>
      <div><UiButton @click="askSignOut = true">ログアウト</UiButton></div>
      <RouterLink to="/terms" class="sub">利用規約</RouterLink>
    </section>
  </main>
  <ConfirmDialog
    v-if="askSignOut"
    title="ログアウトしますか？"
    confirm-label="ログアウト"
    :danger="false"
    @confirm="signOut"
    @cancel="askSignOut = false"
  />
</template>

<style scoped>
.body { flex: 1; overflow-y: auto; padding: 24px var(--gutter) 48px; display: flex; flex-direction: column; gap: var(--sp-group); max-width: 640px; }
.group { display: flex; flex-direction: column; gap: var(--sp-item); align-items: flex-start; }
.row { width: 100%; display: flex; gap: 8px; align-items: center; }
.row .input { flex: 1; }
.sub { margin: 0; font-size: 12px; color: var(--text-sub); }
.error { margin: 0; }
</style>
