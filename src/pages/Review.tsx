import { useEffect, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { clipUrl, isVotingOpen } from '../lib/util'
import type { Clip, Member } from '../lib/types'
import { useApp } from '../state'
import { useI18n, type TKey } from '../lib/i18n'
import { useNames, useRoster } from '../lib/roster'
import { GoalMeta, Jersey, Kicker, MEDAL, Steps } from '../components'
import ClipScreen from '../ClipScreen'

export default function Review() {
  const { draft, clearDraft, refresh, settings, status } = useApp()
  const { t, tErr } = useI18n()
  const roster = useRoster()
  const names = useNames(roster)
  const nav = useNavigate()
  const [clips, setClips] = useState<Clip[]>([])
  const [members, setMembers] = useState<Member[]>([])
  const [modal, setModal] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  useEffect(() => {
    api.listClips().then(setClips)
    api.listMembers().then(setMembers)
  }, [])

  const { clipIds, rank1, rank2, rank3, g1, g2, g3 } = draft
  const myVotes = members.find((m) => m.id === status.member?.id)?.puskasVotes ?? 1
  if (clipIds.length === 0 || (members.length > 0 && clipIds.length !== myVotes)) return <Navigate to="/vote/puskas" replace />
  if (rank1 == null || rank2 == null || rank3 == null) return <Navigate to="/vote/ballon" replace />
  if (g1 == null || g2 == null || g3 == null) return <Navigate to="/vote/golden" replace />

  const picked = [...new Set(clipIds)].map((id) => ({ clip: clips.find((c) => c.id === id), n: clipIds.filter((x) => x === id).length }))
  const nameOf = (id: number) => {
    const m = members.find((x) => x.id === id)
    return m ? names.main(m.id, m.name) : '…'
  }
  const open = settings ? isVotingOpen(settings) : true

  const submit = async () => {
    setBusy(true)
    setErr('')
    try {
      await api.submitVote({ clipIds, rank1, rank2, rank3, g1, g2, g3 })
      clearDraft()
      await refresh()
      nav('/done', { replace: true })
    } catch (e) {
      setErr((e as Error).message)
      setModal(false)
      refresh()
    } finally {
      setBusy(false)
    }
  }

  const rows: { n: 1 | 2 | 3; id: number; label: TKey }[] = [
    { n: 1, id: rank1, label: 'rank1' },
    { n: 2, id: rank2, label: 'rank2' },
    { n: 3, id: rank3, label: 'rank3' },
  ]
  const grows = [g1, g2, g3].map((id, i) => ({ n: (i + 1) as 1 | 2 | 3, id }))

  return (
    <section className="stack">
      <Steps current={4} />
      <header className="pagehead">
        <Kicker>{t('brand')} · {t('season')}</Kicker>
        <h2 className="title">{t('reviewTitle')}</h2>
      </header>

      <div className="card ballot stack">
        <div className="ballot-head">
          <span className="kicker">{t('puskasKicker')}</span>
          <button className="link" onClick={() => nav('/vote/puskas')}>{t('edit')}</button>
        </div>
        <h3>{t('puskasTitle')}</h3>
        {picked.map(({ clip, n }, i) =>
          clip ? (
            <div key={clip.id} className="stack">
              <p className="big-no">{t('nominee')} <b>{String(clip.number).padStart(2, '0')}</b>{n > 1 && <span className="times"> ×{n}</span>}</p>
              <ClipScreen src={clipUrl(clip.file)} />
              <GoalMeta file={clip.file} compact />
            </div>
          ) : (
            <p key={i} className="muted">…</p>
          ),
        )}
      </div>

      <div className="card ballot stack">
        <div className="ballot-head">
          <span className="kicker">{t('ballonKicker')}</span>
          <button className="link" onClick={() => nav('/vote/ballon')}>{t('edit')}</button>
        </div>
        <h3>{t('ballonTitle')}</h3>
        <ol className="final">
          {rows.map((r) => (
            <li key={r.n} className={MEDAL[r.n]}>
              <span className="medal">{r.n}</span>
              <Jersey p={roster?.byId.get(r.id)} />
              <span className="fname">{nameOf(r.id)}</span>
              <small>{t('ptsN', { n: 4 - r.n })}</small>
            </li>
          ))}
        </ol>
      </div>

      <div className="card ballot stack">
        <div className="ballot-head">
          <span className="kicker">{t('goldenKicker')}</span>
          <button className="link" onClick={() => nav('/vote/golden')}>{t('edit')}</button>
        </div>
        <h3>{t('goldenTitle')}</h3>
        <ol className="final">
          {grows.map((r) => (
            <li key={r.n} className={MEDAL[r.n]}>
              <span className="medal">{r.n}</span>
              <Jersey p={roster?.byId.get(r.id)} />
              <span className="fname">{nameOf(r.id)}</span>
              <small>{t('ptsN', { n: 4 - r.n })}</small>
            </li>
          ))}
        </ol>
      </div>

      {!open && <p className="notice">{t('cannotSubmit')}</p>}
      {err && <p className="error">{tErr(err)}</p>}
      <p className="muted small center">{t('submitNote')}</p>
      <div className="bar">
        <button className="btn gold" disabled={!open} onClick={() => setModal(true)}>{t('submit')}</button>
      </div>

      {modal && (
        <div className="modal-bg" role="dialog" aria-modal>
          <div className="modal card stack center">
            <h3>{t('sureTitle')}</h3>
            <p className="muted">{status.hasVoted ? t('sureDescRevote') : t('sureDesc')}</p>
            <button className="btn gold" disabled={busy} onClick={submit}>{busy ? t('submitting') : t('sureYes')}</button>
            <button className="btn ghost" disabled={busy} onClick={() => setModal(false)}>{t('sureNo')}</button>
          </div>
        </div>
      )}
    </section>
  )
}
