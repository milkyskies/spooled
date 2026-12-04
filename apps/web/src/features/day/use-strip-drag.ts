import {
	type MouseEvent,
	type PointerEvent,
	type RefObject,
	useEffect,
	useRef,
	useState,
} from "react"
import { type DayWindow, momentAt, snapToQuarter } from "./day-layout"

// A touch must rest this long before the block lifts, so a swipe still scrolls the strip.
const longPressMs = 450
// A mouse must move this far before a press becomes a drag, so a click stays a click.
const mouseSlopPx = 4
const touchSlopPx = 8

interface Press {
	readonly id: string
	readonly pointerId: number
	readonly startX: number
	readonly startY: number
	// Minutes between the block's start and the point the pointer grabbed.
	readonly grabMinutes: number
	readonly touch: boolean
	timer: number | undefined
	lifted: boolean
}

export interface StripDrag {
	readonly id: string
	readonly startAt: Date
}

interface StripDragOptions {
	readonly track: RefObject<HTMLDivElement | null>
	readonly window: DayWindow
	readonly onDrop: (id: string, startAt: Date) => void
}

// Dragging a planned run along the strip pins its start to the quarter hour it lands on. A mouse drags at once, a finger after a long press.
export const useStripDrag = ({ track, window: span, onDrop }: StripDragOptions) => {
	const press = useRef<Press | undefined>(undefined)
	const [drag, setDrag] = useState<StripDrag | undefined>(undefined)
	// The click that ends a drag must not count as a click on the run.
	const dropped = useRef(false)

	const startAtFor = (clientX: number, grabMinutes: number) => {
		const rect = track.current?.getBoundingClientRect()

		if (!rect || rect.width === 0) return undefined

		const percent = ((clientX - rect.left) / rect.width) * 100
		const grabbed = momentAt(span, percent)

		return snapToQuarter(new Date(grabbed.getTime() - grabMinutes * 60_000))
	}

	const lift = (current: Press, clientX: number) => {
		current.lifted = true

		const startAt = startAtFor(clientX, current.grabMinutes)

		if (startAt) setDrag({ id: current.id, startAt })
	}

	const release = () => {
		const current = press.current

		if (current?.timer !== undefined) window.clearTimeout(current.timer)

		press.current = undefined
		setDrag(undefined)
	}

	// A finger that has lifted a block must not scroll the strip, and only a listener that is not passive may stop the scroll.
	useEffect(() => {
		const element = track.current

		if (!element) return

		const holdScroll = (event: TouchEvent) => {
			if (press.current?.lifted) event.preventDefault()
		}

		element.addEventListener("touchmove", holdScroll, { passive: false })

		return () => element.removeEventListener("touchmove", holdScroll)
	}, [track])

	const handlers = (id: string, startAt: Date) => ({
		onPointerDown: (event: PointerEvent<HTMLElement>) => {
			if (event.button !== 0) return

			const rect = track.current?.getBoundingClientRect()

			if (!rect) return

			const grabbed = momentAt(span, ((event.clientX - rect.left) / rect.width) * 100)
			const touch = event.pointerType !== "mouse"
			const current: Press = {
				id,
				pointerId: event.pointerId,
				startX: event.clientX,
				startY: event.clientY,
				grabMinutes: (grabbed.getTime() - startAt.getTime()) / 60_000,
				touch,
				timer: undefined,
				lifted: false,
			}
			const clientX = event.clientX

			if (touch) current.timer = window.setTimeout(() => lift(current, clientX), longPressMs)

			press.current = current
			event.currentTarget.setPointerCapture(event.pointerId)
		},
		onPointerMove: (event: PointerEvent<HTMLElement>) => {
			const current = press.current

			if (!current || current.pointerId !== event.pointerId) return

			const moved = Math.hypot(event.clientX - current.startX, event.clientY - current.startY)

			if (!current.lifted) {
				if (current.touch && moved > touchSlopPx) release()
				if (!current.touch && moved > mouseSlopPx) lift(current, event.clientX)

				return
			}

			const next = startAtFor(event.clientX, current.grabMinutes)

			if (next) setDrag({ id: current.id, startAt: next })
		},
		onPointerUp: (event: PointerEvent<HTMLElement>) => {
			const current = press.current

			if (!current || current.pointerId !== event.pointerId) return

			const landed = current.lifted ? startAtFor(event.clientX, current.grabMinutes) : undefined

			dropped.current = current.lifted
			release()

			if (landed && landed.getTime() !== startAt.getTime()) onDrop(current.id, landed)
		},
		onPointerCancel: release,
		// A long press would otherwise open the phone's own menu over the block.
		onContextMenu: (event: MouseEvent<HTMLElement>) => {
			if (press.current?.touch) event.preventDefault()
		},
	})

	const endedDrag = () => {
		const ended = dropped.current

		dropped.current = false

		return ended
	}

	return { drag, handlers, endedDrag }
}
