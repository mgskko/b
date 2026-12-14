import type { Settings } from './types'

export const BASE = import.meta.env.BASE_URL
export const clipUrl = (file: string) => `${BASE}clips/${encodeURIComponent(file)}`

export const isMock = import.meta.env.VITE_MOCK === 'true'

export function isVotingOpen(s: Settings, now = Date.now()): boolean {
  if (!s.votingOpen) return false
  if (s.closesAt && now >= new Date(s.closesAt).getTime()) return false
  return true
}

export function formatKst(iso: string | null, lang: 'ko' | 'en' = 'ko'): string {
  if (!iso) return ''
  return new Intl.DateTimeFormat(lang === 'en' ? 'en-US' : 'ko-KR', {
    timeZone: 'Asia/Seoul',
    month: 'long',
    day: 'numeric',
    weekday: 'short',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: lang === 'en' ? 'short' : undefined,
  }).format(new Date(iso))
}

/** datetime-local 입력값(YYYY-MM-DDTHH:mm) ↔ ISO */
export function isoToLocalInput(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}

function hashString(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** 사용자 id를 시드로 한 셔플: 사용자마다 다르고, 새로고침해도 같은 순서 */
export function seededShuffle<T>(items: T[], seed: string): T[] {
  let a = hashString(seed) || 1
  const rnd = () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const arr = [...items]
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}
