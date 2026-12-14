import { useEffect, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { clipUrl, isVotingOpen } from '../lib/util'
import type { Clip, Member } from '../lib/types'
import { useApp } from '../state'
import { Steps } from './Steps'

export default function Review() {
  const { draft, clearDraft, refresh, settings } = useApp()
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

  const { clipId, rank1, rank2, rank3 } = draft
  if (clipId == null) return <Navigate to="/vote/puskas" replace />
  if (rank1 == null || rank2 == null || rank3 == null) return <Navigate to="/vote/ballon" replace />

  const clip = clips.find((c) => c.id === clipId)
  const nameOf = (id: number) => members.find((m) => m.id === id)?.name ?? '…'
  const open = settings ? isVotingOpen(settings) : true

  const submit = async () => {
    setBusy(true)
    setErr('')
    try {
      await api.submitVote({ clipId, rank1, rank2, rank3 })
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

  return (
    <section className="stack">
      <Steps current={3} />
      <h2>투표 확인</h2>
      <div className="card stack">
        <h3>푸스카스상</h3>
        {clip ? (
          <>
            <p>후보 <b className="gold-t">{clip.number}번</b></p>
            <video src={clipUrl(clip.file)} controls playsInline preload="metadata" />
          </>
        ) : (
          <p className="muted">…</p>
        )}
        <button className="link" onClick={() => nav('/vote/puskas')}>수정</button>
      </div>
      <div className="card stack">
        <h3>발롱도르</h3>
        <ol className="final">
          <li><b>1위</b> {nameOf(rank1)} <small>3점</small></li>
          <li><b>2위</b> {nameOf(rank2)} <small>2점</small></li>
          <li><b>3위</b> {nameOf(rank3)} <small>1점</small></li>
        </ol>
        <button className="link" onClick={() => nav('/vote/ballon')}>수정</button>
      </div>
      {!open && <p className="notice">투표가 열려 있지 않아 제출할 수 없습니다.</p>}
      {err && <p className="error">{err}</p>}
      <p className="muted small center">제출하면 수정할 수 없습니다. 두 부문이 한 번에 제출됩니다.</p>
      <div className="bar">
        <button className="btn gold" disabled={!open} onClick={() => setModal(true)}>제출하기</button>
      </div>

      {modal && (
        <div className="modal-bg" role="dialog" aria-modal>
          <div className="modal card stack">
            <h3>정말 제출할까요?</h3>
            <p className="muted">제출 후에는 수정할 수 없습니다.</p>
            <button className="btn gold" disabled={busy} onClick={submit}>{busy ? '제출 중…' : '네, 제출합니다'}</button>
            <button className="btn ghost" disabled={busy} onClick={() => setModal(false)}>다시 볼래요</button>
          </div>
        </div>
      )}
    </section>
  )
}
