import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { isVotingOpen, seededShuffle } from '../lib/util'
import type { Clip } from '../lib/types'
import { useApp } from '../state'
import { useI18n } from '../lib/i18n'
import { Kicker } from '../components'
import Reels from '../Reels'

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

  return (
    <section className="stack puskas-feed">
      <header className="reelhead">
        <div>
          <Kicker>01 / 04 · {t('puskasKicker')}</Kicker>
          <h2 className="title">{t('puskasTitle')}</h2>
          <p className="muted">{multi ? `${t('puskasMulti', { n: total })} (${t('votesUsed', { a: used, b: total })})` : t('puskasDesc')}</p>
        </div>
      </header>
      {status.hasVoted && open && <p className="notice revote">{t('revoting')}</p>}
      {!open && <p className="notice">{t('closedNotice')}</p>}
      {err && <p className="error">{tErr(err)}</p>}
      {clips === null && !err && <p className="muted center">{t('loading')}</p>}
      {ordered.length > 0 && (
        <Reels
          clips={ordered}
          countOf={countOf}
          multi={multi}
          canAdd={used < total}
          open={open}
          onPick={(id) => setDraft({ ...draft, clipIds: [id] })}
          onAdd={add}
          onRemove={remove}
        />
      )}
      <div className="bar">
        <button className="btn gold" disabled={used !== total} onClick={() => nav('/vote/ballon')}>{t('nextBallon')}</button>
      </div>
    </section>
  )
}
