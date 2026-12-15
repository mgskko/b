import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import type { Member } from '../lib/types'
import { useApp, type Draft } from '../state'
import { useI18n, type TKey } from '../lib/i18n'
import { useNames, useRoster, type Group } from '../lib/roster'
import { Jersey, Kicker, MEDAL, StatLine, Steps } from '../components'

type Kind = 'ballon' | 'golden'
type Key = 'rank1' | 'rank2' | 'rank3' | 'g1' | 'g2' | 'g3'
const LABELS: TKey[] = ['rank1', 'rank2', 'rank3']
const KEYS: Record<Kind, [Key, Key, Key]> = { ballon: ['rank1', 'rank2', 'rank3'], golden: ['g1', 'g2', 'g3'] }
const GROUPS: (Group | 'ALL')[] = ['ALL', 'GK', 'DF', 'MF', 'FW']

export default function Ballon() {
  return <RankVote kind="ballon" />
}
export function Golden() {
  return <RankVote kind="golden" />
}

/** 발롱도르·골든보이 공용: 본인을 제외한 후보 중 1·2·3위 선택 */
function RankVote({ kind }: { kind: Kind }) {
  const { status, draft, setDraft } = useApp()
  const { t, tErr } = useI18n()
  const roster = useRoster()
  const names = useNames(roster)
  const nav = useNavigate()
  const [members, setMembers] = useState<Member[]>([])
  const [err, setErr] = useState('')
  const [group, setGroup] = useState<Group | 'ALL'>('ALL')
  const SLOTS = KEYS[kind].map((key, i) => ({ key, n: (i + 1) as 1 | 2 | 3, label: LABELS[i] }))

  useEffect(() => {
    api.listMembers().then(setMembers).catch((e) => setErr(e.message))
  }, [])

  const candidates = useMemo(
    () => members.filter((m) => m.id !== status.member?.id && (kind === 'ballon' ? m.ballonEligible : m.goldenBoy)), // 본인·비후보 제외
    [members, status.member, kind],
  )
  const shown = candidates.filter((m) => kind === 'golden' || group === 'ALL' || roster?.byId.get(m.id)?.group === group)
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
  const ready = KEYS[kind].every((k) => draft[k] != null)

  return (
    <section className="stack">
      <Steps current={kind === 'ballon' ? 2 : 3} />
      <header className="pagehead">
        <Kicker>{t(kind === 'ballon' ? 'ballonKicker' : 'goldenKicker')}</Kicker>
        <h2 className="title">{t(kind === 'ballon' ? 'ballonTitle' : 'goldenTitle')}</h2>
        <p className="muted">{t(kind === 'ballon' ? 'ballonDesc' : 'goldenDesc', { n: candidates.length || (kind === 'ballon' ? 18 : 6) })}</p>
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

      {kind === 'ballon' && (
      <div className="tabs" role="tablist">
        {GROUPS.map((g) => (
          <button key={g} role="tab" aria-selected={group === g} className={group === g ? 'on' : ''} onClick={() => setGroup(g)}>
            {g === 'ALL' ? t('all') : g}
          </button>
        ))}
      </div>
      )}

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
        <button className="btn ghost" onClick={() => nav(kind === 'ballon' ? '/vote/puskas' : '/vote/ballon')}>{t('prev')}</button>
        <button className="btn gold" disabled={!ready} onClick={() => nav(kind === 'ballon' ? '/vote/golden' : '/vote/review')}>
          {t(kind === 'ballon' ? 'nextGolden' : 'nextReview')}
        </button>
      </div>
    </section>
  )
}
