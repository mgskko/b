import { useEffect, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import type { Member } from '../lib/types'
import { useApp } from '../state'

export default function Join() {
  const { session, status, refresh } = useApp()
  const nav = useNavigate()
  const [members, setMembers] = useState<Member[] | null>(null)
  const [picked, setPicked] = useState<number | null>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (session && !status.member) api.listMembers().then(setMembers).catch((e) => setErr(e.message))
  }, [session, status.member])

  if (!session) return <Navigate to="/login" replace />
  if (status.member) return <Navigate to="/" replace />

  const submit = async () => {
    if (picked == null) return
    const name = members?.find((m) => m.id === picked)?.name
    if (!confirm(`"${name}" 이(가) 본인이 맞나요?\n선택하면 다른 사람이 고를 수 없고, 직접 바꿀 수 없습니다.`)) return
    setBusy(true)
    setErr('')
    try {
      await api.claimMember(picked)
      await refresh()
      nav('/')
    } catch (e) {
      setErr((e as Error).message)
      api.listMembers().then(setMembers)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="stack">
      <h2>본인 확인</h2>
      <p className="muted">명단에서 내 이름을 선택하세요. 한 번 선택하면 잠깁니다.</p>
      {members === null && !err && <p className="muted center">불러오는 중…</p>}
      <div className="grid2">
        {members?.map((m) => (
          <button key={m.id} className={`chip ${picked === m.id ? 'on' : ''}`} disabled={m.claimed} onClick={() => setPicked(m.id)}>
            {m.name}
            {m.claimed && <small> 🔒</small>}
          </button>
        ))}
      </div>
      {err && <p className="error">{err}</p>}
      <p className="muted small">이름을 잘못 골랐다면 관리자에게 연결 해제를 요청하세요.</p>
      <div className="bar">
        <button className="btn gold" disabled={picked == null || busy} onClick={submit}>이 이름으로 확인</button>
      </div>
    </section>
  )
}
