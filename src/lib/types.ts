export type Member = { id: number; name: string; claimed: boolean }

/** 투표자에게 보이는 후보 영상 (득점자 정보 없음) */
export type Clip = { id: number; number: number; file: string }

export type Settings = {
  votingOpen: boolean
  closesAt: string | null // ISO
  resultsPublic: boolean
}

export type Session = { userId: string; nickname: string; isAdmin: boolean }

export type MyStatus = { member: { id: number; name: string } | null; hasVoted: boolean }

export type Submission = { clipId: number; rank1: number; rank2: number; rank3: number }

export type PuskasResult = {
  clipId: number
  number: number
  file: string
  votes: number
  scorerMemberId: number
  scorerName: string
}
export type BallonResult = {
  memberId: number
  name: string
  points: number
  rank1: number
  rank2: number
  rank3: number
}
export type Results = {
  totalVoters: number
  puskas: PuskasResult[] // 득표 내림차순
  ballon: BallonResult[] // 판정 순서(점수 → 1위표 → 2위표)
}

export type AdminMemberRow = { id: number; name: string; linked: boolean; voted: boolean }
export type AdminClip = { id: number; number: number; file: string; scorerMemberId: number; active: boolean }

export interface Api {
  getSession(): Promise<Session | null>
  signIn(opts?: { mockAs?: string }): Promise<void>
  signOut(): Promise<void>

  getMyStatus(): Promise<MyStatus>
  listMembers(): Promise<Member[]>
  claimMember(memberId: number): Promise<void>

  getSettings(): Promise<Settings>
  listClips(): Promise<Clip[]>
  submitVote(sub: Submission): Promise<void>
  getResults(): Promise<Results>

  // 관리자
  adminOverview(): Promise<AdminMemberRow[]>
  adminSetSettings(patch: Partial<Settings>): Promise<void>
  adminUnlinkMember(memberId: number): Promise<void>
  adminListClips(): Promise<AdminClip[]>
  adminAddClip(file: string, scorerMemberId: number): Promise<void>
  adminSetClipActive(clipId: number, active: boolean): Promise<void>
}
