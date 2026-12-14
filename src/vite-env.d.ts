/// <reference types="vite/client" />
interface ImportMetaEnv {
  readonly VITE_MOCK?: string
  readonly VITE_SUPABASE_URL?: string
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string
  readonly VITE_KAKAO_LOGIN?: 'supabase' | 'edge'
  readonly VITE_KAKAO_REST_KEY?: string
}
