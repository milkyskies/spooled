import { Match, Option, Result } from "effect"
import type { FinishedPrint } from "../models/finished-print"
import type { LayerFeed } from "../models/layer-feed"
import { distrusted, type PlateAtStart } from "../models/plate-at-start"
import type { GramsEstimate } from "../models/print-job"
import type { SlicedFilament } from "../models/sliced-filament"
import type { SlotLoad } from "../models/slot-load"
import type { SpoolId } from "../models/spool"
import { PositiveGrams } from "../models/values"
import { platePerSpool } from "./charge-plate"
import { feedShare, layerCountShare } from "./layer-share"
import { printedPlateName } from "./printed-plate-name"
import { SliceUnavailable } from "./printer-files"
import { isUsedTray, slotOfTray, spoolOfTray } from "./spool-of-tray"

const describe = ({ id, type, colour }: SlicedFilament, grams: number) =>
	`Filament ${id} (${type} ${colour}, ${grams.toFixed(2)} g)`

const spoolFor = (
	trayMapping: Option.Option<ReadonlyArray<number>>,
	slots: ReadonlyArray<SlotLoad>,
	filamentId: number,
): Result.Result<SpoolId, string> => {
	const code = Option.flatMapNullishOr(trayMapping, (mapping) => mapping[filamentId - 1]).pipe(
		Option.filter(isUsedTray),
	)

	if (Option.isNone(code)) return Result.fail("has no tray in the printer's report")

	return spoolOfTray(slots, code.value).pipe(Result.map(({ spoolId }) => spoolId))
}

export type Attribution = {
	readonly filaments: ReadonlyArray<{
		readonly spoolId: SpoolId
		readonly grams: typeof PositiveGrams.Type
	}>
	// None when the grams are not an estimate, or none were recorded.
	readonly gramsEstimate: Option.Option<GramsEstimate>
	readonly needsReview: boolean
	readonly reviewNote: Option.Option<string>
}

type Charge = {
	readonly filaments: Attribution["filaments"]
	// What a person still has to check.
	readonly problems: ReadonlyArray<string>
	// What is worth knowing and needs no check.
	readonly remarks: ReadonlyArray<string>
	// What the grams are if they are an estimate.
	readonly estimate: Option.Option<GramsEstimate>
}

const nothingCharged = (problems: ReadonlyArray<string>): Charge => ({
	filaments: [],
	problems,
	remarks: [],
	estimate: Option.none(),
})

const roundGrams = (grams: number) => Math.round(grams * 100) / 100

// How much of the sliced grams a print used, as far as spooled can tell.
type Used = {
	// Why the grams are an estimate. None for a print that succeeded.
	readonly estimate: Option.Option<GramsEstimate>
	// The share of one filament of the file.
	readonly ofFilament: (filamentId: number) => Option.Option<number>
	// The share of a plate whose filaments are known by name only.
	readonly ofPlate: Option.Option<number>
	// How the plate's share was found, when the print did not succeed. The share of layers is flagged for a person to check, because it is only about right.
	readonly plateShare: Option.Option<{ readonly text: string; readonly byLayers: boolean }>
	// What is worth knowing about how the share was found.
	readonly remarks: ReadonlyArray<string>
	// What a person still has to check.
	readonly problems: ReadonlyArray<string>
}

const progressShare = (progress: Option.Option<number>) =>
	Option.map(progress, (percent) => Math.min(Math.max(percent, 0), 100) / 100)

const whole: Used = {
	estimate: Option.none(),
	ofFilament: () => Option.some(1),
	ofPlate: Option.some(1),
	plateShare: Option.none(),
	remarks: [],
	problems: [],
}

// A file whose layers differ from the printer's count cannot be told apart from another plate's, so its feed is not trusted.
const feedOfFile = (
	layers: Result.Result<LayerFeed, string>,
	layerCount: Option.Option<number>,
): Result.Result<LayerFeed, string> =>
	Result.flatMap(layers, (feed) =>
		Option.exists(layerCount, (count) => count === feed.totalLayers)
			? Result.succeed(feed)
			: Result.fail(
					`the file has ${feed.totalLayers} layers and the printer said ${Option.getOrElse(layerCount, () => 0)}`,
				),
	)

