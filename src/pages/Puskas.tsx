import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { isVotingOpen } from '../lib/util'
import type { Clip } from '../lib/types'
import { useApp } from '../state'
import { useI18n } from '../lib/i18n'
import { Kicker } from '../components'
import Reels from '../Reels'

export default function Puskas() {
  const { status, draft, setDraft, settings } = useApp()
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

  const ordered = clips ?? [] // 번호 순서 그대로
  const open = settings ? isVotingOpen(settings) : true

  const feedOn = ordered.length > 0
  // 피드가 있으면 화면 전체를 쓰는 몰입 모드(상단 바 숨김)
  useEffect(() => {
    if (!feedOn) return
    document.body.classList.add('immersive')
    return () => document.body.classList.remove('immersive')
  }, [feedOn])

  if (feedOn) {
    const notice = !open ? t('closedShort') : status.hasVoted ? t('revoting') : ''
    return (
      <>
        <Reels
          clips={ordered}
          countOf={countOf}
          multi={multi}
          canAdd={used < total}
          open={open}
          onPick={(id) => setDraft({ ...draft, clipIds: [id] })}
          onAdd={add}
          onRemove={remove}
          step={`01 / 04 · ${t('puskasTitle')}`}
          sub={multi ? `${t('puskasMulti', { n: total })} (${t('votesUsed', { a: used, b: total })})` : ''}
          notice={notice}
        />
        <div className="bar">
          <button className="btn gold" disabled={used !== total} onClick={() => nav('/vote/ballon')}>{t('nextBallon')}</button>
        </div>
      </>
    )
  }

  return (
    <section className="stack">
      <header className="pagehead">
        <Kicker>{t('puskasKicker')}</Kicker>
        <h2 className="title">{t('puskasTitle')}</h2>
      </header>
      {err && <p className="error">{tErr(err)}</p>}
      {clips === null && !err && <p className="muted center">{t('loading')}</p>}
      {clips && clips.length === 0 && <p className="muted center">{t('noClips')}</p>}
    </section>
  )
}
