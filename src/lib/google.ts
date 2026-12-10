// Google Identity Services（GIS）の「Googleでログイン」ボタンを出す。
// ボタンが返す証明（IDトークン）は、そのままサーバー処理 google-login に渡す。

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize(config: Record<string, unknown>): void
          renderButton(el: HTMLElement, options: Record<string, unknown>): void
          disableAutoSelect(): void
        }
      }
    }
  }
}

const GIS_SRC = 'https://accounts.google.com/gsi/client'
let loading: Promise<void> | null = null

export function loadGoogleScript(): Promise<void> {
  if (window.google?.accounts?.id) return Promise.resolve()
  if (loading) return loading
  loading = new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.src = GIS_SRC
    s.async = true
    s.defer = true
    s.onload = () => resolve()
    s.onerror = () => {
      loading = null
      reject(new Error('Googleのログイン部品を読み込めませんでした'))
    }
    document.head.appendChild(s)
  })
  return loading
}

/** 1回のログインごとに作る使い捨ての値。証明の中に入り、サーバーで照合する。 */
export function createNonce(): string {
  const bytes = new Uint8Array(24)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

export async function renderGoogleButton(
  el: HTMLElement,
  onCredential: (credential: string, nonce: string) => void,
): Promise<void> {
  await loadGoogleScript()
  const id = window.google!.accounts.id
  const nonce = createNonce()
  id.initialize({
    client_id: import.meta.env.VITE_GOOGLE_CLIENT_ID,
    nonce,
    ux_mode: 'popup',
    auto_select: false,
    itp_support: true,
    use_fedcm_for_button: true,
    callback: (res: { credential?: string }) => {
      if (res.credential) onCredential(res.credential, nonce)
    },
  })
  id.renderButton(el, {
    type: 'standard',
    theme: 'filled_black',
    size: 'large',
    text: 'signin_with',
    shape: 'rectangular',
    locale: 'ja',
    width: 340,
  })
}
