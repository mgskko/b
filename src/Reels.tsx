// 인스타·릴스 같은 세로 피드: 스와이프로 영상 넘기기, 보이는 영상 자동 재생, 시간 막대로 탐색, 더블탭 투표
import { useEffect, useRef, useState } from 'react'
import { useI18n } from './lib/i18n'
import { goalOf } from './lib/goals'
import { clipUrl } from './lib/util'
import type { Clip } from './lib/types'
import './reel.css'

const fmt = (s: number) => (isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '0:00')

type Props = {
  clips: Clip[]
  countOf: (id: number) => number
  multi: boolean
  canAdd: boolean
  open: boolean
  onPick: (id: number) => void // 1표 방식: 이 영상으로 선택
  onAdd: (id: number) => void // 여러 표 방식
  onRemove: (id: number) => void
  onActive?: (index: number) => void
  step: string // 맨 위 작은 제목
  sub?: string // 여러 표 안내
  notice?: string // 투표 대기 중·재투표 안내
}

export default function Reels({ clips, countOf, multi, canAdd, open, onPick, onAdd, onRemove, onActive, step, sub, notice }: Props) {
  const feed = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState(0)
  const [muted, setMuted] = useState(true) // 브라우저 정책상 처음엔 무음 자동재생

  useEffect(() => {
    const root = feed.current
    if (!root) return
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting && e.intersectionRatio >= 0.6) {
            const i = Number((e.target as HTMLElement).dataset.i)
            setActive(i)
            onActive?.(i)
          }
        }
      },
      { root, threshold: [0.6] },
    )
    root.querySelectorAll('[data-i]').forEach((el) => io.observe(el))
    return () => io.disconnect()
  }, [clips, onActive])

  return (
    <div className={`reels full ${sub || notice ? 'xtra' : ''}`} ref={feed}>
      <div className="reel-head" aria-hidden>
        <span>{step}</span>
        {sub && <small>{sub}</small>}
        {notice && <em>{notice}</em>}
      </div>
      {clips.map((c, i) => (
        <Reel
          key={c.id}
          clip={c}
          i={i}
          total={clips.length}
          active={i === active}
          near={Math.abs(i - active) <= 1}
          muted={muted}
          onToggleMute={() => setMuted((m) => !m)}
          count={countOf(c.id)}
          multi={multi}
          canAdd={canAdd}
          open={open}
          onPick={() => onPick(c.id)}
          onAdd={() => onAdd(c.id)}
          onRemove={() => onRemove(c.id)}
        />
      ))}
    </div>
  )
}

type ReelProps = {
  clip: Clip
  i: number
  total: number
  active: boolean
  near: boolean
  muted: boolean
  onToggleMute: () => void
  count: number
  multi: boolean
  canAdd: boolean
  open: boolean
  onPick: () => void
  onAdd: () => void
  onRemove: () => void
}

