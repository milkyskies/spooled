import { describe, expect, it } from "vitest"
import { makePartReader } from "./multipart-pictures"

const encoder = new TextEncoder()

const part = (bytes: ReadonlyArray<number>, takenAt: string) => [
	...encoder.encode(
		`--picture\r\nContent-Type: image/jpeg\r\nContent-Length: ${bytes.length}\r\nX-Taken-At: ${takenAt}\r\n\r\n`,
	),
	...bytes,
	...encoder.encode("\r\n"),
]

// The second picture holds the bytes of a header end, which only its length tells apart.
const video = new Uint8Array([
	...part([0xff, 0xd8, 1, 0xff, 0xd9], "2026-12-03T05:00:00.000Z"),
	...part([0xff, 0xd8, 13, 10, 13, 10, 0xff, 0xd9], "2026-12-03T05:00:00.250Z"),
])

describe("makePartReader", () => {
	it("reads each picture and its time from parts cut across chunks of any size", () => {
		const read = makePartReader()
		const found = []

		for (let at = 0; at < video.length; at += 5) found.push(...read(video.subarray(at, at + 5)))

		expect(found.map((picture) => [...picture.bytes])).toEqual([
			[0xff, 0xd8, 1, 0xff, 0xd9],
			[0xff, 0xd8, 13, 10, 13, 10, 0xff, 0xd9],
		])
		expect(found.map((picture) => picture.takenAt?.toISOString())).toEqual([
			"2026-12-03T05:00:00.000Z",
			"2026-12-03T05:00:00.250Z",
		])
	})

	it("waits for the rest of a picture that has not all arrived", () => {
		const read = makePartReader()

		expect(read(video.subarray(0, 60))).toEqual([])
		expect(read(video.subarray(60)).length).toBe(2)
	})
})
