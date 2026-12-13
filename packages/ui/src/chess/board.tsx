'use client'
import * as React from 'react'
import { Chessboard, defaultPieces, type PieceDropHandlerArgs, type SquareHandlerArgs } from 'react-chessboard'
import { BOARD_THEMES, HIGHLIGHTS, type BoardThemeId } from '../theme/board'
import { piecesFromFen } from './fen'
import { PromotionPicker } from './promotion-picker'
import { cn } from '../lib/cn'

export type BoardArrow = { from: string; to: string; color?: string }

export type BoardProps = {
  /** Position to show. The board never keeps its own position (server/store is the truth). */
  fen: string
  orientation?: 'w' | 'b'
  /** Legal moves in UCI for the side the user may move now. Empty = board is view-only. */
  legalMoves?: readonly string[]
  /** Colour the user is allowed to move (pieces of the other colour can't be picked up). */
  movableColour?: 'w' | 'b' | 'both'
  onMove?: (uci: string) => void
  lastMove?: { from: string; to: string } | null
  /** Square of a king in check, if any. */
  checkSquare?: string | null
  premove?: { from: string; to: string } | null
  arrows?: readonly BoardArrow[]
  theme?: BoardThemeId
  animationMs?: number
  showCoordinates?: boolean
  className?: string
  id?: string
}

const sq = (uci: string) => ({ from: uci.slice(0, 2), to: uci.slice(2, 4), promo: uci.slice(4) })

export function Board({
  fen,
  orientation = 'w',
  legalMoves = [],
  movableColour = 'both',
  onMove,
  lastMove,
  checkSquare,
  premove,
  arrows = [],
  theme = 'slate',
  animationMs = 150,
  showCoordinates = true,
  className,
  id = 'board',
}: BoardProps) {
  const [selected, setSelected] = React.useState<string | null>(null)
  const [promotion, setPromotion] = React.useState<{ from: string; to: string; colour: 'w' | 'b' } | null>(null)
  const pieces = React.useMemo(() => piecesFromFen(fen), [fen])

  // Clear selection whenever the position changes.
  React.useEffect(() => {
    setSelected(null)
    setPromotion(null)
  }, [fen])

  const targetsFrom = React.useCallback(
    (from: string) => [...new Set(legalMoves.filter((m) => m.startsWith(from)).map((m) => m.slice(2, 4)))],
    [legalMoves],
  )

  const canPick = (square: string): boolean => {
    const p = pieces.get(square)
    if (!p || !onMove) return false
    if (movableColour !== 'both' && p[0] !== movableColour) return false
    return legalMoves.some((m) => m.startsWith(square))
  }

  /** Try to move; opens the promotion picker when needed. Returns true when a move was sent. */
  const attempt = (from: string, to: string): boolean => {
    const candidates = legalMoves.filter((m) => m.startsWith(from + to))
    if (candidates.length === 0) return false
    if (candidates.some((m) => m.length === 5)) {
      setPromotion({ from, to, colour: (pieces.get(from)?.[0] as 'w' | 'b') ?? 'w' })
      return false
    }
    onMove?.(from + to)
    setSelected(null)
    return true
  }

  const onSquareClick = ({ square }: SquareHandlerArgs) => {
    if (selected && selected !== square && attempt(selected, square)) return
    if (promotion) return
    setSelected(canPick(square) && selected !== square ? square : null)
  }

  const onPieceDrop = ({ sourceSquare, targetSquare }: PieceDropHandlerArgs): boolean => {
    if (!targetSquare || sourceSquare === targetSquare) return false
    return attempt(sourceSquare, targetSquare)
  }

  const squareStyles: Record<string, React.CSSProperties> = {}
  const add = (s: string, style: React.CSSProperties) => {
    squareStyles[s] = { ...squareStyles[s], ...style }
  }
  if (lastMove) {
    add(lastMove.from, { backgroundColor: HIGHLIGHTS.lastMove })
    add(lastMove.to, { backgroundColor: HIGHLIGHTS.lastMove })
  }
  if (premove) {
    add(premove.from, { backgroundColor: HIGHLIGHTS.premove })
    add(premove.to, { backgroundColor: HIGHLIGHTS.premove })
  }
  if (checkSquare) add(checkSquare, { backgroundImage: HIGHLIGHTS.check })
  if (selected) {
    add(selected, { backgroundColor: HIGHLIGHTS.selected })
    for (const t of targetsFrom(selected)) add(t, { backgroundImage: pieces.has(t) ? HIGHLIGHTS.ring : HIGHLIGHTS.dot })
  }

  const colours = BOARD_THEMES[theme]

  return (
    <div className={cn('relative aspect-square w-full select-none overflow-hidden rounded-md', className)}>
      <Chessboard
        options={{
          id,
          position: fen,
          pieces: defaultPieces,
          boardOrientation: orientation === 'w' ? 'white' : 'black',
          allowDragging: Boolean(onMove) && legalMoves.length > 0,
          canDragPiece: ({ square }) => (square ? canPick(square) : false),
          onPieceDrop,
          onSquareClick,
          squareStyles,
          lightSquareStyle: { backgroundColor: colours.light },
          darkSquareStyle: { backgroundColor: colours.dark },
          showNotation: showCoordinates,
          animationDurationInMs: animationMs,
          showAnimations: animationMs > 0,
          arrows: arrows.map((a) => ({ startSquare: a.from, endSquare: a.to, color: a.color ?? 'var(--arrow-best)' })),
          allowDrawingArrows: true,
          clearArrowsOnPositionChange: true,
        }}
      />
      {promotion ? (
        <PromotionPicker
          colour={promotion.colour}
          onPick={(p) => {
            const m = promotion.from + promotion.to + p
            setPromotion(null)
            setSelected(null)
            if (legalMoves.includes(m)) onMove?.(m)
          }}
          onCancel={() => setPromotion(null)}
        />
      ) : null}
    </div>
  )
}

export { sq as splitUci }
