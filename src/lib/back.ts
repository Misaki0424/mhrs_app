// 詳しいページの「戻る」：前の画面があれば戻り、なければ「さがす」へ
import { useRouter } from 'vue-router'

export function useBack() {
  const router = useRouter()
  return () => {
    if (window.history.length > 1) router.back()
    else void router.push('/')
  }
}
