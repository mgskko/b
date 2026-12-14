import { mockApi } from './mockApi'
import { isMock } from './util'
import type { Api } from './types'

// 3단계에서 Supabase 구현으로 교체됩니다.
const notReady = new Proxy({} as Api, {
  get: () => () => Promise.reject(new Error('Supabase 연동은 아직 구현되지 않았습니다. VITE_MOCK=true 로 실행하세요.')),
})

export const api: Api = isMock ? mockApi : notReady
