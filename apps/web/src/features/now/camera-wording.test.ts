import { describe, expect, it } from "vitest"
import { cameraProblemOf } from "@/models/camera"
import { failureOfAnswer } from "@/models/failure"
import { cameraProblemText, offersRetry } from "./camera-wording"

describe("the camera's problems", () => {
	it("tells the owner how to free a busy camera, with a button to try again", () => {
		const problem = cameraProblemOf({
			kind: "CameraBusy",
			message: "The camera is busy",
			retry: "safe",
		})

		expect(cameraProblemText[problem]).toBe(
			"The camera is busy. Close the camera in Bambu Handy or Bambu Studio to watch it here.",
		)
		expect(offersRetry(problem)).toBe(true)
	})

	it("names the X2D's switch when the camera is off, without a retry button", () => {
		const problem = cameraProblemOf({
			kind: "CameraOff",
			message: "The camera is off",
			retry: "after-fix",
		})

		expect(cameraProblemText[problem]).toBe(
			"The camera is off on the printer. Turn on LAN Only Liveview in the printer's network settings.",
		)
		expect(offersRetry(problem)).toBe(false)
	})

	it("calls an answer it does not know a lost connection", () => {
		expect(cameraProblemOf(failureOfAnswer(502, "Bad Gateway"))).toBe("lost")
	})
})
