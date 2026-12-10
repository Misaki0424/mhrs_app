import { describe, it, expect, beforeAll, vi } from 'vitest'
import {
  SignJWT,
  generateKeyPair,
  exportJWK,
  createLocalJWKSet,
  UnsecuredJWT,
  type JWK,
  type CryptoKey,
} from 'jose'
import {
  verifyGoogleIdToken,
  derivePseudoCredentials,
  handleGoogleLogin,
  LoginError,
  type AuthBackend,
  type Session,
} from '../supabase/functions/_shared/google-login-core'

const CLIENT_ID = '1234567890-abc.apps.googleusercontent.com'
const SECRET = 'test-secret-0123456789-abcdefghijklmnopqrstuvwxyz'
const NONCE = 'nonce-0123456789abcdef'
const GOOGLE_EMAIL = 'someone.private@gmail.com'
const GOOGLE_NAME = '山田 太郎'
const SUB = '109876543210987654321'
const NOW = new Date('2026-10-22T03:00:00Z')
const nowSec = Math.floor(NOW.getTime() / 1000)

let googleKey: CryptoKey
let attackerKey: CryptoKey
let keys: ReturnType<typeof createLocalJWKSet>
let jti = 0

beforeAll(async () => {
  const g = await generateKeyPair('RS256', { extractable: true })
  const a = await generateKeyPair('RS256', { extractable: true })
  googleKey = g.privateKey
  attackerKey = a.privateKey
  const pub: JWK = { ...(await exportJWK(g.publicKey)), kid: 'google-key-1', alg: 'RS256', use: 'sig' }
  keys = createLocalJWKSet({ keys: [pub] })
})

type Claims = Record<string, unknown>
function baseClaims(over: Claims = {}): Claims {
  return {
    iss: 'https://accounts.google.com',
    aud: CLIENT_ID,
    sub: SUB,
    email: GOOGLE_EMAIL,
    email_verified: true,
    name: GOOGLE_NAME,
    picture: 'https://example.com/me.png',
    iat: nowSec - 10,
    exp: nowSec + 3600,
    jti: `jti-${++jti}`,
    nonce: NONCE,
    ...over,
  }
}
async function sign(claims: Claims, opts: { key?: CryptoKey; kid?: string; alg?: string } = {}) {
  const c = { ...claims }
  for (const k of Object.keys(c)) if (c[k] === undefined) delete c[k]
  return new SignJWT(c)
    .setProtectedHeader({ alg: opts.alg ?? 'RS256', kid: opts.kid ?? 'google-key-1', typ: 'JWT' })
    .sign(opts.key ?? googleKey)
}
const verify = (token: unknown, nonce: unknown = NONCE, now = NOW) =>
  verifyGoogleIdToken(token, { clientId: CLIENT_ID, keys, nonce, now })

async function expectLoginError(p: Promise<unknown>, code: string) {
  await expect(p).rejects.toBeInstanceOf(LoginError)
  await expect(p).rejects.toMatchObject({ code })
}

