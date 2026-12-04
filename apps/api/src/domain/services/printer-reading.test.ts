import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { feedsOf } from "./printer-reading"

describe("feedsOf", () => {
	it("names the slot each loaded nozzle feeds from", () => {
		expect(
			feedsOf({
				leftNozzleLoaded: true,
				leftNozzleTray: 0x0002,
				rightNozzleLoaded: true,
				rightNozzleTray: 0xff00,
			}),
		).toStrictEqual([
			{ nozzle: "left-nozzle", slot: Option.some("ams1-3") },
			{ nozzle: "right-nozzle", slot: Option.some("external") },
		])
	})

	it("shows no slot for an empty nozzle, whatever tray it last fed from", () => {
		expect(feedsOf({ leftNozzleLoaded: false, leftNozzleTray: 0x0001 })).toStrictEqual([
			{ nozzle: "left-nozzle", slot: Option.none() },
		])
	})

	it("leaves out a nozzle the printer has not described", () => {
		expect(feedsOf({ rightNozzleTray: 0x0001 })).toStrictEqual([])
	})
})