// The share of the sliced grams the print used: all of it on success. Otherwise the filament of the layers reached, by the file's own layers when they can be read, else the share of the layer count, and last the share of the progress.
const usedShare = (
	{ outcome, progress, lastLayer, layerCount }: FinishedPrint,
	layers: Result.Result<LayerFeed, string>,
): Used => {
	if (outcome === "success") return whole

	const reached = lastLayer
	const layered = Option.all({ reached, count: layerCount })

	if (Option.isNone(layered)) {
		const share = progressShare(progress)

		return {
			estimate: Option.some("progress"),
			ofFilament: () => share,
			ofPlate: share,
			plateShare: Option.map(progress, (percent) => ({
				text: `the share for ${percent}% progress`,
				byLayers: false,
			})),
			remarks: Option.isSome(progress)
				? [`Grams are estimated from ${progress.value}% progress.`]
				: [],
			problems: [],
		}
	}

	const { reached: layer, count } = layered.value
	const reachedText = `layer ${layer} of ${count}`
	const countShare = layerCountShare(layer, count)
	const plateShare = Option.some({
		text: `the share of layers printed (${reachedText})`,
		byLayers: true,
	})
	const feed = feedOfFile(layers, layerCount)

	if (Result.isFailure(feed)) {
		return {
			estimate: Option.some("layer-count"),
			ofFilament: () => countShare,
			ofPlate: countShare,
			plateShare,
			remarks: [],
			problems: [
				`The grams are about the plate's grams times the share of layers printed (${reachedText}), because the layers of the file were not used: ${feed.failure}.`,
			],
		}
	}

	return {
		estimate: Option.some("layers"),
		ofFilament: (filamentId) =>
			Option.orElse(feedShare(feed.success, filamentId, layer), () => countShare),
		ofPlate: countShare,
		plateShare,
		remarks: [`Grams are estimated from the filament of the layers printed (${reachedText}).`],
		problems: [],
	}
}

// Two filaments can come from one spool, and a job lists each spool once. Grams that round to nothing are left out.
const perSpool = (usages: ReadonlyArray<{ readonly spoolId: SpoolId; readonly grams: number }>) => {
	const gramsBySpool = new Map<SpoolId, number>()

	for (const { spoolId, grams } of usages) {
		if (roundGrams(grams) === 0) continue

		gramsBySpool.set(spoolId, (gramsBySpool.get(spoolId) ?? 0) + grams)
	}

	return Array.from(gramsBySpool, ([spoolId, grams]) => ({
		spoolId,
		grams: PositiveGrams.make(roundGrams(grams)),
	}))
}

const chargeFile = (
	print: FinishedPrint,
	sliced: ReadonlyArray<SlicedFilament>,
	slots: ReadonlyArray<SlotLoad>,
	used: Used,
): Charge => {
	const usages: Array<{ readonly spoolId: SpoolId; readonly grams: number }> = []
	const problems: Array<string> = [...used.problems]

	for (const filament of sliced) {
		const grams = filament.grams * Option.getOrElse(used.ofFilament(filament.id), () => 0)

		if (roundGrams(grams) === 0) continue

		const spool = spoolFor(print.trayMapping, slots, filament.id)

		if (Result.isFailure(spool)) {
			problems.push(`${describe(filament, grams)} ${spool.failure}.`)
			continue
		}

		usages.push({ spoolId: spool.success, grams })
	}

	return {
		filaments: perSpool(usages),
		problems,
		remarks: used.remarks,
		estimate: used.estimate,
	}
}

// What a slicer writes for a colour can carry an alpha pair, which the printer's report does not.
const sameColour = (sliced: string, reported: string) =>
	sliced.slice(0, 7).toLowerCase() === reported.slice(0, 7).toLowerCase()

