// 푸스카스 후보 골 정보(득점·도움·상대·구장). 영상 파일명으로 찾는다.
// 득점자/도움 선수가 명단에 있으면 memberId 로 연결해 영어 화면에서 영문 이름을 쓴다.
export type GoalInfo = {
  scorer: { id?: number; ko: string; en: string }
  assist?: { id?: number; ko: string; en: string }
  opponent: string
  venue?: { ko: string; en: string }
}

const P = {
  oh: { id: 1, ko: '오수환', en: 'Oh Su-hwan' },
  ko: { id: 3, ko: '고명석', en: 'Ko Myeong-seok' },
  myung: { id: 7, ko: '명찬희', en: 'Myung Chan-hee' },
  lmh: { id: 8, ko: '이민혁', en: 'Lee Min-hyuk' },
  shin: { id: 9, ko: '신형찬', en: 'Shin Hyung-chan' },
  isaac: { id: 10, ko: '아이삭', en: 'Isaac' },
  yoon: { id: 11, ko: '윤태규', en: 'Yoon Tae-gyu' },
  lrh: { id: 13, ko: '이래현', en: 'Lee Rae-hyun' },
  yoo: { id: 14, ko: '유성민', en: 'Yoo Sung-min' },
  park: { id: 15, ko: '박동우', en: 'Park Dong-woo' },
  lim: { id: 17, ko: '임정민', en: 'Lim Jung-min' },
  kwon: { id: 19, ko: '권세준', en: 'Kwon Se-jun' },
  ljh: { ko: '이준호', en: 'Lee Jun-ho' },
}
const V = {
  jungang: { ko: '중앙고', en: 'Jungang High School' },
  daegwang: { ko: '대광고', en: 'Daegwang High School' },
  induk: { ko: '인덕대', en: 'Induk University' },
  daechi: { ko: '대치유수지', en: 'Daechi Yusuji Field' },
  uos: { ko: '서울시립대', en: 'University of Seoul' },
  bangbae: { ko: '방배체육공원', en: 'Bangbae Sports Park' },
}

export const GOALS: Record<string, GoalInfo> = {
  'goal01.mp4': { scorer: P.lmh, assist: P.ljh, opponent: 'INDEOK FC' },
  'goal02.mp4': { scorer: P.lrh, opponent: 'JONGNO FC' },
  'goal03.mp4': { scorer: P.yoo, assist: P.isaac, opponent: 'POS FC', venue: V.daechi },
  'goal04.mp4': { scorer: P.yoon, opponent: 'SINAMON FC', venue: V.uos },
  'goal05.mp4': { scorer: P.lim, assist: P.myung, opponent: 'SCUDO FC', venue: V.bangbae },
  'goal06.mp4': { scorer: P.isaac, assist: P.oh, opponent: 'JONGNO FC', venue: V.jungang },
  'goal07.mp4': { scorer: P.ko, opponent: 'JONGNO FC', venue: V.jungang },
  'goal08.mp4': { scorer: P.shin, assist: P.ko, opponent: 'BOMUN FC', venue: V.daegwang },
  'goal09.mp4': { scorer: P.kwon, assist: P.yoon, opponent: 'JONGNO FC', venue: V.jungang },
  'goal10.mp4': { scorer: P.park, opponent: 'INDEOK FC', venue: V.induk },
}

export const goalOf = (file: string): GoalInfo | undefined => GOALS[file.split('/').pop() ?? file]
