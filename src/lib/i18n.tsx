// 한국어/영어 전환. 라이브러리 없이 사전 하나로 처리합니다.
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'

export type Lang = 'ko' | 'en'

const ko = {
  brand: 'FC 버니즈',
  season: '2026 시즌',
  ceremony: '연말 시상식',
  awards: '푸스카스상 · 골든보이 · 발롱도르',
  kakaoLogin: '카카오로 로그인',
  nicknameOnly: '카카오 닉네임만 사용합니다. 이메일은 받지 않습니다.',
  logout: '로그아웃',
  admin: '관리',
  loading: '불러오는 중…',
  admin_badge: '관리자',

  joinTitle: '본인 확인',
  joinDesc: '명단에서 내 이름을 선택하세요. 한 번 선택하면 잠깁니다.',
  joinConfirm: '"{name}" 이(가) 본인이 맞나요?\n선택하면 다른 사람이 고를 수 없고, 직접 바꿀 수 없습니다.',
  joinButton: '이 이름으로 확인',
  joinHelp: '이름을 잘못 골랐다면 관리자에게 연결 해제를 요청하세요.',

  stepPuskas: '푸스카스',
  stepBallon: '발롱도르',
  stepGolden: '골든보이',
  stepReview: '확인·제출',

  puskasTitle: '올해의 푸스카스상',
  puskasKicker: 'PUSKÁS AWARD',
  puskasDesc: '올해 최고의 골 1개를 골라주세요.',
  goalBy: '득점', assistBy: '도움', versus: '상대', venue: '구장', noAssist: '없음',
  nominee: '후보',
  pickNo: '{n}번 선택',
  picked: '✓ 선택됨',
  closedNotice: '지금은 투표 기간이 아닙니다. 영상 감상만 가능합니다.',
  nextBallon: '다음: 발롱도르',
  playClip: '영상 재생',
  closedToast: '아직 투표가 열리지 않았어요. 관리자가 투표를 열면 누를 수 있어요.',
  noVotesLeft: '투표권을 모두 사용했어요. 다른 골에서 − 로 빼면 옮길 수 있어요.',
  votedToast: '✓ {n}번 골에 투표했어요',
  votedToastMulti: '✓ {n}번 골에 1표 추가',
  removedToast: '{n}번 골에서 1표 뺐어요',
  mine: '✓ 내 투표',
  closedShort: '투표 준비 중 · 영상 감상만 가능합니다',
  noClips: '아직 후보 영상이 없습니다.',
  reelHint: '↑ 위로 넘겨서 다음 골 · 더블탭하면 투표',
  voteBtn: '투표',
  votedBtn: '선택됨',
  soundOn: '소리 켜기',
  soundOff: '소리 끄기',
  puskasMulti: '푸스카스 투표권이 {n}장 있습니다. 같은 골에 몰아서 줘도 됩니다.',
  votesUsed: '{a} / {b}표 사용',
  addVote: '표 추가',
  removeVote: '표 빼기',

  ballonTitle: '올해의 발롱도르',
  ballonKicker: "BALLON D'OR",
  ballonDesc: '본인을 제외한 {n}명 중 1·2·3위를 골라주세요.',
  points: '1위 3점 · 2위 2점 · 3위 1점',
  rank1: '1위', rank2: '2위', rank3: '3위',
  empty: '미선택',
  clear: '비우기',
  all: '전체',
  prev: '이전',
  nextReview: '다음: 확인',
  nextGolden: '다음: 골든보이',
  goldenTitle: '올해의 골든보이',
  goldenKicker: 'GOLDEN BOY',
  goldenDesc: '올해 영입된 선수 중 1·2·3위를 골라주세요. (본인 제외 {n}명)',
  apps: '경기', goals: '골', assists: '도움', crowns: '👑',
  statsAsOf: '스탯 기준일 {date}',

  reviewTitle: '투표 확인',
  edit: '수정',
  ptsN: '{n}점',
  cannotSubmit: '투표가 열려 있지 않아 제출할 수 없습니다.',
  submitNote: '세 부문이 한 번에 제출됩니다. 마감 전까지는 언제든 다시 투표할 수 있고, 마지막 투표만 반영됩니다.',
  submit: '제출하기',
  sureTitle: '정말 제출할까요?',
  sureDesc: '마감 전까지는 다시 투표해서 바꿀 수 있습니다.',
  sureDescRevote: '이전에 낸 투표는 이번 투표로 바뀝니다.',
  sureYes: '네, 제출합니다',
  sureNo: '다시 볼래요',
  submitting: '제출 중…',

  thanks: '투표해주셔서\n감사합니다',
  votedAs: '{name}님의 투표가 제출되었습니다.',
  notVoted: '아직 투표하지 않았습니다.',
  deadline: '투표 마감',
  revealAt: '결과는 시상식에서 공개됩니다.',
  tbd: '별도 안내',
  seeResults: '결과 보러가기',
  goVote: '투표하러 가기',
  revote: '다시 투표하기',
  revoteNote: '마감 전까지 다시 투표하면 이전 투표가 새 투표로 바뀝니다.',
  revoting: '다시 투표하는 중 · 제출하면 이전 투표가 바뀝니다',

  resultsTitle: '시상식 결과 발표',
  voters: '총 {n}명 참여',
  start: '발표 시작',
  winnerGoal: '우승골 · 후보 {n}번',
  votesN: '{n}표',
  andTheWinner: '그리고 올해의 발롱도르는…',
  nextBallon3: '다음: 발롱도르 3위 발표',
  nextGolden3: '다음: 골든보이 3위 발표',
  andGolden: '그리고 올해의 골든보이는…',
  reveal2: '2위 발표',
  reveal1: '1위 발표',
  seeAll: '전체 결과 보기',
  tieNote: '동점이면 1위표 수 → 2위표 수 순으로 판정했습니다.',
  tieRank: '공동 {n}위',
  rankN: '{n}위',
  votesBreakdown: '1위표 {a} · 2위표 {b} · 3위표 {c}',
  tapToReveal: '탭하여 공개',
}

