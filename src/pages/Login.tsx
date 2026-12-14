import { useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { api } from '../lib/api'
import { isMock } from '../lib/util'
import { listMockAccounts } from '../lib/mockApi'
import { useApp } from '../state'
import { LangToggle, useI18n } from '../lib/i18n'
import { GoldenBall } from '../components'

export default function Login() {
  const { session, refresh, bootError } = useApp()
  const { t, tErr } = useI18n()
  const [accounts, setAccounts] = useState<{ userId: string; nickname: string; memberName: string | null }[]>([])
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (isMock) listMockAccounts().then(setAccounts)
  }, [])

  if (session) return <Navigate to="/" replace />

  const login = async (mockAs?: string) => {
    setBusy(true)
    try {
      await api.signIn({ mockAs })
      await refresh() // 세션이 생기면 <Navigate>가 알맞은 화면으로 보낸다
    } catch (e) {
      setErr((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <section className="hero stage">
      <div className="login-lang"><LangToggle /></div>
      <GoldenBall size={132} />
      <p className="kicker">{t('brand')} · {t('season')}</p>
      <h1 className="display">{t('ceremony')}</h1>
      <p className="muted">{t('awards')}</p>

      {!isMock ? (
        <button className="btn kakao" disabled={busy} onClick={() => login()}>
          <span className="kakao-mark" aria-hidden>●</span> {t('kakaoLogin')}
        </button>
      ) : (
        <div className="card stack">
          <p className="muted small">모의 로그인: 계정을 고르세요</p>
          <button className="btn kakao" onClick={() => login('new')}>새 카카오 계정으로 로그인</button>
          {accounts.map((a) => (
            <button key={a.userId} className="btn ghost" onClick={() => login(a.userId)}>
              {a.nickname}
              {a.memberName ? ` → ${a.memberName}` : ' (이름 미선택)'}
            </button>
          ))}
          <p className="muted small">관리자 계정은 "관리자(나)"</p>
        </div>
      )}
      {(err || bootError) && <p className="error">{tErr(err || bootError)}</p>}
      {!isMock && <p className="muted small">{t('nicknameOnly')}</p>}
    </section>
  )
}