// A kept file is only the file that ran when every filament of it is what its tray holds. The printer's own report of the tray is the witness, because the file name and plate can match an older slice of the same plate.
const keptFileMismatch = (
	print: FinishedPrint,
	slots: ReadonlyArray<SlotLoad>,
	sliced: ReadonlyArray<SlicedFilament>,
): Option.Option<string> => {
	const mapping = Option.getOrElse(print.trayMapping, () => [])
	const usedTrays = mapping.filter(isUsedTray).length

	if (usedTrays !== sliced.length) {
		return Option.some(
			`the kept file lists ${sliced.length} filaments and the printer used ${usedTrays} trays`,
		)
	}

	for (const filament of sliced) {
		const code = mapping[filament.id - 1]

		if (code === undefined || !isUsedTray(code)) {
			return Option.some(
				`filament ${filament.id} of the kept file has no tray in the printer's report`,
			)
		}

		const place = slotOfTray(code)

		if (Result.isFailure(place)) {
			return Option.some(`filament ${filament.id} of the kept file ${place.failure}`)
		}

		const held = slots.find((candidate) => candidate.slot === place.success)
		const reported = Option.all({
			material: Option.fromUndefinedOr(held).pipe(Option.flatMap((load) => load.reportedMaterial)),
			colour: Option.fromUndefinedOr(held).pipe(Option.flatMap((load) => load.reportedColourHex)),
		})

		if (Option.isNone(reported)) {
			return Option.some(
				`${place.success} reported no material and colour to check filament ${filament.id} of the kept file against`,
			)
		}

		const { material, colour } = reported.value

		if (
			material.toUpperCase() !== filament.type.toUpperCase() ||
			!sameColour(filament.colour, colour)
		) {
			return Option.some(
				`filament ${filament.id} of the kept file is ${filament.type} ${filament.colour} and ${place.success} reported ${material} ${colour}`,
			)
		}
	}

	return Option.none()
}

// What was remembered of the plate, if it is the plate the print ended as.
const plateOfRun = ({ plate, file }: FinishedPrint): PlateAtStart => {
	const name = printedPlateName(file.subtaskName)

	if (Option.isNone(name)) return distrusted("the printer named no plate")

	if (Option.isNone(plate)) {
		return distrusted(`spooled did not see this print running as the plate "${name.value}"`)
	}

	return Match.value(plate.value).pipe(
		Match.tag("Trusted", (trusted) =>
			trusted.plateName === name.value
				? trusted
				: distrusted(`the print started as "${trusted.plateName}" and ended as "${name.value}"`),
		),
		Match.tag("Distrusted", (withheld) => withheld),
		Match.exhaustive,
	)
}

// The plate of the run, unless something says that the plate known by name may not be the one that ran.
const plateToChargeFrom = (print: FinishedPrint, { kind }: SliceUnavailable): PlateAtStart => {
	if (kind === "plate-in-doubt") {
		return distrusted("the file does not show that the plate of this name ran")
	}

	const laterPlate = Option.filter(print.file.plateIndex, (index) => index > 1)

	if (Option.isSome(laterPlate)) {
		return distrusted(
			`the printer reported plate ${laterPlate.value} of its project, and one name can cover every plate of a project`,
		)
	}

	return plateOfRun(print)
}

