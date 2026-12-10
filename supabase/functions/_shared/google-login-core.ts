// Googleでログイン → Supabaseのセッションを発行する処理の中心部分。
// Deno（Supabase Edge Function）と Node（テスト）の両方で動くよう、
// 外部とのやりとり（Supabase への問い合わせ）は引数で受け取る。
//
// 方針：Googleのアカウント番号（sub）だけを使い、メールアドレス・名前・アイコンは
// 受け取った瞬間に捨てる。保存も記録（ログ）もしない。

import { jwtVerify, type JWTVerifyGetKey } from 'jose'

export const GOOGLE_ISSUERS = ['https://accounts.google.com', 'accounts.google.com']
export const GOOGLE_JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs'

/** 利用者に見せるのは常に同じ文言。どの検査で落ちたかは外に出さない。 */
export class LoginError extends Error {
  constructor(public readonly code: LoginErrorCode) {
    super(code)
    this.name = 'LoginError'
  }
}
export type LoginErrorCode =
  | 'bad_request'
  | 'invalid_token'
  | 'token_reused'
  | 'server_misconfigured'
  | 'session_failed'

/** 検証が通ったときに取り出すもの。メールアドレスなどは意図的に含めない。 */
export interface VerifiedGoogleUser {
  sub: string
  jti: string
  exp: number
}

const MAX_TOKEN_LENGTH = 4096
const SUB_PATTERN = /^[0-9]{1,64}$/

export async function verifyGoogleIdToken(
  token: unknown,
  opts: {
    clientId: string
    keys: JWTVerifyGetKey
    nonce: unknown
    now?: Date
  },
): Promise<VerifiedGoogleUser> {
  if (typeof token !== 'string' || token.length === 0 || token.length > MAX_TOKEN_LENGTH) {
    throw new LoginError('bad_request')
  }
  if (typeof opts.nonce !== 'string' || opts.nonce.length < 16 || opts.nonce.length > 128) {
    throw new LoginError('bad_request')
  }
  if (!opts.clientId) throw new LoginError('server_misconfigured')

  let payload: Record<string, unknown>
  try {
    const result = await jwtVerify(token, opts.keys, {
      issuer: GOOGLE_ISSUERS,
      audience: opts.clientId,
      algorithms: ['RS256'],
      currentDate: opts.now,
      clockTolerance: 30,
      requiredClaims: ['sub', 'exp', 'iat', 'jti', 'nonce'],
    })
    payload = result.payload as Record<string, unknown>
  } catch {
    throw new LoginError('invalid_token')
  }

  const { sub, jti, exp, nonce } = payload
  if (typeof sub !== 'string' || !SUB_PATTERN.test(sub)) throw new LoginError('invalid_token')
  if (typeof jti !== 'string' || jti.length === 0 || jti.length > 256) throw new LoginError('invalid_token')
  if (typeof exp !== 'number') throw new LoginError('invalid_token')
  if (typeof nonce !== 'string' || !timingSafeEqual(nonce, opts.nonce)) {
    throw new LoginError('invalid_token')
  }

  // ここで payload を手放す。email / name / picture はどこにも渡さない。
  return { sub, jti, exp }
}

/**
 * アカウント番号から、Supabase の中で使う「ダミーのメールアドレス」と「パスワード」を作る。
 * 秘密の値（サーバーだけが知る）を使うので、外からは計算できず、元の番号にも戻せない。
 */
export async function derivePseudoCredentials(
  sub: string,
  secret: string,
  domain = 'users.invalid',
): Promise<{ email: string; password: string }> {
  if (!secret || secret.length < 32) throw new LoginError('server_misconfigured')
  if (!SUB_PATTERN.test(sub)) throw new LoginError('invalid_token')
  const idMac = await hmacSha256(secret, `mhrs-app:id:v1:${sub}`)
  const pwMac = await hmacSha256(secret, `mhrs-app:pw:v1:${sub}`)
  return {
    email: `g_${toHex(idMac).slice(0, 40)}@${domain}`,
    password: toBase64Url(pwMac),
  }
}

export interface Session {
  access_token: string
  refresh_token: string
  expires_in: number
  expires_at?: number
  token_type: string
}

/** Supabase とのやりとり。本番では supabase-js、テストでは偽物を渡す。 */
export interface AuthBackend {
  /** jti を「使用済み」として記録する。すでに使われていたら false。 */
  markTokenUsed(jti: string, expiresAt: Date): Promise<boolean>
  /** パスワードでログイン。資格情報が違えば null。 */
  signInWithPassword(email: string, password: string): Promise<Session | null>
  /** ユーザーを作る（メール確認済み扱い）。すでにいれば何もしない。 */
  createUser(email: string, password: string): Promise<void>
}

export async function handleGoogleLogin(
  body: unknown,
  deps: {
    clientId: string
    secret: string
    keys: JWTVerifyGetKey
    backend: AuthBackend
    pseudoDomain?: string
    now?: Date
  },
): Promise<Session> {
  if (!body || typeof body !== 'object') throw new LoginError('bad_request')
  const { credential, nonce } = body as Record<string, unknown>

  const user = await verifyGoogleIdToken(credential, {
    clientId: deps.clientId,
    keys: deps.keys,
    nonce,
    now: deps.now,
  })

  // 同じ証明を2回使えないようにする（盗まれた証明の使い回し対策）
  const fresh = await deps.backend.markTokenUsed(user.jti, new Date(user.exp * 1000))
  if (!fresh) throw new LoginError('token_reused')

  const { email, password } = await derivePseudoCredentials(user.sub, deps.secret, deps.pseudoDomain)

  let session = await deps.backend.signInWithPassword(email, password)
  if (!session) {
    await deps.backend.createUser(email, password)
    session = await deps.backend.signInWithPassword(email, password)
  }
  if (!session) throw new LoginError('session_failed')
  return session
}

// ---------- 小さな道具 ----------

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

async function hmacSha256(secret: string, message: string): Promise<Uint8Array> {
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(message)))
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

function toBase64Url(bytes: Uint8Array): string {
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
