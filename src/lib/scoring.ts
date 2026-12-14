import type { BallonResult } from './types'

export const POINTS = { rank1: 3, rank2: 2, rank3: 1 } as const

export function ballonPoints(r: { rank1: number; rank2: number; rank3: number }): number {
  return r.rank1 * POINTS.rank1 + r.rank2 * POINTS.rank2 + r.rank3 * POINTS.rank3
}

/** 점수 → 1위표 수 → 2위표 수 순으로 비교 (내림차순) */
export function compareBallon(a: BallonResult, b: BallonResult): number {
  return b.points - a.points || b.rank1 - a.rank1 || b.rank2 - a.rank2
}

export function isTied(a: BallonResult, b: BallonResult): boolean {
  return compareBallon(a, b) === 0
}

/** 공동 순위 계산 (1224 방식) */
export function rankLabels(sorted: BallonResult[]): number[] {
  const out: number[] = []
  sorted.forEach((r, i) => {
    out.push(i > 0 && isTied(sorted[i - 1], r) ? out[i - 1] : i + 1)
  })
  return out
}
