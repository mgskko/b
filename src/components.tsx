// 공용 시상식 디자인 요소
import { useRef, type CSSProperties, type ReactNode } from 'react'
import { useI18n } from './lib/i18n'
import type { Player } from './lib/roster'
import { goalOf } from './lib/goals'

/** 황금 공(발롱도르) 엠블럼: 구 음영 + 돌아가는 패널 무늬 + 3D 궤도 링 */
export function GoldenBall({ size = 120 }: { size?: number }) {
  return (
    <span className="gball-wrap" style={{ width: size, height: size }} aria-hidden>
      <span className="gball">
        <span className="gball-panels" />
        <span className="gball-shade" />
        <span className="gball-shine" />
      </span>
      <span className="gball-ring" />
      <span className="gball-shadow" />
    </span>
  )
}

/** 마우스(데스크톱)를 따라 살짝 기울어지는 3D 카드. 터치 기기에서는 기울지 않는다. */
export function Tilt({ children, className = '', max = 6, as: Tag = 'div' }: { children: ReactNode; className?: string; max?: number; as?: 'div' | 'article' | 'li' }) {
  const ref = useRef<HTMLElement | null>(null)
  const onMove = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse' || !ref.current) return
    const r = ref.current.getBoundingClientRect()
    const x = (e.clientX - r.left) / r.width
    const y = (e.clientY - r.top) / r.height
    ref.current.style.setProperty('--ry', `${(x - 0.5) * 2 * max}deg`)
    ref.current.style.setProperty('--rx', `${(0.5 - y) * 2 * max}deg`)
    ref.current.style.setProperty('--gx', `${x * 100}%`)
    ref.current.style.setProperty('--gy', `${y * 100}%`)
  }
  const onLeave = () => {
    ref.current?.style.setProperty('--rx', '0deg')
    ref.current?.style.setProperty('--ry', '0deg')
  }
  return (
    <Tag ref={ref as never} className={`tilt ${className}`} onPointerMove={onMove} onPointerLeave={onLeave} style={{ '--rx': '0deg', '--ry': '0deg' } as CSSProperties}>
      {children}
      <span className="tilt-glare" aria-hidden />
    </Tag>
  )
}

/** 푸스카스 후보 골 정보: 득점 · 도움 · 상대 · 구장 */
export function GoalMeta({ file, compact = false }: { file: string; compact?: boolean }) {
  const { t, lang } = useI18n()
  const g = goalOf(file)
  if (!g) return null
  const nm = (p: { ko: string; en: string }) => (lang === 'en' ? p.en : p.ko)
  return (
    <dl className={`goalmeta ${compact ? 'compact' : ''}`}>
      <div className="gm-scorer">
        <dt>{t('goalBy')}</dt>
        <dd>{nm(g.scorer)}</dd>
      </div>
      <div>
        <dt>{t('assistBy')}</dt>
        <dd className={g.assist ? '' : 'none'}>{g.assist ? nm(g.assist) : t('noAssist')}</dd>
      </div>
      <div>
        <dt>{t('versus')}</dt>
        <dd className="vs">{g.opponent}</dd>
      </div>
      {g.venue && !compact && (
        <div>
          <dt>{t('venue')}</dt>
          <dd>{nm(g.venue)}</dd>
        </div>
      )}
    </dl>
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
    </span>
  )
}

/** 등번호 원형 뱃지 */
export function Jersey({ p }: { p?: Player }) {
  return <span className="jersey">{p?.number ?? '–'}</span>
}

export const MEDAL = { 1: 'gold', 2: 'silver', 3: 'bronze' } as const
