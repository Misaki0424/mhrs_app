<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { safeNext } from '@/lib/route-guard'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
const router = useRouter()
const route = useRoute()
const name = ref('')
const busy = ref(false)
const error = ref('')
const valid = computed(() => {
  const n = name.value.trim().length
  return n >= 1 && n <= 30
})

async function submit() {
  if (!valid.value || busy.value) return
  busy.value = true
  error.value = ''
  try {
    await auth.createProfile(name.value)
    await router.replace(safeNext(route.query.next))
  } catch (e) {
    error.value = e instanceof Error ? e.message : '保存できませんでした'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <main class="onboarding">
    <form class="column" @submit.prevent="submit">
      <div class="head">
        <h1>はじめに、お名前を教えてください</h1>
        <p class="sub">ほかの人に見える場所に表示されます。あとからマイページで変えられます。</p>
      </div>
      <input v-model="name" class="input" type="text" aria-label="名前" maxlength="30" autocomplete="nickname" />
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <div class="actions">
        <button class="btn btn-primary" type="submit" :disabled="!valid || busy">はじめる</button>
      </div>
    </form>
  </main>
</template>

<style scoped>
.onboarding { min-height: 100%; display: flex; align-items: center; justify-content: center; padding: 24px; }
.column { width: 520px; max-width: 100%; display: flex; flex-direction: column; gap: 22px; }
.head { display: flex; flex-direction: column; gap: 8px; }
h1 { margin: 0; font-size: 23px; }
.sub { margin: 0; font-size: 12px; color: var(--text-sub); }
.actions { display: flex; justify-content: flex-end; }
</style>