// ---------------------------------------------------------------------------
describe('Googleの証明の検証', () => {
  it('正しい証明なら、アカウント番号だけを返す（メール・名前は返さない）', async () => {
    const r = await verify(await sign(baseClaims()))
    expect(Object.keys(r).sort()).toEqual(['exp', 'jti', 'sub'])
    expect(r.sub).toBe(SUB)
    expect(JSON.stringify(r)).not.toContain(GOOGLE_EMAIL)
    expect(JSON.stringify(r)).not.toContain(GOOGLE_NAME)
  })

  it('発行元が "accounts.google.com"（https なし）でも受け付ける', async () => {
    await expect(verify(await sign(baseClaims({ iss: 'accounts.google.com' })))).resolves.toBeTruthy()
  })

  it('別の鍵で署名された偽物ははじく', async () => {
    await expectLoginError(verify(await sign(baseClaims(), { key: attackerKey })), 'invalid_token')
  })

  it('知らない鍵ID（kid）の証明ははじく', async () => {
    await expectLoginError(verify(await sign(baseClaims(), { kid: 'unknown' })), 'invalid_token')
  })

  it('署名なし（alg: none）の証明ははじく', async () => {
    const unsigned = new UnsecuredJWT(baseClaims()).encode()
    await expectLoginError(verify(unsigned), 'invalid_token')
  })

  it('共通鍵方式（HS256）にすり替えた証明ははじく', async () => {
    const forged = await new SignJWT(baseClaims())
      .setProtectedHeader({ alg: 'HS256', kid: 'google-key-1' })
      .sign(new TextEncoder().encode('x'.repeat(32)))
    await expectLoginError(verify(forged), 'invalid_token')
  })

  it('中身を書き換えた証明（署名が合わない）ははじく', async () => {
    const t = await sign(baseClaims())
    const [h, , s] = t.split('.')
    const tampered = Buffer.from(JSON.stringify(baseClaims({ sub: '1' }))).toString('base64url')
    await expectLoginError(verify(`${h}.${tampered}.${s}`), 'invalid_token')
  })

  it('期限切れの証明ははじく', async () => {
    await expectLoginError(verify(await sign(baseClaims({ exp: nowSec - 120 }))), 'invalid_token')
  })

  it('未来に発行された証明（時計のずれを超える）ははじく', async () => {
    await expectLoginError(verify(await sign(baseClaims({ nbf: nowSec + 600 }))), 'invalid_token')
  })

  it('別のアプリ宛て（aud 違い）の証明ははじく', async () => {
    await expectLoginError(verify(await sign(baseClaims({ aud: 'other-app.apps.googleusercontent.com' }))), 'invalid_token')
  })

  it('Google以外が発行した証明（iss 違い）ははじく', async () => {
    await expectLoginError(verify(await sign(baseClaims({ iss: 'https://evil.example.com' }))), 'invalid_token')
  })

  it('nonce が一致しなければはじく', async () => {
    await expectLoginError(verify(await sign(baseClaims({ nonce: 'other-nonce-0123456789' }))), 'invalid_token')
  })

  it('証明に nonce が入っていなければはじく', async () => {
    await expectLoginError(verify(await sign(baseClaims({ nonce: undefined }))), 'invalid_token')
  })

  it('画面から nonce が送られてこなければはじく', async () => {
    const noNonce = verifyGoogleIdToken(await sign(baseClaims()), { clientId: CLIENT_ID, keys, nonce: undefined, now: NOW })
    await expectLoginError(noNonce, 'bad_request')
    await expectLoginError(verify(await sign(baseClaims()), 'short'), 'bad_request')
  })

  it('jti（証明の番号）がなければはじく', async () => {
    await expectLoginError(verify(await sign(baseClaims({ jti: undefined }))), 'invalid_token')
  })

  it('アカウント番号（sub）がなければ、または数字でなければはじく', async () => {
    await expectLoginError(verify(await sign(baseClaims({ sub: undefined }))), 'invalid_token')
    await expectLoginError(verify(await sign(baseClaims({ sub: 'abc' }))), 'invalid_token')
    await expectLoginError(verify(await sign(baseClaims({ sub: '' }))), 'invalid_token')
  })

  it('文字列でない・空・大きすぎる入力ははじく', async () => {
    await expectLoginError(verify(undefined), 'bad_request')
    await expectLoginError(verify(123), 'bad_request')
    await expectLoginError(verify(''), 'bad_request')
    await expectLoginError(verify('a'.repeat(5000)), 'bad_request')
  })

  it('壊れた文字列ははじく', async () => {
    await expectLoginError(verify('not.a.jwt'), 'invalid_token')
  })

  it('クライアントIDが設定されていなければ動かない', async () => {
    const p = verifyGoogleIdToken(await sign(baseClaims()), { clientId: '', keys, nonce: NONCE, now: NOW })
    await expectLoginError(p, 'server_misconfigured')
  })
})

