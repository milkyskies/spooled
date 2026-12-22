import { type PointerEvent, useRef, useState } from "react"
import {
	atRest,
	clampView,
	distance,
	doubleTapScale,
	dragged,
	midpoint,
	type Point,
	pinched,
	settleIndex,
	type View,
} from "@/features/shared/picture-gesture"

type Gesture =
	| { kind: "none" }
	| { kind: "swipe"; startX: number; startedAt: number; lastX: number; lastAt: number }
	| { kind: "pan"; last: Point }
	| { kind: "pinch"; startGap: number; startView: View; startMid: Point }

interface Options {
	index: number
	count: number
	onIndex: (index: number) => void
}

const tapSlop = 10
const tapTime = 250
const doubleTapTime = 300

const pointOf = (event: PointerEvent): Point => ({ x: event.clientX, y: event.clientY })

// One finger turns the page, or drags a zoomed picture. Two fingers pinch. Two quick taps zoom in and out.
export function usePictureGestures(options: Options) {
	const { index, count, onIndex } = options
	const [view, setView] = useState<View>(atRest)
	const [dragX, setDragX] = useState(0)
	const [dragging, setDragging] = useState(false)
	const pointers = useRef(new Map<number, Point>())
	const gesture = useRef<Gesture>({ kind: "none" })
	const down = useRef({ at: 0, point: { x: 0, y: 0 }, moved: false })
	const lastTapAt = useRef(0)

	const stageOf = (event: PointerEvent) => {
		const box = event.currentTarget.getBoundingClientRect()

		return { width: box.width, height: box.height }
	}

	const begin = (event: PointerEvent) => {
		const [first, second] = [...pointers.current.values()]

		if (first && second) {
			gesture.current = {
				kind: "pinch",
				startGap: Math.max(1, distance(first, second)),
				startView: view,
				startMid: midpoint(first, second),
			}
			setDragX(0)
		} else if (view.scale > 1) {
			gesture.current = { kind: "pan", last: pointOf(event) }
		} else {
			const now = performance.now()

			gesture.current = {
				kind: "swipe",
				startX: event.clientX,
				startedAt: now,
				lastX: event.clientX,
				lastAt: now,
			}
		}
	}

	const onPointerDown = (event: PointerEvent) => {
		event.currentTarget.setPointerCapture(event.pointerId)
		pointers.current.set(event.pointerId, pointOf(event))

		if (pointers.current.size === 1) {
			down.current = { at: performance.now(), point: pointOf(event), moved: false }
			setDragging(true)
		} else {
			down.current = { ...down.current, moved: true }
		}

		begin(event)
	}

	const onPointerMove = (event: PointerEvent) => {
		if (!pointers.current.has(event.pointerId)) return

		const point = pointOf(event)

		pointers.current.set(event.pointerId, point)

		if (distance(point, down.current.point) > tapSlop) {
			down.current = { ...down.current, moved: true }
		}

		const stage = stageOf(event)
		const current = gesture.current

		if (current.kind === "swipe") {
			setDragX(dragged(event.clientX - current.startX, index, count))
			gesture.current = { ...current, lastX: event.clientX, lastAt: performance.now() }
		}

		if (current.kind === "pan") {
			const next = clampView(
				{ ...view, x: view.x + point.x - current.last.x, y: view.y + point.y - current.last.y },
				stage,
			)

			setView(next)
			gesture.current = { kind: "pan", last: point }
		}

		if (current.kind === "pinch") {
			const [first, second] = [...pointers.current.values()]

			if (!first || !second) return

			const mid = midpoint(first, second)
			const zoomed = pinched(current.startView, current.startGap, distance(first, second), stage)

			setView(
				clampView(
					{
						...zoomed,
						x: current.startView.x + mid.x - current.startMid.x,
						y: current.startView.y + mid.y - current.startMid.y,
					},
					stage,
				),
			)
		}
	}

	const endTap = () => {
		const now = performance.now()
		const quick = now - down.current.at < tapTime && !down.current.moved

		if (!quick) return

		if (now - lastTapAt.current < doubleTapTime) {
			lastTapAt.current = 0
			setView((now) => (now.scale > 1 ? atRest : { scale: doubleTapScale, x: 0, y: 0 }))

			return
		}

		lastTapAt.current = now
	}

	const onPointerUp = (event: PointerEvent) => {
		if (!pointers.current.delete(event.pointerId)) return

		const current = gesture.current

		if (current.kind === "swipe") {
			const span = Math.max(1, current.lastAt - current.startedAt)
			const next = settleIndex({
				index,
				count,
				dx: current.lastX - current.startX,
				width: stageOf(event).width,
				velocity: (current.lastX - current.startX) / span,
			})

			setDragX(0)
			if (next !== index) onIndex(next)
		}

		if (pointers.current.size === 0) {
			setDragging(false)
			if (event.type === "pointerup" && current.kind !== "pinch") endTap()
			gesture.current = { kind: "none" }
			setView((now) => (now.scale < 1.05 ? atRest : now))

			return
		}

		// One finger of a pinch is left, so it drags the zoomed picture, or does nothing at rest.
		const [remaining] = [...pointers.current.values()]

		gesture.current =
			remaining && view.scale > 1 ? { kind: "pan", last: remaining } : { kind: "none" }
	}

	const reset = () => {
		setView(atRest)
		setDragX(0)
	}

	return {
		view,
		dragX,
		dragging,
		reset,
		handlers: {
			onPointerDown,
			onPointerMove,
			onPointerUp,
			onPointerCancel: onPointerUp,
		},
	}
}
