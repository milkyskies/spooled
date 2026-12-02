import { describe, expect, it } from "@effect/vitest"
import { Option, Result } from "effect"
import { strToU8, zipSync } from "fflate"
import { feedShare } from "../../domain/services/layer-share"
import { readLayerFeed, readLayerFeedOfGcode } from "./layer-feed"

// The printer's layer counter is M73 L, and the header states the total.
const layers = (total: number, body: (layer: number) => string) =>
	Array.from({ length: total }, (_, index) => {
		const layer = index + 1

		return `; CHANGE_LAYER\nM73 L${layer}\n${body(layer)}`
	}).join("\n")

describe("readLayerFeedOfGcode", () => {
	it("adds up the feed of each layer, and starts on the first listed filament without a tool change", () => {
		const gcode = [
			"; total layer number: 3",
			"M83",
			"G1 X1 Y1 E5 ; purge before the first layer",
			"G1 E-.4 F1800",
			layers(3, (layer) => `G1 X1 Y1 E${layer}\nG1 E-0.5\nG1 E0.5`),
			"T255",
		].join("\n")

		const feed = Result.getOrThrow(readLayerFeedOfGcode(gcode, [1]))

		expect(feed.totalLayers).toBe(3)
		expect(feed.filaments).toEqual([{ id: 1, feed: [4.6, 1, 2, 3] }])
	})

	it("splits the feed by filament and ignores tool numbers that are no filament", () => {
		const gcode = [
			"M83",
			layers(2, (layer) => `T${layer - 1}\nG1 E10`),
			"T1000\nG1 E99 ; the end sequence",
			"T7",
		].join("\n")

		const feed = Result.getOrThrow(readLayerFeedOfGcode(gcode, [1, 2]))

		expect(feed.filaments).toEqual([
			{ id: 1, feed: [0, 10] },
			{ id: 2, feed: [0, 0, 109] },
		])
	})

	it("reads absolute extrusion as the difference from the last position", () => {
		const gcode = ["M82", "G92 E0", layers(2, (layer) => `G1 E${layer * 4}`)].join("\n")

		expect(Result.getOrThrow(readLayerFeedOfGcode(gcode, [1])).filaments).toEqual([
			{ id: 1, feed: [0, 4, 4] },
		])
	})

	it("refuses a file with no layer markers", () => {
		expect(Result.isFailure(readLayerFeedOfGcode("G1 E5", [1]))).toBe(true)
	})
})

describe("feedShare", () => {
	const feed = { totalLayers: 4, filaments: [{ id: 1, feed: [2, 4, 1, 1, 2] }] }

	it("counts the layer in progress in full and the start before it", () => {
		expect(feedShare(feed, 1, 0)).toEqual(Option.some(0.2))
		expect(feedShare(feed, 1, 1)).toEqual(Option.some(0.6))
		expect(feedShare(feed, 1, 4)).toEqual(Option.some(1))
		expect(feedShare(feed, 1, 99)).toEqual(Option.some(1))
	})

	it("has no share for a filament the file never feeds", () => {
		expect(feedShare(feed, 2, 2)).toEqual(Option.none())
	})
})

describe("readLayerFeed", () => {
	const archive = zipSync({
		"Metadata/plate_1.gcode": strToU8(layers(2, () => "G1 E3")),
		"Metadata/plate_1.gcode.md5": strToU8("abc"),
	})

	it("reads the G-code of the printed plate from the archive", () => {
		const feed = Result.getOrThrow(readLayerFeed(archive, Option.some(1), [1]))

		expect(feed.filaments).toEqual([{ id: 1, feed: [0, 3, 3] }])
	})

	it("reads the only plate when none is named, and refuses another number", () => {
		expect(Result.isSuccess(readLayerFeed(archive, Option.none(), [1]))).toBe(true)
		expect(Result.isFailure(readLayerFeed(archive, Option.some(2), [1]))).toBe(true)
	})
})
