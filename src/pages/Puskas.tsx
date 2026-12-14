import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { clipUrl, isVotingOpen, seededShuffle } from '../lib/util'
import type { Clip } from '../lib/types'
import { useApp } from '../state'
import { useI18n } from '../lib/i18n'
import { Kicker, Steps } from '../components'

export default function Puskas() {
  const { session, draft, setDraft, settings } = useApp()
  const { t, tErr } = useI18n()
  const nav = useNavigate()
  const [clips, setClips] = useState<Clip[] | null>(null)
  const [err, setErr] = useState('')

  useEffect(() => {
    api.listClips().then(setClips).catch((e) => setErr(e.message))
  }, [])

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
        <p className="muted">{t('puskasDesc')}</p>
      </header>
      {!open && <p className="notice">{t('closedNotice')}</p>}
      {err && <p className="error">{tErr(err)}</p>}
      {clips === null && !err && <p className="muted center">{t('loading')}</p>}
      {ordered.map((c) => {
        const sel = draft.clipId === c.id
        return (
          <article key={c.id} className={`card clip ${sel ? 'sel' : ''}`}>
            <div className="clip-head">
              <span className="kicker">{t('nominee')}</span>
              <span className="clip-no">{String(c.number).padStart(2, '0')}</span>
            </div>
            <video src={clipUrl(c.file)} controls playsInline preload="metadata" onPlay={onPlay} />
            <button className={`btn ${sel ? 'gold' : 'ghost'}`} onClick={() => setDraft({ ...draft, clipId: c.id })}>
              {sel ? t('picked') : t('pickNo', { n: c.number })}
            </button>
          </article>
        )
      })}
      <div className="bar">
        <button className="btn gold" disabled={draft.clipId == null} onClick={() => nav('/vote/ballon')}>{t('nextBallon')}</button>
      </div>
    </section>
  )
}
