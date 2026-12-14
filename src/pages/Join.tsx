import { useEffect, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import type { Member } from '../lib/types'
import { useApp } from '../state'
import { useI18n } from '../lib/i18n'
import { useNames, useRoster } from '../lib/roster'
import { Jersey, Kicker } from '../components'

export default function Join() {
  const { session, status, refresh } = useApp()
  const { t, tErr } = useI18n()
  const roster = useRoster()
  const names = useNames(roster)
  const nav = useNavigate()
  const [members, setMembers] = useState<Member[] | null>(null)
  const [picked, setPicked] = useState<number | null>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (session && !status.member) api.listMembers().then(setMembers).catch((e) => setErr(e.message))
  }, [session, status.member])

  if (!session) return <Navigate to="/login" replace />
  if (status.member) return <Navigate to="/" replace />

  const submit = async () => {
    if (picked == null) return
    const m = members?.find((x) => x.id === picked)
    if (!m || !confirm(t('joinConfirm', { name: names.main(m.id, m.name) }))) return
    setBusy(true)
    setErr('')
    try {
      await api.claimMember(picked)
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
      <Kicker>{t('brand')} · {t('season')}</Kicker>
      <h2 className="title">{t('joinTitle')}</h2>
      <p className="muted">{t('joinDesc')}</p>
      {members === null && !err && <p className="muted center">{t('loading')}</p>}
      <div className="grid2">
        {members?.map((m) => (
          <button key={m.id} className={`chip ${picked === m.id ? 'on' : ''}`} disabled={m.claimed} onClick={() => setPicked(m.id)}>
            <Jersey p={roster?.byId.get(m.id)} />
            <span className="chip-name">
              {names.main(m.id, m.name)}
              {names.sub(m.id, m.name) && <small>{names.sub(m.id, m.name)}</small>}
            </span>
            {m.claimed && <span className="lock" aria-label="locked">🔒</span>}
          </button>
        ))}
      </div>
      {err && <p className="error">{tErr(err)}</p>}
      <p className="muted small">{t('joinHelp')}</p>
      <div className="bar">
        <button className="btn gold" disabled={picked == null || busy} onClick={submit}>{t('joinButton')}</button>
      </div>
    </section>
  )
}
