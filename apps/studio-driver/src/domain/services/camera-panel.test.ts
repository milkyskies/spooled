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
