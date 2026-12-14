import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import type { Member } from '../lib/types'
import { useApp, type Draft } from '../state'
import { Steps } from './Steps'

type Key = 'rank1' | 'rank2' | 'rank3'
const SLOTS: { key: Key; label: string; pt: number }[] = [
  { key: 'rank1', label: '1위', pt: 3 },
  { key: 'rank2', label: '2위', pt: 2 },
  { key: 'rank3', label: '3위', pt: 1 },
]

export default function Ballon() {
  const { status, draft, setDraft } = useApp()
  const nav = useNavigate()
  const [members, setMembers] = useState<Member[]>([])
  const [err, setErr] = useState('')

  useEffect(() => {
    api.listMembers().then(setMembers).catch((e) => setErr(e.message))
  }, [])

  const candidates = members.filter((m) => m.id !== status.member?.id) // 본인 제외
  const nameOf = (id: number | null) => members.find((m) => m.id === id)?.name

  const assign = (id: number, key: Key) => {
    const next: Draft = { ...draft }
    // 이 사람의 기존 순위와, 이 순위의 기존 주인을 모두 비운다 → 항상 서로 다른 사람
    for (const s of SLOTS) if (next[s.key] === id) next[s.key] = null
    next[key] = id
    setDraft(next)
  }
  const clear = (key: Key) => setDraft({ ...draft, [key]: null })
  const ready = draft.rank1 != null && draft.rank2 != null && draft.rank3 != null

  return (
    <section className="stack">
      <Steps current={2} />
      <h2>올해의 발롱도르</h2>
      <p className="muted">본인을 제외한 {candidates.length || 18}명 중 1·2·3위를 골라주세요. (1위 3점 · 2위 2점 · 3위 1점)</p>

      <div className="card podium">
        {SLOTS.map((s) => (
          <div key={s.key} className="slot">
            <b>{s.label}</b>
            <span className={draft[s.key] ? '' : 'muted'}>{nameOf(draft[s.key]) ?? '미선택'}</span>
            {draft[s.key] != null && <button className="link" onClick={() => clear(s.key)}>비우기</button>}
          </div>
        ))}
      </div>

      {err && <p className="error">{err}</p>}
      <ul className="list">
        {candidates.map((m) => {
          const cur = SLOTS.find((s) => draft[s.key] === m.id)
          return (
            <li key={m.id} className={cur ? 'picked' : ''}>
              <span className="nm">{m.name}</span>
              <span className="rankbtns">
                {SLOTS.map((s) => (
                  <button key={s.key} className={`rb ${cur?.key === s.key ? 'on' : ''}`} onClick={() => assign(m.id, s.key)} aria-label={`${m.name} ${s.label}`}>
                    {s.label}
                  </button>
                ))}
              </span>
            </li>
          )
        })}
      </ul>

      <div className="bar two">
        <button className="btn ghost" onClick={() => nav('/vote/puskas')}>이전</button>
        <button className="btn gold" disabled={!ready} onClick={() => nav('/vote/review')}>다음: 확인</button>
      </div>
    </section>
  )
}
