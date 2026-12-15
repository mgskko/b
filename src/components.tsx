// 공용 시상식 디자인 요소
import type { ReactNode } from 'react'
import { useI18n } from './lib/i18n'
import type { Player } from './lib/roster'

/** 황금 공(발롱도르) 엠블럼: CSS 그라데이션으로 그린다 */
export function GoldenBall({ size = 120 }: { size?: number }) {
  return (
    <span className="gball" style={{ width: size, height: size }} aria-hidden>
      <span className="gball-shine" />
    </span>
  )
}

export function Kicker({ children }: { children: ReactNode }) {
  return <p className="kicker">{children}</p>
}

export function Steps({ current }: { current: 1 | 2 | 3 | 4 }) {
  const { t } = useI18n()
  const labels = [t('stepPuskas'), t('stepBallon'), t('stepGolden'), t('stepReview')]
  return (
    <ol className="steps">
      {labels.map((l, i) => (
        <li key={l} className={i + 1 === current ? 'cur' : i + 1 < current ? 'done' : ''}>
          <span className="n">{String(i + 1).padStart(2, '0')}</span>
          <span>{l}</span>
        </li>
      ))}
    </ol>
  )
}

/** 시즌 스탯 한 줄 */
export function StatLine({ p }: { p?: Player }) {
  const { t } = useI18n()
  if (!p) return null
  return (
    <span className="statline">
      <span><b>{p.apps}</b>{t('apps')}</span>
      <span><b>{p.goals}</b>{t('goals')}</span>
      <span><b>{p.assists}</b>{t('assists')}</span>
      {p.crowns > 0 && <span><b>{p.crowns}</b>👑</span>}
      <span className="rt"><b>{p.rating.toFixed(1)}</b></span>
    </span>
  )
}

/** 등번호 원형 뱃지 */
export function Jersey({ p }: { p?: Player }) {
  return <span className="jersey">{p?.number ?? '–'}</span>
}

export const MEDAL = { 1: 'gold', 2: 'silver', 3: 'bronze' } as const
