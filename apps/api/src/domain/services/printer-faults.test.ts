import { describe, expect, it } from "@effect/vitest"
import { faultsOf, printErrorKey } from "./printer-faults"

describe("faultsOf", () => {
	it("reads the print error as the code the printer's screen shows", () => {
		expect(faultsOf({ printError: 83919001 }).map(({ key, code }) => ({ key, code }))).toEqual([
			{ key: "05008099", code: "0500-8099" },
		])
	})

	it("lists nothing for no error and for the cancel echoes", () => {
		expect(faultsOf({ printError: 0 })).toEqual([])
		expect(faultsOf({ printError: 0x0300400c })).toEqual([])
		expect(faultsOf({})).toEqual([])
	})

	it("lists health messages that stop or pause the print, in four groups", () => {
		const faults = faultsOf({
			hms: [
				{ attr: 0x03000100, code: 0x00020001 },
				{ attr: 0x07008000, code: 0x00010004 },
				{ attr: 0x05000100, code: 0x00030001 },
				{ attr: 0x05000100, code: 0x00040001 },
			],
		})

		expect(faults.map(({ key, code }) => ({ key, code }))).toEqual([
			{ key: "0300010000020001", code: "0300-0100-0002-0001" },
			{ key: "0700800000010004", code: "0700-8000-0001-0004" },
		])
	})

	it("lists a fault once when the printer reports it twice", () => {
		expect(
			faultsOf({
				hms: [
					{ attr: 0x03000100, code: 0x00020001 },
					{ attr: 0x03000100, code: 0x00020001 },
				],
			}),
		).toHaveLength(1)
	})
})

describe("printErrorKey", () => {
	it("pads to eight upper-case hex digits", () => {
		expect(printErrorKey(0x0300800)).toBe("00300800")
	})
})
