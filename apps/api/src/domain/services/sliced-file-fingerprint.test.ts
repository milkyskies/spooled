import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { strToU8, zipSync } from "fflate"
import { slicedFileFingerprint } from "./sliced-file-fingerprint"

const sliced = (gcode: string, wrapper: string) =>
	zipSync({
		"Metadata/plate_1.gcode": strToU8(gcode),
		"Metadata/slice_info.config": strToU8(wrapper),
		"3D/3dmodel.model": strToU8(wrapper),
	})

describe("slicedFileFingerprint", () => {
	it("is the same for the same layers in a new wrapper", () => {
		const first = slicedFileFingerprint(sliced("G1 X1\n", "made on Monday"))
		const second = slicedFileFingerprint(sliced("G1 X1\n", "made on Tuesday"))

		expect(Option.isSome(first)).toBe(true)
		expect(first).toStrictEqual(second)
	})

	it("differs when a layer changes", () => {
		expect(slicedFileFingerprint(sliced("G1 X1\n", "w"))).not.toStrictEqual(
			slicedFileFingerprint(sliced("G1 X2\n", "w")),
		)
	})

	it("is none for a zip with no plate G-code", () => {
		expect(slicedFileFingerprint(zipSync({ "readme.txt": strToU8("hi") }))).toStrictEqual(
			Option.none(),
		)
	})

	it("is none for bytes that are not a zip", () => {
		expect(slicedFileFingerprint(strToU8("not a zip at all"))).toStrictEqual(Option.none())
	})
})
