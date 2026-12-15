import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { clipUrl, isVotingOpen, seededShuffle } from '../lib/util'
import type { Clip } from '../lib/types'
import { useApp } from '../state'
import { useI18n } from '../lib/i18n'
import { GoalMeta, Kicker, Steps, Tilt } from '../components'

export default function Puskas() {
  const { session, status, draft, setDraft, settings } = useApp()
  const { t, tErr } = useI18n()
  const nav = useNavigate()
  const [clips, setClips] = useState<Clip[] | null>(null)
  const [total, setTotal] = useState(1) // 내 푸스카스 표 수(보통 1, 서현석 3)
  const [err, setErr] = useState('')

  useEffect(() => {
    api.listClips().then(setClips).catch((e) => setErr(e.message))
    api.listMembers().then((ms) => setTotal(ms.find((m) => m.id === status.member?.id)?.puskasVotes ?? 1)).catch(() => {})
  }, [status.member])

  const multi = total > 1
  const used = draft.clipIds.length
  const countOf = (id: number) => draft.clipIds.filter((x) => x === id).length
  const add = (id: number) => {
    if (used < total) setDraft({ ...draft, clipIds: [...draft.clipIds, id] })
  }
  const remove = (id: number) => {
    const i = draft.clipIds.lastIndexOf(id)
    if (i >= 0) setDraft({ ...draft, clipIds: draft.clipIds.filter((_, j) => j !== i) })
  }

  // 사용자마다 다른 순서(새로고침해도 유지)
  const ordered = useMemo(() => (clips && session ? seededShuffle(clips, session.userId) : []), [clips, session])
  const open = settings ? isVotingOpen(settings) : true

  const onPlay = (e: React.SyntheticEvent<HTMLVideoElement>) => {
    document.querySelectorAll('video').forEach((v) => {
      if (v !== e.currentTarget) v.pause()
    })
  }

  return (
    <section className="stack">
      <Steps current={1} />
      <header className="pagehead">
        <Kicker>{t('puskasKicker')}</Kicker>
        <h2 className="title">{t('puskasTitle')}</h2>
        <p className="muted">{multi ? t('puskasMulti', { n: total }) : t('puskasDesc')}</p>
        {multi && <p className="kicker">{t('votesUsed', { a: used, b: total })}</p>}
      </header>
      {status.hasVoted && open && <p className="notice revote">{t('revoting')}</p>}
      {!open && <p className="notice">{t('closedNotice')}</p>}
      {err && <p className="error">{tErr(err)}</p>}
      {clips === null && !err && <p className="muted center">{t('loading')}</p>}
      {ordered.map((c) => {
        const n = countOf(c.id)
        const sel = n > 0
        return (
          <Tilt as="article" key={c.id} max={3} className={`card clip ${sel ? 'sel' : ''}`}>
            <div className="clip-head">
              <span className="clip-no">{String(c.number).padStart(2, '0')}</span>
              <span className="kicker">{t('nominee')}</span>
              {sel && <span className="clip-badge">{multi ? `×${n}` : '✓'}</span>}
            </div>
            <div className="clip-screen">
              <video src={clipUrl(c.file)} controls playsInline preload="metadata" onPlay={onPlay} />
            </div>
            <GoalMeta file={c.file} />
            {multi ? (
              <div className="counter">
                <button className="btn ghost" disabled={n === 0} onClick={() => remove(c.id)} aria-label={t('removeVote')}>−</button>
                <b>{n}</b>
                <button className="btn gold" disabled={used >= total} onClick={() => add(c.id)} aria-label={t('addVote')}>+</button>
              </div>
            ) : (
              <button className={`btn ${sel ? 'gold' : 'ghost'}`} onClick={() => setDraft({ ...draft, clipIds: [c.id] })}>
                {sel ? t('picked') : t('pickNo', { n: c.number })}
              </button>
            )}
          </Tilt>
        )
      })}
      <div className="bar">
        <button className="btn gold" disabled={used !== total} onClick={() => nav('/vote/ballon')}>{t('nextBallon')}</button>
      </div>
    </section>
  )
}
