import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { clipUrl } from '../lib/util'
import { rankLabels } from '../lib/scoring'
import type { Results as R } from '../lib/types'

// 단계: 0 소개 → 푸스카스 발표 → 발롱도르 3위 → 2위 → 1위 → 전체 표
type Stage = 'intro' | 'puskas' | 'b3' | 'b2' | 'b1' | 'all'
const ORDER: Stage[] = ['intro', 'puskas', 'b3', 'b2', 'b1', 'all']

export default function Results() {
  const [data, setData] = useState<R | null>(null)
  const [err, setErr] = useState('')
  const [stage, setStage] = useState<Stage>('intro')

  useEffect(() => {
    api.getResults().then(setData).catch((e) => setErr(e.message))
  }, [])

  if (err) return <p className="notice center">{err}</p>
  if (!data) return <p className="muted center">불러오는 중…</p>

  const idx = ORDER.indexOf(stage)
  const next = () => setStage(ORDER[Math.min(idx + 1, ORDER.length - 1)])
  const labels = rankLabels(data.ballon)
  const top = (n: number) => data.ballon[n - 1]
  const tieNote = (n: number) => {
    const i = n - 1
    const tied = data.ballon.filter((_, j) => labels[j] === labels[i]).length > 1
    return tied ? ` (공동 ${labels[i]}위)` : ''
  }
  const win = data.puskas[0]

  const revealCard = (n: 1 | 2 | 3) => {
    const r = top(n)
    if (!r) return null
    return (
      <div key={n} className={`reveal r${n}`}>
        <span className="rk">{labels[n - 1]}위{tieNote(n)}</span>
        <strong className="nm">{r.name}</strong>
        <span className="pts">{r.points}점</span>
        <small>1위표 {r.rank1} · 2위표 {r.rank2} · 3위표 {r.rank3}</small>
      </div>
    )
  }

  return (
    <section className="stack center">
      <p className="muted small">총 {data.totalVoters}명 참여</p>

      {stage === 'intro' && (
        <div className="hero">
          <div className="trophy">🏆</div>
          <h1>FC 버니즈<br />시상식 결과 발표</h1>
          <button className="btn gold" onClick={next}>발표 시작</button>
        </div>
      )}

      {idx >= 1 && (
        <div className="card stack">
          <h2>올해의 푸스카스상</h2>
          {stage === 'puskas' || idx > 1 ? (
            <div className="reveal r1">
              <span className="rk">우승골 · 후보 {win?.number}번</span>
              {win && <video src={clipUrl(win.file)} controls playsInline preload="metadata" />}
              <strong className="nm">⚽ {win?.scorerName}</strong>
              <small>{win?.votes}표</small>
            </div>
          ) : null}
          {idx >= 5 && (
            <ul className="table">
              {data.puskas.map((p) => (
                <li key={p.clipId}><span>후보 {p.number}번 ({p.scorerName})</span><b>{p.votes}표</b></li>
              ))}
            </ul>
          )}
        </div>
      )}

      {idx >= 2 && (
        <div className="card stack">
          <h2>올해의 발롱도르</h2>
          {idx >= 2 && revealCard(3)}
          {idx >= 3 && revealCard(2)}
          {idx >= 4 && revealCard(1)}
          {idx >= 5 && (
            <ul className="table">
              {data.ballon.map((b, i) => (
                <li key={b.memberId}>
                  <span>{labels[i]}위 {b.name}</span>
                  <b>{b.points}점</b>
                  <small>{b.rank1}-{b.rank2}-{b.rank3}</small>
                </li>
              ))}
            </ul>
          )}
          {idx >= 5 && <p className="muted small">동점이면 1위표 수 → 2위표 수 순으로 판정했습니다.</p>}
        </div>
      )}

      {stage !== 'intro' && stage !== 'all' && (
        <div className="bar">
          <button className="btn gold" onClick={next}>
            {stage === 'puskas' ? '다음: 발롱도르 3위 발표' : stage === 'b3' ? '2위 발표' : stage === 'b2' ? '1위 발표' : '전체 결과 보기'}
          </button>
        </div>
      )}
    </section>
  )
}
