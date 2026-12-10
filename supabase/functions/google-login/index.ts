// Supabase Edge Function: google-login
// 画面から { credential: GoogleのIDトークン, nonce } を受け取り、
// メールアドレスを保存せずに Supabase のセッションを返す。
//
// 必要な秘密の値（Supabase の管理画面 > Edge Functions > Secrets で設定）
//   GOOGLE_CLIENT_ID  … Google Cloud で作った OAuth クライアント ID
//   LOGIN_SECRET      … 32文字以上のランダムな文字列。絶対に変えない・なくさない
//   ALLOWED_ORIGINS   … アプリのURL（カンマ区切り）例: https://example.com,http://localhost:5173
//   PSEUDO_EMAIL_DOMAIN（任意）… ダミーのメールアドレスのドメイン。既定は users.invalid
// SUPABASE_URL と、Supabase の鍵（SUPABASE_SECRET_KEYS など）は自動で入る。

import { createClient } from '@supabase/supabase-js'
import { createRemoteJWKSet } from 'jose'
import {
  GOOGLE_JWKS_URL,
  LoginError,
  handleGoogleLogin,
  type AuthBackend,
  type Session,
} from '../_shared/google-login-core.ts'

const env = (k: string) => Deno.env.get(k) ?? ''
const SUPABASE_URL = env('SUPABASE_URL')
// 新しい鍵（sb_secret_ / sb_publishable_）を優先し、なければ古い鍵を使う
function pickKey(jsonVar: string, legacyVar: string): string {
  try {
    const keys = JSON.parse(env(jsonVar)) as Record<string, string>
    if (keys && typeof keys.default === 'string' && keys.default) return keys.default
  } catch {
    // 新しい鍵が設定されていない
  }
  return env(legacyVar)
}
const SERVICE_ROLE_KEY = pickKey('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY')
const ANON_KEY = pickKey('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY')
const GOOGLE_CLIENT_ID = env('GOOGLE_CLIENT_ID')
const LOGIN_SECRET = env('LOGIN_SECRET')
const PSEUDO_EMAIL_DOMAIN = env('PSEUDO_EMAIL_DOMAIN') || 'users.invalid'
const ALLOWED_ORIGINS = env('ALLOWED_ORIGINS')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean)

const MAX_BODY_BYTES = 8 * 1024

const googleKeys = createRemoteJWKSet(new URL(GOOGLE_JWKS_URL))
const noSession = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }
const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, noSession)
const publicClient = createClient(SUPABASE_URL, ANON_KEY, noSession)

const backend: AuthBackend = {
  async markTokenUsed(jti, expiresAt) {
    const { error } = await admin.from('used_login_tokens').insert({ jti, expires_at: expiresAt.toISOString() })
    if (error) {
      if (error.code === '23505') return false // すでに使われた証明
      throw new Error('mark_token_failed')
    }
    // ときどき期限切れの記録を掃除する
    if (Math.random() < 0.02) {
      await admin.from('used_login_tokens').delete().lt('expires_at', new Date().toISOString())
    }
    return true
  },
  async signInWithPassword(email, password) {
    const { data, error } = await publicClient.auth.signInWithPassword({ email, password })
    if (error) {
      if (error.code === 'invalid_credentials' || error.status === 400) return null
      throw new Error('sign_in_failed')
    }
    const s = data.session
    if (!s) return null
    const session: Session = {
      access_token: s.access_token,
      refresh_token: s.refresh_token,
      expires_in: s.expires_in,
      expires_at: s.expires_at,
      token_type: s.token_type,
    }
    return session
  },
  async createUser(email, password) {
    const { error } = await admin.auth.admin.createUser({ email, password, email_confirm: true })
    if (error && error.code !== 'email_exists' && error.status !== 422) {
      throw new Error('create_user_failed')
    }
  },
}

function corsHeaders(origin: string | null): Record<string, string> {
  const h: Record<string, string> = {
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Max-Age': '600',
    Vary: 'Origin',
  }
  if (origin && ALLOWED_ORIGINS.includes(origin)) h['Access-Control-Allow-Origin'] = origin
  return h
}

function json(status: number, body: unknown, origin: string | null): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders(origin),
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  })
}

Deno.serve(async (req) => {
  const origin = req.headers.get('Origin')
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(origin) })
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' }, origin)
  if (!origin || !ALLOWED_ORIGINS.includes(origin)) return json(403, { error: 'forbidden' }, origin)

  const length = Number(req.headers.get('Content-Length') ?? '0')
  if (length > MAX_BODY_BYTES) return json(413, { error: 'bad_request' }, origin)

  let body: unknown
  try {
    const text = await req.text()
    if (text.length > MAX_BODY_BYTES) return json(413, { error: 'bad_request' }, origin)
    body = JSON.parse(text)
  } catch {
    return json(400, { error: 'bad_request' }, origin)
  }

  try {
    const session = await handleGoogleLogin(body, {
      clientId: GOOGLE_CLIENT_ID,
      secret: LOGIN_SECRET,
      keys: googleKeys,
      backend,
      pseudoDomain: PSEUDO_EMAIL_DOMAIN,
    })
    return json(200, { session }, origin)
  } catch (e) {
    // 証明やメールアドレスはログに出さない。出すのは失敗の種類だけ。
    // 内部の失敗は、こちらで決めた名前（mark_token_failed など）のときだけ種類を出す
    const INTERNAL = ['mark_token_failed', 'sign_in_failed', 'create_user_failed']
    const detail = e instanceof Error && INTERNAL.includes(e.message) ? e.message : 'unexpected'
    const code = e instanceof LoginError ? e.code : 'internal'
    console.error(`google-login failed: ${code}${code === 'internal' ? ` (${detail})` : ''}`)
    const status = code === 'bad_request' ? 400 : code === 'invalid_token' || code === 'token_reused' ? 401 : 500
    return json(status, { error: status === 500 ? 'internal' : 'login_failed' }, origin)
  }
})
