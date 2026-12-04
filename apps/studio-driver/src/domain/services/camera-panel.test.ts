import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import {
	cameraPlayingShot,
	cameraStoppedShot,
	devicePageLines,
} from "../../test-support/fake-studio"
import { findCameraButton, readCamera } from "./camera-panel"

const buttonIn = (shot: typeof cameraPlayingShot) =>
	findCameraButton(shot.lines, shot.png).pipe(
		Option.map(({ x, y }) => ({ x: Math.round(x), y: Math.round(y) })),
	)

describe("Studio's Camera panel", () => {
	it("reads as playing by its Live badge, in either theme", () => {
		expect(readCamera(cameraPlayingShot.lines)).toBe("playing")
		expect(readCamera(devicePageLines)).toBe("playing")
	})

	it("reads as stopped by its Video Stopped line", () => {
		expect(readCamera(cameraStoppedShot.lines)).toBe("stopped")
	})

	it("reads as unknown off the Device page", () => {
		expect(readCamera([])).toBe("unknown")
	})

	// The stop button was clicked at this point on 2026-12-03 and the panel stopped.
	it("finds the unlabelled stop button at the left of the bar under the video", () => {
		const button = buttonIn(cameraPlayingShot)

		expect(
			Option.map(button, ({ x, y }) => Math.abs(x - 504) < 8 && Math.abs(y - 1010) < 8),
		).toEqual(Option.some(true))
	})

	it("finds the play button in the same place once stopped", () => {
		expect(buttonIn(cameraStoppedShot)).toEqual(buttonIn(cameraPlayingShot))
	})
})

describe("the Camera panel read without spaces", () => {
	const line = (text: string, y: number) => ({ text, x: 100, y, width: 200, height: 30 })

	it("reads as stopped from VideoStopped. between Camera and Prin ting Progress", () => {
		expect(
			readCamera([line("Camera", 0), line("VideoStopped.", 400), line("Prin ting Progress", 500)]),
		).toBe("stopped")
	})
})

// On Linux the panel shows a still with a play button; moss decided on 2026-12-04 that it counts as stopped.
describe("the Camera panel on Linux", () => {
	const line = (text: string, y: number) => ({ text, x: 290, y, width: 135, height: 25 })

	it("reads as stopped from Non-live image., with or without its space", () => {
		expect(
			readCamera([
				line("Camera", 87),
				line("Non-live image.", 133),
				line("Printing Progress", 747),
			]),
		).toBe("stopped")
		expect(
			readCamera([line("Camera", 90), line("Non-liveimage.", 136), line("Printing Progress", 495)]),
		).toBe("stopped")
	})
})
