// 영상 상자: 시네마 프레임 + 앰비언트 라이트(영상 색이 번지는 빛) + 재생 중 회전하는 금테
import { useEffect, useRef, useState } from 'react'
import { useI18n } from './lib/i18n'
import './clipscreen.css'

type Props = { src: string; autoPlay?: boolean; tag?: string }

export default function ClipScreen({ src, autoPlay = false, tag }: Props) {
  const { t } = useI18n()
  const video = useRef<HTMLVideoElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [started, setStarted] = useState(autoPlay) // 처음 재생 전에는 큰 재생 버튼만 보인다
  const [playing, setPlaying] = useState(false)

  // 재생 중 영상 프레임을 아주 작은 캔버스에 그려 두고 CSS 로 크게 흐려서 주변 빛으로 쓴다(가볍다)
  useEffect(() => {
    const v = video.current
    const c = canvas.current
    const ctx = c?.getContext('2d')
    if (!v || !c || !ctx || !playing) return
    let raf = 0
    let last = 0
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop)
      if (now - last < 80) return
      last = now
      try {
        ctx.drawImage(v, 0, 0, c.width, c.height)
      } catch {
        /* 프레임을 못 읽으면 건너뜀 */
      }
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [playing])

  const start = () => {
    setStarted(true)
    // controls 가 붙은 다음 재생
    requestAnimationFrame(() => video.current?.play().catch(() => {}))
  }

  const onPlay = () => {
    setPlaying(true)
    document.querySelectorAll('video').forEach((el) => {
      if (el !== video.current) el.pause() // 한 번에 한 영상만
    })
  }

  return (
    <div className={`cs ${playing ? 'playing' : ''} ${started ? 'started' : ''}`}>
      <canvas ref={canvas} className="cs-ambient" width={32} height={18} aria-hidden />
      <div className="cs-frame">
        <video
          ref={video}
          src={`${src}#t=0.1`}
          controls={started}
          playsInline
          preload="metadata"
          autoPlay={autoPlay}
          muted={autoPlay}
          onPlay={onPlay}
          onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)}
        />
        <i className="cs-corner tl" aria-hidden />
        <i className="cs-corner tr" aria-hidden />
        <i className="cs-corner bl" aria-hidden />
        <i className="cs-corner br" aria-hidden />
        <span className="cs-tag" aria-hidden>
          <i className="rec" />
          {tag ?? 'REPLAY'}
        </span>
        <span className="cs-fx" aria-hidden />
        {!started && (
          <button className="cs-play" onClick={start} aria-label={t('playClip')}>
            <span className="ring" />
            <span className="ring r2" />
            <svg viewBox="0 0 24 24" width="30" height="30" aria-hidden>
              <path d="M8 5.5v13l11-6.5z" fill="currentColor" />
            </svg>
          </button>
        )}
      </div>
    </div>
  )
}
