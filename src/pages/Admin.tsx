import { useCallback, useEffect, useState } from 'react'
import { api } from '../lib/api'
import { isMock, isoToLocalInput, isVotingOpen } from '../lib/util'
import { mockFillVotes } from '../lib/mockApi'
import type { AdminBallot, AdminClip, AdminMemberRow, Settings } from '../lib/types'

export default function Admin() {
  const [rows, setRows] = useState<AdminMemberRow[]>([])
  const [ballots, setBallots] = useState<AdminBallot[] | null>(null)
  const [ballotErr, setBallotErr] = useState('')
  const [clips, setClips] = useState<AdminClip[]>([])
  const [settings, setSettings] = useState<Settings | null>(null)
  const [closes, setCloses] = useState('')
  const [file, setFile] = useState('')
  const [scorer, setScorer] = useState<number>(0)
  const [msg, setMsg] = useState('')

  const load = useCallback(async () => {
    const [r, c, s] = await Promise.all([api.adminOverview(), api.adminListClips(), api.getSettings()])
    setRows(r)
    setClips(c)
    setSettings(s)
    setCloses(isoToLocalInput(s.closesAt))
    // 투표 내용은 따로 불러온다(DB 함수가 아직 없으면 이 칸만 안내를 띄움)
    api.adminBallots().then((b) => { setBallots(b); setBallotErr('') }).catch((e) => setBallotErr((e as Error).message))
  }, [])
  useEffect(() => {
    load().catch((e) => setMsg(e.message))
  }, [load])

  const run = async (fn: () => Promise<unknown>, ok = '저장했습니다.') => {
    setMsg('')
    try {
      await fn()
      await load()
      setMsg(ok)
    } catch (e) {
      setMsg((e as Error).message)
    }
  }

  if (!settings) return <p className="muted center">{msg || '불러오는 중…'}</p>
  const voted = rows.filter((r) => r.voted)
  const notVoted = rows.filter((r) => !r.voted)
  const nameOf = (id: number) => rows.find((r) => r.id === id)?.name ?? id

  return (
    <section className="stack">
      <h2>관리자</h2>
      {msg && <p className="notice">{msg}</p>}

      <div className="card stack">
        <h3>투표 설정</h3>
        <label className="row">
          <span>투표 열기 {isVotingOpen(settings) ? '(현재 진행 중)' : '(현재 닫힘)'}</span>
          <input type="checkbox" checked={settings.votingOpen} onChange={(e) => run(() => api.adminSetSettings({ votingOpen: e.target.checked }))} />
        </label>
        <label>마감 시각</label>
        <div className="row">
          <input type="datetime-local" value={closes} onChange={(e) => setCloses(e.target.value)} />
          <button className="btn ghost sm" onClick={() => run(() => api.adminSetSettings({ closesAt: closes ? new Date(closes).toISOString() : null }))}>적용</button>
        </div>
        <label className="row">
          <span>결과 공개</span>
          <input type="checkbox" checked={settings.resultsPublic} onChange={(e) => run(() => api.adminSetSettings({ resultsPublic: e.target.checked }))} />
        </label>
        <a className="link" href="#/results">결과 화면 열기</a>
      </div>

      <div className="card stack">
        <h3>참여 현황 ({voted.length}/{rows.length})</h3>
        <b>투표 완료 ({voted.length})</b>
        <p>{voted.map((r) => r.name).join(', ') || '없음'}</p>
        <b>아직 안 함 ({notVoted.length})</b>
        <p>{notVoted.map((r) => r.name).join(', ') || '없음'}</p>
      </div>

      <div className="card stack">
        <h3>투표 내용 ({ballots?.length ?? 0}명)</h3>
        <p className="muted small">관리자에게만 보입니다. 재투표하면 마지막 투표로 바뀝니다.</p>
        {ballotErr && <p className="error small">불러오지 못했습니다: {ballotErr}</p>}
        {ballots && ballots.length === 0 && <p className="muted">아직 없음</p>}
        {ballots && ballots.length > 0 && (
          <div className="ballot-table">
            <table>
              <thead>
                <tr><th>투표자</th><th>푸스카스</th><th>발롱도르 1·2·3</th><th>골든보이 1·2·3</th></tr>
              </thead>
              <tbody>
                {ballots.map((b) => (
                  <tr key={b.memberId}>
                    <td className="who-voted">{b.memberName}</td>
                    <td>{b.clipNumbers.length ? b.clipNumbers.map((n) => `${n}번`).join(', ') : '–'}</td>
                    <td>{b.rank ? b.rank.map(nameOf).join(' · ') : '–'}</td>
                    <td>{b.golden ? b.golden.map(nameOf).join(' · ') : '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card stack">
        <h3>멤버 연결</h3>
        <ul className="table">
          {rows.map((r) => (
            <li key={r.id}>
              <span>{r.name} {r.linked ? '· 연결됨' : '· 미연결'}</span>
              {r.linked && (
                <button
                  className="btn ghost sm"
                  disabled={r.voted}
                  title={r.voted ? '투표한 멤버는 해제할 수 없습니다' : ''}
                  onClick={() => confirm(`${r.name}의 카카오 연결을 해제할까요?`) && run(() => api.adminUnlinkMember(r.id), '연결을 해제했습니다.')}
                >
                  해제
                </button>
              )}
            </li>
          ))}
        </ul>
      </div>

      <div className="card stack">
        <h3>푸스카스 후보</h3>
        <ul className="table">
          {clips.map((c) => (
            <li key={c.id} className={c.active ? '' : 'off'}>
              <span>{c.number}번 · {c.file} · 득점 {nameOf(c.scorerMemberId)}</span>
              <button className="btn ghost sm" onClick={() => run(() => api.adminSetClipActive(c.id, !c.active))}>{c.active ? '비활성화' : '활성화'}</button>
            </li>
          ))}
        </ul>
        <label>후보 추가 (파일은 public/clips 에 먼저 넣어두세요)</label>
        <input placeholder="예: goal04.mp4" value={file} onChange={(e) => setFile(e.target.value)} />
        <select value={scorer} onChange={(e) => setScorer(Number(e.target.value))}>
          <option value={0}>득점자 선택</option>
          {rows.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </select>
        <button className="btn gold" onClick={() => run(async () => { await api.adminAddClip(file.trim(), scorer); setFile(''); setScorer(0) }, '후보를 추가했습니다.')}>추가</button>
      </div>

      {isMock && (
        <div className="card stack">
          <h3>모의 모드 도구</h3>
          <button className="btn ghost" onClick={() => run(() => mockFillVotes(), '나머지 멤버의 무작위 투표를 채웠습니다.')}>나머지 멤버 무작위 투표 채우기</button>
        </div>
      )}
    </section>
  )
}
