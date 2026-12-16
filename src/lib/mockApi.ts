// VITE_MOCK=true 전용 가짜 백엔드. 브라우저 localStorage에 저장되며 서버 규칙(RPC)을 흉내 냅니다.
import { ballonPoints, compareBallon } from './scoring'
import { BASE, isVotingOpen } from './util'
import { MOCK_GOLDEN, MOCK_MEMBERS, MOCK_NOT_BALLON, MOCK_PUSKAS_VOTES } from './mockMembers'
import type { AdminClip, AdminMemberRow, Api, BallonResult, Clip, Member, Results, Session, Settings, Submission, AdminBallot } from './types'

const KEY = 'bunnies-mock-db-v3'
const SESSION_KEY = 'bunnies-mock-session-v1'
const ADMIN_USER = 'mock-admin'

type DB = {
  accounts: Record<string, string> // userId -> 카카오 닉네임
  members: { id: number; name: string; userId: string | null; ballonEligible: boolean; goldenBoy: boolean; puskasVotes: number }[]
  clips: AdminClip[]
  voters: number[] // member id (누가 투표했는지만)
  ballots: { id: string; rank1: number; rank2: number; rank3: number; g1: number; g2: number; g3: number }[] // 누구의 것인지 정보 없음
  puskasVotes: { id: string; clipId: number }[] // 투표지와도 연결 없음
  links?: Record<number, { ballotId: string; pvIds: string[] }> // 재투표용(서버의 voters.ballot_id/puskas_ids)
  settings: Settings
  nextClipId: number
}

let db: DB | null = null
let loading: Promise<DB> | null = null

// 동시에 여러 번 호출돼도 DB 객체는 하나만 만들도록 프라미스를 공유한다
function load(): Promise<DB> {
  if (db) return Promise.resolve(db)
  return (loading ??= init())
}

async function init(): Promise<DB> {
  const raw = localStorage.getItem(KEY)
  if (raw) {
    db = JSON.parse(raw) as DB
    return db
  }
  let seed: { number: number; file: string; scorerMemberId: number }[] = []
  try {
    seed = await (await fetch(`${BASE}clips/clips.json`)).json()
  } catch {
    /* clips.json 없으면 빈 목록 */
  }
  db = {
    accounts: { [ADMIN_USER]: '관리자(나)' },
    members: MOCK_MEMBERS.map((name, i) => ({
      id: i + 1,
      name,
      userId: null,
      ballonEligible: !MOCK_NOT_BALLON.includes(name),
      goldenBoy: MOCK_GOLDEN.includes(name),
      puskasVotes: MOCK_PUSKAS_VOTES[name] ?? 1,
    })),
    clips: seed.map((c, i) => ({ id: i + 1, number: c.number, file: c.file, scorerMemberId: c.scorerMemberId, active: true })),
    voters: [],
    ballots: [],
    puskasVotes: [],
    settings: {
      votingOpen: true,
      closesAt: new Date(Date.now() + 3 * 86400000).toISOString(),
      resultsPublic: false,
    },
    nextClipId: seed.length + 1,
  }
  save()
  return db
}
function save() {
  localStorage.setItem(KEY, JSON.stringify(db))
}
const sleep = () => new Promise((r) => setTimeout(r, 120))

function currentUser(): Session | null {
  const raw = localStorage.getItem(SESSION_KEY)
  return raw ? (JSON.parse(raw) as Session) : null
}
function requireUser(): Session {
  const u = currentUser()
  if (!u) throw new Error('로그인이 필요합니다.')
  return u
}
function requireAdmin(): Session {
  const u = requireUser()
  if (!u.isAdmin) throw new Error('관리자만 사용할 수 있습니다.')
  return u
}

export function resetMockDb() {
  localStorage.removeItem(KEY)
  localStorage.removeItem(SESSION_KEY)
  sessionStorage.clear()
  db = null
  loading = null
}

/** 로그인 화면(모의)에서 쓰는 계정 목록 */
export async function listMockAccounts(): Promise<{ userId: string; nickname: string; memberName: string | null }[]> {
  const d = await load()
  return Object.entries(d.accounts).map(([userId, nickname]) => ({
    userId,
    nickname,
    memberName: d.members.find((m) => m.userId === userId)?.name ?? null,
  }))
}

