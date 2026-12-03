import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { makeJpegSplitter } from "./jpeg-frames"

const picture = new Uint8Array(
	readFileSync(new URL("./fixtures/camera-picture.jpg", import.meta.url)),
)

const twoPictures = new Uint8Array([...picture, ...picture])

describe("makeJpegSplitter", () => {
	it("returns each picture whole when they arrive back to back in one chunk", () => {
		const split = makeJpegSplitter()

		expect(split(twoPictures)).toEqual([picture, picture])
	})

	it("joins a picture cut across chunks of any size", () => {
		const split = makeJpegSplitter()
		const found = []

		for (let at = 0; at < twoPictures.length; at += 7) {
			found.push(...split(twoPictures.subarray(at, at + 7)))
		}

		expect(found).toEqual([picture, picture])
	})

	it("does not end a picture at an end marker inside a table", () => {
		const split = makeJpegSplitter()
		const table = [0xff, 0xdb, 0x00, 0x05, 0x00, 0xff, 0xd9]
		const scan = [0xff, 0xda, 0x00, 0x02, 0x12, 0xff, 0x00, 0x34, 0xff, 0xd9]
		const tricky = new Uint8Array([0xff, 0xd8, ...table, ...scan])

		expect(split(tricky)).toEqual([tricky])
	})

	it("skips bytes before the first picture", () => {
		const split = makeJpegSplitter()

		expect(split(new Uint8Array([1, 2, 3, ...picture]))).toEqual([picture])
	})
})
