import { useEffect, useMemo, useState } from 'react'
import { api } from '../lib/api'
import { clipUrl } from '../lib/util'
import { rankLabels } from '../lib/scoring'
import type { BallonResult, Results as R } from '../lib/types'
import { useI18n } from '../lib/i18n'
import { useNames, useRoster } from '../lib/roster'
import { GoalMeta, GoldenBall, Jersey, MEDAL, StatLine } from '../components'
import ClipScreen from '../ClipScreen'

// 진행: 소개 → 푸스카스(봉투→공개) → 골든보이 3위 → 2위 → 1위(봉투→공개) → 발롱도르 3위 → 2위 → 1위(봉투→공개) → 전체
type Stage = 'intro' | 'pEnv' | 'p' | 'g3' | 'g2' | 'gEnv' | 'g1' | 'b3' | 'b2' | 'bEnv' | 'b1' | 'all'
const ORDER: Stage[] = ['intro', 'pEnv', 'p', 'g3', 'g2', 'gEnv', 'g1', 'b3', 'b2', 'bEnv', 'b1', 'all']

function Confetti() {
  const pieces = useMemo(
    () => Array.from({ length: 36 }, (_, i) => ({ left: Math.random() * 100, delay: Math.random() * 1.2, dur: 2.4 + Math.random() * 1.6, hue: i % 3 })),
    [],
  )
  return (
    <div className="confetti" aria-hidden>
      {pieces.map((p, i) => (
        <i key={i} className={`c${p.hue}`} style={{ left: `${p.left}%`, animationDelay: `${p.delay}s`, animationDuration: `${p.dur}s` }} />
      ))}
    </div>
  )
}

type PlaceProps = { n: 1 | 2 | 3; list: BallonResult[]; ranks: string[] }
/** 3위 → 2위 → (봉투) → 1위 순서로 공개하는 부문 한 개 */
function AwardStage(props: {
  kicker: string
  title: string
  drumroll: string
  stage: Stage
  base: 'g' | 'b'
  next: () => void
  list: BallonResult[]
  ranks: string[]
  Place: (p: PlaceProps) => JSX.Element | null
}) {
  const { t } = useI18n()
  const { kicker, title, drumroll, stage, base, next, list, ranks, Place } = props
  return (
    <div className="stage-block stack">
      <p className="kicker">{kicker}</p>
      <h2 className="title">{title}</h2>
      {stage === `${base}3` && <Place n={3} list={list} ranks={ranks} />}
      {stage === `${base}2` && <Place n={2} list={list} ranks={ranks} />}
      {stage === `${base}Env` && (
        <>
          <p className="drumroll">{drumroll}</p>
          <button className="envelope" onClick={next}>
            <span className="seal">★</span>
            <span>{t('tapToReveal')}</span>
          </button>
        </>
      )}
      {stage === `${base}1` && (
        <>
          <Confetti />
          <Place n={1} list={list} ranks={ranks} />
        </>
      )}
    </div>
  )
}