// Stands in for a file that could not be read, with the grams the plate had when the print started.
const chargePlate = (
	print: FinishedPrint,
	unavailable: SliceUnavailable,
	slots: ReadonlyArray<SlotLoad>,
	used: Used,
): Charge => {
	const share = used.ofPlate
	const unread = `No grams were recorded: ${unavailable.reason}.`

	return Match.value(plateToChargeFrom(print, unavailable)).pipe(
		Match.tag("Distrusted", ({ reason }) =>
			nothingCharged([unread, `The plate's grams were not used: ${reason}.`]),
		),
		Match.tag("Trusted", (plate) => {
			if (Option.isNone(share)) {
				return nothingCharged([
					unread,
					"The printer reported no progress to estimate them from.",
					...plate.filaments.map(
						({ filamentKey, grams }) => `${filamentKey} (${grams.toFixed(2)} g) was planned.`,
					),
				])
			}

			return Result.match(platePerSpool(plate, print.trayMapping, slots), {
				onFailure: (problems) =>
					nothingCharged([unread, "The plate's grams were not used.", ...problems]),
				onSuccess: (charges): Charge => ({
					filaments: perSpool(
						charges.map(({ spoolId, grams }) => ({ spoolId, grams: grams * share.value })),
					),
					problems: Option.match(used.plateShare, {
						onNone: () => [],
						onSome: ({ text, byLayers }) =>
							byLayers ? [`The grams are about the plate's grams times ${text}.`] : [],
					}),
					remarks: [
						`The grams are an estimate from the plate "${plate.plateName}" as it was when the print started, because the sliced file was not read: ${unavailable.reason}.`,
						...Option.match(used.plateShare, {
							onNone: () => [],
							onSome: ({ text, byLayers }) => (byLayers ? [] : [`They are ${text}.`]),
						}),
						"The filament flushed as the print starts is not counted, so the true use is a little higher.",
						// A reprint from the printer's own screen can use an older file, and no report shows it.
						"If this was an older slice, the grams may differ.",
					],
					estimate: Option.some("plate"),
				}),
			})
		}),
		Match.exhaustive,
	)
}

// Decides which spools a finished print is charged to, and what a person still has to check.
export const attributePrint = (
	print: FinishedPrint,
	sliced: Result.Result<ReadonlyArray<SlicedFilament>, SliceUnavailable>,
	slots: ReadonlyArray<SlotLoad>,
	// The layers of the sliced file, read only for a print that did not succeed.
	layers: Result.Result<LayerFeed, string>,
	// The name of the kept file the filaments were read from, when the printer's copy could not be read.
	keptFile: Option.Option<string> = Option.none(),
): Attribution => {
	const timing = [
		...(print.startKnown
			? []
			: ["The listener joined this print partway, so its start time and minutes are unknown."]),
		...(Option.isSome(print.finishedAt)
			? []
			: ["The print ended while the listener was disconnected, so its end time is unknown."]),
	]
	const used = usedShare(print, layers)
	const checked = Result.flatMap(sliced, (found) =>
		Option.match(keptFile, {
			onNone: () => Result.succeed(found),
			onSome: (name) =>
				Option.match(keptFileMismatch(print, slots, found), {
					onNone: () => Result.succeed(found),
					onSome: (difference) =>
						Result.fail(
							new SliceUnavailable({
								kind: "unread",
								reason: `the kept file ${name} may not be the file that ran, because ${difference}`,
							}),
						),
				}),
		}),
	)
	const charged = Result.match(checked, {
		onFailure: (unavailable) => chargePlate(print, unavailable, slots, used),
		onSuccess: (found) => {
			if (Option.isNone(used.ofPlate)) {
				return nothingCharged([
					"No grams were recorded: the printer reported no progress to estimate them from.",
					...found.map((filament) => `${describe(filament, filament.grams)} was planned.`),
				])
			}

			const charge = chargeFile(print, found, slots, used)

			return Option.match(keptFile, {
				onNone: () => charge,
				onSome: (name) => ({
					...charge,
					remarks: [
						`The grams came from the sliced file kept for the plate (${name}), because the printer's copy could not be read.`,
						...charge.remarks,
					],
				}),
			})
		},
	})
	const problems = [...timing, ...charged.problems]
	const notes = [...problems, ...charged.remarks]

	return {
		filaments: charged.filaments,
		gramsEstimate: Option.filter(charged.estimate, () => charged.filaments.length > 0),
		needsReview: problems.length > 0,
		reviewNote: notes.length > 0 ? Option.some(notes.join(" ")) : Option.none(),
	}
}