// ---------------------------------------------------------------------------
describe('ダミーのメールアドレスとパスワードの作成', () => {
  it('同じアカウント番号なら毎回同じものになる', async () => {
    const a = await derivePseudoCredentials(SUB, SECRET)
    const b = await derivePseudoCredentials(SUB, SECRET)
    expect(a).toEqual(b)
  })

  it('アカウント番号が違えば別のものになる', async () => {
    const a = await derivePseudoCredentials(SUB, SECRET)
    const b = await derivePseudoCredentials('109876543210987654322', SECRET)
    expect(a.email).not.toBe(b.email)
    expect(a.password).not.toBe(b.password)
  })

  it('秘密の値が違えば別のものになる（外から計算できない）', async () => {
    const a = await derivePseudoCredentials(SUB, SECRET)
    const b = await derivePseudoCredentials(SUB, SECRET + 'x')
    expect(a.email).not.toBe(b.email)
    expect(a.password).not.toBe(b.password)
  })

  it('メールアドレスにもパスワードにも、アカウント番号がそのまま入らない', async () => {
    const a = await derivePseudoCredentials(SUB, SECRET)
    expect(a.email).not.toContain(SUB)
    expect(a.password).not.toContain(SUB)
    expect(a.email).toMatch(/^g_[0-9a-f]{40}@users\.invalid$/)
    expect(a.password.length).toBeGreaterThanOrEqual(40)
    expect(a.password.length).toBeLessThanOrEqual(72) // パスワードの保存方式（bcrypt）の上限以内
  })

  it('メールアドレスとパスワードは互いに関係のない値になる', async () => {
    const a = await derivePseudoCredentials(SUB, SECRET)
    expect(a.password).not.toContain(a.email.slice(2, 12))
  })

  it('秘密の値が短すぎる・空なら動かない', async () => {
    await expectLoginError(derivePseudoCredentials(SUB, 'short'), 'server_misconfigured')
    await expectLoginError(derivePseudoCredentials(SUB, ''), 'server_misconfigured')
  })
})

// ---------------------------------------------------------------------------
class FakeBackend implements AuthBackend {
  used = new Set<string>()
  users = new Map<string, string>()
  calls: unknown[][] = []
  failNextSignIn = false
  createRace = false

  async markTokenUsed(jti: string, expiresAt: Date) {
    this.calls.push(['markTokenUsed', jti, expiresAt.toISOString()])
    if (this.used.has(jti)) return false
    this.used.add(jti)
    return true
  }
  async signInWithPassword(email: string, password: string): Promise<Session | null> {
    this.calls.push(['signInWithPassword', email, password])
    if (this.failNextSignIn) {
      this.failNextSignIn = false
      return null
    }
    if (this.users.get(email) !== password) return null
    return { access_token: `at-${email}`, refresh_token: 'rt', expires_in: 3600, token_type: 'bearer' }
  }
  async createUser(email: string, password: string) {
    this.calls.push(['createUser', email, password])
    if (this.createRace) {
      // 同時に別のリクエストが先に作っていた、という状況
      this.users.set(email, password)
      return
    }
    if (!this.users.has(email)) this.users.set(email, password)
  }
}

