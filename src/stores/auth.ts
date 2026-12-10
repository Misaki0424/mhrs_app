import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'

export interface Profile {
  id: string
  name: string
}

export const useAuthStore = defineStore('auth', () => {
  const session = ref<Session | null>(null)
  const profile = ref<Profile | null>(null)
  const ready = ref(false)
  let initPromise: Promise<void> | null = null

  const signedIn = computed(() => !!session.value)
  const hasProfile = computed(() => !!profile.value)

  async function loadProfile() {
    const uid = session.value?.user.id
    if (!uid) {
      profile.value = null
      return
    }
    const { data, error } = await supabase
      .from('profiles')
      .select('id, name')
      .eq('id', uid)
      .maybeSingle()
    if (error) throw error
    profile.value = data as Profile | null
  }

  function init(): Promise<void> {
    if (initPromise) return initPromise
    initPromise = (async () => {
      const { data } = await supabase.auth.getSession()
      session.value = data.session
      await loadProfile().catch(() => (profile.value = null))
      supabase.auth.onAuthStateChange((_event, s) => {
        const changedUser = s?.user.id !== session.value?.user.id
        session.value = s
        if (changedUser) void loadProfile().catch(() => (profile.value = null))
      })
      ready.value = true
    })()
    return initPromise
  }

  /** Googleの証明をサーバー処理に渡して、セッションを受け取る */
  async function signInWithGoogleCredential(credential: string, nonce: string) {
    const { data, error } = await supabase.functions.invoke('google-login', {
      body: { credential, nonce },
    })
    if (error || !data?.session) throw new Error('ログインに失敗しました。もう一度お試しください')
    const { access_token, refresh_token } = data.session
    const { data: set, error: setError } = await supabase.auth.setSession({ access_token, refresh_token })
    if (setError) throw new Error('ログインに失敗しました。もう一度お試しください')
    session.value = set.session
    await loadProfile()
  }

  async function createProfile(name: string) {
    const uid = session.value?.user.id
    if (!uid) throw new Error('ログインしていません')
    const trimmed = name.trim()
    if (trimmed.length < 1 || trimmed.length > 30) throw new Error('名前は1〜30文字で入力してください')
    const { error } = await supabase.from('profiles').insert({ id: uid, name: trimmed })
    if (error) throw new Error('保存できませんでした。もう一度お試しください')
    await loadProfile()
  }

  async function updateName(name: string) {
    const uid = session.value?.user.id
    if (!uid) throw new Error('ログインしていません')
    const trimmed = name.trim()
    if (trimmed.length < 1 || trimmed.length > 30) throw new Error('名前は1〜30文字で入力してください')
    const { error } = await supabase.from('profiles').update({ name: trimmed }).eq('id', uid)
    if (error) throw new Error('保存できませんでした。もう一度お試しください')
    await loadProfile()
  }

  async function signOut() {
    await supabase.auth.signOut()
    session.value = null
    profile.value = null
    window.google?.accounts.id.disableAutoSelect()
  }

  return { session, profile, ready, signedIn, hasProfile, init, signInWithGoogleCredential, createProfile, updateName, signOut, loadProfile }
})
