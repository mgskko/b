import { Link } from 'react-router-dom'
import { formatKst } from '../lib/util'
import { useApp } from '../state'

export default function Done() {
  const { settings, status } = useApp()
  return (
    <section className="hero">
      <div className="trophy" aria-hidden>🏆</div>
      <h1>투표해주셔서<br />감사합니다</h1>
      {status.hasVoted ? <p className="muted">{status.member?.name}님의 투표가 제출되었습니다.</p> : <p className="muted">아직 투표하지 않았습니다.</p>}
      <div className="card stack center">
        <span className="muted small">투표 마감</span>
        <b className="gold-t">{formatKst(settings?.closesAt ?? null)}</b>
        <span className="muted small">결과는 시상식에서 공개됩니다.</span>
      </div>
      {settings?.resultsPublic && <Link className="btn gold" to="/results">결과 보러가기</Link>}
      {!status.hasVoted && <Link className="btn ghost" to="/vote/puskas">투표하러 가기</Link>}
    </section>
  )
}
