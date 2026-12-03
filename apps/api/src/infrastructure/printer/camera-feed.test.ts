import { describe, expect, it } from "vitest"
import { cameraUrl, problemFromFfmpeg, withoutSecret } from "./camera-feed"

describe("problemFromFfmpeg", () => {
	it("calls a refused connection the switch being off, as port 322 refuses it on our X2D", () => {
		const text = [
			"[tcp @ 0xc8f007c80] Connection to tcp://192.168.0.22:322?timeout=0 failed: Connection refused",
			"Error opening input files: Connection refused",
		].join("\n")

		expect(problemFromFfmpeg(text)._tag).toBe("CameraOff")
	})

	it("calls a 401 a wrong access code", () => {
		const text = "[rtsp @ 0x1] method DESCRIBE failed: 401 Unauthorized"

		expect(problemFromFfmpeg(text)._tag).toBe("CameraAccessRefused")
	})

	it("passes on the last line of anything else", () => {
		const problem = problemFromFfmpeg("first\nConnection timed out\n")

		expect(problem).toMatchObject({ _tag: "CameraLost", reason: "Connection timed out" })
	})
})

describe("withoutSecret", () => {
	it("cuts the access code out of ffmpeg's errors", () => {
		const url = cameraUrl("192.168.0.22", "a1b2/c3")
		const text = `Error opening input file ${url}. Also a1b2/c3.`

		expect(withoutSecret(text, "a1b2/c3")).toBe(
			"Error opening input file rtsps://bblp:***@192.168.0.22:322/streaming/live/1. Also ***.",
		)
	})
})
