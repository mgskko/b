// 실제 Supabase 백엔드. 모든 데이터 접근은 RPC(security definer)로만 합니다.
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { AdminClip, AdminMemberRow, Api, Clip, Member, MyStatus, Results, Session, Settings } from './types'

const URL_ = import.meta.env.VITE_SUPABASE_URL
const KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
/** 'supabase'(기본): Supabase Kakao provider / 'edge': Edge Function 우회(닉네임만 요청) */
const LOGIN_MODE = import.meta.env.VITE_KAKAO_LOGIN === 'edge' ? 'edge' : 'supabase'
const KAKAO_REST_KEY = import.meta.env.VITE_KAKAO_REST_KEY

let client: SupabaseClient | null = null
function sb(): SupabaseClient {
  if (!URL_ || !KEY) throw new Error('VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY 가 설정되지 않았습니다.')
  client ??= createClient(URL_, KEY, {
    auth: {
      // 해시 라우팅(#/...)과 충돌하지 않도록 토큰 대신 ?code= 로 돌아오는 PKCE 사용
      flowType: 'pkce',
      detectSessionInUrl: LOGIN_MODE === 'supabase',
      persistSession: true,
      autoRefreshToken: true,
    },
  })
  return client
}

/** 로그인 후 돌아올 주소: 해시·쿼리를 뺀 사이트 주소 (예: https://mgskko.github.io/b/) */
const siteUrl = () => `${location.origin}${location.pathname}`

function cleanUrl() {
  const u = new URL(location.href)
  if (u.searchParams.has('code') || u.searchParams.has('state') || u.searchParams.has('error')) {
    history.replaceState(null, '', `${u.origin}${u.pathname}${u.hash || '#/'}`)
  }
}

async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await sb().rpc(fn, args)
  if (error) throw new Error(error.message)
  return data as T
}

let redirectHandled: Promise<void> | null = null
/** 카카오에서 돌아온 직후의 URL 처리 */
function handleRedirect(): Promise<void> {
  return (redirectHandled ??= (async () => {
    const q = new URLSearchParams(location.search)
    const kakaoErr = q.get('error_description') || q.get('error')
    if (kakaoErr) {
      cleanUrl()
      throw new Error(`카카오 로그인 실패: ${kakaoErr}`)
    }
    if (LOGIN_MODE === 'edge' && q.get('code')) {
      const code = q.get('code')!
      const state = q.get('state')
      const expected = sessionStorage.getItem('kakao-state')
      sessionStorage.removeItem('kakao-state')
      cleanUrl()
      if (!state || state !== expected) throw new Error('로그인 요청이 만료되었습니다. 다시 시도해 주세요.')
      const { data, error } = await sb().functions.invoke('kakao-login', { body: { code, redirectUri: siteUrl() } })
      if (error || !data?.token_hash) throw new Error(data?.error || error?.message || '로그인에 실패했습니다.')
      const v = await sb().auth.verifyOtp({ token_hash: data.token_hash, type: 'magiclink' })
      if (v.error) throw new Error(v.error.message)
      return
    }
    // supabase 모드: detectSessionInUrl 이 ?code= 를 교환한다. 초기화가 끝나길 기다린 뒤 주소 정리
    await sb().auth.getSession()
    cleanUrl()
  })())
}

export const supabaseApi: Api = {
  async getSession(): Promise<Session | null> {
    await handleRedirect()
    const { data } = await sb().auth.getSession()
    const user = data.session?.user
    if (!user) return null
    const m = user.user_metadata ?? {}
    const nickname = m.nickname || m.name || m.full_name || m.preferred_username || m.user_name || '카카오 사용자'
    const isAdmin = await rpc<boolean>('is_admin')
    return { userId: user.id, nickname, isAdmin }
  },

  async signIn() {
    if (LOGIN_MODE === 'edge') {
      if (!KAKAO_REST_KEY) throw new Error('VITE_KAKAO_REST_KEY 가 설정되지 않았습니다.')
      const state = crypto.randomUUID()
      sessionStorage.setItem('kakao-state', state)
      const p = new URLSearchParams({
        client_id: KAKAO_REST_KEY,
        redirect_uri: siteUrl(),
        response_type: 'code',
        scope: 'profile_nickname', // 닉네임만 요청
        state,
      })
      location.assign(`https://kauth.kakao.com/oauth/authorize?${p}`)
      return
    }
    const { error } = await sb().auth.signInWithOAuth({ provider: 'kakao', options: { redirectTo: siteUrl() } })
    if (error) throw new Error(error.message)
  },

  async signOut() {
    await sb().auth.signOut()
    sessionStorage.clear()
  },

  async getMyStatus(): Promise<MyStatus> {
    const rows = await rpc<{ member_id: number | null; member_name: string | null; has_voted: boolean }[]>('my_status')
    const r = rows[0]
    return { member: r?.member_id ? { id: r.member_id, name: r.member_name! } : null, hasVoted: !!r?.has_voted }
  },

  listMembers: () => rpc<Member[]>('list_members'),

  async claimMember(code, memberId) {
    await rpc('claim_member', { p_code: code, p_member_id: memberId })
  },

  async getSettings(): Promise<Settings> {
    const rows = await rpc<{ voting_open: boolean; closes_at: string | null; results_public: boolean }[]>('get_settings')
    const r = rows[0]
    return { votingOpen: r.voting_open, closesAt: r.closes_at, resultsPublic: r.results_public }
  },

  listClips: () => rpc<Clip[]>('list_clips'),

  async submitVote(s) {
    await rpc('submit_vote', { p_clip_id: s.clipId, p_rank1: s.rank1, p_rank2: s.rank2, p_rank3: s.rank3 })
  },

  async getResults(): Promise<Results> {
    const r = await rpc<Results>('get_results')
    return {
      totalVoters: Number(r.totalVoters),
      puskas: r.puskas.map((p) => ({ ...p, votes: Number(p.votes) })),
      ballon: r.ballon.map((b) => ({ ...b, points: +b.points, rank1: +b.rank1, rank2: +b.rank2, rank3: +b.rank3 })),
    }
  },

  adminOverview: () => rpc<AdminMemberRow[]>('admin_overview'),

  async adminSetSettings(patch) {
    const cur = await supabaseApi.getSettings()
    const n = { ...cur, ...patch }
    await rpc('admin_update_settings', { p_voting_open: n.votingOpen, p_closes_at: n.closesAt, p_results_public: n.resultsPublic })
  },

  async adminUnlinkMember(memberId) {
    await rpc('admin_unlink_member', { p_member_id: memberId })
  },

  async adminListClips(): Promise<AdminClip[]> {
    const rows = await rpc<{ id: number; number: number; file: string; scorer_member_id: number; active: boolean }[]>('admin_list_clips')
    return rows.map((r) => ({ id: r.id, number: r.number, file: r.file, scorerMemberId: r.scorer_member_id, active: r.active }))
  },

  async adminAddClip(file, scorerMemberId) {
    await rpc('admin_add_clip', { p_file: file, p_scorer_member_id: scorerMemberId })
  },

  async adminSetClipActive(clipId, active) {
    await rpc('admin_set_clip_active', { p_clip_id: clipId, p_active: active })
  },
}
