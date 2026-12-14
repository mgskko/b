import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { clipUrl, isVotingOpen, seededShuffle } from '../lib/util'
import type { Clip } from '../lib/types'
import { useApp } from '../state'
import { Steps } from './Steps'

export default function Puskas() {
  const { session, draft, setDraft, settings } = useApp()
  const nav = useNavigate()
  const [clips, setClips] = useState<Clip[] | null>(null)
  const [err, setErr] = useState('')

  useEffect(() => {
    api.listClips().then(setClips).catch((e) => setErr(e.message))
  }, [])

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
      <h2>올해의 푸스카스상</h2>
      <p className="muted">올해 최고의 골 1개를 골라주세요. 득점자는 결과 발표 때 공개됩니다.</p>
      {!open && <p className="notice">지금은 투표 기간이 아닙니다. 영상 감상만 가능합니다.</p>}
      {err && <p className="error">{err}</p>}
      {clips === null && !err && <p className="muted center">불러오는 중…</p>}
      {ordered.map((c) => (
        <article key={c.id} className={`card clip ${draft.clipId === c.id ? 'sel' : ''}`}>
          <div className="clip-head">후보 {c.number}번</div>
          <video src={clipUrl(c.file)} controls playsInline preload="metadata" onPlay={onPlay} />
          <button className={`btn ${draft.clipId === c.id ? 'gold' : 'ghost'}`} onClick={() => setDraft({ ...draft, clipId: c.id })}>
            {draft.clipId === c.id ? '✓ 선택됨' : `${c.number}번 선택`}
          </button>
        </article>
      ))}
      <div className="bar">
        <button className="btn gold" disabled={draft.clipId == null} onClick={() => nav('/vote/ballon')}>다음: 발롱도르</button>
      </div>
    </section>
  )
}