function Reel({ clip, i, total, active, near, muted, onToggleMute, count, multi, canAdd, open, onPick, onAdd, onRemove }: ReelProps) {
  const { t, lang } = useI18n()
  const video = useRef<HTMLVideoElement>(null)
  const seek = useRef<HTMLInputElement>(null)
  const time = useRef<HTMLSpanElement>(null)
  const scrubbing = useRef(false)
  const lastTap = useRef(0)
  const [paused, setPaused] = useState(false)
  const [burst, setBurst] = useState(0) // 투표 효과를 다시 재생하기 위한 키
  const [toast, setToast] = useState<{ k: number; text: string; warn?: boolean } | null>(null)
  const timer = useRef<number>(0)
  const say = (text: string, warn = false) => {
    setToast({ k: Date.now(), text, warn })
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setToast(null), 1800)
  }
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const g = goalOf(clip.file)
  const nm = (p: { ko: string; en: string }) => (lang === 'en' ? p.en : p.ko)
  const sel = count > 0

  // 화면에 보이면 재생, 벗어나면 멈춤(다시 오면 처음부터)
  useEffect(() => {
    const v = video.current
    if (!v) return
    if (active) {
      setPaused(false)
      v.play().catch(() => setPaused(true))
    } else {
      v.pause()
      v.currentTime = 0
    }
  }, [active])

  useEffect(() => {
    if (video.current) video.current.muted = muted
  }, [muted])

  // 재생 위치를 막대와 시간에 부드럽게 반영(React 렌더 없이 직접 갱신)
  useEffect(() => {
    if (!active) return
    let raf = 0
    const loop = () => {
      raf = requestAnimationFrame(loop)
      const v = video.current
      if (!v || !seek.current || scrubbing.current || !v.duration) return
      const r = v.currentTime / v.duration
      seek.current.value = String(r)
      seek.current.style.setProperty('--p', `${r * 100}%`)
      if (time.current) time.current.textContent = `${fmt(v.currentTime)} / ${fmt(v.duration)}`
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [active])

  const toggle = () => {
    const v = video.current
    if (!v) return
    if (v.paused) {
      v.play().catch(() => {})
      setPaused(false)
    } else {
      v.pause()
      setPaused(true)
    }
  }

  const vote = () => {
    if (!open) {
      say(t('closedToast'), true) // 투표가 닫혀 있어도 눌렀을 때 이유를 알려 준다
      navigator.vibrate?.(60)
      return
    }
    if (multi) {
      if (!canAdd) {
        say(t('noVotesLeft'), true)
        return
      }
      onAdd()
      say(t('votedToastMulti', { n: clip.number }))
    } else {
      onPick()
      say(t('votedToast', { n: clip.number }))
    }
    setBurst((b) => b + 1)
    navigator.vibrate?.(30)
  }

  const onTap = () => {
    const now = Date.now()
    if (now - lastTap.current < 300) {
      toggle() // 첫 탭에서 바뀐 재생 상태를 되돌리고
      vote() // 더블탭은 투표
      lastTap.current = 0
      return
    }
    lastTap.current = now
    toggle()
  }

  const onSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = video.current
    if (!v || !v.duration) return
    const r = Number(e.target.value)
    v.currentTime = r * v.duration
    e.target.style.setProperty('--p', `${r * 100}%`)
    if (time.current) time.current.textContent = `${fmt(v.currentTime)} / ${fmt(v.duration)}`
  }

  return (
    <article className={`reel ${sel ? 'sel' : ''}`} data-i={i}>
      <div className="reel-stage">
        <video
          ref={video}
          src={`${clipUrl(clip.file)}#t=0.1`}
          loop
          muted
          playsInline
          preload={near ? 'auto' : 'metadata'}
          onClick={onTap}
          aria-label={`${t('nominee')} ${clip.number}`}
        />
        <span className="reel-shade" aria-hidden />

        <div className="reel-top">
          <span className="reel-no">{String(clip.number).padStart(2, '0')}</span>
          <span className="reel-of">/ {total}</span>
          <button className="reel-mute" onClick={onToggleMute} aria-label={muted ? t('soundOn') : t('soundOff')}>
            {muted ? '🔇' : '🔊'}
          </button>
        </div>

        {paused && active && <span className="reel-paused" aria-hidden>▶</span>}
        {burst > 0 && <span key={burst} className="reel-burst" aria-hidden>⚽</span>}
        {burst > 0 && <span key={`f${burst}`} className="reel-flash" aria-hidden />}
        {toast && <div key={toast.k} className={`reel-toast ${toast.warn ? 'warn' : ''}`} role="status">{toast.text}</div>}
        {sel && <span className="reel-mine" aria-hidden>{multi ? `×${count}` : t('mine')}</span>}

        <div className="reel-rail">
          {multi ? (
            <>
              <button className="rail-btn gold" onClick={vote} aria-label={t('addVote')}>+</button>
              <b className="rail-count">{count}</b>
              <button className="rail-btn" disabled={count === 0} onClick={() => { onRemove(); say(t('removedToast', { n: clip.number })) }} aria-label={t('removeVote')}>−</button>
            </>
          ) : (
            <button className={`rail-vote ${sel ? 'on' : ''} ${open ? '' : 'closed'}`} onClick={vote} aria-pressed={sel}>
              <span className="ball">{sel ? '✓' : '⚽'}</span>
              <small>{sel ? t('votedBtn') : t('voteBtn')}</small>
            </button>
          )}
        </div>

        <div className="reel-caption">
          {g && (
            <>
              <strong className="cap-scorer">{nm(g.scorer)}</strong>
              <span className="cap-line">
                {t('assistBy')} {g.assist ? nm(g.assist) : t('noAssist')} · {t('versus')} {g.opponent}
              </span>
              {g.venue && <span className="cap-line dim">{nm(g.venue)}</span>}
            </>
          )}
          {i === 0 && <span className="cap-hint">{t('reelHint')}</span>}
        </div>

        <div className="reel-seek">
          <input
            ref={seek}
            type="range"
            min={0}
            max={1}
            step={0.001}
            defaultValue={0}
            onChange={onSeek}
            onPointerDown={() => (scrubbing.current = true)}
            onPointerUp={() => (scrubbing.current = false)}
            onPointerCancel={() => (scrubbing.current = false)}
            aria-label="seek"
          />
          <span ref={time} className="reel-time">0:00 / 0:00</span>
        </div>
      </div>
    </article>
  )
}