export default function Results() {
  const { t, tErr } = useI18n()
  const roster = useRoster()
  const names = useNames(roster)
  const [data, setData] = useState<R | null>(null)
  const [err, setErr] = useState('')
  const [stage, setStage] = useState<Stage>('intro')

  useEffect(() => {
    api.getResults().then(setData).catch((e) => setErr(e.message))
  }, [])

  if (err) return <p className="notice center">{tErr(err)}</p>
  if (!data) return <p className="muted center">{t('loading')}</p>

  const idx = ORDER.indexOf(stage)
  const go = (s: Stage) => {
    setStage(s)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const next = () => go(ORDER[Math.min(idx + 1, ORDER.length - 1)])
  const rankTexts = (list: BallonResult[]) => {
    const labels = rankLabels(list)
    return list.map((_, i) => (list.filter((_, j) => labels[j] === labels[i]).length > 1 ? t('tieRank', { n: labels[i] }) : t('rankN', { n: labels[i] })))
  }
  const bRank = rankTexts(data.ballon)
  const gRank = rankTexts(data.golden ?? [])
  const win = data.puskas[0]
  const nm = (b: BallonResult) => names.main(b.memberId, b.name)

  const PlaceCard = ({ n, list, ranks }: { n: 1 | 2 | 3; list: BallonResult[]; ranks: string[] }) => {
    const b = list[n - 1]
    if (!b) return null
    return (
      <div className={`place ${MEDAL[n]}`}>
        {n === 1 && <GoldenBall size={120} />}
        <span className="place-rank">{ranks[n - 1]}</span>
        <Jersey p={roster?.byId.get(b.memberId)} />
        <strong className="place-name">{nm(b)}</strong>
        {names.sub(b.memberId, b.name) && <span className="nom-sub">{names.sub(b.memberId, b.name)}</span>}
        <span className="place-pts">{t('ptsN', { n: b.points })}</span>
        <small className="muted">{t('votesBreakdown', { a: b.rank1, b: b.rank2, c: b.rank3 })}</small>
        <StatLine p={roster?.byId.get(b.memberId)} />
      </div>
    )
  }

  return (
    <section className="stack center results">
      {stage === 'intro' && (
        <div className="hero stage">
          <GoldenBall size={150} />
          <p className="kicker">{t('brand')} · {t('season')}</p>
          <h1 className="display">{t('resultsTitle')}</h1>
          <p className="muted small">{t('voters', { n: data.totalVoters })}</p>
          <button className="btn gold" onClick={next}>{t('start')}</button>
        </div>
      )}

      {(stage === 'pEnv' || stage === 'p') && (
        <div className="stage-block stack">
          <p className="kicker">{t('puskasKicker')}</p>
          <h2 className="title">{t('puskasTitle')}</h2>
          {stage === 'pEnv' ? (
            <button className="envelope" onClick={next}>
              <span className="seal">★</span>
              <span>{t('tapToReveal')}</span>
            </button>
          ) : (
            win && (
              <div className="place gold">
                <span className="place-rank">{t('winnerGoal', { n: win.number })}</span>
                <ClipScreen src={clipUrl(win.file)} autoPlay tag="WINNING GOAL" />
                <strong className="place-name">⚽ {names.main(win.scorerMemberId, win.scorerName)}</strong>
                <GoalMeta file={win.file} />
                <span className="place-pts">{t('votesN', { n: win.votes })}</span>
              </div>
            )
          )}
        </div>
      )}

      {(['g3', 'g2', 'gEnv', 'g1'] as Stage[]).includes(stage) && (
        <AwardStage kicker={t('goldenKicker')} title={t('goldenTitle')} drumroll={t('andGolden')} stage={stage} base="g" next={next} list={data.golden} ranks={gRank} Place={PlaceCard} />
      )}

      {(['b3', 'b2', 'bEnv', 'b1'] as Stage[]).includes(stage) && (
        <AwardStage kicker={t('ballonKicker')} title={t('ballonTitle')} drumroll={t('andTheWinner')} stage={stage} base="b" next={next} list={data.ballon} ranks={bRank} Place={PlaceCard} />
      )}

      {stage === 'all' && (
        <div className="stack">
          <div className="card stack">
            <p className="kicker">{t('puskasKicker')}</p>
            <h3>{t('puskasTitle')}</h3>
            <ul className="table">
              {data.puskas.map((p) => (
                <li key={p.clipId}>
                  <span>{t('nominee')} {String(p.number).padStart(2, '0')} · {names.main(p.scorerMemberId, p.scorerName)}</span>
                  <b>{t('votesN', { n: p.votes })}</b>
                </li>
              ))}
            </ul>
          </div>
          {([
            ['goldenKicker', 'goldenTitle', data.golden ?? [], gRank],
            ['ballonKicker', 'ballonTitle', data.ballon, bRank],
          ] as const).map(([kk, tt, list, ranks]) => (
            <div key={kk} className="card stack">
              <p className="kicker">{t(kk)}</p>
              <h3>{t(tt)}</h3>
              <ul className="table">
                {list.map((b, i) => (
                  <li key={b.memberId} className={i < 3 ? MEDAL[(i + 1) as 1 | 2 | 3] : ''}>
                    <span className="trank">{ranks[i]}</span>
                    <span className="tname">{nm(b)}</span>
                    <b>{t('ptsN', { n: b.points })}</b>
                    <small>{b.rank1}-{b.rank2}-{b.rank3}</small>
                  </li>
                ))}
              </ul>
              <p className="muted small">{t('tieNote')}</p>
            </div>
          ))}
          <button className="link" onClick={() => go('intro')}>↺ {t('start')}</button>
        </div>
      )}

      {['p', 'g3', 'g2', 'g1', 'b3', 'b2', 'b1'].includes(stage) && (
        <div className="bar">
          <button className="btn gold" onClick={next}>
            {stage === 'p' ? t('nextGolden3') : stage === 'g1' ? t('nextBallon3') : stage === 'b1' ? t('seeAll') : stage === 'g3' || stage === 'b3' ? t('reveal2') : t('reveal1')}
          </button>
        </div>
      )}
    </section>
  )
}
