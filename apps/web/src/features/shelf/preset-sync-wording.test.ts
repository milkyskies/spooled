import { describe, expect, it } from "vitest"
import type { PresetSyncStatus } from "@/models/preset-sync"
import { leftOverWords, presetSyncLine } from "./preset-sync-wording"

const status = (fields: Partial<PresetSyncStatus>): PresetSyncStatus => ({
	state: "unchecked",
	checkedAt: undefined,
	differences: [],
	lastFailure: undefined,
	...fields,
})

describe("the presets' sync line", () => {
	it("shows nothing before the first check", () => {
		expect(presetSyncLine(status({}))).toBeUndefined()
	})

	it("counts the other changed presets after the first", () => {
		expect(
			presetSyncLine(
				status({
					state: "syncing",
					differences: [
						{ preset: "PLA white", keys: ["nozzle_temperature"] },
						{ preset: "PETG black", keys: [] },
						{ preset: "ASA grey", keys: ["hot_plate_temp"] },
					],
				}),
			),
		).toStrictEqual({ kind: "fine", words: "Out of date: PLA white and 2 more changed · syncing…" })
	})

	it("says a busy Studio will sync on the next try", () => {
		expect(
			presetSyncLine(
				status({
					state: "failed",
					lastFailure: {
						failure: {
							kind: "DialogOpen",
							message: "Studio shows a dialog the driver did not open",
							retry: "after-fix",
							fix: "Close the dialog in Studio",
						},
						waiting: true,
					},
				}),
			),
		).toStrictEqual({
			kind: "waiting",
			words: "Studio shows a dialog the driver did not open, will sync on the next try",
		})
	})

	it("says checking while the sync compares", () => {
		expect(presetSyncLine(status({ state: "checking" }))).toStrictEqual({
			kind: "fine",
			words: "Studio presets: checking…",
		})
	})
})

describe("the left-over count", () => {
	it("says one preset in the singular", () => {
		expect(leftOverWords(1)).toBe("1 left-over preset in Studio")
		expect(leftOverWords(3)).toBe("3 left-over presets in Studio")
	})
})
