import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import type { Member } from '../lib/types'
import { useApp, type Draft } from '../state'
import { useI18n, type TKey } from '../lib/i18n'
import { useNames, useRoster, type Group } from '../lib/roster'
import { Jersey, Kicker, MEDAL, StatLine, Steps } from '../components'

type Key = 'rank1' | 'rank2' | 'rank3'
const SLOTS: { key: Key; n: 1 | 2 | 3; label: TKey }[] = [
  { key: 'rank1', n: 1, label: 'rank1' },
  { key: 'rank2', n: 2, label: 'rank2' },
  { key: 'rank3', n: 3, label: 'rank3' },
]
const GROUPS: (Group | 'ALL')[] = ['ALL', 'GK', 'DF', 'MF', 'FW']

export default function Ballon() {
  const { status, draft, setDraft } = useApp()
  const { t, tErr } = useI18n()
  const roster = useRoster()
  const names = useNames(roster)
  const nav = useNavigate()
  const [members, setMembers] = useState<Member[]>([])
  const [err, setErr] = useState('')
  const [group, setGroup] = useState<Group | 'ALL'>('ALL')

  useEffect(() => {
    api.listMembers().then(setMembers).catch((e) => setErr(e.message))
  }, [])

  const candidates = useMemo(() => members.filter((m) => m.id !== status.member?.id), [members, status.member]) // 본인 제외
  const shown = candidates.filter((m) => group === 'ALL' || roster?.byId.get(m.id)?.group === group)
  const nameOf = (id: number | null) => {
    const m = members.find((x) => x.id === id)
    return m ? names.main(m.id, m.name) : null
  }

  const assign = (id: number, key: Key) => {
    const next: Draft = { ...draft }
    // 같은 사람의 기존 순위와 이 순위의 기존 주인을 비운다 → 항상 서로 다른 사람
    for (const s of SLOTS) if (next[s.key] === id) next[s.key] = null
    next[key] = draft[key] === id ? null : id // 같은 버튼을 다시 누르면 해제
    setDraft(next)
  }
  const ready = draft.rank1 != null && draft.rank2 != null && draft.rank3 != null

  return (
    <section className="stack">
      <Steps current={2} />
      <header className="pagehead">
        <Kicker>{t('ballonKicker')}</Kicker>
        <h2 className="title">{t('ballonTitle')}</h2>
        <p className="muted">{t('ballonDesc', { n: candidates.length || 18 })}</p>
      </header>

      <div className="podium">
        {[SLOTS[1], SLOTS[0], SLOTS[2]].map((s) => (
          <button
            key={s.key}
            className={`step-${s.n} ${MEDAL[s.n]} ${draft[s.key] ? 'filled' : ''}`}
            onClick={() => draft[s.key] != null && setDraft({ ...draft, [s.key]: null })}
            aria-label={`${t(s.label)} ${nameOf(draft[s.key]) ?? t('empty')}`}
          >
            <span className="medal">{s.n}</span>
            <span className="pname">{nameOf(draft[s.key]) ?? t('empty')}</span>
            <span className="ppts">{t('ptsN', { n: 4 - s.n })}</span>
          </button>
        ))}
      </div>
      <p className="muted small center">{t('points')}</p>

      <div className="tabs" role="tablist">
        {GROUPS.map((g) => (
          <button key={g} role="tab" aria-selected={group === g} className={group === g ? 'on' : ''} onClick={() => setGroup(g)}>
            {g === 'ALL' ? t('all') : g}
          </button>
        ))}
      </div>

      {err && <p className="error">{tErr(err)}</p>}
      <ul className="nominees">
        {shown.map((m) => {
          const p = roster?.byId.get(m.id)
          const cur = SLOTS.find((s) => draft[s.key] === m.id)
          return (
            <li key={m.id} className={cur ? `picked ${MEDAL[cur.n]}` : ''}>
              <Jersey p={p} />
              <div className="nom-body">
                <div className="nom-name">
                  {names.main(m.id, m.name)}
                  {p && <span className="pos">{p.pos}</span>}
                </div>
                {names.sub(m.id, m.name) && <div className="nom-sub">{names.sub(m.id, m.name)}</div>}
                <StatLine p={p} />
              </div>
              <div className="rankbtns">
                {SLOTS.map((s) => (
                  <button
                    key={s.key}
                    className={`rb ${MEDAL[s.n]} ${cur?.key === s.key ? 'on' : ''}`}
                    onClick={() => assign(m.id, s.key)}
                    aria-pressed={cur?.key === s.key}
                    aria-label={`${names.main(m.id, m.name)} ${t(s.label)}`}
                  >
                    {s.n}
                  </button>
                ))}
              </div>
            </li>
          )
        })}
      </ul>
      {roster?.updatedAt && <p className="muted small center">{t('statsAsOf', { date: roster.updatedAt })}</p>}

      <div className="bar two">
        <button className="btn ghost" onClick={() => nav('/vote/puskas')}>{t('prev')}</button>
        <button className="btn gold" disabled={!ready} onClick={() => nav('/vote/review')}>{t('nextReview')}</button>
      </div>
    </section>
  )
}
