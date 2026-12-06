import { describe, expect, it } from "@effect/vitest"
import { Result } from "effect"
import { strToU8, zipSync } from "fflate"
import { modelFingerprint } from "./model-fingerprint"

type Part = { readonly id: number; readonly vertices: string }

const triangles = '<triangles><triangle v1="0" v2="1" v3="2"/></triangles>'

const mesh = (vertices: string) => `<mesh><vertices>${vertices}</vertices>${triangles}</mesh>`

const cube = '<vertex x="0" y="0" z="0"/><vertex x="10" y="0" z="0"/><vertex x="0" y="10" z="0"/>'
const hook = '<vertex x="0" y="0" z="0"/><vertex x="1.5" y="0" z="0"/><vertex x="0" y="4" z="0"/>'
const deeperHook =
	'<vertex x="0" y="0" z="0"/><vertex x="1.6" y="0" z="0"/><vertex x="0" y="4" z="0"/>'

// A Bambu-style 3MF: the meshes sit in their own model files, and the root model places each object on the plate with a build item.
const sliced = (parts: ReadonlyArray<Part>, places: ReadonlyArray<string>, gcode = "G1 X1\n") => {
	const objects = parts.map(
		(part) => `<object id="${part.id}" type="model">${mesh(part.vertices)}</object>`,
	)
	const wrappers = parts.map(
		(part, index) =>
			`<object id="${100 + part.id}" type="model"><components><component p:path="/3D/Objects/object_${index}.model" objectid="${part.id}" transform="1 0 0 0 1 0 0 0 1 0 0 0"/></components></object>`,
	)
	const items = parts.map(
		(part, index) => `<item objectid="${100 + part.id}" transform="${places[index] ?? identity}"/>`,
	)
	const files = Object.fromEntries(
		objects.map((object, index) => [
			`3D/Objects/object_${index}.model`,
			strToU8(`<model xmlns:p="p"><resources>${object}</resources></model>`),
		]),
	)

	return zipSync({
		...files,
		"3D/3dmodel.model": strToU8(
			`<model xmlns:p="p"><resources>${wrappers.join("")}</resources><build>${items.join("")}</build></model>`,
		),
		"Metadata/plate_1.gcode": strToU8(gcode),
	})
}

const identity = "1 0 0 0 1 0 0 0 1 0 0 0"
const at = (x: number, y: number, z = 0) => `1 0 0 0 1 0 0 0 1 ${x} ${y} ${z}`

const fingerprint = (bytes: Uint8Array) => Result.getOrThrow(modelFingerprint(bytes))

describe("modelFingerprint", () => {
	it("is the same for a slice of the same meshes with other settings", () => {
		const first = sliced([{ id: 1, vertices: cube }], [at(100, 100)], "G1 X1\n")
		const second = sliced([{ id: 1, vertices: cube }], [at(100, 100)], "G1 X2 ; other speed\n")

		expect(fingerprint(first)).toBe(fingerprint(second))
	})

	it("leaves out where a part stands on the plate and how it is turned", () => {
		const placed = sliced([{ id: 1, vertices: cube }], [at(100, 100)])
		const moved = sliced([{ id: 1, vertices: cube }], [at(40, 180, 2.5)])
		const turned = sliced([{ id: 1, vertices: cube }], ["0 1 0 -1 0 0 0 0 1 100 100 0"])

		expect(fingerprint(placed)).toBe(fingerprint(moved))
		expect(fingerprint(placed)).toBe(fingerprint(turned))
	})

	it("leaves out the order of the objects", () => {
		const one = sliced(
			[
				{ id: 1, vertices: cube },
				{ id: 2, vertices: hook },
			],
			[at(0, 0), at(50, 0)],
		)
		const other = sliced(
			[
				{ id: 1, vertices: hook },
				{ id: 2, vertices: cube },
			],
			[at(50, 0), at(0, 0)],
		)

		expect(fingerprint(one)).toBe(fingerprint(other))
	})

	it("reads the same coordinate written two ways as one", () => {
		const short = sliced([{ id: 1, vertices: '<vertex x="6.3" y="0" z="0"/>' }], [identity])
		const long = sliced([{ id: 1, vertices: '<vertex x="6.30" y="0" z="0"/>' }], [identity])

		expect(fingerprint(short)).toBe(fingerprint(long))
	})

	it("changes when a mesh changes", () => {
		const before = sliced([{ id: 1, vertices: hook }], [identity])
		const after = sliced([{ id: 1, vertices: deeperHook }], [identity])

		expect(fingerprint(before)).not.toBe(fingerprint(after))
	})

	it("changes when one body moves inside its part", () => {
		const body = (offset: string) =>
			zipSync({
				"3D/3dmodel.model": strToU8(
					`<model><resources><object id="1">${mesh(cube)}</object><object id="2">${mesh(hook)}</object><object id="3"><components><component objectid="1"/><component objectid="2" transform="1 0 0 0 1 0 0 0 1 ${offset}"/></components></object></resources><build><item objectid="3"/></build></model>`,
				),
			})

		expect(fingerprint(body("0 0 5"))).not.toBe(fingerprint(body("0 0 6")))
	})

	it("fails for a 3MF with nothing on its plate", () => {
		const empty = zipSync({ "3D/3dmodel.model": strToU8("<model><resources/><build/></model>") })

		expect(modelFingerprint(empty)).toStrictEqual(
			Result.fail("it has no objects on its build plate"),
		)
	})

	it("fails for an object that names a mesh file the 3MF lacks", () => {
		const broken = zipSync({
			"3D/3dmodel.model": strToU8(
				'<model xmlns:p="p"><resources><object id="2"><components><component p:path="/3D/Objects/gone.model" objectid="1"/></components></object></resources><build><item objectid="2"/></build></model>',
			),
		})

		expect(Result.isFailure(modelFingerprint(broken))).toBe(true)
	})

	it("fails for bytes that are not a zip", () => {
		expect(modelFingerprint(strToU8("not a zip"))).toStrictEqual(
			Result.fail("it is not a zip archive"),
		)
	})
})
