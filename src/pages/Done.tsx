import { Link } from 'react-router-dom'
import { formatKst, isVotingOpen } from '../lib/util'
import { useApp } from '../state'
import { useI18n } from '../lib/i18n'
import { useNames, useRoster } from '../lib/roster'
import { GoldenBall } from '../components'

export default function Done() {
  const { settings, status } = useApp()
  const { t, lang } = useI18n()
  const names = useNames(useRoster())
  const me = status.member ? names.main(status.member.id, status.member.name) : ''
  return (
    <section className="hero stage">
      <GoldenBall size={110} />
      <p className="kicker">{t('brand')} · {t('season')}</p>
      <h1 className="display pre">{t('thanks')}</h1>
      <p className="muted">{status.hasVoted ? t('votedAs', { name: me }) : t('notVoted')}</p>
      <div className="ticket">
        <span className="kicker">{t('deadline')}</span>
        <b>{settings?.closesAt ? formatKst(settings.closesAt, lang) : t('tbd')}</b>
        <span className="muted small">{t('revealAt')}</span>
      </div>
      {settings?.resultsPublic && <Link className="btn gold" to="/results">{t('seeResults')}</Link>}
      {(!status.hasVoted || (settings && isVotingOpen(settings))) && (
        <Link className="btn ghost" to="/vote/puskas">{status.hasVoted ? t('revote') : t('goVote')}</Link>
      )}
      {status.hasVoted && settings && isVotingOpen(settings) && <p className="muted small">{t('revoteNote')}</p>}
    </section>
  )
}