type Dict = typeof ko

const en: Dict = {
  brand: 'FC BUNNIES',
  season: '2026 Season',
  ceremony: 'Awards Night',
  awards: 'Puskás Award · Golden Boy · Ballon d’Or',
  kakaoLogin: 'Log in with Kakao',
  nicknameOnly: 'Only your Kakao nickname is used. No email is collected.',
  logout: 'Log out',
  admin: 'Admin',
  loading: 'Loading…',
  admin_badge: 'Admin',

  joinTitle: 'Who are you?',
  joinDesc: 'Pick your name from the squad list. Once picked, it is locked to your account.',
  joinConfirm: 'Are you "{name}"?\nOnce confirmed, nobody else can pick this name and you cannot change it yourself.',
  joinButton: 'Confirm this name',
  joinHelp: 'Picked the wrong name? Ask the admin to unlink it.',

  stepPuskas: 'Puskás',
  stepBallon: 'Ballon d’Or',
  stepGolden: 'Golden Boy',
  stepReview: 'Review',

  puskasTitle: 'Puskás Award',
  puskasKicker: 'GOAL OF THE YEAR',
  puskasDesc: 'Pick the best goal of the year.',
  goalBy: 'Goal', assistBy: 'Assist', versus: 'Opponent', venue: 'Venue', noAssist: 'Solo',
  nominee: 'Nominee',
  pickNo: 'Pick #{n}',
  picked: '✓ Selected',
  closedNotice: 'Voting is not open right now. You can still watch the clips.',
  nextBallon: 'Next: Ballon d’Or',
  playClip: 'Play clip',
  closedToast: 'Voting is not open yet. You can vote once the admin opens it.',
  noVotesLeft: 'You have used all your votes. Remove one with − to move it.',
  votedToast: '✓ Voted for goal #{n}',
  votedToastMulti: '✓ +1 vote on goal #{n}',
  removedToast: '−1 vote from goal #{n}',
  mine: '✓ Your vote',
  closedShort: 'Voting is not open yet · watch only',
  noClips: 'No clips yet.',
  reelHint: '↑ Swipe up for the next goal · double-tap to vote',
  voteBtn: 'Vote',
  votedBtn: 'Voted',
  soundOn: 'Sound on',
  soundOff: 'Sound off',
  puskasMulti: 'You have {n} Puskás votes. You may put several on the same goal.',
  votesUsed: '{a} / {b} votes used',
  addVote: 'Add vote',
  removeVote: 'Remove vote',

  ballonTitle: 'Ballon d’Or',
  ballonKicker: 'PLAYER OF THE YEAR',
  ballonDesc: 'Rank your top 3 among the other {n} players.',
  points: '1st 3 pts · 2nd 2 pts · 3rd 1 pt',
  rank1: '1st', rank2: '2nd', rank3: '3rd',
  empty: 'Not selected',
  clear: 'Clear',
  all: 'All',
  prev: 'Back',
  nextReview: 'Next: Review',
  nextGolden: 'Next: Golden Boy',
  goldenTitle: 'Golden Boy',
  goldenKicker: 'BEST NEW SIGNING',
  goldenDesc: 'Rank your top 3 among this year’s new signings ({n} players, excluding yourself).',
  apps: 'Apps', goals: 'Goals', assists: 'Assists', crowns: '👑',
  statsAsOf: 'Stats as of {date}',

  reviewTitle: 'Review your vote',
  edit: 'Edit',
  ptsN: '{n} pts',
  cannotSubmit: 'Voting is not open, so you cannot submit.',
  submitNote: 'All three awards are submitted together. You can vote again any time before the deadline; only your latest vote counts.',
  submit: 'Submit',
  sureTitle: 'Submit your vote?',
  sureDesc: 'You can still change it by voting again before the deadline.',
  sureDescRevote: 'Your previous vote will be replaced by this one.',
  sureYes: 'Yes, submit',
  sureNo: 'Let me check again',
  submitting: 'Submitting…',

  thanks: 'Thank you\nfor voting',
  votedAs: 'Your vote as {name} has been submitted.',
  notVoted: 'You have not voted yet.',
  deadline: 'Voting closes',
  revealAt: 'Results will be revealed at the ceremony.',
  tbd: 'To be announced',
  seeResults: 'See results',
  goVote: 'Go vote',
  revote: 'Vote again',
  revoteNote: 'Voting again before the deadline replaces your previous vote.',
  revoting: 'Re-voting · submitting replaces your previous vote',

  resultsTitle: 'The Results',
  voters: '{n} players voted',
  start: 'Start the ceremony',
  winnerGoal: 'Winning goal · Nominee #{n}',
  votesN: '{n} votes',
  andTheWinner: 'And the Ballon d’Or goes to…',
  nextBallon3: 'Next: Ballon d’Or 3rd place',
  nextGolden3: 'Next: Golden Boy 3rd place',
  andGolden: 'And the Golden Boy goes to…',
  reveal2: 'Reveal 2nd place',
  reveal1: 'Reveal the winner',
  seeAll: 'Full standings',
  tieNote: 'Ties are broken by number of 1st-place votes, then 2nd-place votes.',
  tieRank: 'Joint {n}',
  rankN: '#{n}',
  votesBreakdown: '1st ×{a} · 2nd ×{b} · 3rd ×{c}',
  tapToReveal: 'Tap to reveal',
}

