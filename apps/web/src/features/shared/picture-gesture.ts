export interface Point {
	readonly x: number
	readonly y: number
}

export interface Size {
	readonly width: number
	readonly height: number
}

export interface View {
	readonly scale: number
	readonly x: number
	readonly y: number
}

export const atRest: View = { scale: 1, x: 0, y: 0 }

export const maxScale = 5
export const doubleTapScale = 2.5

export const clampScale = (scale: number) => Math.min(maxScale, Math.max(1, scale))

export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

export const midpoint = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })

// A zoomed picture can be dragged until its edge meets the stage's edge, and no further.
export const clampView = (view: View, stage: Size): View => {
	const scale = clampScale(view.scale)
	const reachX = (stage.width * (scale - 1)) / 2
	const reachY = (stage.height * (scale - 1)) / 2

	return {
		scale,
		// Adding zero turns a negative zero into zero.
		x: Math.min(reachX, Math.max(-reachX, view.x)) + 0,
		y: Math.min(reachY, Math.max(-reachY, view.y)) + 0,
	}
}

interface Swipe {
	readonly index: number
	readonly count: number
	readonly dx: number
	readonly width: number
	// Pixels per millisecond, negative when the finger moves left.
	readonly velocity: number
}

const farFraction = 0.25
const flickSpeed = 0.5
const flickDistance = 30

// A drag past a quarter of the width, or a quick flick, turns to the next picture, and a short slow drag springs back.
export const settleIndex = (swipe: Swipe) => {
	const far = Math.abs(swipe.dx) > swipe.width * farFraction
	const flicked = Math.abs(swipe.velocity) > flickSpeed && Math.abs(swipe.dx) > flickDistance

	if (!far && !flicked) return swipe.index

	const next = swipe.index + (swipe.dx < 0 ? 1 : -1)

	return Math.min(swipe.count - 1, Math.max(0, next))
}

// Past the first or last picture a drag gives way slowly.
export const dragged = (dx: number, index: number, count: number) =>
	(index === 0 && dx > 0) || (index === count - 1 && dx < 0) ? dx / 3 : dx

export const pinched = (start: View, startGap: number, gap: number, stage: Size): View =>
	clampView({ ...start, scale: start.scale * (gap / startGap) }, stage)
