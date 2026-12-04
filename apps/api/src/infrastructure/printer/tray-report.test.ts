import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { SlotName } from "../../domain/models/printer-slot"
import { TrayReport } from "../../domain/models/tray-report"
import { readingAfter } from "../../domain/services/tray-readings"
import { decodeTrays } from "./tray-report"

const slot = SlotName.make("ams1-3")

// The X2D's own report of slot ams1-3 holding a user preset, as recorded in docs/data-model-phase-2.md.
const userPresetTray = {
	id: "2",
	state: 27,
	tray_type: "PETG",
	tray_color: "BCBCBCFF",
	tray_info_idx: "P80e8cc0",
	nozzle_temp_min: "240",
	nozzle_temp_max: "250",
}

const traysOf = (tray: Record<string, unknown>, msg: number) =>
	decodeTrays({ msg, ams: { ams: [{ id: "0", tray: [tray] }] } }).pipe(
		Option.map(({ trays }) => trays),
	)

describe("reading a tray's nozzle range", () => {
	it("reads the range with the user preset's filament id", () => {
		expect(traysOf(userPresetTray, 0)).toStrictEqual(
			Option.some([
				TrayReport.Filled({
					slot,
					material: Option.some("PETG"),
					colourHex: Option.some("#bcbcbc"),
					presetId: Option.some("P80e8cc0"),
					nozzleRange: Option.some({ minC: 240, maxC: 250 }),
				}),
			]),
		)
	})

	it("reads a range of zeros as no range", () => {
		expect(
			traysOf({ id: "2", nozzle_temp_min: "0", nozzle_temp_max: "0", tray_type: "PLA" }, 1),
		).toStrictEqual(
			Option.some([
				TrayReport.Filled({ slot, material: Option.some("PLA"), nozzleRange: Option.none() }),
			]),
		)
	})

	it("keeps what a partial report leaves out from the reading before", () => {
		const full = readingAfter(
			Option.none(),
			TrayReport.Filled({
				slot,
				material: Option.some("PETG"),
				colourHex: Option.some("#bcbcbc"),
				presetId: Option.some("P80e8cc0"),
				nozzleRange: Option.some({ minC: 240, maxC: 250 }),
			}),
			new Date(0),
		)
		const later = readingAfter(
			Option.some(full),
			TrayReport.Filled({ slot, colourHex: Option.none() }),
			new Date(1000),
		)

		expect(later.filamentId).toStrictEqual(Option.some("P80e8cc0"))
		expect(later.nozzleMinC).toStrictEqual(Option.some(240))
		expect(later.colourHex).toStrictEqual(Option.none())
		expect(later.at).toStrictEqual(new Date(1000))
	})
})