const dicts: Record<Lang, Dict> = { ko, en }
export type TKey = keyof Dict

/** 서버(RPC) 오류 메시지는 한국어로 오므로 영어 화면에서는 번역해서 보여 준다 */
const errEn: Record<string, string> = {
  '로그인이 필요합니다.': 'Please log in first.',
  '멤버 연결이 필요합니다.': 'Please pick your name first.',
  '이미 투표를 제출했습니다.': 'You have already voted.',
  '지금은 투표 기간이 아닙니다.': 'Voting is not open right now.',
  '모든 항목을 선택해야 합니다.': 'Please complete every pick.',
  '1·2·3위는 서로 다른 사람이어야 합니다.': '1st, 2nd and 3rd must be different players.',
  '본인에게는 투표할 수 없습니다.': 'You cannot vote for yourself.',
  '존재하지 않는 멤버입니다.': 'That player does not exist.',
  '선택할 수 없는 영상입니다.': 'That clip cannot be selected.',
  '아직 결과가 공개되지 않았습니다.': 'Results have not been revealed yet.',
  '이미 멤버와 연결된 계정입니다.': 'This account is already linked to a player.',
  '이미 다른 사람이 선택한 이름입니다.': 'Someone else has already picked this name.',
  '발롱도르 후보가 아닌 멤버입니다.': 'That player is not a Ballon d’Or nominee.',
  '골든보이 후보가 아닌 멤버입니다.': 'That player is not a Golden Boy nominee.',
  '로그인 요청이 만료되었습니다. 다시 시도해 주세요.': 'The login request expired. Please try again.',
}

const LANG_KEY = 'bunnies-lang'
function initialLang(): Lang {
  const saved = localStorage.getItem(LANG_KEY)
  if (saved === 'ko' || saved === 'en') return saved
  return navigator.language?.toLowerCase().startsWith('ko') ? 'ko' : 'en'
}

type Ctx = {
  lang: Lang
  setLang: (l: Lang) => void
  t: (key: TKey, vars?: Record<string, string | number>) => string
  tErr: (msg: string) => string
}
const I18nCtx = createContext<Ctx>(null as unknown as Ctx)
export const useI18n = () => useContext(I18nCtx)

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang)
  const setLang = useCallback((l: Lang) => {
    setLangState(l)
    localStorage.setItem(LANG_KEY, l)
    document.documentElement.lang = l
  }, [])
  const value = useMemo<Ctx>(() => {
    document.documentElement.lang = lang
    return {
      lang,
      setLang,
      t: (key, vars) => {
        let s: string = dicts[lang][key] ?? ko[key]
        if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v))
        return s
      },
      tErr: (msg) => (lang === 'en' ? errEn[msg] ?? msg : msg),
    }
  }, [lang, setLang])
  return <I18nCtx.Provider value={value}>{children}</I18nCtx.Provider>
}

export function LangToggle() {
  const { lang, setLang } = useI18n()
  return (
    <span className="lang" role="group" aria-label="Language">
      <button className={lang === 'ko' ? 'on' : ''} onClick={() => setLang('ko')}>한</button>
      <button className={lang === 'en' ? 'on' : ''} onClick={() => setLang('en')}>EN</button>
    </span>
  )
}
