import { Result } from "effect"
import { strToU8, zipSync } from "fflate"
import { modelFingerprint } from "./model-fingerprint"

const width = (model: string) => [...model].reduce((sum, char) => sum + char.charCodeAt(0), 0)

// A sliced 3MF as Bambu Studio writes one: G-code for the layers, and a mesh whose size depends on the model's name, placed on the plate at the given spot. The same model at another spot or with other G-code keeps its model fingerprint.
export const exampleSlicedFile = (slice: {
	readonly gcode: string
	readonly model: string
	readonly at?: readonly [number, number]
	readonly plate?: number
	readonly extra?: Readonly<Record<string, string>>
}) => {
	const [x, y] = slice.at ?? [128, 128]

	return zipSync({
		"3D/Objects/object_1.model": strToU8(
			`<model><resources><object id="1"><mesh><vertices><vertex x="0" y="0" z="0"/><vertex x="${width(slice.model)}" y="0" z="0"/><vertex x="0" y="4" z="0"/></vertices><triangles><triangle v1="0" v2="1" v3="2"/></triangles></mesh></object></resources></model>`,
		),
		"3D/3dmodel.model": strToU8(
			`<model xmlns:p="p"><resources><object id="2"><components><component p:path="/3D/Objects/object_1.model" objectid="1"/></components></object></resources><build><item objectid="2" transform="1 0 0 0 1 0 0 0 1 ${x} ${y} 0"/></build></model>`,
		),
		[`Metadata/plate_${slice.plate ?? 1}.gcode`]: strToU8(slice.gcode),
		...Object.fromEntries(
			Object.entries(slice.extra ?? {}).map(([name, text]) => [name, strToU8(text)]),
		),
	})
}

export const exampleModelHash = (model: string) =>
	Result.getOrThrow(modelFingerprint(exampleSlicedFile({ gcode: "", model })))
