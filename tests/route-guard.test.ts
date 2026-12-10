import { describe, it, expect } from 'vitest'
import { decideRedirect, safeNext } from '../src/lib/route-guard'

const out = { signedIn: false, hasProfile: false }
const newUser = { signedIn: true, hasProfile: false }
const member = { signedIn: true, hasProfile: true }
const page = (name: string, requiresAuth = true) => ({ name, requiresAuth })

describe('画面の移動ルール', () => {
  it('ログインしていない人は、ログインが必要な画面からログイン画面へ', () => {
    for (const n of ['home', 'mypage']) {
      expect(decideRedirect(out, page(n))).toBe('login')
    }
  })
  it('ログインしていない人も、ログイン画面と利用規約は見られる', () => {
    expect(decideRedirect(out, page('login', false))).toBeNull()
    expect(decideRedirect(out, page('terms', false))).toBeNull()
  })
  it('ログインしていない人は、初回設定へ行けない', () => {
    expect(decideRedirect(out, page('welcome', false))).toBe('login')
  })
  it('名前をまだ決めていない人は、どこへ行っても初回設定へ', () => {
    for (const n of ['home', 'mypage']) expect(decideRedirect(newUser, page(n))).toBe('welcome')
    expect(decideRedirect(newUser, page('login', false))).toBe('welcome')
    expect(decideRedirect(newUser, page('welcome', false))).toBeNull()
  })
  it('登録済みの人は、そのまま移動でき、ログイン画面と初回設定はホームへ', () => {
    expect(decideRedirect(member, page('mypage'))).toBeNull()
    expect(decideRedirect(member, page('login', false))).toBe('home')
    expect(decideRedirect(member, page('welcome', false))).toBe('home')
  })
})

describe('戻り先（?next=）', () => {
  it('アプリ内のパスはそのまま', () => {
    expect(safeNext('/mypage')).toBe('/mypage')
    expect(safeNext('/mypage?tab=装備')).toBe('/mypage?tab=装備')
  })
  it('外のサイト・おかしな値・ログイン関係はホームへ', () => {
    for (const bad of ['https://example.com', '//example.com', '/\\example.com', 'javascript:alert(1)', '', undefined, 123, ['/x'], '/login', '/welcome?next=/x']) {
      expect(safeNext(bad)).toBe('/')
    }
  })
})
