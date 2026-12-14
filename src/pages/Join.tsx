import { useEffect, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import type { Member } from '../lib/types'
import { useApp } from '../state'

export default function Join() {
  const { session, status, refresh } = useApp()
  const nav = useNavigate()
  const [code, setCode] = useState('')
  const [members, setMembers] = useState<Member[]>([])
  const [picked, setPicked] = useState<number | null>(null)
  const [step, setStep] = useState<'code' | 'name'>('code')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (session && !status.member) api.listMembers().then(setMembers).catch((e) => setErr(e.message))
  }, [session, status.member])

  if (!session) return <Navigate to="/login" replace />
  if (status.member) return <Navigate to="/" replace />

  const submit = async () => {
    if (picked == null) return
    const name = members.find((m) => m.id === picked)?.name
    if (!confirm(`"${name}" 이(가) 본인이 맞나요?\n선택하면 다른 사람이 고를 수 없고, 직접 바꿀 수 없습니다.`)) return
    setBusy(true)
    setErr('')
    try {
      await api.claimMember(code, picked)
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
      {step === 'code' ? (
        <div className="card stack">
          <label htmlFor="code">팀 초대 코드</label>
          <input id="code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="초대 코드를 입력하세요" autoCapitalize="characters" autoComplete="off" />
          <button className="btn gold" disabled={!code.trim()} onClick={() => setStep('name')}>다음</button>
          <p className="muted small">단톡방에 공유된 코드를 입력해 주세요.</p>
        </div>
      ) : (
        <>
          <p className="muted">내 이름을 선택하세요. 한 번 선택하면 잠깁니다.</p>
          <div className="grid2">
            {members.map((m) => (
              <button
                key={m.id}
                className={`chip ${picked === m.id ? 'on' : ''}`}
                disabled={m.claimed}
                onClick={() => setPicked(m.id)}
              >
                {m.name}
                {m.claimed && <small> 🔒</small>}
              </button>
            ))}
          </div>
          {err && <p className="error">{err}</p>}
          <button className="btn gold" disabled={picked == null || busy} onClick={submit}>이 이름으로 확인</button>
          <button className="link" onClick={() => { setStep('code'); setErr('') }}>코드 다시 입력</button>
        </>
      )}
      {step === 'code' && err && <p className="error">{err}</p>}
    </section>
  )
}
