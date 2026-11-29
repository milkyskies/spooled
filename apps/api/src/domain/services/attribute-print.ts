import { Option, Result } from "effect"
import type { FinishedPrint } from "../models/finished-print"
import { type PrinterSlot, SlotName } from "../models/printer-slot"
import type { SlicedFilament } from "../models/sliced-filament"
import type { SpoolId } from "../models/spool"
import { PositiveGrams } from "../models/values"

const unusedTray = 0xffff

// A tray code is the AMS unit number times 256 plus the tray number. Regular units are 0 to 3, AMS HT units start at 128, 255 is the external holder and 254 the second one.
export const slotOfTray = (code: number): Result.Result<SlotName, string> => {
	const unit = code >> 8
	const tray = code & 0xff

	if (unit <= 3 && tray <= 3) return Result.succeed(SlotName.make(`ams${unit + 1}-${tray + 1}`))

	if (unit >= 128 && unit < 136 && tray === 0) {
		return Result.succeed(SlotName.make(`amsht${unit - 127}-1`))
	}

	if (unit === 255 && tray === 0) return Result.succeed(SlotName.make("external"))

	if (unit === 254 && tray === 0) return Result.succeed(SlotName.make("external2"))

	return Result.fail(`an unrecognised tray (code ${code})`)
}

const describe = ({ id, type, colour }: SlicedFilament, grams: number) =>
	`Filament ${id} (${type} ${colour}, ${grams.toFixed(2)} g)`

const spoolFor = (
	trayMapping: Option.Option<ReadonlyArray<number>>,
	slots: ReadonlyArray<PrinterSlot>,
	filamentId: number,
): Result.Result<SpoolId, string> => {
	const code = Option.flatMapNullishOr(trayMapping, (mapping) => mapping[filamentId - 1])

	if (Option.isNone(code) || code.value === unusedTray) {
		return Result.fail("has no tray in the printer's report")
	}

	return slotOfTray(code.value).pipe(
		Result.mapError((place) => `came from ${place}`),
		Result.flatMap((slot) => {
			const stored = slots.find((candidate) => candidate.slot === slot)
			const missing =
				stored?.assignment === "asked"
					? "is waiting for someone to say which spool it holds"
					: "has no spool loaded"

			return Option.fromNullishOr(stored).pipe(
				Option.flatMap((found) => found.spoolId),
				Result.fromOption(() => `came from ${slot}, which ${missing}`),
			)
		}),
	)
}

export type Attribution = {
	readonly filaments: ReadonlyArray<{
		readonly spoolId: SpoolId
		readonly grams: typeof PositiveGrams.Type
	}>
	readonly needsReview: boolean
	readonly reviewNote: Option.Option<string>
}

const roundGrams = (grams: number) => Math.round(grams * 100) / 100

// The share of the sliced grams the print used: all of it on success, and in proportion to progress otherwise.
const usedShare = ({ outcome, progress }: FinishedPrint): Option.Option<number> =>
	outcome === "success"
		? Option.some(1)
		: Option.map(progress, (percent) => Math.min(Math.max(percent, 0), 100) / 100)

const chargeSpools = (
	print: FinishedPrint,
	sliced: ReadonlyArray<SlicedFilament>,
	slots: ReadonlyArray<PrinterSlot>,
	share: number,
) => {
	const gramsBySpool = new Map<SpoolId, number>()
	const problems: Array<string> = []

	for (const filament of sliced) {
		const grams = filament.grams * share

		if (roundGrams(grams) === 0) continue

		const spool = spoolFor(print.trayMapping, slots, filament.id)

		if (Result.isFailure(spool)) {
			problems.push(`${describe(filament, grams)} ${spool.failure}.`)
			continue
		}

		gramsBySpool.set(spool.success, (gramsBySpool.get(spool.success) ?? 0) + grams)
	}

	// Two slicer filaments can come from one tray, and a job lists each spool once.
	const filaments = Array.from(gramsBySpool, ([spoolId, grams]) => ({
		spoolId,
		grams: PositiveGrams.make(roundGrams(grams)),
	}))

	return { filaments, problems }
}

// Decides which spools a finished print is charged to, and what a person still has to check. The sliced filaments are a failure holding the reason when the file could not be read.
export const attributePrint = (
	print: FinishedPrint,
	sliced: Result.Result<ReadonlyArray<SlicedFilament>, string>,
	slots: ReadonlyArray<PrinterSlot>,
): Attribution => {
	const timing = [
		...(print.startKnown
			? []
			: ["The listener joined this print partway, so its start time and minutes are unknown."]),
		...(Option.isSome(print.finishedAt)
			? []
			: ["The print ended while the listener was disconnected, so its end time is unknown."]),
	]
	const share = usedShare(print)
	const charged = Result.match(sliced, {
		onFailure: (reason) => ({
			filaments: [],
			problems: [`No grams were recorded: ${reason}.`],
		}),
		onSuccess: (found) =>
			Option.match(share, {
				onNone: () => ({
					filaments: [],
					problems: [
						"No grams were recorded: the printer reported no progress to estimate them from.",
						...found.map((filament) => `${describe(filament, filament.grams)} was planned.`),
					],
				}),
				onSome: (used) => chargeSpools(print, found, slots, used),
			}),
	})
	const estimate =
		print.outcome !== "success" && Result.isSuccess(sliced) && Option.isSome(print.progress)
			? [`Grams are estimated from ${print.progress.value}% progress.`]
			: []
	const problems = [...timing, ...charged.problems]
	const notes = [...problems, ...estimate]

	return {
		filaments: charged.filaments,
		needsReview: problems.length > 0,
		reviewNote: notes.length > 0 ? Option.some(notes.join(" ")) : Option.none(),
	}
}
