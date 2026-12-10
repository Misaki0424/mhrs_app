import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

if (!url || !publishableKey) {
  // .env の設定忘れにすぐ気づけるようにする
  console.error('VITE_SUPABASE_URL と VITE_SUPABASE_PUBLISHABLE_KEY を .env に設定してください')
}

// 画面側では公開してよい publishable キーだけを使う（secret キーは絶対に入れない）
export const supabase = createClient(url ?? '', publishableKey ?? '', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
})
