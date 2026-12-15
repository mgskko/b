import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api } from './lib/api'
import type { MyStatus, Session, Settings } from './lib/types'

export type Draft = {
  clipIds: number[] // 고른 푸스카스 영상(표 수만큼, 중복 가능)
  rank1: number | null
  rank2: number | null
  rank3: number | null
  g1: number | null // 골든보이
  g2: number | null
  g3: number | null
}
const EMPTY: Draft = { clipIds: [], rank1: null, rank2: null, rank3: null, g1: null, g2: null, g3: null }
const DRAFT_KEY = 'bunnies-draft-v2'

type Ctx = {
  loading: boolean
  session: Session | null
  status: MyStatus
  settings: Settings | null
  draft: Draft
  setDraft: (d: Draft) => void
  clearDraft: () => void
  refresh: () => Promise<void>
  bootError: string
}

const AppCtx = createContext<Ctx>(null as unknown as Ctx)
export const useApp = () => useContext(AppCtx)

export function AppProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true)
  const [session, setSession] = useState<Session | null>(null)
  const [status, setStatus] = useState<MyStatus>({ member: null, hasVoted: false })
  const [settings, setSettings] = useState<Settings | null>(null)
  const [bootError, setBootError] = useState('')
  const [draft, setDraftState] = useState<Draft>(() => {
    try {
      return { ...EMPTY, ...JSON.parse(sessionStorage.getItem(DRAFT_KEY) || '{}') }
    } catch {
      return EMPTY
    }
  })

  const setDraft = useCallback((d: Draft) => {
    setDraftState(d)
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify(d))
  }, [])
  const clearDraft = useCallback(() => setDraft(EMPTY), [setDraft])

  const refresh = useCallback(async () => {
    // 세션·상태·설정을 모두 가져온 뒤 한 번에 반영(중간 상태로 라우트가 흔들리지 않게)
    const s = await api.getSession()
    if (s) {
      const [st, se] = await Promise.all([api.getMyStatus(), api.getSettings()])
      setSession(s)
      setStatus(st)
      setSettings(se)
    } else {
      const se = await api.getSettings().catch(() => null)
      setSession(null)
      setStatus({ member: null, hasVoted: false })
      setSettings(se)
    }
  }, [])

  useEffect(() => {
    refresh()
      .catch((e) => setBootError((e as Error).message))
      .finally(() => setLoading(false))
  }, [refresh])

  const value = useMemo(
    () => ({ loading, session, status, settings, draft, setDraft, clearDraft, refresh, bootError }),
    [loading, session, status, settings, draft, setDraft, clearDraft, refresh, bootError],
  )
  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>
}
