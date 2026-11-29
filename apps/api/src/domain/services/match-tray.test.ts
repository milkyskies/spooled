import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { Filament, FilamentId, type Material } from "../models/filament"
import { FilamentKey } from "../models/values"
import { deltaE76 } from "./colour-distance"
import { materialOfTray, nearestFilament } from "./match-tray"

const filament = (n: number, colourHex: string | null, material: Material = "PETG") =>
	new Filament({
		id: FilamentId.make(`01902d4e-7a1c-7c3f-bf2a-00000000000${n}`),
		key: FilamentKey.make(`filament-${n}`),
		name: `Filament ${n}`,
		brand: "Elegoo",
		material,
		colourHex: Option.fromNullishOr(colourHex),
		diameterMm: 1.75,
		createdAt: new Date(0),
		updatedAt: new Date(0),
	})

const nearest = (reported: string, ...candidates: ReadonlyArray<Filament>) =>
	Option.getOrNull(nearestFilament(Option.some(reported), candidates))

// Greys have no chroma, so the difference between two of them is the difference in CIELAB lightness: #666666 is 43.19, #686868 44.00, #808080 53.59, #999999 63.22, #9a9a9a 63.60 and #777777 50.03.
describe("colour distance", () => {
	it("measures CIE76 differences in CIELAB", () => {
		expect(deltaE76("#000000", "#ffffff")).toBeCloseTo(100, 1)
		expect(deltaE76("#ff0000", "#00ff00")).toBeCloseTo(170.6, 1)
		expect(deltaE76("#808080", "#777777")).toBeCloseTo(3.56, 1)
	})

	it("takes a filament only when it is under 20 away", () => {
		const grey = filament(1, "#9a9a9a")

		expect(nearest("#686868", grey)).toBe(grey.id)
		expect(nearest("#666666", grey)).toBeNull()
	})

	it("takes the nearest filament only when it leads the next by 10 or more", () => {
		const close = filament(1, "#777777")
		const leadsBy13 = filament(2, "#9a9a9a")

		expect(nearest("#777777", leadsBy13, close)).toBe(close.id)
		expect(nearest("#808080", filament(3, "#999999"), filament(4, "#808080"))).toBeNull()
		expect(nearest("#808080", filament(3, "#9a9a9a"), filament(4, "#808080"))).not.toBeNull()
		expect(nearest("#808080", close, filament(5, "#777777"))).toBeNull()
	})

	it("passes over a filament with no colour recorded", () => {
		const grey = filament(1, "#808080")

		expect(nearest("#808080", filament(2, null), grey)).toBe(grey.id)
	})
})

describe("tray material", () => {
	it("reads support filament from the preset when the tray calls it PLA", () => {
		expect(materialOfTray("PLA", Option.some("GFS02"))).toBe("PLA_SUPPORT")
		expect(materialOfTray("PLA", Option.some("GFL99"))).toBe("PLA")
	})

	it("keeps a composite apart from the plain material", () => {
		expect(materialOfTray("PETG-CF", Option.none())).toBe("OTHER")
	})
})
