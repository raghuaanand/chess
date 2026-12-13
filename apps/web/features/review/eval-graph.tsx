'use client'
import * as React from 'react'

/**
 * Area graph of White's expected points per position (0..1), clickable.
 * `points[i]` = position after i plies; null where the engine had nothing.
 */
export function EvalGraph({
  points,
  current,
  onSelect,
  marks = [],
}: {
  points: readonly (number | null)[]
  current: number
  onSelect: (ply: number) => void
  /** Plies (positions) to mark, with a colour. */
  marks?: readonly { ply: number; colour: string }[]
}) {
  const W = 600
  const H = 120
  const n = Math.max(1, points.length - 1)
  const x = (i: number) => (i / n) * W
  const y = (v: number) => H - v * H
  let last = 0.5
  const filled = points.map((p) => (last = p ?? last))
  const line = filled.map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')
  const area = `${line} L${W},${H} L0,${H} Z`
  const pick = (e: React.MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    onSelect(Math.round(((e.clientX - r.left) / r.width) * n))
  }
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      className="h-28 w-full cursor-pointer rounded-md bg-[var(--eval-black)]"
      onClick={pick}
      role="img"
      aria-label="Evaluation graph. Click to jump to a move."
      data-testid="eval-graph"
    >
      <path d={area} fill="var(--eval-white)" />
      <line x1={0} x2={W} y1={H / 2} y2={H / 2} stroke="var(--eval-draw)" strokeWidth={1} strokeDasharray="4 4" />
      {marks.map((m) => (
        <circle key={m.ply} cx={x(m.ply)} cy={y(filled[m.ply] ?? 0.5)} r={4} fill={m.colour} stroke="black" strokeWidth={0.5} />
      ))}
      <line x1={x(current)} x2={x(current)} y1={0} y2={H} stroke="var(--accent)" strokeWidth={2} />
    </svg>
  )
}
