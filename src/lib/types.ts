export type Member = {
  id: number
  name: string
  claimed: boolean
  ballonEligible: boolean // 발롱도르 후보 여부
  goldenBoy: boolean // 골든보이(올해 영입) 후보 여부
  puskasVotes: number // 푸스카스 표 수(보통 1)
}

/** 투표자에게 보이는 후보 영상 (득점자 정보 없음) */
export type Clip = { id: number; number: number; file: string }

export type Settings = {
  votingOpen: boolean
  closesAt: string | null // ISO
  resultsPublic: boolean
}

export type Session = { userId: string; nickname: string; isAdmin: boolean }

export type MyStatus = { member: { id: number; name: string } | null; hasVoted: boolean }

export type Submission = {
  clipIds: number[] // 길이 = 내 푸스카스 표 수. 같은 영상 중복 가능
  rank1: number
  rank2: number
  rank3: number
  g1: number // 골든보이
  g2: number
  g3: number
}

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
  golden: BallonResult[] // 골든보이. 같은 방식
}

export type AdminMemberRow = { id: number; name: string; linked: boolean; voted: boolean }
/** 관리자용: 멤버 한 명의 투표 내용 (발롱도르·골든보이는 멤버 id, 푸스카스는 후보 번호) */
export type AdminBallot = { memberId: number; memberName: string; clipNumbers: number[]; rank: [number, number, number] | null; golden: [number, number, number] | null }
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
  adminBallots(): Promise<AdminBallot[]>
  adminSetSettings(patch: Partial<Settings>): Promise<void>
  adminUnlinkMember(memberId: number): Promise<void>
  adminListClips(): Promise<AdminClip[]>
  adminAddClip(file: string, scorerMemberId: number): Promise<void>
  adminSetClipActive(clipId: number, active: boolean): Promise<void>
}
