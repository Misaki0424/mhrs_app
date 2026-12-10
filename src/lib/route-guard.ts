// 画面の移動先を決めるルール（テストしやすいように、Vue Router から切り離している）

export interface AuthState {
  signedIn: boolean
  hasProfile: boolean
}
export interface RouteInfo {
  name: string
  requiresAuth: boolean
}

/** 移動してよければ null、ほかの画面へ回すならその画面の名前を返す */
export function decideRedirect(state: AuthState, to: RouteInfo): string | null {
  if (to.name === 'login') return state.signedIn ? (state.hasProfile ? 'home' : 'welcome') : null
  if (to.name === 'welcome') {
    if (!state.signedIn) return 'login'
    return state.hasProfile ? 'home' : null
  }
  if (!to.requiresAuth) return null
  if (!state.signedIn) return 'login'
  if (!state.hasProfile) return 'welcome'
  return null
}

/** 戻り先（?next=）として使ってよいアプリ内のパスだけを返す。外のサイトや変な値は「/」 */
export function safeNext(next: unknown): string {
  if (typeof next !== 'string') return '/'
  if (!next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return '/'
  if (next.startsWith('/login') || next.startsWith('/welcome')) return '/'
  return next
}
