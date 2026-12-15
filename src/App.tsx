import { Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import type { ReactNode } from 'react'
import { useApp } from './state'
import { api } from './lib/api'
import { isMock } from './lib/util'
import { resetMockDb } from './lib/mockApi'
import { LangToggle, useI18n } from './lib/i18n'
import { useNames, useRoster } from './lib/roster'
import Login from './pages/Login'
import Join from './pages/Join'
import Puskas from './pages/Puskas'
import Ballon, { Golden } from './pages/Ballon'
import Review from './pages/Review'
import Done from './pages/Done'
import Results from './pages/Results'
import Admin from './pages/Admin'

/** 상태에 따라 알맞은 첫 화면으로 보낸다 */
function Home() {
  const { session, status } = useApp()
  if (!session) return <Navigate to="/login" replace />
  if (!status.member) return <Navigate to="/join" replace />
  if (status.hasVoted) return <Navigate to="/done" replace />
  return <Navigate to="/vote/puskas" replace />
}

/** 로그인+멤버 연결(+아직 투표 안 함)을 요구하는 보호 라우트 */
function Guard({ children, allowVoted = false }: { children: ReactNode; allowVoted?: boolean }) {
  const { session, status } = useApp()
  if (!session) return <Navigate to="/login" replace />
  if (!status.member) return <Navigate to="/join" replace />
  if (status.hasVoted && !allowVoted) return <Navigate to="/done" replace />
  return <>{children}</>
}

function AdminGuard({ children }: { children: ReactNode }) {
  const { session } = useApp()
  if (!session) return <Navigate to="/login" replace />
  if (!session.isAdmin) return <Navigate to="/" replace />
  return <>{children}</>
}

function TopBar() {
  const { session, status, refresh, clearDraft } = useApp()
  const { t } = useI18n()
  const names = useNames(useRoster())
  const nav = useNavigate()
  if (!session) return null
  return (
    <header className="topbar">
      <button className="brandmark" onClick={() => nav('/')} aria-label="home">
        <span className="dot" aria-hidden />
        <span className="who">
          {status.member ? names.main(status.member.id, status.member.name) : session.nickname}
          {session.isAdmin && <em> · {t('admin_badge')}</em>}
        </span>
      </button>
      <span className="topbar-actions">
        <LangToggle />
        {session.isAdmin && (
          <button className="link" onClick={() => nav('/admin')}>
            {t('admin')}
          </button>
        )}
        <button
          className="link"
          onClick={async () => {
            await api.signOut()
            clearDraft()
            await refresh()
            nav('/login')
          }}
        >
          {t('logout')}
        </button>
      </span>
    </header>
  )
}

export default function App() {
  const { loading } = useApp()
  const { t } = useI18n()
  return (
    <div className="app">
      {isMock && (
        <div className="mockbar">
          모의 모드 · 이 브라우저에만 저장
          <button
            className="link"
            onClick={() => {
              if (confirm('모의 데이터를 모두 초기화할까요?')) {
                resetMockDb()
                location.hash = '#/'
                location.reload()
              }
            }}
          >
            초기화
          </button>
        </div>
      )}
      <TopBar />
      <main className="container">
        {loading ? (
          <p className="muted center">{t('loading')}</p>
        ) : (
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/login" element={<Login />} />
            <Route path="/join" element={<Join />} />
            <Route path="/vote/puskas" element={<Guard><Puskas /></Guard>} />
            <Route path="/vote/ballon" element={<Guard><Ballon /></Guard>} />
            <Route path="/vote/golden" element={<Guard><Golden /></Guard>} />
            <Route path="/vote/review" element={<Guard><Review /></Guard>} />
            <Route path="/done" element={<Guard allowVoted><Done /></Guard>} />
            <Route path="/results" element={<Guard allowVoted><Results /></Guard>} />
            <Route path="/admin" element={<AdminGuard><Admin /></AdminGuard>} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        )}
      </main>
    </div>
  )
}