export const mockApi: Api = {
  async getSession() {
    await sleep()
    return currentUser()
  },

  async signIn(opts) {
    const d = await load()
    let userId = opts?.mockAs
    if (!userId || userId === 'new') {
      userId = `mock-${Math.random().toString(36).slice(2, 8)}`
      d.accounts[userId] = `카카오유저${Object.keys(d.accounts).length}`
      save()
    }
    const s: Session = { userId, nickname: d.accounts[userId] ?? '카카오유저', isAdmin: userId === ADMIN_USER }
    localStorage.setItem(SESSION_KEY, JSON.stringify(s))
  },

  async signOut() {
    localStorage.removeItem(SESSION_KEY)
    sessionStorage.clear()
  },

  async getMyStatus() {
    const d = await load()
    const u = requireUser()
    const m = d.members.find((x) => x.userId === u.userId)
    await sleep()
    return { member: m ? { id: m.id, name: m.name } : null, hasVoted: !!m && d.voters.includes(m.id) }
  },

  async listMembers(): Promise<Member[]> {
    const d = await load()
    requireUser()
    await sleep()
    return d.members.map((m) => ({
      id: m.id,
      name: m.name,
      claimed: m.userId !== null,
      ballonEligible: m.ballonEligible,
      goldenBoy: m.goldenBoy,
      puskasVotes: m.puskasVotes,
    }))
  },

  async claimMember(memberId) {
    const d = await load()
    const u = requireUser()
    await sleep()
    if (d.members.some((m) => m.userId === u.userId)) throw new Error('이미 멤버와 연결된 계정입니다.')
    const m = d.members.find((x) => x.id === memberId)
    if (!m) throw new Error('존재하지 않는 멤버입니다.')
    if (m.userId) throw new Error('이미 다른 사람이 선택한 이름입니다.')
    m.userId = u.userId
    save()
  },

  async getSettings() {
    const d = await load()
    await sleep()
    return { ...d.settings }
  },

  async listClips(): Promise<Clip[]> {
    const d = await load()
    requireUser()
    await sleep()
    // 득점자 정보는 내려주지 않음
    return d.clips.filter((c) => c.active).map((c) => ({ id: c.id, number: c.number, file: c.file }))
  },

  async submitVote(sub: Submission) {
    const d = await load()
    const u = requireUser()
    await sleep()
    const me = d.members.find((m) => m.userId === u.userId)
    if (!me) throw new Error('멤버 연결이 필요합니다.')
    if (!isVotingOpen(d.settings)) throw new Error('지금은 투표 기간이 아닙니다.')
    if (sub.clipIds.length !== me.puskasVotes || sub.clipIds.some((c) => c == null)) throw new Error('모든 항목을 선택해야 합니다.')
    if (sub.clipIds.some((cid) => !d.clips.some((c) => c.id === cid && c.active))) throw new Error('선택할 수 없는 영상입니다.')
    const check = (ids: number[], pool: 'ballonEligible' | 'goldenBoy', msg: string) => {
      if (ids.some((x) => x == null)) throw new Error('모든 항목을 선택해야 합니다.')
      if (new Set(ids).size !== 3) throw new Error('1·2·3위는 서로 다른 사람이어야 합니다.')
      if (ids.includes(me.id)) throw new Error('본인에게는 투표할 수 없습니다.')
      if (ids.some((r) => !d.members.some((m) => m.id === r))) throw new Error('존재하지 않는 멤버입니다.')
      if (ids.some((r) => !d.members.find((m) => m.id === r)![pool])) throw new Error(msg)
    }
    check([sub.rank1, sub.rank2, sub.rank3], 'ballonEligible', '발롱도르 후보가 아닌 멤버입니다.')
    check([sub.g1, sub.g2, sub.g3], 'goldenBoy', '골든보이 후보가 아닌 멤버입니다.')
    // 원자적으로: voters, ballots, puskasVotes 를 서로 연결 정보 없이 각각 기록
    // 재투표면 이전 표를 지우고 새로 기록
    d.links ??= {}
    const old = d.links[me.id]
    if (old) {
      d.ballots = d.ballots.filter((b) => b.id !== old.ballotId)
      d.puskasVotes = d.puskasVotes.filter((v) => !old.pvIds.includes(v.id))
    }
    if (!d.voters.includes(me.id)) d.voters.push(me.id)
    const ballotId = crypto.randomUUID()
    d.ballots.push({ id: ballotId, rank1: sub.rank1, rank2: sub.rank2, rank3: sub.rank3, g1: sub.g1, g2: sub.g2, g3: sub.g3 })
    const pvIds = sub.clipIds.map((clipId) => {
      const id = crypto.randomUUID()
      d.puskasVotes.push({ id, clipId })
      return id
    })
    d.links[me.id] = { ballotId, pvIds }
    save()
  },
  async getResults(): Promise<Results> {
    const d = await load()
    requireUser()
    await sleep()
    if (!d.settings.resultsPublic) throw new Error('아직 결과가 공개되지 않았습니다.')
    const nameOf = (id: number) => d.members.find((m) => m.id === id)?.name ?? '?'
    const puskas = d.clips
      .map((c) => ({
        clipId: c.id,
        number: c.number,
        file: c.file,
        votes: d.puskasVotes.filter((v) => v.clipId === c.id).length,
        scorerMemberId: c.scorerMemberId,
        scorerName: nameOf(c.scorerMemberId),
      }))
      .sort((a, b) => b.votes - a.votes || a.number - b.number)
    const tally = (pool: 'ballonEligible' | 'goldenBoy', k: ['rank1' | 'g1', 'rank2' | 'g2', 'rank3' | 'g3']): BallonResult[] =>
      d.members
        .filter((m) => m[pool])
        .map((m) => {
          const r1 = d.ballots.filter((b) => b[k[0]] === m.id).length
          const r2 = d.ballots.filter((b) => b[k[1]] === m.id).length
          const r3 = d.ballots.filter((b) => b[k[2]] === m.id).length
          return { memberId: m.id, name: m.name, rank1: r1, rank2: r2, rank3: r3, points: ballonPoints({ rank1: r1, rank2: r2, rank3: r3 }) }
        })
        .sort((a, b) => compareBallon(a, b) || a.memberId - b.memberId)
    const ballon = tally('ballonEligible', ['rank1', 'rank2', 'rank3'])
    const golden = tally('goldenBoy', ['g1', 'g2', 'g3'])
    return { totalVoters: d.voters.length, puskas, ballon, golden }
  },

  async adminOverview(): Promise<AdminMemberRow[]> {
    const d = await load()
    requireAdmin()
    await sleep()
    // 참여 여부만. 누가 누구에게 투표했는지는 구조상 알 수 없음
    return d.members.map((m) => ({ id: m.id, name: m.name, linked: m.userId !== null, voted: d.voters.includes(m.id) }))
  },

  async adminBallots(): Promise<AdminBallot[]> {
    const d = await load()
    requireAdmin()
    await sleep()
    const links = d.links ?? {}
    return d.members
      .filter((m) => d.voters.includes(m.id))
      .map((m) => {
        const l = links[m.id]
        const b = l ? d.ballots.find((x) => x.id === l.ballotId) : undefined
        const clipNumbers = (l?.pvIds ?? [])
          .map((id) => d.puskasVotes.find((v) => v.id === id)?.clipId)
          .map((cid) => d.clips.find((c) => c.id === cid)?.number)
          .filter((n): n is number => n != null)
          .sort((x, y) => x - y)
        return {
          memberId: m.id,
          memberName: m.name,
          clipNumbers,
          rank: b ? [b.rank1, b.rank2, b.rank3] : null,
          golden: b ? [b.g1, b.g2, b.g3] : null,
        }
      })
  },

  async adminSetSettings(patch) {
    const d = await load()
    requireAdmin()
    await sleep()
    d.settings = { ...d.settings, ...patch }
    save()
  },

  async adminUnlinkMember(memberId) {
    const d = await load()
    requireAdmin()
    await sleep()
    const m = d.members.find((x) => x.id === memberId)
    if (!m) throw new Error('존재하지 않는 멤버입니다.')
    if (d.voters.includes(m.id)) throw new Error('이미 투표한 멤버는 연결을 해제할 수 없습니다.')
    m.userId = null
    save()
  },

  async adminListClips() {
    const d = await load()
    requireAdmin()
    await sleep()
    return d.clips.map((c) => ({ ...c }))
  },

  async adminAddClip(file, scorerMemberId) {
    const d = await load()
    requireAdmin()
    await sleep()
    if (!/^[\w.\-가-힣]+\.mp4$/i.test(file)) throw new Error('파일명은 .mp4 로 끝나야 합니다.')
    if (d.clips.some((c) => c.file === file)) throw new Error('이미 등록된 파일입니다.')
    if (!d.members.some((m) => m.id === scorerMemberId)) throw new Error('득점자를 선택하세요.')
    const number = Math.max(0, ...d.clips.map((c) => c.number)) + 1
    d.clips.push({ id: d.nextClipId++, number, file, scorerMemberId, active: true })
    save()
  },

  async adminSetClipActive(clipId, active) {
    const d = await load()
    requireAdmin()
    await sleep()
    const c = d.clips.find((x) => x.id === clipId)
    if (!c) throw new Error('존재하지 않는 후보입니다.')
    if (d.ballots.length > 0) throw new Error('투표가 시작된 뒤에는 후보를 바꿀 수 없습니다.')
    c.active = active
    save()
  },
}

