import { describe, expect, it } from "vitest"
import {
	atRest,
	clampScale,
	clampView,
	dragged,
	maxScale,
	pinched,
	settleIndex,
} from "@/features/shared/picture-gesture"

const stage = { width: 400, height: 600 }

describe("clampView", () => {
	it("holds an unzoomed picture in the middle", () => {
		expect(clampView({ scale: 1, x: 80, y: -30 }, stage)).toEqual(atRest)
	})

	it("lets a zoomed picture move until its edge meets the stage's", () => {
		expect(clampView({ scale: 2, x: 500, y: -500 }, stage)).toEqual({ scale: 2, x: 200, y: -300 })
		expect(clampView({ scale: 2, x: 50, y: 10 }, stage)).toEqual({ scale: 2, x: 50, y: 10 })
	})

	it("never zooms out past the stage or in past the limit", () => {
		expect(clampScale(0.4)).toBe(1)
		expect(clampScale(40)).toBe(maxScale)
	})
})

describe("pinched", () => {
	it("scales by how much the fingers spread", () => {
		expect(pinched(atRest, 100, 200, stage).scale).toBe(2)
		expect(pinched({ scale: 2, x: 0, y: 0 }, 100, 50, stage).scale).toBe(1)
	})
})

describe("settleIndex", () => {
	const swipe = { index: 1, count: 3, width: 400, velocity: 0 }

	it("turns the page after a long drag, left for the next and right for the one before", () => {
		expect(settleIndex({ ...swipe, dx: -150 })).toBe(2)
		expect(settleIndex({ ...swipe, dx: 150 })).toBe(0)
	})

	it("springs back after a short slow drag", () => {
		expect(settleIndex({ ...swipe, dx: -60 })).toBe(1)
	})

	it("turns the page after a quick flick even when short", () => {
		expect(settleIndex({ ...swipe, dx: -60, velocity: -0.9 })).toBe(2)
	})

	it("stays on the first and last picture", () => {
		expect(settleIndex({ ...swipe, index: 0, dx: 200 })).toBe(0)
		expect(settleIndex({ ...swipe, index: 2, dx: -200 })).toBe(2)
	})
})

describe("dragged", () => {
	it("gives way slowly past either end", () => {
		expect(dragged(90, 0, 3)).toBe(30)
		expect(dragged(-90, 2, 3)).toBe(-30)
		expect(dragged(90, 1, 3)).toBe(90)
	})
})
