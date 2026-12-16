// 실제 Supabase 백엔드. 모든 데이터 접근은 RPC(security definer)로만 합니다.
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { AdminClip, AdminMemberRow, Api, BallonResult, Clip, Member, MyStatus, Results, Session, Settings, AdminBallot } from './types'

const URL_ = import.meta.env.VITE_SUPABASE_URL
const KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
/**
 * 'edge'(기본): Edge Function 으로 카카오 로그인(닉네임만 요청).
 * 'supabase': Supabase Kakao provider. 이메일 동의항목을 항상 요청해서 비즈 앱이 아니면 KOE205 가 난다.
 */
const LOGIN_MODE = import.meta.env.VITE_KAKAO_LOGIN === 'supabase' ? 'supabase' : 'edge'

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

const num = (b: BallonResult): BallonResult => ({ ...b, points: +b.points, rank1: +b.rank1, rank2: +b.rank2, rank3: +b.rank3 })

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
      const state = crypto.randomUUID()
      sessionStorage.setItem('kakao-state', state)
      // 카카오 인증 주소(닉네임만 요청)는 Edge Function 이 만들어 준다
      const { data, error } = await sb().functions.invoke('kakao-login', {
        body: { action: 'authorize', redirectUri: siteUrl(), state },
      })
      if (error || !data?.url) throw new Error(data?.error || error?.message || '로그인을 시작하지 못했습니다.')
      location.assign(data.url)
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

  async listMembers(): Promise<Member[]> {
    const rows = await rpc<
      { id: number; name: string; claimed: boolean; ballon_eligible: boolean; golden_boy: boolean; puskas_votes: number }[]
    >('list_members')
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      claimed: r.claimed,
      ballonEligible: r.ballon_eligible,
      goldenBoy: r.golden_boy,
      puskasVotes: r.puskas_votes,
    }))
  },

  async claimMember(memberId) {
    await rpc('claim_member', { p_member_id: memberId })
  },

  async getSettings(): Promise<Settings> {
    const rows = await rpc<{ voting_open: boolean; closes_at: string | null; results_public: boolean }[]>('get_settings')
    const r = rows[0]
    return { votingOpen: r.voting_open, closesAt: r.closes_at, resultsPublic: r.results_public }
  },

  listClips: () => rpc<Clip[]>('list_clips'),

  async submitVote(s) {
    await rpc('submit_vote', {
      p_clip_ids: s.clipIds,
      p_rank1: s.rank1,
      p_rank2: s.rank2,
      p_rank3: s.rank3,
      p_g1: s.g1,
      p_g2: s.g2,
      p_g3: s.g3,
    })
  },

  async getResults(): Promise<Results> {
    const r = await rpc<Results>('get_results')
    return {
      totalVoters: Number(r.totalVoters),
      puskas: r.puskas.map((p) => ({ ...p, votes: Number(p.votes) })),
      ballon: r.ballon.map(num),
      golden: (r.golden ?? []).map(num),
    }
  },

  adminOverview: () => rpc<AdminMemberRow[]>('admin_overview'),

  async adminBallots(): Promise<AdminBallot[]> {
    type Row = { member_id: number; member_name: string; clip_numbers: number[] | null; rank1: number | null; rank2: number | null; rank3: number | null; g1: number | null; g2: number | null; g3: number | null }
    const rows = await rpc<Row[]>('admin_ballots')
    return rows.map((r) => ({
      memberId: r.member_id,
      memberName: r.member_name,
      clipNumbers: r.clip_numbers ?? [],
      rank: r.rank1 != null && r.rank2 != null && r.rank3 != null ? [r.rank1, r.rank2, r.rank3] : null,
      golden: r.g1 != null && r.g2 != null && r.g3 != null ? [r.g1, r.g2, r.g3] : null,
    }))
  },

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
