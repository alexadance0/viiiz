export const markLeft = 640
export const markTop = 158
export const markHeight = 386
export const markLetterWidth = 440
export const markStemWidth = 110

const diagonalStart = -15
const diagonalRun = 330
const diagonalWidth = 140
const diagonalTop = diagonalStart + diagonalRun

export const markDiagonalPath = `M${markLeft + diagonalStart} ${markTop + markHeight}h${diagonalWidth}l${diagonalRun}-${markHeight}h-${diagonalWidth}Z`

// The outline traces the union of the clipped diagonal and the two stems.
const rightStem = markLetterWidth - markStemWidth
export const markLetterOutline = [
  [0, 0],
  [markStemWidth, 0],
  [markStemWidth, (diagonalTop - markStemWidth) * markHeight / diagonalRun],
  [diagonalTop, 0],
  [markLetterWidth, 0],
  [markLetterWidth, markHeight],
  [rightStem, markHeight],
  [rightStem, (diagonalTop + diagonalWidth - rightStem) * markHeight / diagonalRun],
  [diagonalStart + diagonalWidth, markHeight],
  [0, markHeight],
]

export const markLetterPath = `M${markLetterOutline.map((point) => point.join(' ')).join('L')}Z`

const diagonalApproach = 1.65
export const markDiagonalApproachFraction = diagonalApproach / (1 + diagonalApproach)
export const markDiagonalRestFraction = 1 / (1 + diagonalApproach)

function approachingDiagonal(from: number, to: number) {
  const [x, y] = markLetterOutline[from]
  const [endX, endY] = markLetterOutline[to]
  // The approach extends the actual contour edge, so the same stroke can settle on it.
  return `M${x + (x - endX) * diagonalApproach} ${y + (y - endY) * diagonalApproach}L${endX} ${endY}`
}

export const markOutlineDiagonals = [approachingDiagonal(3, 2), approachingDiagonal(8, 7)]
export const markOutlineCornerOverlap = 24

function pointAlongDiagonal(from: number, to: number) {
  const [x, y] = markLetterOutline[from]
  const [endX, endY] = markLetterOutline[to]
  const fraction = markOutlineCornerOverlap / Math.hypot(endX - x, endY - y)
  return [x + (endX - x) * fraction, y + (endY - y) * fraction]
}

function outlineSide(before: number, corners: number[], after: number) {
  // Carry the side past each corner along the diagonal for a sharp miter join.
  const start = pointAlongDiagonal(corners[0], before)
  const end = pointAlongDiagonal(corners[corners.length - 1], after)
  return `M${[start, ...corners.map((index) => markLetterOutline[index]), end].map((point) => point.join(' ')).join('L')}`
}

export const markOutlineSides = [outlineSide(3, [2, 1, 0, 9, 8], 7), outlineSide(8, [7, 6, 5, 4, 3], 2)]