describe('ログイン全体の流れ', () => {
  const run = async (backend: AuthBackend, body: unknown) =>
    handleGoogleLogin(body, { clientId: CLIENT_ID, secret: SECRET, keys, backend, now: NOW })

  it('初めての人：ユーザーを作ってセッションを返す', async () => {
    const be = new FakeBackend()
    const s = await run(be, { credential: await sign(baseClaims()), nonce: NONCE })
    expect(s.access_token).toMatch(/^at-g_[0-9a-f]{40}@users\.invalid$/)
    expect(be.calls.filter((c) => c[0] === 'createUser')).toHaveLength(1)
  })

  it('2回目以降の人：ユーザーは作らず、同じアカウントに入る', async () => {
    const be = new FakeBackend()
    const s1 = await run(be, { credential: await sign(baseClaims()), nonce: NONCE })
    be.calls = []
    const s2 = await run(be, { credential: await sign(baseClaims()), nonce: NONCE })
    expect(s2.access_token).toBe(s1.access_token)
    expect(be.calls.filter((c) => c[0] === 'createUser')).toHaveLength(0)
  })

  it('別のGoogleアカウントなら、別のアカウントになる', async () => {
    const be = new FakeBackend()
    const s1 = await run(be, { credential: await sign(baseClaims()), nonce: NONCE })
    const s2 = await run(be, { credential: await sign(baseClaims({ sub: '200000000000000000001' })), nonce: NONCE })
    expect(s1.access_token).not.toBe(s2.access_token)
  })

  it('同じ証明の使い回しははじく（盗まれた証明の再利用対策）', async () => {
    const be = new FakeBackend()
    const credential = await sign(baseClaims())
    await run(be, { credential, nonce: NONCE })
    await expectLoginError(run(be, { credential, nonce: NONCE }), 'token_reused')
  })

  it('使い回しをはじいたとき、ユーザー作成やログインは試みない', async () => {
    const be = new FakeBackend()
    const credential = await sign(baseClaims())
    await run(be, { credential, nonce: NONCE })
    be.calls = []
    await expect(run(be, { credential, nonce: NONCE })).rejects.toThrow()
    expect(be.calls.map((c) => c[0])).toEqual(['markTokenUsed'])
  })

  it('検証に失敗したら、Supabase には何も問い合わせない', async () => {
    const be = new FakeBackend()
    await expect(run(be, { credential: await sign(baseClaims(), { key: attackerKey }), nonce: NONCE })).rejects.toThrow()
    expect(be.calls).toHaveLength(0)
  })

  it('同時ログインで、作成の直前に別のリクエストがユーザーを作っていても入れる', async () => {
    const be = new FakeBackend()
    be.createRace = true
    const s = await run(be, { credential: await sign(baseClaims()), nonce: NONCE })
    expect(s.access_token).toBeTruthy()
  })

  it('作成後もログインできなければ失敗にする', async () => {
    const be: AuthBackend = {
      markTokenUsed: async () => true,
      signInWithPassword: async () => null,
      createUser: async () => {},
    }
    await expectLoginError(run(be, { credential: await sign(baseClaims()), nonce: NONCE }), 'session_failed')
  })

  it('Supabase 側でエラーが出たら、そのまま失敗にする（勝手に作らない）', async () => {
    const createUser = vi.fn(async () => {})
    const be: AuthBackend = {
      markTokenUsed: async () => true,
      signInWithPassword: async () => {
        throw new Error('sign_in_failed')
      },
      createUser,
    }
    await expect(run(be, { credential: await sign(baseClaims()), nonce: NONCE })).rejects.toThrow('sign_in_failed')
    expect(createUser).not.toHaveBeenCalled()
  })

  it('Googleのメールアドレス・名前・画像は、Supabase へ一切渡らない', async () => {
    const be = new FakeBackend()
    await run(be, { credential: await sign(baseClaims()), nonce: NONCE })
    await run(be, { credential: await sign(baseClaims()), nonce: NONCE })
    const everything = JSON.stringify(be.calls)
    expect(everything).not.toContain(GOOGLE_EMAIL)
    expect(everything).not.toContain('someone.private')
    expect(everything).not.toContain(GOOGLE_NAME)
    expect(everything).not.toContain('me.png')
    expect(everything).not.toContain(SUB) // アカウント番号そのものも渡らない
  })

  it('記録する jti の期限は、証明の期限と同じにする', async () => {
    const be = new FakeBackend()
    const exp = nowSec + 1800
    await run(be, { credential: await sign(baseClaims({ exp })), nonce: NONCE })
    expect(be.calls[0]).toEqual(['markTokenUsed', expect.any(String), new Date(exp * 1000).toISOString()])
  })

  it('本文がない・形がおかしい場合ははじく', async () => {
    const be = new FakeBackend()
    await expectLoginError(run(be, null), 'bad_request')
    await expectLoginError(run(be, 'text'), 'bad_request')
    await expectLoginError(run(be, {}), 'bad_request')
    await expectLoginError(run(be, { credential: await sign(baseClaims()) }), 'bad_request')
  })
})
