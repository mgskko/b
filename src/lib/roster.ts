// 선수 부가 정보(영문 이름, 등번호, 포지션, 시즌 스탯). public/data/roster.json 에서 읽는다.
import { useEffect, useState } from 'react'
import { BASE } from './util'
import { useI18n } from './i18n'

export type Group = 'GK' | 'DF' | 'MF' | 'FW'
export type Player = {
  id: number
  nameEn: string
  number: number | null
  pos: string
  group: Group
  apps: number
  goals: number
  assists: number
  crowns: number
  rating: number
}
export type Roster = { updatedAt: string; byId: Map<number, Player> }

let cache: Promise<Roster> | null = null
function loadRoster(): Promise<Roster> {
  return (cache ??= fetch(`${BASE}data/roster.json`, { cache: 'no-cache' })
    .then((r) => r.json())
    .then((d: { updatedAt: string; players: Player[] }) => ({
      updatedAt: d.updatedAt,
      byId: new Map(d.players.map((p) => [p.id, p])),
    }))
    .catch(() => ({ updatedAt: '', byId: new Map() })))
}

export function useRoster(): Roster | null {
  const [r, setR] = useState<Roster | null>(null)
  useEffect(() => {
    loadRoster().then(setR)
  }, [])
  return r
}

/** 화면 언어에 맞는 이름. 영어면 영문 이름(없으면 한글) */
export function useNames(roster: Roster | null) {
  const { lang } = useI18n()
  return {
    main: (id: number, koName: string) => (lang === 'en' ? roster?.byId.get(id)?.nameEn ?? koName : koName),
    /** 영어 화면에서 한글 이름을 작게 함께 보여 줄 때 */
    sub: (id: number, koName: string) => (lang === 'en' && roster?.byId.get(id)?.nameEn ? koName : ''),
  }
}
