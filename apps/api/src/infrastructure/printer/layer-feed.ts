import { Option, Result } from "effect"
import { strFromU8, unzipSync } from "fflate"
import type { LayerFeed } from "../../domain/models/layer-feed"

const gcodeEntry = /^Metadata\/plate_(\d+)\.gcode$/u

// The printer's own layer counter, which is what it reports as the layer.
const layerMarker = /^M73\s+L(\d+)\b/u

const totalComment = /^;\s*total layer number:\s*(\d+)/u

const number = String.raw`-?(?:\d+\.?\d*|\.\d+)`

const extrusion = new RegExp(String.raw`^G[0123]\b.*\sE(${number})`, "u")

const extruderReset = new RegExp(String.raw`^G92\s.*\bE(${number})`, "u")

const toolChange = /^T(\d+)\b/u

type Reading = {
	readonly layer: number
	readonly totalLayers: number
	readonly filament: number
	readonly relative: boolean
	readonly extruderAt: number
	readonly feed: ReadonlyMap<number, ReadonlyArray<number>>
}

const add = (
	feed: ReadonlyMap<number, ReadonlyArray<number>>,
	filament: number,
	layer: number,
	amount: number,
) => {
	const row = [...(feed.get(filament) ?? [])]

	while (row.length <= layer) row.push(0)

	row[layer] = (row[layer] ?? 0) + amount

	return new Map(feed).set(filament, row)
}

// A line that is not a layer marker, an extruder mode, a filament choice or an extrusion changes nothing.
const readLine = (reading: Reading, filamentIds: ReadonlySet<number>, raw: string): Reading => {
	if (raw.startsWith(";")) {
		const total = totalComment.exec(raw)

		return total === null ? reading : { ...reading, totalLayers: Number(total[1]) }
	}

	const line = raw.replace(/;.*$/u, "").trim()
	const marker = layerMarker.exec(line)

	if (marker !== null) {
		const layer = Number(marker[1])

		return { ...reading, layer, totalLayers: Math.max(reading.totalLayers, layer) }
	}

	if (line.startsWith("M83")) return { ...reading, relative: true }

	if (line.startsWith("M82")) return { ...reading, relative: false }

	const reset = extruderReset.exec(line)

	if (reset !== null) return { ...reading, extruderAt: Number(reset[1]) }

	const tool = toolChange.exec(line)

	// The end of a file can hold tool numbers that are no filament, so only a listed one is taken.
	if (tool !== null) {
		const filament = Number(tool[1]) + 1

		return filamentIds.has(filament) ? { ...reading, filament } : reading
	}

	const pushed = extrusion.exec(line)

	if (pushed === null) return reading

	const value = Number(pushed[1])
	const amount = reading.relative ? value : value - reading.extruderAt

	return {
		...reading,
		extruderAt: reading.relative ? reading.extruderAt : value,
		feed: add(reading.feed, reading.filament, reading.layer, amount),
	}
}

// Adds up the filament each layer pushes. A file with no layer marker holds nothing to split by, so it is refused. The feed starts on the first listed filament, because a plate of one filament never selects it.
export const readLayerFeedOfGcode = (
	gcode: string,
	filamentIds: ReadonlyArray<number>,
): Result.Result<LayerFeed, string> => {
	const [firstId] = filamentIds.toSorted((a, b) => a - b)

	if (firstId === undefined) return Result.fail("the plate lists no filament")

	const ids = new Set(filamentIds)
	const start: Reading = {
		layer: 0,
		totalLayers: 0,
		filament: firstId,
		relative: true,
		extruderAt: 0,
		feed: new Map(),
	}
	const read = gcode.split("\n").reduce((reading, line) => readLine(reading, ids, line), start)

	if (read.layer === 0) return Result.fail("the G-code has no layer markers")

	return Result.succeed({
		totalLayers: read.totalLayers,
		filaments: Array.from(read.feed, ([id, feed]) => ({ id, feed })),
	})
}

const entryOf = (archive: Uint8Array, plateIndex: Option.Option<number>) => {
	const names: Array<string> = []

	unzipSync(archive, {
		filter: (file) => {
			if (gcodeEntry.test(file.name)) names.push(file.name)

			return false
		},
	})

	return Option.match(plateIndex, {
		onSome: (index) =>
			Option.fromNullishOr(names.find((name) => name === `Metadata/plate_${index}.gcode`)),
		onNone: () => Option.fromNullishOr(names.length === 1 ? names[0] : undefined),
	})
}

// Reads the G-code of the printed plate out of a sliced .3mf archive.
export const readLayerFeed = (
	archive: Uint8Array,
	plateIndex: Option.Option<number>,
	filamentIds: ReadonlyArray<number>,
): Result.Result<LayerFeed, string> =>
	Result.try({
		try: () => {
			const entry = entryOf(archive, plateIndex)

			if (Option.isNone(entry)) return Option.none<string>()

			const inflated = unzipSync(archive, { filter: (file) => file.name === entry.value })[
				entry.value
			]

			return inflated === undefined ? Option.none<string>() : Option.some(strFromU8(inflated))
		},
		catch: () => "the file is not a readable .3mf archive",
	}).pipe(
		Result.flatMap((gcode) =>
			Option.match(gcode, {
				onNone: () => Result.fail("the .3mf file holds no G-code of the printed plate"),
				onSome: (text) => readLayerFeedOfGcode(text, filamentIds),
			}),
		),
	)