/** 테스트 전용: 나머지 멤버가 무작위로 투표한 상태를 만든다 (모의 모드에서만 사용) */
export async function mockFillVotes() {
  const d = await load()
  requireAdmin()
  const clips = d.clips.filter((c) => c.active)
  const pick = (pool: number[], n: number) => {
    const a = [...pool]
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[a[i], a[j]] = [a[j], a[i]]
    }
    return a.slice(0, n)
  }
  for (const m of d.members) {
    if (d.voters.includes(m.id)) continue
    const [r1, r2, r3] = pick(d.members.filter((x) => x.id !== m.id && x.ballonEligible).map((x) => x.id), 3)
    const [g1, g2, g3] = pick(d.members.filter((x) => x.id !== m.id && x.goldenBoy).map((x) => x.id), 3)
    d.voters.push(m.id)
    const ballotId = crypto.randomUUID()
    d.ballots.push({ id: ballotId, rank1: r1, rank2: r2, rank3: r3, g1, g2, g3 })
    const pvIds: string[] = []
    for (let i = 0; i < m.puskasVotes; i++) {
      const id = crypto.randomUUID()
      d.puskasVotes.push({ id, clipId: clips[Math.floor(Math.random() * clips.length)].id })
      pvIds.push(id)
    }
    d.links = { ...(d.links ?? {}), [m.id]: { ballotId, pvIds } }
  }
  save()
}
