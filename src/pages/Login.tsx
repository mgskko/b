import { useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { api } from '../lib/api'
import { isMock } from '../lib/util'
import { listMockAccounts } from '../lib/mockApi'
import { useApp } from '../state'

export default function Login() {
  const { session, refresh, bootError } = useApp()
  const [accounts, setAccounts] = useState<{ userId: string; nickname: string; memberName: string | null }[]>([])
  const [err, setErr] = useState('')

  useEffect(() => {
    if (isMock) listMockAccounts().then(setAccounts)
  }, [])

  if (session) return <Navigate to="/" replace />

  const login = async (mockAs?: string) => {
    try {
      await api.signIn({ mockAs })
      await refresh() // 세션이 생기면 아래 <Navigate>가 알맞은 화면으로 보낸다
    } catch (e) {
      setErr((e as Error).message)
    }
  }

  return (
    <section className="hero">
      <div className="trophy" aria-hidden>🏆</div>
      <h1>FC 버니즈<br />연말 시상식</h1>
      <p className="muted">올해의 푸스카스상 · 올해의 발롱도르</p>

      {!isMock ? (
        <button className="btn kakao" onClick={() => login()}>카카오로 로그인</button>
      ) : (
        <div className="card stack">
          <p className="muted small">모의 로그인: 계정을 고르세요 (실제 카카오 로그인은 3단계에서 연결)</p>
          <button className="btn kakao" onClick={() => login('new')}>새 카카오 계정으로 로그인</button>
          {accounts.map((a) => (
            <button key={a.userId} className="btn ghost" onClick={() => login(a.userId)}>
              {a.nickname}
              {a.memberName ? ` → ${a.memberName}` : ' (이름 미선택)'}
            </button>
          ))}
          <p className="muted small">초대 코드: <b>BUNNIES2026</b> · 관리자 계정은 "관리자(나)"</p>
        </div>
      )}
      {(err || bootError) && <p className="error">{err || bootError}</p>}
      {!isMock && <p className="muted small">카카오 닉네임만 사용합니다. 이메일은 받지 않습니다.</p>}
    </section>
  )
}
